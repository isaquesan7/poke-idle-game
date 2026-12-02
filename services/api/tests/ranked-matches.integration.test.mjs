import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {readSaveWithAffinity} from '../src/affinitySync.mjs';
import {changeTrainerLoadout} from '../src/trainerLoadoutWriter.mjs';
import {readTrainerLoadout} from '../src/trainerLoadoutHttp.mjs';
import {loadCombatAdapter} from '../src/battlePreview.mjs';
import {buildPersistedBattleSnapshot} from '../src/battlePreparation.mjs';
import {claimRankedReward,readRankedRewards} from '../src/rankedRewards.mjs';
import {firstSave} from '../src/initialAdventure.mjs';
import {challengeRanked,readRankedHistory,readRankedReplay,acknowledgeRankedChallenge,readRankedLadder,readRankedOpponents} from '../src/rankedMatches.mjs';
test('private ranked candidate: offline defense, immutable replay, unique revenge, isolation',async()=>{
 const db=new URL(process.env.DATABASE_URL);
 assert.equal(db.protocol,'postgresql:');assert.equal(db.hostname,'127.0.0.1');assert.equal(db.port,'55432');
 assert.equal(db.pathname,'/kanto_ci');assert.equal(db.username,'kanto_ci');assert.equal(db.search,'');
 const pool=new pg.Pool({connectionString:db.href}),ids=[];
 try{
  // Candidate schema isolated to disposable CI; no production migration gate change.
  await pool.query(await readFile(new URL('../sql/028_ranked_matches.sql',import.meta.url),'utf8'));
  await pool.query(await readFile(new URL('../sql/029_ranked_rating.sql',import.meta.url),'utf8'));
  await pool.query(await readFile(new URL('../sql/030_ranked_rewards.sql',import.meta.url),'utf8'));
  const make=async(name,level)=>{
   const id=(await pool.query("INSERT INTO game_accounts(email,password_hash,email_verified_at) VALUES($1,$2,now()) RETURNING id",[randomUUID()+'@example.test','x'.repeat(48)])).rows[0].id;ids.push(id);
   await pool.query('INSERT INTO game_profiles(account_id,trainer_name) VALUES($1,$2)',[id,name]);
   const save=firstSave(name,4,1740000000000),raw=JSON.parse(save.journal.raw);
   raw.roster=Array.from({length:3},(_,i)=>({...structuredClone(raw.roster[0]),uid:i+1,pokemonId:4,level,moveName:'scratch'}));
   raw.team=[1];raw.competitiveTeam=[3,2,1];raw.nextUid=4;
   save.journal.raw=JSON.stringify(raw);
   await pool.query('INSERT INTO game_saves(account_id,schema_version,revision,state) VALUES($1,2,0,$2::jsonb)',[id,JSON.stringify(save)]);
   return id;
  };
  const a=await make('Strong CI',100),b=await make('Offline CI',80),other=await make('Other CI',1);
  const incomplete=await make('Incomplete CI',1);
  const incompleteRow=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[incomplete])).rows[0].state;
  const incompleteRaw=JSON.parse(incompleteRow.journal.raw);incompleteRaw.competitiveTeam=[1,2];incompleteRow.journal.raw=JSON.stringify(incompleteRaw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[incomplete,JSON.stringify(incompleteRow)]);
  const missing=await readRankedOpponents(pool,incomplete);
  assert.equal(missing.teamEligible,false);assert.equal(missing.diagnostics.reason,'incomplete-team');
  const weak=await readRankedOpponents(pool,other);
  assert.equal(weak.teamEligible,true);assert.deepEqual(weak.opponents,[]);
  assert.equal(weak.diagnostics.examined,3);assert.equal(weak.diagnostics.incomplete,1);assert.equal(weak.diagnostics.outsideStrength,2);
  assert.equal(Object.hasOwn(weak.diagnostics,'state'),false);
  const before=(await pool.query('SELECT account_id,state,revision FROM game_saves WHERE account_id=ANY($1::uuid[]) ORDER BY account_id',[ids])).rows;
  const eligible=await readRankedOpponents(pool,a);
  assert.equal(eligible.teamEligible,true);assert.equal(eligible.remaining,20);
  assert.deepEqual(eligible.opponents.map(p=>p.accountId),[b]);
  assert.equal(eligible.opponents[0].team.length,3);
  assert.equal(Object.hasOwn(eligible.opponents[0],'state'),false);
  const request={accountId:a,opponentId:b,actionId:randomUUID(),revengeOf:null};
  assert.equal((await challengeRanked(pool,{...request,outcome:'win'})).status,'invalid');
  assert.equal((await challengeRanked(pool,{...request,opponentId:a})).status,'invalid');
  const race=await Promise.all([challengeRanked(pool,request),challengeRanked(pool,request)]);
  assert.deepEqual(race.map(x=>x.status).sort(),['applied','replay']);
  assert.equal(race[0].match.id,race[1].match.id);
  const id=race[0].match.id;
  const winner=race[0].match.outcome;
  assert.ok(['win','loss','draw'].includes(winner));
  assert.equal(race[0].match.rating,1000+race[0].match.points);
  assert.equal((await readRankedHistory(pool,a)).matches[0].direction,'initiated');
  const received=await readRankedHistory(pool,b);
  assert.equal(received.unread,1);assert.equal(received.matches[0].direction,'received');
  assert.equal(received.matches[0].outcome,winner==='win'?'loss':winner==='loss'?'win':'draw');assert.equal(received.matches[0].opponentName,'Strong CI');
  assert.equal(received.matches[0].canRevenge,winner==='win');
  const replay=await readRankedReplay(pool,b,id);assert.equal(replay.status,'ok');assert.equal(replay.perspective,'leader');
  assert.equal(replay.replay.log.length,replay.replay.frames.length);
  assert.equal(replay.replay.initial.player.fighters.length,3);
  assert.equal((await readRankedReplay(pool,other,id)).status,'missing');
  assert.equal((await acknowledgeRankedChallenge(pool,a,id)).status,'missing');
  assert.equal((await acknowledgeRankedChallenge(pool,b,id)).status,'ok');
  assert.equal((await readRankedHistory(pool,b)).unread,0);
  assert.equal((await challengeRanked(pool,{accountId:other,opponentId:a,actionId:randomUUID(),revengeOf:id})).status,'revenge-unavailable');
  if(winner==='win'){
   const revenge=()=>challengeRanked(pool,{accountId:b,opponentId:a,actionId:randomUUID(),revengeOf:id});
   const rematch=await Promise.all([revenge(),revenge()]);
   assert.deepEqual(rematch.map(x=>x.status).sort(),['applied','revenge-unavailable']);
   const match=rematch.find(x=>x.status==='applied').match;
   assert.equal(match.revengeOf,id);
   assert.equal((await readRankedHistory(pool,b)).matches.find(m=>m.id===id).canRevenge,false);
   assert.equal((await challengeRanked(pool,{accountId:a,opponentId:b,actionId:randomUUID(),revengeOf:match.id})).status,'revenge-unavailable');
  }
  const ladder=await readRankedLadder(pool,a);
  assert.equal(ladder.standings.length,2);
  assert.equal(ladder.standings.reduce((n,p)=>n+p.rating,0),2000);
  assert.equal((await challengeRanked(pool,{accountId:a,opponentId:other,actionId:randomUUID(),revengeOf:null})).status,'outside-matchmaking');
  let cap;
  for(let n=0;n<3;n++)cap=await challengeRanked(pool,{accountId:a,opponentId:b,actionId:randomUUID(),revengeOf:null});
  assert.equal(cap.status,'daily-limit');
  assert.deepEqual((await readRankedReplay(pool,b,id)).replay,replay.replay);
  assert.deepEqual((await pool.query('SELECT account_id,state,revision FROM game_saves WHERE account_id=ANY($1::uuid[]) ORDER BY account_id',[ids])).rows,before);
  assert.equal((await readRankedHistory(pool,other)).matches.length,0);
  const season='2020-01';
  await pool.query('INSERT INTO game_ranked_standings(season,account_id,rating,wins,losses) VALUES($1,$2,1200,15,5)',[season,a]);
  const view=await readRankedRewards(pool,a);
  assert.ok(view.titles.includes('ranked-duelist'));
  assert.deepEqual(view.seasons,[{season,division:'gold',coins:10000,fragments:200,claimed:false}]);
  assert.equal((await claimRankedReward(pool,{accountId:other,season,expectedRevision:0})).status,'ineligible');
  const claims=await Promise.all([claimRankedReward(pool,{accountId:a,season,expectedRevision:0}),claimRankedReward(pool,{accountId:a,season,expectedRevision:0})]);
  assert.deepEqual(claims.map(c=>c.status).sort(),['applied','duplicate']);
  const paid=(await pool.query('SELECT state,revision FROM game_saves WHERE account_id=$1',[a])).rows[0];
  const raw=JSON.parse(paid.state.journal.raw),old=JSON.parse(before.find(s=>s.account_id===a).state.journal.raw);
  assert.equal(Number(paid.revision),1);
  assert.equal(raw.coins,old.coins+10000);
  assert.equal(raw.inventory.reforgeFragments,(old.inventory.reforgeFragments??0)+200);
  assert.equal((await readRankedRewards(pool,a)).seasons[0].claimed,true);

  // PVP06: synchronize earned titles through the real locked save reader,
  // then equip through the same transactional writer used by the HTTP route.
  const selectTitle=(accountId,expectedRevision,titleId,actionId=randomUUID())=>
   changeTrainerLoadout(pool,{accountId,expectedRevision,actionId,command:{kind:'title',titleId}});
  assert.equal((await selectTitle(a,1,'ranked-duelist')).status,'unavailable');
  const flags=['ONLINE_REGISTRATION_ENABLED','ONLINE_RANKED_CI_ONLY'];
  const previousFlags=flags.map(key=>process.env[key]);
  assert.equal(process.env.NODE_ENV,'test');
  try{
   for(const key of flags)process.env[key]='true';
   const reads=await Promise.all([readSaveWithAffinity(pool,a),readSaveWithAffinity(pool,a)]);
   assert.deepEqual(reads[0].state,reads[1].state);
   assert.equal(Number(reads[0].revision),2);
   const unlocked=JSON.parse(reads[0].state.journal.raw);
   assert.deepEqual(unlocked.rankedTitles,['ranked-duelist']);
   assert.equal(unlocked.trainer.title,'aprendiz');
   assert.equal((await readSaveWithAffinity(pool,a)).state.revision,2);
   assert.equal((await readSaveWithAffinity(pool,other)).state.revision,0);
   assert.equal((await selectTitle(other,0,'ranked-duelist')).status,'unavailable');
   const projection=await readTrainerLoadout(pool,a);
   assert.equal(projection.status,'ok');
   assert.equal(projection.titles.find(t=>t.id==='ranked-duelist').active,false);
   assert.equal(projection.titles.find(t=>t.id==='ranked-duelist').directPokemon,true);
   assert.equal(projection.titles.some(t=>t.id==='ranked-legend'),false);
   assert.equal((await selectTitle(a,1,'ranked-duelist')).status,'stale');
   const actionId=randomUUID();
   const selections=await Promise.all([selectTitle(a,2,'ranked-duelist',actionId),selectTitle(a,2,'ranked-duelist',actionId)]);
   assert.deepEqual(selections.map(s=>s.status).sort(),['applied','duplicate']);
   const selected=await readSaveWithAffinity(pool,a);
   assert.equal(Number(selected.revision),3);
   const equipped=JSON.parse(selected.state.journal.raw);
   assert.equal(equipped.trainer.title,'ranked-duelist');
   assert.deepEqual(equipped.rankedTitles,['ranked-duelist']);
   assert.deepEqual(equipped.team,unlocked.team);
   assert.deepEqual(equipped.competitiveTeam,unlocked.competitiveTeam);
   assert.deepEqual(equipped.roster,unlocked.roster);
   const selectedProjection=await readTrainerLoadout(pool,a);
   assert.deepEqual(selectedProjection.titles.filter(t=>t.active).map(t=>t.id),['ranked-duelist']);
   const core=await loadCombatAdapter();
   const baseTrio=core.prepareRankedTeam(unlocked),titledTrio=core.prepareRankedTeam(equipped);
   assert.ok(baseTrio&&titledTrio);
   assert.equal(titledTrio.length,3);
   for(let i=0;i<3;i++){
    assert.equal(titledTrio[i].uid,baseTrio[i].uid);
    assert.equal(titledTrio[i].combatant.stats.attack,baseTrio[i].combatant.stats.attack+2);
   }
   const encounter={regionId:1,speciesId:16,level:3};
   const oldSnapshot=await buildPersistedBattleSnapshot(reads[0].state,encounter,false);
   const newSnapshot=await buildPersistedBattleSnapshot(selected.state,encounter,false);
   assert.ok(oldSnapshot&&newSnapshot);
   assert.equal(newSnapshot.trainer.title,'ranked-duelist');
   assert.deepEqual(newSnapshot.trainer.rankedTitles,['ranked-duelist']);
   const oldPair=core.canonicalFrozenCombatants(oldSnapshot),newPair=core.canonicalFrozenCombatants(newSnapshot);
   assert.ok(oldPair&&newPair);
   assert.equal(newPair.player.stats.attack,oldPair.player.stats.attack+2);
   assert.deepEqual(newPair.wild,oldPair.wild);
   assert.equal(core.canonicalFrozenCombatants({...newSnapshot,trainer:{...newSnapshot.trainer,rankedTitles:[]}}),null);
   assert.deepEqual(core.canonicalFrozenCombatants(oldSnapshot),oldPair);
   assert.deepEqual((await readRankedReplay(pool,b,id)).replay,replay.replay);
  }finally{
   flags.forEach((key,i)=>{if(previousFlags[i]===undefined)delete process.env[key];else process.env[key]=previousFlags[i];});
  }

 }finally{
  if(ids.length)await pool.query('DELETE FROM game_accounts WHERE id=ANY($1::uuid[])',[ids]);
  await pool.query('DROP TABLE IF EXISTS game_ranked_reward_claims,game_ranked_matches,game_ranked_standings');await pool.end();
 }
});
