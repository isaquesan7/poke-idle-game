/** PVP04A private service. No HTTP activation or rating until reviewed.
 * Single transaction, canonical saves, stable row locks, server-only entropy.
 */
import {randomUUID,randomInt} from 'node:crypto';
import {loadCombatAdapter} from './battlePreview.mjs';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v);
const action=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{12,96}$/.test(v);
const natural=v=>Number.isSafeInteger(v)&&v>=0;
const rollback=async(c,result)=>{await c.query('ROLLBACK');return result;};
const invert=o=>o==='win'?'loss':o==='loss'?'win':'draw';
function summary(row,accountId){
 const initiated=row.challenger_id===accountId;
 return {id:row.id,direction:initiated?'initiated':'received',
  opponentId:initiated?row.defender_id:row.challenger_id,
  opponentName:initiated?row.defender_name:row.challenger_name,
  outcome:initiated?row.outcome:invert(row.outcome),createdAt:row.created_at,
  revengeOf:row.revenge_of,unread:!initiated&&!row.defender_read_at,
  canRevenge:!initiated&&row.outcome==='win'&&!row.revenge_of&&!row.revenge_used};
}
const columns='m.id,m.challenger_id,m.defender_id,m.challenger_name,m.defender_name,m.outcome,m.created_at,m.revenge_of,m.defender_read_at,EXISTS(SELECT 1 FROM game_ranked_matches r WHERE r.revenge_of=m.id) AS revenge_used';
function snapshot(row){
 const revision=Number(row.revision),save=row.state;
 if(!natural(revision)||row.schema_version!==2||save?.schemaVersion!==2||save.revision!==revision||
    save.journal?.revision!==revision||typeof save.journal.raw!=='string')return null;
 try{return JSON.parse(save.journal.raw);}catch{return null;}
}
const publicFighter=f=>({uid:f.uid,speciesId:f.combatant.speciesId,name:f.combatant.name,
 level:f.combatant.level,...(f.combatant.megaForm?{megaForm:f.combatant.megaForm}:{}),
 hp:f.hp,maxHp:f.combatant.stats.hp,sp:f.sp,maxSp:f.maxSp,status:f.status});
const visualState=s=>({round:s.turn,player:{activeIndex:s.player.activeIndex,fighters:s.player.fighters.map(publicFighter)},
 leader:{activeIndex:s.leader.activeIndex,fighters:s.leader.fighters.map(publicFighter)},outcome:s.outcome});
/** Both users must have verified, enabled accounts and complete competitive teams.
 * Direct opponent selection is PRIVATE only pending matchmaking/anti-farm gates.
 * No save mutations, PvE locks, rewards or rating. Offline defense is supported.
 */
export async function challengeRanked(pool,params){
 if(!params||Object.keys(params).sort().join(',')!=='accountId,actionId,opponentId,revengeOf'||
  !uuid(params.accountId)||!uuid(params.opponentId)||!action(params.actionId)||
  !(params.revengeOf===null||uuid(params.revengeOf))||
  params.accountId.toLowerCase()===params.opponentId.toLowerCase())return {status:'invalid'};
 const accountId=params.accountId.toLowerCase(),opponentId=params.opponentId.toLowerCase();
 const {actionId}=params,revengeOf=params.revengeOf?.toLowerCase()??null,c=await pool.connect();
 try{
  await c.query('BEGIN');
  // Same account ordering for A→B and B→A. Serialize team edits and retries.
  const rows=await c.query(`SELECT s.account_id,s.schema_version,s.revision,s.state,p.trainer_name
   FROM game_saves s JOIN game_accounts a ON a.id=s.account_id
   JOIN game_profiles p ON p.account_id=s.account_id
   WHERE s.account_id=ANY($1::uuid[]) AND a.disabled_at IS NULL AND a.email_verified_at IS NOT NULL
   ORDER BY s.account_id FOR UPDATE OF s`,[[accountId,opponentId]]);
  if(rows.rowCount!==2)return await rollback(c,{status:'unavailable'});
  const prior=await c.query(`SELECT ${columns} FROM game_ranked_matches m WHERE m.challenger_id=$1 AND m.action_id=$2`,[accountId,actionId]);
  if(prior.rowCount){
   const old=prior.rows[0];
   return await rollback(c,old.defender_id===opponentId&&old.revenge_of===revengeOf?
    {status:'replay',match:summary(old,accountId)}:{status:'duplicate'});
  }
  if(revengeOf){
   const origin=await c.query(`SELECT ${columns} FROM game_ranked_matches m WHERE m.id=$1 FOR UPDATE OF m`,[revengeOf]);
   const old=origin.rows[0];
   if(!old||old.challenger_id!==opponentId||old.defender_id!==accountId||
      old.outcome!=='win'||old.revenge_of||old.revenge_used)return await rollback(c,{status:'revenge-unavailable'});
  }
  const a=rows.rows.find(x=>x.account_id===accountId),b=rows.rows.find(x=>x.account_id===opponentId);
  const first=snapshot(a),second=snapshot(b);
  if(!first||!second)return await rollback(c,{status:'invalid-save'});
  const core=await loadCombatAdapter(),start=core.prepareRankedBattle(first,second);
  if(!start)return await rollback(c,{status:'invalid-team'});
  // Resolve entirely inside the transaction; no seed or private save is persisted.
  const fight=core.resolvePreparedRankedBattle(start,()=>randomInt(2**32));
  if(fight.status!=='ok')return await rollback(c,{status:fight.status});
  const replay={version:1,initial:visualState(start),final:visualState(fight.final),
    turns:fight.turns,log:fight.log,frames:fight.frames,snapshots:fight.snapshots.map(visualState)};
  const id=randomUUID();
  const inserted=await c.query(`INSERT INTO game_ranked_matches(id,challenger_id,defender_id,action_id,
   challenger_name,defender_name,challenger_revision,defender_revision,revenge_of,outcome,replay)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb) RETURNING *`,
   [id,accountId,opponentId,actionId,a.trainer_name,b.trainer_name,a.revision,b.revision,revengeOf,fight.outcome,JSON.stringify(replay)]);
  await c.query('COMMIT');
  return {status:'applied',match:summary(inserted.rows[0],accountId)};
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
export async function readRankedHistory(pool,accountId,limit=30){
 if(!uuid(accountId)||!Number.isSafeInteger(limit)||limit<1||limit>100)return {status:'invalid'};
 accountId=accountId.toLowerCase();
 const found=await pool.query(`SELECT ${columns} FROM game_ranked_matches m
  WHERE m.challenger_id=$1 OR m.defender_id=$1 ORDER BY m.created_at DESC,m.id DESC LIMIT $2`,[accountId,limit]);
 const unread=await pool.query('SELECT count(*)::int AS n FROM game_ranked_matches WHERE defender_id=$1 AND defender_read_at IS NULL',[accountId]);
 return {status:'ok',matches:found.rows.map(row=>summary(row,accountId)),unread:unread.rows[0].n};
}
export async function readRankedReplay(pool,accountId,matchId){
 if(!uuid(accountId)||!uuid(matchId))return {status:'invalid'};
 accountId=accountId.toLowerCase();
 const found=await pool.query(`SELECT ${columns},m.replay FROM game_ranked_matches m
  WHERE m.id=$2 AND (m.challenger_id=$1 OR m.defender_id=$1)`,[accountId,matchId]);
 if(!found.rowCount)return {status:'missing'};
 return {status:'ok',match:summary(found.rows[0],accountId),perspective:found.rows[0].challenger_id===accountId?'player':'leader',replay:found.rows[0].replay};
}
export async function acknowledgeRankedChallenge(pool,accountId,matchId){
 if(!uuid(accountId)||!uuid(matchId))return {status:'invalid'};
 const result=await pool.query('UPDATE game_ranked_matches SET defender_read_at=COALESCE(defender_read_at,clock_timestamp()) WHERE defender_id=$1 AND id=$2 RETURNING id',[accountId,matchId]);
 return {status:result.rowCount?'ok':'missing'};
}
