import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {firstSave} from '../src/initialAdventure.mjs';
import {setCollectionTeam} from '../src/collectionTeam.mjs';
import {reserveEncounter} from '../src/encounterReservation.mjs';
import {reserveNextGym} from '../src/gymReservation.mjs';
import {applyExpeditionCommand} from '../src/expeditionWriter.mjs';
import {trainPokemon} from '../src/pokemonTrainingWriter.mjs';
import {applyTrainerInvestment} from '../src/trainerInvestment.mjs';
import {writeArenaAction} from '../src/arenaWriter.mjs';
import {purchaseShopBall} from '../src/shopWriter.mjs';
import {readArena} from '../src/arenaHttp.mjs';
import {writeLeagueAction,readLeagueAttempt,readLeagueOverview} from '../src/leagueWriter.mjs';
import {loadCombatAdapter} from '../src/battlePreview.mjs';
import {exportAccountData} from '../src/accountPrivacy.mjs';
import {inspectAccountErasureGraph} from '../src/accountErasureAudit.mjs';
test('LIGA03A: private attempts, save lock, durable receipt, reload and isolation',async()=>{
 const db=new URL(process.env.DATABASE_URL);
 assert.equal(db.hostname,'127.0.0.1');assert.equal(db.port,'55432');assert.equal(db.pathname,'/kanto_ci');assert.equal(db.username,'kanto_ci');
 assert.equal(process.env.NODE_ENV,'test');
 const pool=new pg.Pool({connectionString:db.href}),accounts=[];
 try{
  await pool.query(await readFile(new URL('../sql/031_league_attempts.sql',import.meta.url),'utf8'));
  const core=await loadCombatAdapter();
  const save=firstSave('Liga CI',4,1740000000000),raw=JSON.parse(save.journal.raw);
  raw.roster=Array.from({length:3},(_,i)=>({...structuredClone(raw.roster[0]),uid:i+1,pokemonId:6,level:100,moveName:'ember'}));
  raw.team=[1,2,3];raw.nextUid=4;raw.seen=[4,5,6];raw.caughtSpecies=[4,5,6];
  const create=async()=>{
   const id=(await pool.query("INSERT INTO game_accounts(email,password_hash,email_verified_at) VALUES($1,$2,now()) RETURNING id",['league-'+randomUUID()+'@example.test','x'.repeat(48)])).rows[0].id;
   accounts.push(id);await pool.query('INSERT INTO game_profiles(account_id,trainer_name) VALUES($1,$2)',[id,'Liga CI']);save.journal.raw=JSON.stringify(raw);
   await pool.query('INSERT INTO game_saves(account_id,schema_version,revision,state) VALUES($1,2,0,$2::jsonb)',[id,JSON.stringify(save)]);return id;
  };
  const accountId=await create(),other=await create();
  const command=(type,rev,attemptId)=>({accountId,expectedRevision:rev,actionId:randomUUID(),command:{type,...(attemptId?{attemptId}:{})}});
  assert.equal((await writeLeagueAction(pool,command('start',0))).status,'locked');
  raw.badges=core.LEAGUE_BADGE_IDS.slice();save.journal.raw=JSON.stringify(raw);
  await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[accountId,JSON.stringify(save)]);
  const forged=command('start',0);forged.command.seed=1;
  assert.equal((await writeLeagueAction(pool,forged)).status,'invalid');
  const start=command('start',0);
  const race=await Promise.all([writeLeagueAction(pool,start),writeLeagueAction(pool,start)]);
  assert.deepEqual(race.map(x=>x.status).sort(),['applied','duplicate']);
  const applied=race.find(x=>x.status==='applied'),id=applied.attempt.id;
  assert.equal(applied.revision,1);assert.equal(applied.attempt.phase,'battle');
  assert.deepEqual(applied.attempt.battle.player.fighters.map(f=>f.uid),[1,2,3]);
  assert.equal(Object.hasOwn(applied.attempt,'seed'),false);
  assert.equal((await readLeagueAttempt(pool,other,id)).status,'missing');
  assert.equal((await writeLeagueAction(pool,command('start',1))).status,'busy');
  assert.equal((await writeLeagueAction(pool,command('continue',1,id))).status,'unavailable');
  const checkBusy=async(rev)=>{
   const base=()=>({accountId,actionId:randomUUID(),expectedRevision:rev});
   const calls=[
    ()=>setCollectionTeam(pool,{...base(),teamUids:[3,2,1]}),
    ()=>reserveEncounter(pool,{...base(),regionId:1}),
    ()=>reserveNextGym(pool,base()),
    ()=>applyExpeditionCommand(pool,{...base(),kind:'start',regionId:1}),
    ()=>trainPokemon(pool,{...base(),pokemonUid:2,increments:{attack:1}}),
    ()=>applyTrainerInvestment(pool,{...base(),stat:'attack'}),
    ()=>writeArenaAction(pool,{...base(),command:{type:'start'}}),
    ()=>purchaseShopBall(pool,{...base(),ballId:'poke-ball',quantity:1})
   ];
   for(const call of calls)assert.equal((await call()).status,'busy');
   assert.equal((await readArena(pool,accountId)).busy,true);
  };
  await checkBusy(1);
  const firstOverview=await readLeagueOverview(pool,accountId);
  assert.equal(firstOverview.status,'ok');assert.equal(firstOverview.unlocked,true);
  assert.equal(firstOverview.active.id,id);assert.equal(firstOverview.best,0);
  assert.equal(firstOverview.history.length,1);
  assert.deepEqual((await readLeagueOverview(pool,other)).history,[]);
  const turn=command('turn',1,id);
  const turnRace=await Promise.all([writeLeagueAction(pool,turn),writeLeagueAction(pool,turn)]);
  assert.deepEqual(turnRace.map(x=>x.status).sort(),['applied','duplicate']);
  const step=turnRace.find(x=>x.status==='applied');
  const reloaded=await readLeagueAttempt(pool,accountId,id);
  assert.deepEqual(reloaded.attempt,step.attempt);
  assert.equal(step.attempt.lastTurn.log.length,step.attempt.lastTurn.frames.length);
  assert.equal((await writeLeagueAction(pool,command('turn',1,id))).status,'stale');
  const end=await writeLeagueAction(pool,command('abandon',2,id));
  assert.equal(end.status,'applied');assert.equal(end.attempt.phase,'abandoned');
  const final=(await pool.query('SELECT revision,state FROM game_saves WHERE account_id=$1',[accountId])).rows[0];
  assert.equal(Number(final.revision),3);assert.equal(final.state.journal.raw,save.journal.raw);
  assert.equal(Number((await pool.query("SELECT count(*) AS n FROM game_action_receipts WHERE account_id=$1 AND kind LIKE 'league-%'",[accountId])).rows[0].n),3);
  const overview=await readLeagueOverview(pool,accountId);
  assert.equal(overview.active,null);assert.equal(overview.history[0].phase,'abandoned');
  const next=await writeLeagueAction(pool,command('start',3));
  assert.equal(next.status,'applied');
  // Disposable near-terminal fixture: use a real winning motor turn, then
  // test the persisted between/continue boundary. Not a full-playthrough claim.
  const secondId=next.attempt.id;
  const stored=(await pool.query('SELECT state FROM game_league_attempts WHERE id=$1',[secondId])).rows[0].state;
  const b=stored.battle;
  b.player.fighters[0].hp=0;
  b.player.activeIndex=1;
  b.leader.fighters[0].hp=0;b.leader.fighters[1].hp=0;b.leader.activeIndex=2;
  b.leader.fighters[2].hp=1;
  // Find a deterministic legal winning turn using the actual engine, not a
  // forged outcome. The fixture is directly installed only in isolated PG.
  let won=null;
  for(let seed=1;seed<=64;seed++){
   stored.seed=seed;
   const candidate=core.stepLeagueAttempt(stored);
   if(candidate.attempt.phase==='between'){won=structuredClone(stored);break;}
  }
  assert.ok(won,'near-terminal fixture must have a legal winning turn');
  await pool.query('UPDATE game_league_attempts SET state=$2::jsonb WHERE id=$1',[secondId,JSON.stringify(won)]);
  const victory=await writeLeagueAction(pool,command('turn',4,secondId));
  assert.equal(victory.status,'applied');assert.equal(victory.attempt.phase,'between');
  assert.deepEqual(victory.attempt.cleared,['lorelei']);
  assert.deepEqual(victory.attempt.lastTurn.reward,{opponentId:'lorelei',first:true,coins:30000,trainerXp:2000,titleUnlocked:false});
  const rewarded=JSON.parse((await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[accountId])).rows[0].state.journal.raw);
  assert.equal(rewarded.coins,raw.coins+30000);assert.deepEqual(rewarded.leaguePaid,['lorelei']);
  await checkBusy(5);
  assert.equal((await readLeagueOverview(pool,accountId)).best,1);
  const advance=command('continue',5,secondId);
  const advancedRace=await Promise.all([writeLeagueAction(pool,advance),writeLeagueAction(pool,advance)]);
  assert.deepEqual(advancedRace.map(x=>x.status).sort(),['applied','duplicate']);
  const advanced=advancedRace.find(x=>x.status==='applied');
  assert.equal(advanced.attempt.index,1);assert.equal(advanced.attempt.phase,'battle');
  for(const [i,f] of advanced.attempt.battle.player.fighters.entries()){
   const before=victory.attempt.battle.player.fighters[i];
   assert.equal(f.uid,before.uid);
   assert.equal(f.hp,before.hp===0?0:f.maxHp);
   assert.equal(f.sp,before.hp===0?before.sp:f.maxSp);
  }
  assert.equal((await writeLeagueAction(pool,command('continue',6,secondId))).status,'unavailable');
  assert.equal((await readLeagueOverview(pool,accountId)).history.length,2);
  assert.equal((await writeLeagueAction(pool,command('abandon',6,secondId))).status,'applied');
  const released=await setCollectionTeam(pool,{accountId,actionId:randomUUID(),expectedRevision:7,teamUids:[3,2,1]});
  assert.equal(released.status,'set');
  // Re-enter Lorelei on a new attempt; the already-paid member is never paid again.
  const replayStart=await writeLeagueAction(pool,command('start',8));
  assert.equal(replayStart.status,'applied');
  const repeatId=replayStart.attempt.id;
  const replayState=(await pool.query('SELECT state FROM game_league_attempts WHERE id=$1',[repeatId])).rows[0].state;
  replayState.battle.leader.fighters[0].hp=0;replayState.battle.leader.fighters[1].hp=0;replayState.battle.leader.activeIndex=2;replayState.battle.leader.fighters[2].hp=1;
  let repeatWinning=null;for(let seed=1;seed<=128;seed++){replayState.seed=seed;if(core.stepLeagueAttempt(replayState).attempt.phase==='between'){repeatWinning=structuredClone(replayState);break;}}
  assert.ok(repeatWinning);
  await pool.query('UPDATE game_league_attempts SET state=$2::jsonb WHERE id=$1',[repeatId,JSON.stringify(repeatWinning)]);
  const repeat=await writeLeagueAction(pool,command('turn',9,repeatId));
  assert.equal(repeat.status,'applied');assert.equal(repeat.attempt.phase,'between');
  assert.deepEqual(repeat.attempt.lastTurn.reward,{opponentId:'lorelei',first:false,coins:0,trainerXp:0,titleUnlocked:false});
  assert.equal(JSON.parse((await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[accountId])).rows[0].state.journal.raw).coins,rewarded.coins);
  // Exercise every remaining real terminal turn and transaction, without
  // claiming this near-terminal fixture represents a naturally won playthrough.
  let rev=10;
  for(let index=1;index<5;index++){
   const opened=await writeLeagueAction(pool,command('continue',rev++,repeatId));
   assert.equal(opened.status,'applied');assert.equal(opened.attempt.index,index);
   const fixture=(await pool.query('SELECT state FROM game_league_attempts WHERE id=$1',[repeatId])).rows[0].state;
   const enemy=fixture.battle.leader;
   enemy.fighters[0].hp=0;enemy.fighters[1].hp=0;enemy.activeIndex=2;
   enemy.fighters[2].hp=1;enemy.fighters[2].sp=0;
   let legal=null;
   for(let seed=1;seed<=128;seed++){
    fixture.seed=seed;
    const candidate=core.stepLeagueAttempt(fixture);
    if(candidate.attempt.phase===(index===4?'champion':'between')){legal=structuredClone(fixture);break;}
   }
   assert.ok(legal,'fixture needs a legal winning turn at index '+index);
   await pool.query('UPDATE game_league_attempts SET state=$2::jsonb WHERE id=$1',[repeatId,JSON.stringify(legal)]);
   const cmd=command('turn',rev++,repeatId);
   const responses=await Promise.all([writeLeagueAction(pool,cmd),writeLeagueAction(pool,cmd)]);
   assert.deepEqual(responses.map(x=>x.status).sort(),['applied','duplicate']);
   const result=responses.find(x=>x.status==='applied');
   assert.equal(result.attempt.lastTurn.reward.first,true);
   assert.equal(result.attempt.lastTurn.reward.titleUnlocked,index===4);
  }
  const completed=await readLeagueOverview(pool,accountId);
  assert.equal(completed.completions,1);assert.equal(completed.active,null);
  assert.equal(completed.best,5);assert.equal(completed.championTitleUnlocked,true);
  assert.ok(completed.opponents.every(o=>o.reward.paid));
  const wonSave=(await pool.query('SELECT state FROM game_saves WHERE account_id=$1',[accountId])).rows[0].state;
  const wonRaw=JSON.parse(wonSave.journal.raw);
  assert.equal(wonRaw.coins,raw.coins+250000);
  assert.deepEqual(wonRaw.leaguePaid,['lorelei','bruno','agatha','lance','blue']);
  assert.ok(wonRaw.rankedTitles.includes('league-kanto-champion'));
  const title=core.onlineInventoryProjection(wonSave.journal.raw).titles.find(t=>t.id==='league-kanto-champion');
  assert.deepEqual(title.stats,{hp:5,attack:5,defense:5,specialAttack:5,specialDefense:5,speed:5});
  assert.equal(title.directPokemon,true);
  assert.equal(core.applyOnlineTrainerLoadout(wonSave.journal.raw,{kind:'title',titleId:'league-kanto-champion'}).status,'ok');
  const exported=await exportAccountData(pool,{accountId});
  assert.equal(exported.league.length,3);
  assert.ok(exported.league.every(x=>Object.keys(x).sort().join(',')==='cleared,createdAt,id,phase,updatedAt'));
  assert.deepEqual(exported.league.find(x=>x.id===secondId).cleared,['lorelei']);
  assert.deepEqual((await exportAccountData(pool,{accountId:other})).league,[]);
  const graph=await inspectAccountErasureGraph(pool);
  assert.ok(graph.coveredTables.includes('game_league_attempts'));
  assert.ok(!graph.blockers.some(x=>x.includes('game_league_attempts')));
  // Only delete the disposable fixture, verify actual FK cascade.
  await pool.query('DELETE FROM game_accounts WHERE id=$1',[accountId]);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM game_league_attempts WHERE account_id=$1',[accountId])).rows[0].n,0);
 }finally{for(const id of accounts)await pool.query('DELETE FROM game_accounts WHERE id=$1',[id]);await pool.query('DROP TABLE IF EXISTS game_league_attempts');await pool.end();}
});
