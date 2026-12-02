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
  season:row.season,points:initiated?row.challenger_delta:row.defender_delta,rating:initiated?row.challenger_rating:row.defender_rating,
  revengeOf:row.revenge_of,unread:!initiated&&!row.defender_read_at,
  canRevenge:!initiated&&row.outcome==='win'&&!row.revenge_of&&!row.revenge_used};
}
const columns='m.id,m.challenger_id,m.defender_id,m.challenger_name,m.defender_name,m.outcome,m.created_at,m.revenge_of,m.defender_read_at,m.season,m.challenger_delta,m.defender_delta,m.challenger_rating,m.defender_rating,EXISTS(SELECT 1 FROM game_ranked_matches r WHERE r.revenge_of=m.id) AS revenge_used';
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
 * No save mutations, PvE locks or item rewards. Offline defense is supported.
 */
export async function challengeRanked(pool,params,{allowUnequalStrength=false}={}){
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
  const clock=(await c.query('SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint AS ms')).rows[0];
  const now=Number(clock.ms),season=core.rankedSeason(now).id;
  const dayStart=Math.floor(now/86400000)*86400000;
  const counts=(await c.query(`SELECT count(*) FILTER (WHERE challenger_id=$1)::int AS daily,
   count(*) FILTER (WHERE (challenger_id=$1 AND defender_id=$2) OR (challenger_id=$2 AND defender_id=$1))::int AS pair
   FROM game_ranked_matches WHERE created_at>=to_timestamp($3::double precision/1000)
    AND (challenger_id=$1 OR defender_id=$1)`,[accountId,opponentId,dayStart])).rows[0];
  if(counts.daily>=core.RANKED_LIMITS.dailyChallenges||counts.pair>=core.RANKED_LIMITS.pairMatchesPerUtcDay)
   return await rollback(c,{status:'daily-limit'});
  await c.query('INSERT INTO game_ranked_standings(season,account_id) SELECT $1,unnest($2::uuid[]) ON CONFLICT DO NOTHING',[season,[accountId,opponentId]]);
  const standings=(await c.query('SELECT account_id,rating FROM game_ranked_standings WHERE season=$1 AND account_id=ANY($2::uuid[]) ORDER BY account_id FOR UPDATE',[season,[accountId,opponentId]])).rows;
  const ar=standings.find(s=>s.account_id===accountId).rating,br=standings.find(s=>s.account_id===opponentId).rating;
  const strength=side=>side.fighters.reduce((sum,f)=>sum+Object.values(f.combatant.stats).reduce((a,b)=>a+b,0),0);
  // The revenge uses the same fairness window, never bypasses the daily cap.
  if(!core.rankedMatchEligible(ar,br,strength(start.player),strength(start.leader),allowUnequalStrength))
   return await rollback(c,{status:'outside-matchmaking'});
  const fight=core.resolvePreparedRankedBattle(start,()=>randomInt(2**32));
  if(fight.status!=='ok')return await rollback(c,{status:fight.status});
  const replay={version:1,initial:visualState(start),final:visualState(fight.final),
    turns:fight.turns,log:fight.log,frames:fight.frames,snapshots:fight.snapshots.map(visualState)};
  const change=core.rankedRatingChange(ar,br,fight.outcome);
  const id=randomUUID();
  const inserted=await c.query(`INSERT INTO game_ranked_matches(id,challenger_id,defender_id,action_id,
   challenger_name,defender_name,challenger_revision,defender_revision,revenge_of,outcome,replay,season,challenger_delta,defender_delta,challenger_rating,defender_rating,created_at)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16,to_timestamp($17::double precision/1000)) RETURNING *`,
   [id,accountId,opponentId,actionId,a.trainer_name,b.trainer_name,a.revision,b.revision,revengeOf,fight.outcome,JSON.stringify(replay),season,change.challengerDelta,change.defenderDelta,change.challengerRating,change.defenderRating,now]);
  for(const [id,rating,outcome] of [[accountId,change.challengerRating,fight.outcome],[opponentId,change.defenderRating,invert(fight.outcome)]]){
   await c.query('UPDATE game_ranked_standings SET rating=$3,wins=wins+$4,losses=losses+$5,draws=draws+$6 WHERE season=$1 AND account_id=$2',[season,id,rating,Number(outcome==='win'),Number(outcome==='loss'),Number(outcome==='draw')]);
  }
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

export async function readRankedLadder(pool,accountId,limit=50){
 if(!uuid(accountId)||!Number.isSafeInteger(limit)||limit<1||limit>100)return {status:'invalid'};
 const core=await loadCombatAdapter();
 const clock=(await pool.query('SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint AS ms')).rows[0];
 const season=core.rankedSeason(Number(clock.ms));
 const rows=await pool.query(`WITH ranked AS (
 SELECT s.account_id,p.trainer_name,s.rating,s.wins,s.losses,s.draws,
 row_number() OVER(ORDER BY s.rating DESC,s.wins DESC,s.account_id) AS place
 FROM game_ranked_standings s JOIN game_accounts a ON a.id=s.account_id
 JOIN game_profiles p ON p.account_id=s.account_id
 WHERE s.season=$1 AND a.disabled_at IS NULL AND a.email_verified_at IS NOT NULL)
 SELECT * FROM ranked WHERE place<=$2 OR account_id=$3 ORDER BY place`,[season.id,limit,accountId]);
 const map=r=>({accountId:r.account_id,name:r.trainer_name,rating:r.rating,wins:r.wins,losses:r.losses,draws:r.draws,place:Number(r.place),division:core.rankedDivision(r.rating).id});
 const own=rows.rows.find(r=>r.account_id===accountId.toLowerCase());
 return {status:'ok',season,standings:rows.rows.filter(r=>Number(r.place)<=limit).map(map),self:own?map(own):{rating:core.RANKED_INITIAL_RATING,wins:0,losses:0,draws:0,place:null,division:core.rankedDivision(core.RANKED_INITIAL_RATING).id}};
}

/** Bounded list of eligible real opponents; private saves never leave server. */
export async function readRankedOpponents(pool,accountId,{allowUnequalStrength=false}={}){
 if(!uuid(accountId))return {status:'invalid'};
 accountId=accountId.toLowerCase();
 const core=await loadCombatAdapter();
 const now=Number((await pool.query('SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint AS ms')).rows[0].ms);
 const season=core.rankedSeason(now).id,dayStart=Math.floor(now/86400000)*86400000;
 const own=(await pool.query(`SELECT s.*,COALESCE(t.rating,1000) AS rating FROM game_saves s
 LEFT JOIN game_ranked_standings t ON t.account_id=s.account_id AND t.season=$2
 WHERE s.account_id=$1`,[accountId,season])).rows[0];
 const ownSave=own?snapshot(own):null;
 const team=ownSave?core.prepareRankedTeam(ownSave):null;
 const daily=Number((await pool.query('SELECT count(*) AS n FROM game_ranked_matches WHERE challenger_id=$1 AND created_at>=to_timestamp($2::double precision/1000)',[accountId,dayStart])).rows[0].n);
 const remaining=Math.max(0,core.RANKED_LIMITS.dailyChallenges-daily);
 if(!team||!remaining)return {status:'ok',teamEligible:!!team,remaining,opponents:[],allowUnequalStrength,diagnostics:{reason:!team?(Array.isArray(ownSave?.competitiveTeam)&&ownSave.competitiveTeam.length===3?'invalid-team':'incomplete-team'):'daily-limit'}};
 const rows=await pool.query(`SELECT s.account_id,s.schema_version,s.revision,s.state,p.trainer_name,COALESCE(t.rating,1000) AS rating
 FROM game_saves s JOIN game_accounts a ON a.id=s.account_id JOIN game_profiles p ON p.account_id=s.account_id
 LEFT JOIN game_ranked_standings t ON t.account_id=s.account_id AND t.season=$2
 WHERE s.account_id<>$1 AND a.disabled_at IS NULL AND a.email_verified_at IS NOT NULL
 AND abs(COALESCE(t.rating,1000)-$3)<=$4
 AND (SELECT count(*) FROM game_ranked_matches m WHERE m.created_at>=to_timestamp($5::double precision/1000)
 AND ((m.challenger_id=$1 AND m.defender_id=s.account_id) OR (m.defender_id=$1 AND m.challenger_id=s.account_id)))<$6
 ORDER BY abs(COALESCE(t.rating,1000)-$3),s.account_id LIMIT 100`,[accountId,season,own.rating,core.RANKED_LIMITS.ratingWindow,dayStart,core.RANKED_LIMITS.pairMatchesPerUtcDay]);
 const strength=trio=>trio.reduce((sum,p)=>sum+Object.values(p.combatant.stats).reduce((a,b)=>a+b,0),0);
 const opponents=[];
 for(const row of rows.rows){
  const other=core.prepareRankedTeam(snapshot(row));
  if(!other||!core.rankedMatchEligible(own.rating,row.rating,strength(team),strength(other),allowUnequalStrength))continue;
  opponents.push({accountId:row.account_id,name:row.trainer_name,rating:row.rating,division:core.rankedDivision(row.rating).id,
   team:other.map(p=>({speciesId:p.combatant.speciesId,name:p.combatant.name,level:p.combatant.level,megaForm:p.combatant.megaForm}))});
  if(opponents.length>=10)break;
 }
 // Explain an empty list without exposing other accounts' private saves, stats or identity.
 if(!opponents.length){
  const examined=await pool.query(`SELECT s.schema_version,s.revision,s.state,COALESCE(t.rating,1000) AS rating,
   (SELECT count(*)::int FROM game_ranked_matches m WHERE m.created_at>=to_timestamp($3::double precision/1000)
    AND ((m.challenger_id=$1 AND m.defender_id=s.account_id) OR (m.defender_id=$1 AND m.challenger_id=s.account_id))) AS pair_count
   FROM game_saves s JOIN game_accounts a ON a.id=s.account_id JOIN game_profiles p ON p.account_id=s.account_id
   LEFT JOIN game_ranked_standings t ON t.account_id=s.account_id AND t.season=$2
   WHERE s.account_id<>$1 AND a.disabled_at IS NULL AND a.email_verified_at IS NOT NULL
   ORDER BY abs(COALESCE(t.rating,1000)-$4),s.account_id LIMIT 100`,[accountId,season,dayStart,own.rating]);
  const diagnostics={reason:'no-eligible-opponents',examined:examined.rowCount,incomplete:0,outsideRating:0,outsideStrength:0,pairLimit:0,other:0};
  for(const row of examined.rows){
   const other=core.prepareRankedTeam(snapshot(row));
   if(!other){diagnostics.incomplete++;continue;}
   if(Math.abs(own.rating-row.rating)>core.RANKED_LIMITS.ratingWindow){diagnostics.outsideRating++;continue;}
   if(!core.rankedMatchEligible(own.rating,row.rating,strength(team),strength(other),allowUnequalStrength)){diagnostics.outsideStrength++;continue;}
   if(row.pair_count>=core.RANKED_LIMITS.pairMatchesPerUtcDay){diagnostics.pairLimit++;continue;}
   diagnostics.other++;
  }
  return {status:'ok',teamEligible:true,remaining,opponents,allowUnequalStrength,diagnostics};
 }
 return {status:'ok',teamEligible:true,remaining,opponents,allowUnequalStrength};
}
