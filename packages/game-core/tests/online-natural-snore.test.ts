import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_SPECIAL_DAMAGE_MOVES,kantoOnlineFlinchChance} from '../src/catalog/kantoSpecialDamageMoves.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import {gymApplySleep} from '../src/gyms/gymEffects.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
const move=KANTO_SPECIAL_DAMAGE_MOVES.snore!;
it('Snore is learned at its FRLG level and uses canonical SP',()=>{
 expect(onlineNativeLevelMoves(143,28).some(e=>e.move.name==='snore')).toBe(false);
 expect(onlineNativeLevelMoves(143,29).find(e=>e.move.name==='snore')?.move).toEqual(move);
 expect(pokedexLevelMoves(143)).toContainEqual(expect.objectContaining({name:'snore',learnedAt:29,description:expect.any(String)}));
 expect(kantoOnlineFlinchChance('snore')).toBe(30);
 expect(kantoMoveSpCost(move)).toBeGreaterThan(0);
});
const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
const p:Combatant={speciesId:143,name:'Snorlax',types:['normal'],level:50,stats,move,rank:0};
const f:Combatant={speciesId:74,name:'Geodude',types:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
const start=()=>createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
it('Snore acts during sleep, consumes one sleep action and canonical SP',()=>{
 const initial=gymApplySleep(start(),'player',2);
 const result=resolveGymTurn(initial,{kind:'move',moveName:'snore'},{kind:'basic'},123);
 if(result.status!=='applied')throw Error('Turn blocked');
 expect(result.state.leader.fighters[0].hp).toBeLessThan(1000);
 expect(result.state.player.fighters[0].status).toBe('sleep');
 expect(result.state.player.fighters[0].sleepActions).toBe(1);
 expect(result.state.player.fighters[0].sp).toBe(initial.player.fighters[0].sp-kantoMoveSpCost(move));
});
it('awake Snore pays SP but causes no damage; ordinary moves still fail during sleep',()=>{
 const initial=start();
 const result=resolveGymTurn(initial,{kind:'move',moveName:'snore'},{kind:'basic'},123);
 if(result.status!=='applied')throw Error('Turn blocked');
 expect(result.state.leader.fighters[0].hp).toBe(1000);
 expect(result.state.player.fighters[0].sp).toBe(initial.player.fighters[0].sp-kantoMoveSpCost(move));
 const sleeping=gymApplySleep(start(),'player',2);
 const basic=resolveGymTurn(sleeping,{kind:'basic'},{kind:'basic'},123);
 if(basic.status!=='applied')throw Error('Turn blocked');
 expect(basic.state.leader.fighters[0].hp).toBe(1000);
 expect(basic.state.player.fighters[0].sleepActions).toBe(1);
});

it('Snore fails on the wake-up action and consumes SP',()=>{
 const sleeping=gymApplySleep(start(),'player',1);
 const first=resolveGymTurn(sleeping,{kind:'basic'},{kind:'basic'},123);
 if(first.status!=='applied')throw Error('Turn blocked');
 const second=resolveGymTurn(first.state,{kind:'move',moveName:'snore'},{kind:'basic'},123);
 if(second.status!=='applied')throw Error('Turn blocked');
 expect(second.state.player.fighters[0].status).toBeNull();
 expect(second.state.leader.fighters[0].hp).toBe(1000);
});
