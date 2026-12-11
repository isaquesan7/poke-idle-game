/** LIGA03C: authenticated HTTP on isolated PostgreSQL; no production access. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {firstSave} from '../src/initialAdventure.mjs';
import {newSessionToken,tokenDigest,sessionCookie} from '../src/auth.mjs';
import {loadCombatAdapter} from '../src/battlePreview.mjs';
import {disposableOnlineDatabase} from '../src/onlineFeatureGate.mjs';
const origin='http://127.0.0.1:43142',api='http://127.0.0.1:43159';
async function request(path,method='GET',body,cookie,requestOrigin=origin){
 const response=await fetch(api+path,{method,redirect:'manual',headers:{
  ...(body?{'Content-Type':'application/json',Origin:requestOrigin}:{}),...(cookie?{Cookie:cookie}:{})
 },body:body?JSON.stringify(body):undefined});
 return {status:response.status,data:await response.json()};
}
test('League HTTP: CI gate, verified session, strict payload, revision and cross-account isolation',async()=>{
 assert.equal(process.env.NODE_ENV,'test');assert.ok(disposableOnlineDatabase());
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL}),accounts=[];
 let child;
 try{
  await pool.query(await readFile(new URL('../sql/031_league_attempts.sql',import.meta.url),'utf8'));
  const core=await loadCombatAdapter();
  async function fixture(verified,badges){
   const id=(await pool.query("INSERT INTO game_accounts(email,password_hash,email_verified_at) VALUES($1,$2,CASE WHEN $3::boolean THEN now() ELSE NULL END) RETURNING id",['league-http-'+randomUUID()+'@example.test','x'.repeat(48),verified])).rows[0].id;
   accounts.push(id);
   await pool.query('INSERT INTO game_profiles(account_id,trainer_name) VALUES($1,$2)',[id,'Liga HTTP CI']);
   const token=newSessionToken();
   await pool.query("INSERT INTO game_auth_sessions(account_id,token_sha256,expires_at) VALUES($1,$2,now()+interval '2 hour')",[id,tokenDigest(token)]);
   const save=firstSave('Liga HTTP CI',4,Date.now()),raw=JSON.parse(save.journal.raw);
   raw.badges=badges;
   raw.roster=Array.from({length:3},(_,i)=>({...structuredClone(raw.roster[0]),uid:i+1,pokemonId:6,level:100,moveName:'ember'}));
   raw.team=[1,2,3];raw.nextUid=4;raw.seen=[4,5,6];raw.caughtSpecies=[4,5,6];
   save.journal.raw=JSON.stringify(raw);
   await pool.query('INSERT INTO game_saves(account_id,schema_version,revision,state) VALUES($1,2,0,$2::jsonb)',[id,JSON.stringify(save)]);
   return {id,cookie:sessionCookie(token,{secure:false}).split(';')[0]};
  }
  const owner=await fixture(true,core.LEAGUE_BADGE_IDS.slice()),other=await fixture(true,core.LEAGUE_BADGE_IDS.slice(0,7)),unverified=await fixture(false,[]);
  async function launch(flag){
   child=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('../',import.meta.url).pathname,
    env:{...process.env,PORT:'43159',APP_ORIGIN:origin,NODE_ENV:'test',ONLINE_REGISTRATION_ENABLED:'true',ONLINE_LEAGUE_CI_ONLY:flag},stdio:'ignore'});
   for(let n=0;n<120;n++){
    try{if((await request('/health')).status===200)return;}catch{}
    if(child.exitCode!==null)break;
    await new Promise(resolve=>setTimeout(resolve,100));
   }
   assert.fail('League CI API failed to start');
  }
  async function stop(){if(child&&child.exitCode===null&&child.signalCode===null){const exited=once(child,'exit');child.kill('SIGTERM');await exited;}child=null;}
  const get=(cookie)=>request('/api/v1/league/current','GET',undefined,cookie);
  const post=(type,revision,id,cookie=owner.cookie,extra={})=>request('/api/v1/league/'+type,'POST',
   {actionId:randomUUID(),expectedRevision:revision,command:{type,...(id?{attemptId:id}:{})},...extra},cookie);
  await launch('false');
  assert.equal((await get(owner.cookie)).status,503);
  await stop();await launch('true');
  assert.equal((await get()).status,401);
  assert.equal((await get(unverified.cookie)).status,403);
  const locked=await get(other.cookie);assert.equal(locked.status,200);assert.equal(locked.data.unlocked,false);assert.equal(locked.data.badges,7);
  assert.equal((await post('start',0,undefined,other.cookie)).data.status,'locked');
  const before=await get(owner.cookie);assert.equal(before.data.unlocked,true);assert.equal(before.data.badges,8);
  assert.equal(before.data.opponents.length,5);assert.equal(before.data.active,null);
  assert.equal((await post('start',0,undefined,owner.cookie,{accountId:other.id})).status,400);
  assert.equal((await post('start',0,undefined,owner.cookie,{command:{type:'start',seed:1}})).status,400);
  const cross=await request('/api/v1/league/start','POST',{actionId:randomUUID(),expectedRevision:0,command:{type:'start'}},owner.cookie,'https://example.invalid');
  assert.equal(cross.status,400);
  const started=await post('start',0);assert.equal(started.status,200);assert.equal(started.data.revision,1);
  const id=started.data.attempt.id;
  assert.equal((await post('turn',0,id,other.cookie)).status,404);
  assert.equal((await post('continue',1,id)).status,409);
  const body={actionId:randomUUID(),expectedRevision:1,command:{type:'turn',attemptId:id}};
  const race=await Promise.all([request('/api/v1/league/turn','POST',body,owner.cookie),request('/api/v1/league/turn','POST',body,owner.cookie)]);
  assert.deepEqual(race.map(x=>x.status).sort(),[200,409]);
  const step=race.find(x=>x.status===200).data;
  assert.equal(step.revision,2);
  const after=await get(owner.cookie);assert.equal(after.data.revision,2);assert.deepEqual(after.data.active,step.attempt);
  assert.equal(Object.hasOwn(after.data.active,'seed'),false);
  assert.equal(Object.hasOwn(after.data.active.battle.player.fighters[0],'combatant'),false);
  assert.equal((await post('turn',1,id)).data.status,'stale');
  const abandoned=await post('abandon',2,id);assert.equal(abandoned.status,200);
  const end=await get(owner.cookie);assert.equal(end.data.active,null);assert.equal(end.data.history[0].phase,'abandoned');
  assert.deepEqual((await get(other.cookie)).data.history,[]);
  await stop();
 }finally{
  if(child&&child.exitCode===null&&child.signalCode===null){const exited=once(child,'exit');child.kill('SIGTERM');await exited;}
  for(const id of accounts)await pool.query('DELETE FROM game_accounts WHERE id=$1',[id]);
  await pool.query('DROP TABLE IF EXISTS game_league_attempts');await pool.end();
 }
});
