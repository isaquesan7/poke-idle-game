import {leagueActivityBlocks} from './leagueActivity.mjs';
import {loadCombatAdapter} from './battlePreview.mjs';
import {arenaActivityBlocks} from './arenaActivity.mjs';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v);
const seasonId=v=>typeof v==='string'&&/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(v);
const rollback=async(c,status)=>{await c.query('ROLLBACK');return {status};};
/** Private writer: caller supplies authenticated account, never reward amounts. */
export async function claimRankedReward(pool,{accountId,season,expectedRevision}={}){
 if(!uuid(accountId)||!seasonId(season)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)return {status:'invalid'};
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  const row=(await c.query(`SELECT s.revision,s.state,s.schema_version FROM game_saves s
   JOIN game_accounts a ON a.id=s.account_id WHERE s.account_id=$1 AND a.disabled_at IS NULL
   AND a.email_verified_at IS NOT NULL FOR UPDATE OF s`,[accountId])).rows[0];
  if(!row)return await rollback(c,'missing-save');
  const prior=(await c.query('SELECT coins,fragments FROM game_ranked_reward_claims WHERE account_id=$1 AND season=$2',[accountId,season])).rows[0];
  if(prior){await c.query('ROLLBACK');return {status:'duplicate',...prior};}
  const revision=Number(row.revision),save=row.state;
  if(revision!==expectedRevision)return await rollback(c,'stale');
  if(row.schema_version!==2||save?.schemaVersion!==2||save.revision!==revision||save.journal?.revision!==revision||typeof save.journal.raw!=='string'||!Number.isSafeInteger(revision+1))return await rollback(c,'invalid-save');
  const core=await loadCombatAdapter();
  const now=Number((await c.query('SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint AS ms')).rows[0].ms);
  if(season>=core.rankedSeason(now).id)return await rollback(c,'season-active');
  const standing=(await c.query('SELECT rating,wins,losses,draws FROM game_ranked_standings WHERE account_id=$1 AND season=$2 FOR UPDATE',[accountId,season])).rows[0];
  const reward=standing&&core.rankedSeasonReward(standing.rating,standing.wins+standing.losses+standing.draws);
  if(!reward)return await rollback(c,'ineligible');
  const shop=core.onlineShopProjection(save.journal.raw);
  if(!shop)return await rollback(c,'invalid-save');
  const busy=(await c.query(`SELECT EXISTS(SELECT 1 FROM game_encounter_reservations WHERE account_id=$1 AND status='reserved')
   OR EXISTS(SELECT 1 FROM game_gym_reservations WHERE account_id=$1 AND status='reserved') AS busy`,[accountId])).rows[0].busy;
  if(shop.busy||busy||await leagueActivityBlocks(c,accountId)||await arenaActivityBlocks(c,save.journal.raw))return await rollback(c,'busy');
  const payout=core.applyRankedSeasonReward(save.journal.raw,standing.rating,standing.wins+standing.losses+standing.draws);
  if(payout.status!=='ok')return await rollback(c,payout.status);
  const nextRevision=revision+1,next={...save,revision:nextRevision,journal:{...save.journal,revision:nextRevision,raw:payout.raw}};
  await c.query('INSERT INTO game_ranked_reward_claims(season,account_id,coins,fragments) VALUES($1,$2,$3,$4)',[season,accountId,reward.coins,reward.fragments]);
  await c.query('UPDATE game_saves SET revision=$3,state=$2::jsonb,updated_at=now() WHERE account_id=$1',[accountId,JSON.stringify(next),nextRevision]);
  await c.query('COMMIT');
  return {status:'applied',revision:nextRevision,reward};
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}

export async function readRankedRewards(pool,accountId){
 if(!uuid(accountId))return {status:'invalid'};
 const core=await loadCombatAdapter();
 const now=Number((await pool.query('SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint AS ms')).rows[0].ms);
 const current=core.rankedSeason(now).id;
 const rows=(await pool.query(`SELECT s.season,s.rating,s.wins,s.losses,s.draws,c.claimed_at
 FROM game_ranked_standings s LEFT JOIN game_ranked_reward_claims c USING(season,account_id)
 WHERE s.account_id=$1 ORDER BY s.season DESC`,[accountId])).rows;
 const wins=rows.reduce((n,s)=>n+s.wins,0);
 const champion=rows.some(s=>s.season<current&&s.rating>=2000);
 const titles=core.rankedAchievements(wins,champion);
 const seasons=rows.filter(s=>s.season<current).flatMap(s=>{
  const reward=core.rankedSeasonReward(s.rating,s.wins+s.losses+s.draws);
  return reward?[{season:s.season,...reward,claimed:!!s.claimed_at}]:[];
 });
 return {status:'ok',wins,titles,seasons};
}
