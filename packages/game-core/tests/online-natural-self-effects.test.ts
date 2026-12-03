import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_SPECIAL_DAMAGE_MOVES,kantoOnlineSelfBoost} from '../src/catalog/kantoSpecialDamageMoves.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
it('self stage attack effects use exact natural lessons and dex descriptions',()=>{
 for(const [id,level,name] of [[4,13,'metal-claw'],[35,45,'meteor-mash'],[138,49,'ancient-power'],[12,47,'silver-wind'],[31,43,'superpower']] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  const move=onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)!.move;
  expect(kantoMoveSpCost(move)).toBeGreaterThan(0);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));
 }
 expect(kantoOnlineSelfBoost('meteor-mash')).toEqual({chance:20,boost:{attackBoosts:1}});
 expect(kantoOnlineSelfBoost('ancient-power')).toEqual({chance:10,boost:{attackBoosts:1,defenseBoosts:1,specialAttackBoosts:1,specialDefenseBoosts:1,speedBoosts:1}});
});
it('Superpower lowers own attack and defense after real damage but not immunity',()=>{
 const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
 const p:Combatant={speciesId:31,name:'Nidoqueen',types:['poison','ground'],level:43,stats,move:KANTO_SPECIAL_DAMAGE_MOVES.superpower!,rank:0};
 const f:Combatant={speciesId:74,name:'Geodude',types:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 const start=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
 const hit=resolveGymTurn(start,{kind:'move',moveName:'superpower'},{kind:'basic'},123);
 if(hit.status!=='applied')throw Error('Turn blocked');
 expect(hit.state.player.fighters[0].effects?.attackDrops).toBe(1);
 expect(hit.state.player.fighters[0].effects?.defenseDrops).toBe(1);
 expect(hit.state.player.fighters[0].sp).toBe(start.player.fighters[0].sp-kantoMoveSpCost(p.move));
 const immune={...f,speciesId:92,name:'Gastly',types:['ghost','poison']};
 const other=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[immune,immune,immune]);
 const miss=resolveGymTurn(other,{kind:'move',moveName:'superpower'},{kind:'basic'},123);
 if(miss.status!=='applied')throw Error('Turn blocked');
 expect(miss.state.player.fighters[0].effects?.attackDrops??0).toBe(0);
 expect(miss.state.player.fighters[0].effects?.defenseDrops??0).toBe(0);
});
it('Ancient Power grants all five combat stages together on a successful roll',()=>{
 const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
 const p:Combatant={speciesId:138,name:'Omanyte',types:['rock','water'],level:49,stats,move:KANTO_SPECIAL_DAMAGE_MOVES['ancient-power']!,rank:0};
 const f:Combatant={speciesId:74,name:'Geodude',types:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 const start=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
 const result=Array.from({length:128},(_,i)=>resolveGymTurn(start,{kind:'move',moveName:'ancient-power'},{kind:'basic'},Math.imul(i+1,0x9e3779b9)>>>0)).find(x=>x.status==='applied'&&x.state.player.fighters[0].effects?.attackBoosts===1);
 if(result?.status!=='applied')throw Error('Missing boost');
 expect(result.state.player.fighters[0].effects).toMatchObject({attackBoosts:1,defenseBoosts:1,specialAttackBoosts:1,specialDefenseBoosts:1,speedBoosts:1});
});
