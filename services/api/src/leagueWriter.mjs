/** LIGA06: private PostgreSQL League, gated by isolated homologation or disposable CI.
 * First victory reward and attempt are committed atomically.
 * Serialize commands on the same account save lock as all other writers.
 */
import {randomUUID,randomInt} from 'node:crypto';
import {loadCombatAdapter} from './battlePreview.mjs';
import {leagueHomologationEnabled} from './homologation.mjs';
import {disposableOnlineDatabase} from './onlineFeatureGate.mjs';
import {arenaActivityBlocks} from './arenaActivity.mjs';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
const natural=v=>Number.isSafeInteger(v)&&v>=0;
const record=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const keys=v=>Object.keys(v).sort().join(',');
const rollback=async(c,result)=>{await c.query('ROLLBACK');return result;};
const fighter=f=>({uid:f.uid,speciesId:f.combatant.speciesId,name:f.combatant.name,
 level:f.combatant.level,...(f.combatant.megaForm?{megaForm:f.combatant.megaForm}:{}),
 hp:f.hp,maxHp:f.combatant.stats.hp,sp:f.sp,maxSp:f.maxSp,status:f.status});
const side=s=>({activeIndex:s.activeIndex,fighters:s.fighters.map(fighter)});
const visible=b=>({round:b.turn,outcome:b.outcome,player:side(b.player),leader:side(b.leader)});
const view=row=>({id:row.id,phase:row.phase,index:row.state.index,cleared:row.state.cleared,
 battle:visible(row.state.battle),lastTurn:row.last_turn});
function valid(p){
 if(!record(p)||!uuid(p.accountId)||!natural(p.expectedRevision)||
  typeof p.actionId!=='string'||!/^[A-Za-z0-9_-]{12,96}$/.test(p.actionId)||!record(p.command)||
  keys(p)!=='accountId,actionId,command,expectedRevision')return false;
 const cmd=p.command;
 return cmd.type==='start'?keys(cmd)==='type':
  ['turn','continue','abandon'].includes(cmd.type)&&keys(cmd)==='attemptId,type'&&uuid(cmd.attemptId);
}
export async function writeLeagueAction(pool,params){
 if(!leagueHomologationEnabled()&&(process.env.NODE_ENV!=='test'||!disposableOnlineDatabase()))return {status:'unavailable'};
 if(!valid(params))return {status:'invalid'};
 const {accountId,actionId,expectedRevision,command}=params,c=await pool.connect();
 try{
  await c.query('BEGIN');
  const found=await c.query('SELECT schema_version,revision,state FROM game_saves WHERE account_id=$1 FOR UPDATE',[accountId]);
  if(!found.rowCount)return await rollback(c,{status:'missing-save'});
  const row=found.rows[0],revision=Number(row.revision),save=row.state;
  if(!natural(revision)||row.schema_version!==2||save?.schemaVersion!==2||save.revision!==revision||
   save.journal?.revision!==revision||typeof save.journal.raw!=='string')return await rollback(c,{status:'invalid-save'});
  const duplicate=await c.query('SELECT 1 FROM game_action_receipts WHERE account_id=$1 AND action_id=$2',[accountId,actionId]);
  if(duplicate.rowCount)return await rollback(c,{status:'duplicate'});
  if(revision!==expectedRevision)return await rollback(c,{status:'stale'});
  const nextRevision=revision+1;
  if(!natural(nextRevision))return await rollback(c,{status:'invalid-save'});
  let source;try{source=JSON.parse(save.journal.raw);}catch{return await rollback(c,{status:'invalid-save'});}
  if(!record(source))return await rollback(c,{status:'invalid-save'});
  if(command.type!=='abandon'){
   const busy=await c.query(`SELECT EXISTS(SELECT 1 FROM game_encounter_reservations WHERE account_id=$1 AND status='reserved')
    OR EXISTS(SELECT 1 FROM game_gym_reservations WHERE account_id=$1 AND status='reserved') AS busy`,[accountId]);
   if(busy.rows[0].busy||source.expedition!==null||source.pendingRegionalLoot!=null||source.pendingExpeditionLoot!=null||await arenaActivityBlocks(c,save.journal.raw))
    return await rollback(c,{status:'busy'});
  }
  const core=await loadCombatAdapter();
  let id,attempt,lastTurn=null,nextRaw=save.journal.raw;
  if(command.type==='start'){
   const active=await c.query("SELECT 1 FROM game_league_attempts WHERE account_id=$1 AND phase IN ('battle','between')",[accountId]);
   if(active.rowCount)return await rollback(c,{status:'busy'});
   const prepared=core.prepareOnlineLeagueAttempt(source,randomInt(2**32));
   if(prepared.status!=='ok')return await rollback(c,{status:prepared.status});
   id=randomUUID();attempt=prepared.attempt;
   await c.query('INSERT INTO game_league_attempts(id,account_id,phase,state) VALUES($1,$2,$3,$4::jsonb)',
    [id,accountId,attempt.phase,JSON.stringify(attempt)]);
  }else{
   const existing=await c.query('SELECT * FROM game_league_attempts WHERE account_id=$1 AND id=$2 FOR UPDATE',[accountId,command.attemptId]);
   if(!existing.rowCount)return await rollback(c,{status:'missing'});
   const old=existing.rows[0];id=old.id;attempt=old.state;
   if(!['battle','between'].includes(old.phase)||attempt.phase!==old.phase)
    return await rollback(c,{status:'unavailable'});
   if(command.type==='turn'){
    if(attempt.phase!=='battle')return await rollback(c,{status:'unavailable'});
    const before=visible(attempt.battle);
    const result=core.stepLeagueAttempt(attempt);attempt=result.attempt;
    const snapshots=result.snapshots.map(visible);
    // Persist only compact visual states and the current duel diary.
    const entries=result.log.map((line,i)=>({line,before:i===0?before:snapshots[i-1],after:snapshots[i]}));
    // Older turns need names, not six full fighter snapshots per event.
    const diary=entries.map(({line,before,after})=>{
     const m=/^(player|leader)\s+(.+)$/.exec(line);
     if(!m||!before||!after)return {round:attempt.battle.turn,line};
     const s=m[1],other=s==='player'?'leader':'player';
     const name=(v,k)=>v[k].fighters[v[k].activeIndex].name;
     return {round:attempt.battle.turn,line,side:s,actor:name(before,s),foe:name(before,other),entered:name(after,s)};
    });
    let reward=null;
    if(attempt.phase==='between'||attempt.phase==='champion'){
     const payout=core.applyLeagueVictoryReward(nextRaw,attempt);
     if(!payout)return await rollback(c,{status:'invalid-save'});
     nextRaw=payout.raw;reward=payout.reward;
    }
    lastTurn={log:result.log,frames:result.frames,before,snapshots,diary:[...(old.last_turn?.diary??[]),...diary],reward};
   }else if(command.type==='continue'){
    if(attempt.phase!=='between')return await rollback(c,{status:'unavailable'});
    attempt=core.advanceLeagueAttempt(attempt);
   }else{
    attempt=core.abandonLeagueAttempt(attempt);lastTurn=old.last_turn;
   }
   await c.query('UPDATE game_league_attempts SET phase=$3,state=$4::jsonb,last_turn=$5::jsonb,updated_at=clock_timestamp() WHERE account_id=$1 AND id=$2',
    [accountId,id,attempt.phase,JSON.stringify(attempt),lastTurn===null?null:JSON.stringify(lastTurn)]);
  }
  const next={...save,revision:nextRevision,journal:{...save.journal,revision:nextRevision,raw:nextRaw}};
  await c.query('UPDATE game_saves SET revision=$3,state=$2::jsonb,updated_at=now() WHERE account_id=$1',
   [accountId,JSON.stringify(next),nextRevision]);
  await c.query('INSERT INTO game_action_receipts(account_id,action_id,kind,save_revision) VALUES($1,$2,$3,$4)',
   [accountId,actionId,'league-'+command.type,nextRevision]);
  await c.query('COMMIT');
  return {status:'applied',revision:nextRevision,attempt:view({id,phase:attempt.phase,state:attempt,last_turn:lastTurn})};
 }catch(error){await c.query('ROLLBACK');throw error;}finally{c.release();}
}
export async function readLeagueAttempt(pool,accountId,attemptId){
 if(!leagueHomologationEnabled()&&(process.env.NODE_ENV!=='test'||!disposableOnlineDatabase()))return {status:'unavailable'};
 if(!uuid(accountId)||!uuid(attemptId))return {status:'invalid'};
 const found=await pool.query('SELECT * FROM game_league_attempts WHERE account_id=$1 AND id=$2',[accountId,attemptId]);
 return found.rowCount?{status:'ok',attempt:view(found.rows[0])}:{status:'missing'};
}

/** One PostgreSQL statement, coherent save revision and account-owned history.
 * Only a bounded summary leaves the server, never persisted RNG or combatants. */
export async function readLeagueOverview(pool,accountId){
 if(!leagueHomologationEnabled()&&(process.env.NODE_ENV!=='test'||!disposableOnlineDatabase()))return {status:'unavailable'};
 if(!uuid(accountId))return {status:'invalid'};
 const q=await pool.query(`SELECT s.revision,s.state,
  (SELECT to_jsonb(a) FROM game_league_attempts a WHERE a.account_id=s.account_id AND a.phase IN ('battle','between')) AS active,
  (SELECT to_jsonb(a) FROM game_league_attempts a WHERE a.account_id=s.account_id ORDER BY a.created_at DESC,a.id DESC LIMIT 1) AS latest,
  (SELECT COALESCE(max(jsonb_array_length(a.state->'cleared')),0) FROM game_league_attempts a WHERE a.account_id=s.account_id) AS best,
  (SELECT count(*)::int FROM game_league_attempts a WHERE a.account_id=s.account_id AND a.phase='champion') AS completions,
  (SELECT COALESCE(jsonb_agg(h ORDER BY h.created_at DESC,h.id DESC),'[]'::jsonb) FROM
   (SELECT id,phase,state->'cleared' AS cleared,created_at,updated_at FROM game_league_attempts
    WHERE account_id=s.account_id ORDER BY created_at DESC,id DESC LIMIT 20) h) AS history
  FROM game_saves s WHERE s.account_id=$1`,[accountId]);
 if(!q.rowCount)return {status:'missing-save'};
 const row=q.rows[0],revision=Number(row.revision),save=row.state;
 if(!natural(revision)||save?.schemaVersion!==2||save.revision!==revision||save.journal?.revision!==revision||
  typeof save.journal.raw!=='string')return {status:'invalid-save'};
 let source;try{source=JSON.parse(save.journal.raw);}catch{return {status:'invalid-save'};}
 if(!record(source))return {status:'invalid-save'};
 const core=await loadCombatAdapter();
 const badges=Array.isArray(source.badges)?source.badges:[];
 return {status:'ok',revision,unlocked:badges.length===core.LEAGUE_BADGE_IDS.length&&core.LEAGUE_BADGE_IDS.every(b=>badges.includes(b)),
  badges:badges.filter(b=>core.LEAGUE_BADGE_IDS.includes(b)).length,
  opponents:core.KANTO_LEAGUE.map(e=>({id:e.id,name:e.name,trainerLevel:e.trainer,reward:{...core.LEAGUE_REWARDS[e.id],paid:Array.isArray(source.leaguePaid)&&source.leaguePaid.includes(e.id)},team:e.team.map(([speciesId,level])=>({speciesId,level}))})),
  championTitleUnlocked:Array.isArray(source.rankedTitles)&&source.rankedTitles.includes(core.LEAGUE_CHAMPION_TITLE),
  best:row.best,completions:row.completions,active:row.active?view(row.active):null,latest:row.latest?view(row.latest):null,history:row.history};
}
