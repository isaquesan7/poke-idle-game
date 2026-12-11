import {ciOnlineFeatureEnabled} from './onlineFeatureGate.mjs';
import {rankedHomologationEnabled} from './homologation.mjs';
import {readRankedRewards} from './rankedRewards.mjs';
/** Synchronize due affinity while holding the same save lock as gameplay writers.
 * Skip reserved regional/gym and active Arena sessions: never invalidate a frozen battle.
 */
import {randomUUID} from 'node:crypto';
import {loadCombatAdapter} from './battlePreview.mjs';
import {leagueActivityBlocks} from './leagueActivity.mjs';
import {arenaActivityBlocks} from './arenaActivity.mjs';
export async function readSaveWithAffinity(pool,accountId){
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  const result=await client.query('SELECT schema_version,revision,state FROM game_saves WHERE account_id=$1 FOR UPDATE',[accountId]);
  if(!result.rowCount){await client.query('COMMIT');return null;}
  const row=result.rows[0],save=row.state,revision=Number(row.revision);
  if(row.schema_version!==2||save?.schemaVersion!==2||save?.revision!==revision||save?.journal?.revision!==revision||typeof save.journal.raw!=='string'){await client.query('COMMIT');return row;}
  const clock=await client.query('SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint AS ms');
  const nowMs=Number(clock.rows[0].ms);
  const state=JSON.parse(save.journal.raw);
  const core=await loadCombatAdapter();
  const day=core.AFFINITY_IDLE_DAY_MS;
  const due=Array.isArray(state.roster)&&state.roster.some(p=>p.affinity>0&&(!Number.isSafeInteger(p.affinityLastUsedAt)||p.affinityLastUsedAt<0||nowMs>=p.affinityLastUsedAt+(core.AFFINITY_IDLE_GRACE_DAYS+(Number.isSafeInteger(p.affinityIdleDaysApplied)&&p.affinityIdleDaysApplied>=0?p.affinityIdleDaysApplied:0))*day));
  const ranked=(rankedHomologationEnabled()||ciOnlineFeatureEnabled('ONLINE_RANKED_CI_ONLY'))?await readRankedRewards(client,accountId):null;
  const previous=Array.isArray(state.rankedTitles)?state.rankedTitles:[];
  const titles=ranked?.status==='ok'?[...new Set([...previous,...ranked.titles])]:previous;
  const changed=titles.length!==previous.length;
  if(!due&&!changed){await client.query('COMMIT');return row;}
  const active=await client.query(`SELECT EXISTS(SELECT 1 FROM game_encounter_reservations WHERE account_id=$1 AND status='reserved') OR EXISTS(SELECT 1 FROM game_gym_reservations WHERE account_id=$1 AND status='reserved') AS busy`,[accountId]);
  if(active.rows[0].busy||await arenaActivityBlocks(client,save.journal.raw)||await leagueActivityBlocks(client,accountId)){await client.query('COMMIT');return row;}
  // Repair timestamps from certified account-owned payouts, not account creation time.
  const history=await client.query(`SELECT battle_snapshot->'activePokemon'->>'uid' AS uid,
    floor(extract(epoch from max(COALESCE(battle_turn_paid_at,battle_paid_at)))*1000)::bigint AS ms
    FROM game_encounter_reservations WHERE account_id=$1
    AND COALESCE(battle_turn_paid_at,battle_paid_at) IS NOT NULL
    GROUP BY battle_snapshot->'activePokemon'->>'uid'`,[accountId]);
  const lastPaid=Object.fromEntries(history.rows.filter(r=>r.uid!==null).map(r=>[r.uid,Number(r.ms)]));
  let nextRaw=due?core.reconcileOnlineAffinity(save.journal.raw,nowMs,lastPaid):save.journal.raw;
  if(nextRaw!==null&&changed){const updated=JSON.parse(nextRaw);updated.rankedTitles=titles;nextRaw=JSON.stringify(updated);if(!core.onlineInventoryProjection(nextRaw))throw new Error('Invalid ranked title synchronization');}
  if(nextRaw===null||nextRaw===save.journal.raw){await client.query('COMMIT');return row;}
  const nextRevision=revision+1;
  const next={...save,revision:nextRevision,journal:{...save.journal,revision:nextRevision,raw:nextRaw}};
  await client.query('UPDATE game_saves SET revision=$3,state=$2::jsonb,updated_at=now() WHERE account_id=$1',[accountId,JSON.stringify(next),nextRevision]);
  await client.query('INSERT INTO game_action_receipts(account_id,action_id,kind,save_revision) VALUES($1,$2,$3,$4)',[accountId,'affinity-idle-'+randomUUID(),'affinity-idle',nextRevision]);
  await client.query('COMMIT');
  return {...row,revision:String(nextRevision),state:next};
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}
