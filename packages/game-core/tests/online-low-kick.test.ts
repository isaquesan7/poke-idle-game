import {it,expect} from 'vitest';
import {kantoWeightHg,lowKickPower} from '../src/catalog/kantoWeights.js';
import {KANTO_SPECIAL_DAMAGE_MOVES} from '../src/catalog/kantoSpecialDamageMoves.js';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {kantoDamage,KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
import {frozenValidatedEquippedMoves} from '../src/combat/serverFrozenBattle.js';
it('Low Kick: pinned weights, exact thresholds, natural lessons and common damage',()=>{
 for(let id=1;id<=151;id++)expect(kantoWeightHg(id)).toBeGreaterThan(0);
 expect([1,99,100,249,250,499,500,999,1000,1999,2000].map(lowKickPower)).toEqual([20,20,40,40,60,60,80,80,100,100,120]);
 expect(kantoWeightHg(143)).toBe(4600);expect(kantoWeightHg(25)).toBe(60);
 expect(kantoWeightHg(6,'charizard-mega-x')).toBe(1105);
 expect(()=>kantoWeightHg(25,'charizard-mega-x')).toThrow();
 const move=KANTO_SPECIAL_DAMAGE_MOVES['low-kick']!;
 for(const [id,level] of [[56,6],[57,1],[66,1],[67,1],[68,1]] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===move.name)).toBe(false);
  expect(frozenValidatedEquippedMoves(id,level,[move.name])).toEqual([move]);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name:move.name,learnedAt:level,description:expect.stringContaining('peso')}));
 }
 const stats={hp:200,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
 const p:Combatant={speciesId:66,name:'Machop',types:['fighting'],level:30,stats,move,rank:0};
 const f:Combatant={speciesId:25,name:'Pikachu',types:['normal'],level:30,stats,move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 const heavy={...f,speciesId:143,name:'Snorlax'};
 expect(kantoDamage(p,heavy,.5,.5).damage).toBeGreaterThan(kantoDamage(p,f,.5,.5).damage);
 expect(kantoDamage(p,{...heavy,types:['ghost']},.5,.5).damage).toBe(0);
 expect(kantoDamage({...p,rank:5},heavy,.5,.5).damage).toBeGreaterThan(kantoDamage(p,heavy,.5,.5).damage);
 expect(()=>kantoDamage({...p,move:{...move,power:120}},heavy,.5,.5)).toThrow();
 expect(kantoMoveSpCost(move)).toBe(22);
});
