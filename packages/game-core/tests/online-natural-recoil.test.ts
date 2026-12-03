import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_SPECIAL_DAMAGE_MOVES,kantoRecoilFraction,kantoCrashMove} from '../src/catalog/kantoSpecialDamageMoves.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import {gymApplySleep} from '../src/gyms/gymEffects.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
it('recoil and crash moves follow natural lessons and dex metadata',()=>{
 for(const [id,level,name] of [[58,25,'take-down'],[39,49,'double-edge'],[66,37,'submission'],[106,16,'jump-kick'],[106,26,'high-jump-kick']] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  expect(onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)!.move).toEqual(KANTO_SPECIAL_DAMAGE_MOVES[name]);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));
 }
 expect(kantoRecoilFraction('double-edge')).toBe(1/3);expect(kantoCrashMove('jump-kick')).toBe(true);
});
it('Double-Edge recoil uses actual HP loss and resolves double final KO atomically',()=>{
 const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
 const p:Combatant={speciesId:39,name:'Jigglypuff',types:['normal','fairy'],level:49,stats,move:KANTO_SPECIAL_DAMAGE_MOVES['double-edge']!,rank:0};
 const f:Combatant={speciesId:74,name:'Geodude',types:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 const initial=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
 const start={...initial,leader:{...initial.leader,fighters:[{...initial.leader.fighters[0],hp:3},initial.leader.fighters[1],initial.leader.fighters[2]] as typeof initial.leader.fighters}};
 const result=resolveGymTurn(start,{kind:'move',moveName:'double-edge'},{kind:'basic'},123);
 if(result.status!=='applied')throw Error('Turn blocked');
 expect(result.state.player.fighters[0].hp).toBe(999);expect(result.state.leader.needsReplacement).toBe(true);
 const terminal={...start,player:{...start.player,fighters:[{...start.player.fighters[0],hp:1},{...start.player.fighters[1],hp:0},{...start.player.fighters[2],hp:0}] as typeof start.player.fighters},leader:{...start.leader,fighters:[start.leader.fighters[0],{...start.leader.fighters[1],hp:0},{...start.leader.fighters[2],hp:0}] as typeof start.leader.fighters}};
 const draw=resolveGymTurn(terminal,{kind:'move',moveName:'double-edge'},{kind:'basic'},123);
 if(draw.status!=='applied')throw Error('Turn blocked');expect(draw.state.outcome).toBe('draw');
});
it('Jump Kick crashes against an immune Ghost without damaging it',()=>{
 const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
 const p:Combatant={speciesId:106,name:'Hitmonlee',types:['fighting'],level:30,stats,move:KANTO_SPECIAL_DAMAGE_MOVES['jump-kick']!,rank:0};
 const f:Combatant={speciesId:92,name:'Gastly',types:['ghost','poison'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 const start=gymApplySleep(createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]),'leader',2);
 const result=resolveGymTurn(start,{kind:'move',moveName:'jump-kick'},{kind:'basic'},123);
 if(result.status!=='applied')throw Error('Turn blocked');expect(result.state.player.fighters[0].hp).toBe(500);expect(result.state.leader.fighters[0].hp).toBe(1000);
});
