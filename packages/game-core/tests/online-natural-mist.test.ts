import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_EXTENDED_SUPPORT} from '../src/catalog/kantoExtendedSupport.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {createGymBattleState,switchGymPokemon} from '../src/gyms/gymBattleState.js';
import {gymBarrierActive,gymSetBarrier,gymDropStat,gymDropAccuracy,gymOverheatDrop} from '../src/gyms/gymEffects.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
const mist=KANTO_EXTENDED_SUPPORT.mist!;
const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
const p:Combatant={speciesId:131,name:'Lapras',types:['water','ice'],level:50,stats,move:mist,rank:0};
const f:Combatant={speciesId:23,name:'Ekans',types:['poison'],level:50,stats:{...stats,speed:10},move:KANTO_EXTENDED_SUPPORT.screech!,rank:0};
const start=()=>createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
it('Mist unlocks at exact FRLG levels and appears in Pokédex',()=>{
 for(const [id,level] of [[131,7],[144,13],[150,22]] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name==='mist')).toBe(false);
  expect(onlineNativeLevelMoves(id,level).find(e=>e.move.name==='mist')?.move).toEqual(mist);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name:'mist',learnedAt:level,description:expect.any(String)}));
 }
 expect(kantoMoveSpCost(mist)).toBeGreaterThan(0);
});
it('Mist spends SP, prevents Screech in a real turn and preserves existing drops',()=>{
 const initial=gymDropStat(start(),'player','defenseDrops');
 const result=resolveGymTurn(initial,{kind:'move',moveName:'mist'},{kind:'move',moveName:'screech'},123);
 if(result.status!=='applied')throw Error('Turn blocked');
 expect(gymBarrierActive(result.state,'player','mist')).toBe(true);
 expect(result.state.player.fighters[0].effects?.defenseDrops).toBe(1);
 expect(result.state.player.fighters[0].sp).toBe(initial.player.fighters[0].sp-kantoMoveSpCost(mist));
});
it('Mist remains team-wide, expires after five turns and never blocks self-inflicted drops',()=>{
 const state=gymSetBarrier(start(),'player','mist');
 expect(gymSetBarrier(state,'player','mist')).toBe(state);
 expect(gymDropAccuracy(state,'player')).toBe(state);
 expect(gymDropStat(state,'player','attackDrops')).toBe(state);
 expect(gymDropStat(state,'player','attackDrops',true).player.fighters[0].effects?.attackDrops).toBe(1);
 expect(gymOverheatDrop(state,'player').player.fighters[0].effects?.specialAttackDrops).toBe(2);
 const switched=switchGymPokemon(state,'player',1);
 if(switched.status!=='applied')throw Error('Switch blocked');
 expect(gymBarrierActive(switched.state,'player','mist')).toBe(true);
 expect(gymDropStat(switched.state,'player','speedDrops')).toBe(switched.state);
 const expired={...switched.state,turn:state.turn+5};
 expect(gymBarrierActive(expired,'player','mist')).toBe(false);
 expect(gymDropStat(expired,'player','speedDrops').player.fighters[1].effects?.speedDrops).toBe(1);
});
