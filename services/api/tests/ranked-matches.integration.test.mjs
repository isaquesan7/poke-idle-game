import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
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
 }finally{
  if(ids.length)await pool.query('DELETE FROM game_accounts WHERE id=ANY($1::uuid[])',[ids]);
  await pool.query('DROP TABLE IF EXISTS game_ranked_matches,game_ranked_standings');await pool.end();
 }
});
