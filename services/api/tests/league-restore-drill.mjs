/** Disposable CI restore proof, never accepts a Railway database URL.
 * Source is the already restored baseline; target is a second empty CI DB. */
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {disposableOnlineDatabase} from '../src/onlineFeatureGate.mjs';
import {RELEASE_MIGRATIONS,RANKED_MIGRATIONS,LEAGUE_MIGRATIONS,assertLeagueSchema} from '../src/releaseActivation.mjs';
import {auditRestoredPg} from '../src/restoreAudit.mjs';
import {firstSave} from '../src/initialAdventure.mjs';
import {loadCombatAdapter} from '../src/battlePreview.mjs';
assert.equal(process.env.NODE_ENV,'test');assert.equal(disposableOnlineDatabase(),true);
const names=[...RELEASE_MIGRATIONS,...RANKED_MIGRATIONS,...LEAGUE_MIGRATIONS];
const target=process.argv[2]==='seed'?'kanto_ci_restore':process.argv[2]==='verify'?'kanto_ci_league_restore':null;
assert.ok(target);
const url=new URL(process.env.DATABASE_URL);url.pathname='/'+target;
const pool=new pg.Pool({connectionString:url.href});
try{
 assert.equal((await pool.query('SELECT current_database() AS name')).rows[0].name,target);
 if(process.argv[2]==='seed'){
  const c=await pool.connect();
  try{
   await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(77491001)');
   for(const name of names){
    const sql=await readFile(new URL('../sql/'+name,import.meta.url),'utf8');
    const checksum=createHash('sha256').update(sql).digest('hex');
    const existing=await c.query('SELECT checksum FROM game_schema_migrations WHERE name=$1',[name]);
    if(existing.rowCount)assert.equal(existing.rows[0].checksum,checksum);
    else{await c.query(sql);await c.query('INSERT INTO game_schema_migrations(name,checksum) VALUES($1,$2)',[name,checksum]);}
   }
   const id=randomUUID(),attemptId=randomUUID();
   await c.query("INSERT INTO game_accounts(id,email,password_hash,email_verified_at) VALUES($1,'league-restore@example.test',$2,now())",[id,'x'.repeat(48)]);
   await c.query("INSERT INTO game_profiles(account_id,trainer_name) VALUES($1,'Liga Restore')",[id]);
   const core=await loadCombatAdapter(),save=firstSave('Liga Restore',4,1740000000000);
   const raw=JSON.parse(save.journal.raw);
   raw.badges=core.LEAGUE_BADGE_IDS.slice();raw.roster=Array.from({length:3},(_,i)=>({...structuredClone(raw.roster[0]),uid:i+1,pokemonId:6,level:100,moveName:'ember'}));
   raw.team=[1,2,3];raw.nextUid=4;raw.seen=[4,5,6];raw.caughtSpecies=[4,5,6];
   const prepared=core.prepareOnlineLeagueAttempt(raw,42);assert.equal(prepared.status,'ok');
   save.journal.raw=JSON.stringify(raw);
   await c.query('INSERT INTO game_saves(account_id,schema_version,revision,state) VALUES($1,2,0,$2::jsonb)',[id,JSON.stringify(save)]);
   await c.query("INSERT INTO game_league_attempts(id,account_id,phase,state) VALUES($1,$2,'battle',$3::jsonb)",[attemptId,id,JSON.stringify(prepared.attempt)]);
   await c.query('COMMIT');
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
 }
 await assertLeagueSchema(pool);
 const report=await auditRestoredPg({connectionString:url.href,expectedDatabase:target,expectedMigrationCount:31,requireLeague:true});
 assert.equal(report.pass,true,JSON.stringify(report.blockers));assert.equal(report.counts.leagueAttempts,1);
 const restored=(await pool.query(`SELECT a.phase,a.state,s.state AS save FROM game_league_attempts a JOIN game_accounts u ON u.id=a.account_id JOIN game_saves s ON s.account_id=a.account_id WHERE u.email='league-restore@example.test'`)).rows[0];
 assert.equal(restored.phase,'battle');assert.equal(restored.state.seed,42);assert.equal(restored.state.index,0);assert.deepEqual(restored.state.battle.player.fighters.map(f=>f.uid),[1,2,3]);
 assert.deepEqual(JSON.parse(restored.save.journal.raw).team,[1,2,3]);
 console.log('LIGA06 '+process.argv[2]+': ledger 31, schema, attempt and save verified');
}finally{await pool.end();}
