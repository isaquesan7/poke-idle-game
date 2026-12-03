import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_EXTENDED_SUPPORT} from '../src/catalog/kantoExtendedSupport.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import {gymApplyStageBoost,gymDropStat,gymApplySleep} from '../src/gyms/gymEffects.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
it('four natural support moves have canonical lessons, positive SP cost and dex descriptions',()=>{
 for(const [id,level,name] of [[52,45,'swagger'],[29,38,'flatter'],[54,31,'psych-up'],[129,1,'splash']] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  const move=onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)!.move;
  expect(kantoMoveSpCost(move)).toBeGreaterThan(0);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));
 }
});
const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
const start=(name:string)=>{
 const p:Combatant={speciesId:54,name:'Psyduck',types:['water'],level:50,stats,move:KANTO_EXTENDED_SUPPORT[name]!,rank:0};
 const f:Combatant={speciesId:74,name:'Geodude',types:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 return gymApplySleep(createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]),'leader',3);
};
it('Swagger and Flatter boost the target and confuse it',()=>{
 for(const [name,stat,n] of [['swagger','attackBoosts',2],['flatter','specialAttackBoosts',1]] as const){
  const result=resolveGymTurn(start(name),{kind:'move',moveName:name},{kind:'basic'},123);
  if(result.status!=='applied')throw Error('Turn blocked');
  expect(result.state.leader.fighters[0].effects?.[stat]).toBe(n);
  expect(result.state.leader.fighters[0].confusionTurns).toBeGreaterThanOrEqual(2);
 }
});
it('Psych Up replaces stages but does not copy status, Splash causes no damage',()=>{
 const state=gymDropStat(gymApplyStageBoost(start('psych-up'),'leader',{defenseBoosts:2}),'player','attackDrops');
 const result=resolveGymTurn(state,{kind:'move',moveName:'psych-up'},{kind:'basic'},123);
 if(result.status!=='applied')throw Error('Turn blocked');
 expect(result.state.player.fighters[0].effects?.defenseBoosts).toBe(2);
 expect(result.state.player.fighters[0].effects?.attackDrops).toBe(0);
 expect(result.state.player.fighters[0].status).toBeNull();
 const splash=resolveGymTurn(start('splash'),{kind:'move',moveName:'splash'},{kind:'basic'},123);
 if(splash.status!=='applied')throw Error('Turn blocked');
 expect(splash.state.leader.fighters[0].hp).toBe(1000);
 expect(splash.state.player.fighters[0].sp).toBe(start('splash').player.fighters[0].sp-kantoMoveSpCost(KANTO_EXTENDED_SUPPORT.splash!));
});
