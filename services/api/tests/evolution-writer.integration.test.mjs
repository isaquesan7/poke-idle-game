import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {firstSave} from '../src/initialAdventure.mjs';
import {evolvePokemon} from '../src/evolutionWriter.mjs';
import {loadCombatAdapter} from '../src/battlePreview.mjs';
import {buildBattleSnapshot} from '../src/battlePreparation.mjs';
import {reserveEncounter} from '../src/encounterReservation.mjs';
import {applyExpeditionCommand} from '../src/expeditionWriter.mjs';
test('23F11B: canonical UID evolution is atomic and preserves the instance',async()=>{
 const db=new URL(process.env.DATABASE_URL);
 assert.equal(db.protocol,'postgresql:');assert.equal(db.hostname,'127.0.0.1');assert.equal(db.port,'55432');
 assert.equal(db.pathname,'/kanto_ci');assert.equal(db.username,'kanto_ci');assert.equal(db.search,'');
 const pool=new pg.Pool({connectionString:db.href});let id;
 try{
  id=(await pool.query("INSERT INTO game_accounts(email,password_hash,email_verified_at) VALUES($1,$2,now()) RETURNING id",['evolution-'+randomUUID()+'@example.test','x'.repeat(48)])).rows[0].id;
  const save=firstSave('Evolution CI',4,1740000000000);
  await pool.query('INSERT INTO game_saves(account_id,schema_version,revision,state) VALUES($1,2,0,$2::jsonb)',[id,JSON.stringify(save)]);
  const evolve=(pokemonUid,targetSpeciesId,expectedRevision,extra={})=>evolvePokemon(pool,{accountId:id,actionId:randomUUID(),pokemonUid,targetSpeciesId,expectedRevision,...extra});
  const read=async()=>{const r=(await pool.query('SELECT revision,state FROM game_saves WHERE account_id=$1',[id])).rows[0];return {revision:Number(r.revision),save:r.state,raw:JSON.parse(r.state.journal.raw)};};
  const fixture=async(fn)=>{const s=await read();fn(s.raw);s.save.journal.raw=JSON.stringify(s.raw);await pool.query('UPDATE game_saves SET state=$2::jsonb WHERE account_id=$1',[id,JSON.stringify(s.save)]);return s.raw;};
  assert.equal((await evolve(1,5,0)).status,'unavailable');
  assert.equal((await evolve(99,5,0)).status,'missing-pokemon');
  assert.equal((await evolve(1,5,0,{level:99})).status,'invalid');
  assert.equal((await evolve(1,5,1)).status,'stale');
  const before=await fixture(raw=>{
   Object.assign(raw.roster[0],{level:16,xp:5,affinity:37,equippedMoveNames:['scratch','growl'],upgrades:{scratch:1},battleRecord:{wins:3,draws:1,losses:2}});
   raw.roster[0].manual.attack=2;
   raw.coins=222;
  });
  assert.equal((await evolve(1,6,0)).status,'unavailable');
  const actionId=randomUUID();
  const race=await Promise.all([evolve(1,5,0,{actionId}),evolve(1,5,0,{actionId})]);
  assert.deepEqual(race.map(r=>r.status).sort(),['duplicate','evolved']);
  const evolved=await read();assert.equal(evolved.revision,1);
  const history=[{from:4,to:5,level:16,moves:['scratch','growl']}];
  assert.deepEqual(evolved.raw,{...before,roster:[{...before.roster[0],pokemonId:5,evolutionHistory:history}],seen:[4,5],caughtSpecies:[4,5]});
  const core=await loadCombatAdapter();
  const snap=buildBattleSnapshot(evolved.save,{regionId:1,speciesId:16,level:3});
  assert.equal(snap.version,2);assert.deepEqual(snap.activePokemon.evolutionHistory,history);
  assert.deepEqual(core.canonicalFrozenCombatants(snap).player.moves.map(m=>m.name),['scratch','growl']);
  assert.deepEqual(core.canonicalFrozenCombatants(snap).player.ranks,{scratch:1,growl:0});
  assert.deepEqual(core.canonicalOnlineGymEquippedMoves(5,16,['scratch','growl'],history).map(m=>m.name),['scratch','growl']);
  assert.ok(core.onlineMoveProjection(evolved.save.journal.raw).pokemon[0].valid);
  assert.equal(core.canonicalFrozenCombatants({...snap,activePokemon:{...snap.activePokemon,evolutionHistory:[{...history[0],level:1}]}}),null);
  assert.equal(core.frozenValidatedEquippedMoves(5,16,['hyper-beam'],history),null);
  assert.equal(core.frozenValidatedEquippedMoves(5,16,['scratch'],[{...history[0],from:7}]),null);
  assert.equal(core.frozenValidatedEquippedMoves(5,16,['scratch'],[{...history[0],moves:['hyper-beam']}]),null);
  const second=core.applyOnlineEvolution(JSON.stringify({...evolved.raw,roster:[{...evolved.raw.roster[0],level:36}]}),1,6);
  assert.equal(second.status,'ok');assert.equal(JSON.parse(second.raw).roster[0].evolutionHistory.length,2);
  assert.ok(core.frozenValidatedEquippedMoves(6,36,['scratch','growl'],JSON.parse(second.raw).roster[0].evolutionHistory));
  assert.equal((await evolve(1,6,1,{actionId})).status,'duplicate');
  // Only disposable fixture supplies a legitimate stone. Never grant a kit.
  const stoneBefore=await fixture(raw=>{
   raw.roster.push({...raw.roster[0],uid:2,pokemonId:25,level:1,xp:0,manual:{hp:0,attack:0,defense:0,specialAttack:0,specialDefense:0,speed:0},moveName:'thunder-shock',equippedMoveNames:['thunder-shock'],upgrades:{},affinity:0,battleRecord:{wins:0,draws:0,losses:0}});
   delete raw.roster[1].evolutionHistory;
   raw.nextUid=3;raw.seen.push(25);raw.caughtSpecies.push(25);
  });
  assert.equal((await evolve(2,26,1)).status,'unavailable');
  assert.deepEqual((await read()).raw,stoneBefore);
  const stocked=await fixture(raw=>{raw.evolutionStones={'thunder-stone':1};});
  assert.equal((await evolve(2,26,1)).status,'evolved');
  const afterStone=await read();assert.equal(afterStone.revision,2);
  assert.deepEqual(afterStone.raw,{...stocked,roster:[stocked.roster[0],{...stocked.roster[1],pokemonId:26,evolutionHistory:[{from:25,to:26,level:1,moves:['thunder-shock']}]}],seen:[4,5,25,26],caughtSpecies:[4,5,25,26],evolutionStones:{'thunder-stone':0}});
  await fixture(raw=>{raw.roster[0].level=36;});
  assert.equal((await applyExpeditionCommand(pool,{accountId:id,actionId:randomUUID(),kind:'start',regionId:1,expectedRevision:2})).status,'applied');
  assert.equal((await evolve(1,6,3)).status,'busy');
  assert.equal((await applyExpeditionCommand(pool,{accountId:id,actionId:randomUUID(),kind:'stop',expectedRevision:3})).status,'applied');
  assert.equal((await reserveEncounter(pool,{accountId:id,actionId:randomUUID(),regionId:1,expectedRevision:4})).status,'reserved');
  assert.equal((await evolve(1,6,5)).status,'busy');
  const receipts=await pool.query("SELECT count(*)::int AS n FROM game_action_receipts WHERE account_id=$1 AND kind='pokemon-evolution'",[id]);
  assert.equal(receipts.rows[0].n,2);
 }finally{if(id)await pool.query('DELETE FROM game_accounts WHERE id=$1',[id]);await pool.end();}
});


test('Magikarp level 20 evolves with Tackle or Splash-only, preserving UID and honest provenance',async()=>{
 const core=await loadCombatAdapter();
 for(const names of [['tackle','splash'],['splash']]){
  const save=firstSave('Magikarp CI',4,1740000000000);
  const raw=JSON.parse(save.journal.raw);
  Object.assign(raw.roster[0],{pokemonId:129,level:20,xp:5,affinity:37,moveName:names[0],equippedMoveNames:names,upgrades:{}});
  raw.seen=[129];raw.caughtSpecies=[129];
  const before=JSON.stringify(raw);
  const result=core.applyOnlineEvolution(before,1,130);
  assert.equal(result.status,'ok');
  const after=JSON.parse(result.raw),p=after.roster[0];
  assert.equal(p.pokemonId,130);assert.equal(p.uid,1);assert.equal(p.level,20);assert.equal(p.xp,5);assert.equal(p.affinity,37);
  assert.deepEqual(p.evolutionHistory,[{from:129,to:130,level:20,moves:names}]);
  assert.deepEqual(p.equippedMoveNames,names[0]==='splash'?['bite','splash']:names);
  assert.deepEqual(after.team,raw.team);assert.equal(after.coins,raw.coins);assert.ok(after.caughtSpecies.includes(130));
  assert.ok(core.frozenValidatedEquippedMoves(130,20,p.equippedMoveNames,p.evolutionHistory));
  assert.ok(core.canonicalOnlineGymEquippedMoves(130,20,p.equippedMoveNames,p.evolutionHistory));
  assert.equal(core.applyOnlineEvolution(JSON.stringify({...raw,roster:[{...raw.roster[0],level:19}]}),1,130).status,'unavailable');
  assert.equal(core.applyOnlineEvolution(JSON.stringify({...raw,roster:[{...raw.roster[0],moveName:'hyper-beam',equippedMoveNames:['hyper-beam']}]}),1,130).status,'loadout-incompatible');
 }
});


test('Dratini old capture fallback can evolve without inventing Tackle inheritance',async()=>{
 const core=await loadCombatAdapter();
 const db=new URL(process.env.DATABASE_URL);
 assert.equal(db.hostname,'127.0.0.1');assert.equal(db.port,'55432');assert.equal(db.pathname,'/kanto_ci');assert.equal(db.username,'kanto_ci');
 const pool=new pg.Pool({connectionString:db.href});let id;
 try{
  id=(await pool.query("INSERT INTO game_accounts(email,password_hash,email_verified_at) VALUES($1,$2,now()) RETURNING id",['dratini-'+randomUUID()+'@example.test','x'.repeat(48)])).rows[0].id;
  const save=firstSave('Dratini CI',4,1740000000000),raw=JSON.parse(save.journal.raw);
  Object.assign(raw.roster[0],{pokemonId:147,level:30,xp:17,affinity:42,moveName:'tackle',upgrades:{},battleRecord:{wins:11,draws:1,losses:3}});
  raw.roster[0].manual.attack=4;raw.seen=[147];raw.caughtSpecies=[147];raw.coins=12345;
  assert.equal(core.frozenValidatedEquippedMoves(147,30,['tackle']),null);
  assert.ok(core.frozenValidatedEquippedMoves(147,30,['wrap']));
  assert.equal(core.applyOnlineEvolution(JSON.stringify({...raw,roster:[{...raw.roster[0],level:29}]}),1,148).status,'unavailable');
  assert.equal(core.applyOnlineEvolution(JSON.stringify({...raw,roster:[{...raw.roster[0],moveName:'hyper-beam'}]}),1,148).status,'loadout-incompatible');
  assert.equal(core.applyOnlineEvolution(JSON.stringify({...raw,roster:[{...raw.roster[0],upgrades:{tackle:1}}]}),1,148).status,'loadout-incompatible');
  const normal=core.applyOnlineEvolution(JSON.stringify({...raw,roster:[{...raw.roster[0],moveName:'wrap',equippedMoveNames:['wrap','slam']}]}),1,148);
  assert.equal(normal.status,'ok');assert.deepEqual(JSON.parse(normal.raw).roster[0].equippedMoveNames,['wrap','slam']);
  save.journal.raw=JSON.stringify(raw);
  await pool.query('INSERT INTO game_saves(account_id,schema_version,revision,state) VALUES($1,2,0,$2::jsonb)',[id,JSON.stringify(save)]);
  const command={accountId:id,actionId:randomUUID(),pokemonUid:1,targetSpeciesId:148,expectedRevision:0};
  const race=await Promise.all([evolvePokemon(pool,command),evolvePokemon(pool,command)]);
  assert.deepEqual(race.map(x=>x.status).sort(),['duplicate','evolved']);
  const row=(await pool.query('SELECT revision,state FROM game_saves WHERE account_id=$1',[id])).rows[0];
  const after=JSON.parse(row.state.journal.raw),p=after.roster[0];
  assert.equal(Number(row.revision),1);
  assert.deepEqual(p,{...raw.roster[0],pokemonId:148,moveName:'wrap',equippedMoveNames:['wrap'],evolutionHistory:[{from:147,to:148,level:30,moves:['wrap']}]});
  assert.equal(after.coins,raw.coins);assert.deepEqual(after.team,raw.team);
  assert.ok(core.onlineMoveProjection(row.state.journal.raw).pokemon[0].valid);
  assert.ok(core.frozenValidatedEquippedMoves(148,30,['wrap'],p.evolutionHistory));
  assert.ok(core.canonicalOnlineGymEquippedMoves(148,30,['wrap'],p.evolutionHistory));
 }finally{if(id)await pool.query('DELETE FROM game_accounts WHERE id=$1',[id]);await pool.end();}
});
