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
it('four natural defensive techniques are learned at exact FRLG levels',()=>{
 for(const [id,level,name] of [[23,44,'haze'],[35,21,'minimize'],[107,44,'detect'],[12,23,'whirlwind']] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  const move=onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)!.move;
  expect(kantoMoveSpCost(move)).toBeGreaterThan(0);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));
 }
});
const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
const start=(name:string)=>{
 const p:Combatant={speciesId:35,name:'Clefairy',types:['normal'],level:50,stats,move:KANTO_EXTENDED_SUPPORT[name]!,rank:0};
 const f:Combatant={speciesId:74,name:'Geodude',types:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 return createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
};
it('Haze clears boosts and drops on both sides without waking the enemy',()=>{
 const state=gymApplySleep(gymDropStat(gymApplyStageBoost(start('haze'),'leader',{defenseBoosts:2}),'player','attackDrops'),'leader',3);
 const result=resolveGymTurn(state,{kind:'move',moveName:'haze'},{kind:'basic'},123);
 if(result.status!=='applied')throw Error('Turn blocked');
 expect(result.state.player.fighters[0].effects?.attackDrops).toBe(0);
 expect(result.state.leader.fighters[0].effects?.defenseBoosts??0).toBe(0);
 expect(result.state.leader.fighters[0].status).toBe('sleep');
});
it('Minimize grants two evasion stages, Detect prevents incoming damage, Whirlwind switches without recovery',()=>{
 const m=resolveGymTurn(start('minimize'),{kind:'move',moveName:'minimize'},{kind:'basic'},123);
 if(m.status!=='applied')throw Error('Turn blocked');
 expect(m.state.player.fighters[0].effects?.evasionBoosts).toBe(2);
 const d=resolveGymTurn(start('detect'),{kind:'move',moveName:'detect'},{kind:'basic'},123);
 if(d.status!=='applied')throw Error('Turn blocked');
 expect(d.state.player.fighters[0].hp).toBe(1000);
 const w=resolveGymTurn(start('whirlwind'),{kind:'move',moveName:'whirlwind'},{kind:'basic'},123);
 if(w.status!=='applied')throw Error('Turn blocked');
 expect(w.state.leader.activeIndex).not.toBe(0);
 expect(w.state.leader.voluntarySwitchesUsed).toBe(0);
});
