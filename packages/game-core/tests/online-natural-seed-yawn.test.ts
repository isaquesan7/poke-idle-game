import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_EXTENDED_SUPPORT} from '../src/catalog/kantoExtendedSupport.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {createGymBattleState,switchGymPokemon,applyGymDamage} from '../src/gyms/gymBattleState.js';
import {gymSetBarrier} from '../src/gyms/gymEffects.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
const start=(name:string,grass=false)=>{
 const p:Combatant={speciesId:143,name:'Tester',types:['normal'],level:50,stats,move:KANTO_EXTENDED_SUPPORT[name]!,rank:0};
 const f:Combatant={speciesId:grass?1:74,name:'Target',types:grass?['grass','poison']:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 return createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
};
it('both supports have exact FRLG levels, SP and Pokédex metadata',()=>{
 for(const [id,level,name] of [[1,7,'leech-seed'],[2,1,'leech-seed'],[3,1,'leech-seed'],[102,13,'leech-seed'],[79,1,'yawn'],[80,1,'yawn'],[143,21,'yawn']] as const){
  if(level>1)expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  expect(onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)?.move).toEqual(KANTO_EXTENDED_SUPPORT[name]);
  expect(kantoMoveSpCost(KANTO_EXTENDED_SUPPORT[name]!)).toBeGreaterThan(0);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));
 }
});
it('Leech Seed drains 1/8 and persists when the seeder switches; target switch removes it',()=>{
 const initial=applyGymDamage(start('leech-seed'),'player',300);
 const result=resolveGymTurn(initial,{kind:'move',moveName:'leech-seed'},{kind:'basic'},123);
 if(result.status!=='applied')throw Error('Turn blocked');
 expect(result.state.leader.fighters[0].hp).toBe(875);
 expect(result.state.player.fighters[0].hp).toBeGreaterThan(700);
 expect(result.state.leader.fighters[0].leechSeeded).toBe(true);
 const switched=switchGymPokemon(result.state,'player',1);
 if(switched.status!=='applied')throw Error('Switch blocked');
 expect(switched.state.leader.fighters[0].leechSeeded).toBe(true);
 const target=switchGymPokemon(switched.state,'leader',1);
 if(target.status!=='applied')throw Error('Switch blocked');
 expect(target.state.leader.fighters[0].leechSeeded).toBeUndefined();
});
it('Grass is immune to Leech Seed',()=>{
 const r=resolveGymTurn(start('leech-seed',true),{kind:'move',moveName:'leech-seed'},{kind:'basic'},123);
 if(r.status!=='applied')throw Error('Turn blocked');
 expect(r.state.leader.fighters[0].hp).toBe(1000);
 expect(r.state.leader.fighters[0].leechSeeded).toBeUndefined();
});
it('Yawn sleeps after the following round; switch and Safeguard prevent it',()=>{
 const initial=start('yawn');
 const first=resolveGymTurn(initial,{kind:'move',moveName:'yawn'},{kind:'basic'},123);
 if(first.status!=='applied')throw Error('Turn blocked');
 expect(first.state.leader.fighters[0].status).toBeNull();
 expect(first.state.leader.fighters[0].yawnAt).toBe(initial.turn+1);
 const second=resolveGymTurn(first.state,{kind:'basic'},{kind:'basic'},123);
 if(second.status!=='applied')throw Error('Turn blocked');
 expect(second.state.leader.fighters[0].status).toBe('sleep');
 expect(second.state.leader.fighters[0].yawnAt).toBeUndefined();
 const switched=switchGymPokemon(first.state,'leader',1);
 if(switched.status!=='applied')throw Error('Switch blocked');
 expect(switched.state.leader.fighters[0].yawnAt).toBeUndefined();
 const protectedResult=resolveGymTurn(gymSetBarrier(initial,'leader','safeguard'),{kind:'move',moveName:'yawn'},{kind:'basic'},123);
 if(protectedResult.status!=='applied')throw Error('Turn blocked');
 expect(protectedResult.state.leader.fighters[0].yawnAt).toBeUndefined();
});
