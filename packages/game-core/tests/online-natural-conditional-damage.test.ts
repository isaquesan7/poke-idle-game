import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_SPECIAL_DAMAGE_MOVES,kantoLowHpPower} from '../src/catalog/kantoSpecialDamageMoves.js';
import {KANTO_BATTLE_MOVES,kantoDamage} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import {gymAccuracyAfterEvasion,gymApplySleep} from '../src/gyms/gymEffects.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
it('six conditional natural moves have valid levels, cost and dex descriptions',()=>{
 for(const [id,level,name] of [[83,46,'false-swipe'],[15,45,'endeavor'],[129,30,'flail'],[106,51,'reversal'],[66,25,'revenge'],[66,31,'vital-throw']] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  expect(onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)!.move).toEqual(KANTO_SPECIAL_DAMAGE_MOVES[name]);
  expect(kantoMoveSpCost(KANTO_SPECIAL_DAMAGE_MOVES[name]!)).toBeGreaterThan(0);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));
 }
 expect([1000,600,300,180,80,10].map(hp=>kantoLowHpPower(hp,1000))).toEqual([20,40,80,100,150,200]);
 expect(gymAccuracyAfterEvasion('vital-throw',100,6,6)).toBe(100);
});
const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
const actor=(name:string):Combatant=>({speciesId:83,name:'Farfetchd',types:['normal','flying'],level:50,stats,move:KANTO_SPECIAL_DAMAGE_MOVES[name]!,rank:0});
const foe:Combatant={speciesId:74,name:'Geodude',types:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
it('False Swipe preserves one HP on actual battle turn',()=>{
 const p=actor('false-swipe');
 const initial=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[foe,foe,foe]);
 const state=gymApplySleep({...initial,leader:{...initial.leader,fighters:[{...initial.leader.fighters[0],hp:2},initial.leader.fighters[1],initial.leader.fighters[2]] as typeof initial.leader.fighters}},'leader',2);
 const result=resolveGymTurn(state,{kind:'move',moveName:'false-swipe'},{kind:'basic'},123);
 if(result.status!=='applied')throw Error('Turn blocked');
 expect(result.state.leader.fighters[0].hp).toBe(1);
 expect(result.state.leader.needsReplacement).toBe(false);
});
it('Endeavor ignores defense, but respects Ghost immunity; Revenge doubles power and Flail scales with HP',()=>{
 const p=actor('endeavor');
 expect(kantoDamage(p,foe,.5,.5,1,900,200).damage).toBe(700);
 expect(kantoDamage(p,foe,.5,.5,1,100,200).damage).toBe(0);
 expect(kantoDamage(p,{...foe,types:['ghost']},.5,.5,1,900,200).damage).toBe(0);
 expect(kantoDamage(actor('revenge'),foe,.5,.5,1,1000,900,true).damage).toBeGreaterThan(kantoDamage(actor('revenge'),foe,.5,.5,1,1000,900,false).damage);
 expect(kantoDamage(actor('flail'),foe,.5,.5,1,1000,10).damage).toBeGreaterThan(kantoDamage(actor('flail'),foe,.5,.5).damage);
});
