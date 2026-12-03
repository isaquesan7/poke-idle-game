import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {kantoOnlineDamageDrop,kantoOnlineConfusionChance,KANTO_SPECIAL_DAMAGE_MOVES} from '../src/catalog/kantoSpecialDamageMoves.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
it('natural attack effects: exact learning levels and dex descriptions',()=>{
 for(const [id,level,name] of [[23,32,'acid'],[86,21,'aurora-beam'],[29,47,'crunch'],[50,25,'mud-slap'],[115,43,'dizzy-punch'],[66,49,'dynamic-punch'],[87,1,'signal-beam']] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  const move=onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)!.move;
  expect(kantoMoveSpCost(move)).toBeGreaterThan(0);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));
 }
 expect(kantoOnlineDamageDrop('mud-slap')).toEqual({stat:'accuracyDrops',chance:100});expect(kantoOnlineConfusionChance('dynamic-punch')).toBe(100);
});
it('Mud-Slap reduces accuracy only after real HP damage',()=>{
 const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
 const p:Combatant={speciesId:50,name:'Diglett',types:['ground'],level:25,stats,move:KANTO_SPECIAL_DAMAGE_MOVES['mud-slap']!,rank:0};
 const f:Combatant={speciesId:74,name:'Geodude',types:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 const start=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
 const hit=resolveGymTurn(start,{kind:'move',moveName:'mud-slap'},{kind:'basic'},123);
 if(hit.status!=='applied')throw Error('Turn blocked');
 expect(hit.state.leader.fighters[0].effects?.accuracyDrops).toBe(1);
 expect(hit.state.leader.fighters[0].hp).toBeLessThan(1000);
 const immune={...f,speciesId:16,name:'Pidgey',types:['normal','flying']};
 const other=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[immune,immune,immune]);
 const miss=resolveGymTurn(other,{kind:'move',moveName:'mud-slap'},{kind:'basic'},123);
 if(miss.status!=='applied')throw Error('Turn blocked');
 expect(miss.state.leader.fighters[0].effects?.accuracyDrops??0).toBe(0);
 expect(miss.state.leader.fighters[0].hp).toBe(1000);
});
