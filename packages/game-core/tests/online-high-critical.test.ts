import {expect,it} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {kantoDamage,KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {frozenValidatedEquippedMoves} from '../src/combat/serverFrozenBattle.js';
import {canonicalOnlineGymEquippedMoves} from '../src/combat/serverGymPreparation.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
it('six high-critical attacks learn at exact FRLG levels and double only the critical threshold',()=>{
 const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
 const foe:Combatant={speciesId:19,name:'Opponent',types:['normal'],level:50,stats,move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 for(const [name,species,level] of [['karate-chop',56,11],['razor-leaf',1,20],['crabhammer',98,45],['slash',4,37],['cross-chop',66,40],['air-cutter',41,31]] as const){
  expect(onlineNativeLevelMoves(species,level-1).some(e=>e.move.name===name)).toBe(false);
  const move=onlineNativeLevelMoves(species,level).find(e=>e.move.name===name)?.move;
  if(!move)throw Error('missing '+name);
  expect(frozenValidatedEquippedMoves(species,level,[name])).toEqual([move]);
  expect(canonicalOnlineGymEquippedMoves(species,level,[name])).toEqual([move]);
  expect(kantoMoveSpCost(move)).toBeGreaterThan(0);
  const actor:Combatant={speciesId:species,name:'Player',types:[move.type],level,stats,move,rank:0};
  const crit=kantoDamage(actor,foe,.1249,.5),ordinary=kantoDamage(actor,foe,.125,.5);
  expect(crit.critical).toBe(true);expect(ordinary.critical).toBe(false);
  expect(crit.damage).toBeGreaterThan(ordinary.damage);
  expect(kantoDamage({...actor,move:KANTO_BATTLE_MOVES.tackle!},foe,.1,.5).critical).toBe(false);
  expect(kantoDamage({...actor,move:KANTO_BATTLE_MOVES.tackle!},foe,.0624,.5).critical).toBe(true);
 }
});
