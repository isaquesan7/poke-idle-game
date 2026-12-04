import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_EXTENDED_SUPPORT} from '../src/catalog/kantoExtendedSupport.js';
import {KANTO_SPECIAL_DAMAGE_MOVES,kantoOhkoAccuracy} from '../src/catalog/kantoSpecialDamageMoves.js';
import {KANTO_BATTLE_MOVES,kantoDamage} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {createGymBattleState,switchGymPokemon} from '../src/gyms/gymBattleState.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
import {gymSetBarrier} from '../src/gyms/gymEffects.js';
const names=[[98,34,'guillotine'],[32,47,'horn-drill'],[50,49,'fissure'],[87,34,'sheer-cold'],[52,43,'fake-out'],[77,19,'stomp'],[1,25,'sweet-scent'],[15,15,'focus-energy'],[62,51,'mind-reader'],[81,32,'lock-on'],[74,6,'mud-sport'],[54,1,'water-sport']] as const;
const move=(name:string)=>KANTO_EXTENDED_SUPPORT[name]??KANTO_SPECIAL_DAMAGE_MOVES[name]??KANTO_BATTLE_MOVES[name]!;
const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
const start=(name:string,enemy='tackle',level=30,types:readonly string[]=['normal'])=>{
 const p:Combatant={speciesId:115,name:'Tester',types:['normal'],level:50,stats,move:move(name),rank:0};
 const f:Combatant={speciesId:74,name:'Target',types,level,stats:{...stats,speed:10},move:move(enemy),rank:0};
 return createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
};
it('all twelve natural moves use exact snapshot learning levels, SP and Pokédex descriptions',()=>{
 for(const [id,level,name] of names){
  if(level>1)expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  expect(onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)?.move).toEqual(move(name));
  expect(kantoMoveSpCost(move(name))).toBeGreaterThan(0);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));
 }
});
it('OHKO respects level and type immunity and uses fixed HP',()=>{
 expect(kantoOhkoAccuracy(50,51)).toBe(0);
 expect(kantoOhkoAccuracy(50,30)).toBe(50);
 const s=start('horn-drill');
 const r=resolveGymTurn(s,{kind:'move',moveName:'horn-drill'},{kind:'basic'},123);
 if(r.status!=='applied')throw Error('Turn blocked');
 expect(r.state.leader.fighters[0].hp).toBe(0);
 const higher=resolveGymTurn(start('horn-drill','tackle',51),{kind:'move',moveName:'horn-drill'},{kind:'basic'},123);
 if(higher.status!=='applied')throw Error('Turn blocked');
 expect(higher.state.leader.fighters[0].hp).toBe(1000);
 const ghost=resolveGymTurn(start('horn-drill','tackle',30,['ghost']),{kind:'move',moveName:'horn-drill'},{kind:'basic'},123);
 if(ghost.status!=='applied')throw Error('Turn blocked');
 expect(ghost.state.leader.fighters[0].hp).toBe(1000);
});
it('Fake Out flinches on entry, fails later, and resets after a switch',()=>{
 const s=start('fake-out');
 const r=resolveGymTurn(s,{kind:'move',moveName:'fake-out'},{kind:'basic'},123);
 if(r.status!=='applied')throw Error('Turn blocked');
 expect(r.state.player.fighters[0].hp).toBe(1000);
 expect(r.state.leader.fighters[0].hp).toBeLessThan(1000);
 const late=resolveGymTurn({...s,turn:1},{kind:'move',moveName:'fake-out'},{kind:'basic'},123);
 if(late.status!=='applied')throw Error('Turn blocked');
 expect(late.state.leader.fighters[0].hp).toBe(1000);
 const swapped=switchGymPokemon({...s,turn:1},'player',1);
 if(swapped.status!=='applied')throw Error('Switch blocked');
 expect(swapped.state.player.fighters[1].enteredTurn).toBe(2);
});
it('Sweet Scent reduces evasion but Mist prevents it',()=>{
 const s=start('sweet-scent');
 for(const protectedTarget of [false,true]){
  const r=resolveGymTurn(protectedTarget?gymSetBarrier(s,'leader','mist'):s,{kind:'move',moveName:'sweet-scent'},{kind:'basic'},123);
  if(r.status!=='applied')throw Error('Turn blocked');
  expect(r.state.leader.fighters[0].effects?.evasionDrops??0).toBe(protectedTarget?0:1);
 }
});
it('Focus Energy raises critical chance and clears on switch',()=>{
 const s=start('focus-energy');
 const r=resolveGymTurn(s,{kind:'move',moveName:'focus-energy'},{kind:'basic'},123);
 if(r.status!=='applied')throw Error('Turn blocked');
 expect(r.state.player.fighters[0].focusedCritical).toBe(true);
 const p={...s.player.fighters[0].combatant,move:move('tackle')},f=s.leader.fighters[0].combatant;
 expect(kantoDamage(p,f,.2,.5).critical).toBe(false);
 expect(kantoDamage(p,f,.2,.5,1,1000,1000,false,true).critical).toBe(true);
 const swapped=switchGymPokemon(r.state,'player',1);
 if(swapped.status!=='applied')throw Error('Switch blocked');
 expect(swapped.state.player.fighters[0].focusedCritical).toBeUndefined();
});
it('Lock On / Mind Reader target is canceled by switching either side',()=>{
 for(const name of ['lock-on','mind-reader']){
  const r=resolveGymTurn(start(name),{kind:'move',moveName:name},{kind:'basic'},123);
  if(r.status!=='applied')throw Error('Turn blocked');
  expect(r.state.player.fighters[0].aimTarget).toBe(0);
  const swapped=switchGymPokemon(r.state,'leader',1);
  if(swapped.status!=='applied')throw Error('Switch blocked');
  expect(swapped.state.player.fighters[0].aimTarget).toBeUndefined();
 }
});
it('sports reduce elemental damage and clear when the source switches',()=>{
 for(const [name,enemy,key] of [['mud-sport','thunder-shock','mudSport'],['water-sport','ember','waterSport']] as const){
  const s=start(name,enemy);
  const baseline=resolveGymTurn(s,{kind:'basic'},{kind:'move',moveName:enemy},123);
  const r=resolveGymTurn(s,{kind:'move',moveName:name},{kind:'move',moveName:enemy},123);
  if(r.status!=='applied'||baseline.status!=='applied')throw Error('Turn blocked');
  expect(r.state.player.fighters[0][key]).toBe(true);
  expect(r.state.player.fighters[0].hp).toBeGreaterThan(baseline.state.player.fighters[0].hp);
  const swapped=switchGymPokemon(r.state,'player',1);
  if(swapped.status!=='applied')throw Error('Switch blocked');
  expect(swapped.state.player.fighters[0][key]).toBeUndefined();
 }
});
