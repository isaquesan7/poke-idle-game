import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_EXTENDED_SUPPORT} from '../src/catalog/kantoExtendedSupport.js';
import {KANTO_SPECIAL_DAMAGE_MOVES} from '../src/catalog/kantoSpecialDamageMoves.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant,KantoMove} from '../src/combat/kantoBattle.js';
import {createGymBattleState,gymEffectiveCombatant} from '../src/gyms/gymBattleState.js';
import {gymReplaceFighter} from '../src/gyms/gymEffects.js';
import {resolveGymTurn,gymLegalTurnActions} from '../src/gyms/gymTurn.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
const move=(name:string):KantoMove=>KANTO_EXTENDED_SUPPORT[name]??KANTO_SPECIAL_DAMAGE_MOVES[name]??KANTO_BATTLE_MOVES[name]!;
const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
function start(name:string,extra:string[]=[],types:string[]=['normal']){
 const p:Combatant={speciesId:143,name:'Tester',types,level:50,stats,move:move(name),moves:[move(name),...extra.map(move)],rank:0};
 const f:Combatant={speciesId:74,name:'Target',types:['normal'],level:30,stats:{...stats,speed:10},move:move('tackle'),rank:0};
 return createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
}
const action=(name:string)=>name==='basic'?{kind:'basic' as const}:{kind:'move' as const,moveName:name};
const turn=(s:ReturnType<typeof start>,name:string,enemy='basic')=>{
 const r=resolveGymTurn(s,action(name),action(enemy),123);
 if(r.status!=='applied')throw Error(r.reason);
 return r.state;
};
import {gymChooseAiAction} from '../src/gyms/gymAiTurn.js';
it('Sleep Talk natural Snorlax level 37, SP and Pokédex',()=>{
 expect(onlineNativeLevelMoves(143,36).some(e=>e.move.name==='sleep-talk')).toBe(false);
 expect(onlineNativeLevelMoves(143,37).find(e=>e.move.name==='sleep-talk')?.move).toEqual(move('sleep-talk'));
 expect(kantoMoveSpCost(move('sleep-talk'))).toBeGreaterThan(0);
 expect(pokedexLevelMoves(143)).toContainEqual(expect.objectContaining({name:'sleep-talk',learnedAt:37,description:expect.any(String)}));
});
it('Sleep Talk calls equipped immediate move only and pays once, retaining original slots',()=>{
 const s=gymReplaceFighter(start('sleep-talk',['tackle']),'player',f=>({...f,status:'sleep',sleepActions:2}));
 expect(gymChooseAiAction(s,'player')).toEqual(action('sleep-talk'));
 const n=turn(s,'sleep-talk');
 expect(n.player.fighters[0].sp).toBe(s.player.fighters[0].sp-kantoMoveSpCost(move('sleep-talk')));
 expect(n.player.fighters[0].lastUsedSkill).toBe('sleep-talk');
 expect(n.leader.fighters[0].hp).toBeLessThan(1000);
 expect(gymEffectiveCombatant(n.player.fighters[0]).moves?.map(m=>m.name)).toEqual(['sleep-talk','tackle']);
});
it('Sleep Talk fails awake, on waking or without compatible equipped moves',()=>{
 const awake=start('sleep-talk',['tackle']);
 for(const s of [awake,gymReplaceFighter(awake,'player',f=>({...f,status:'sleep',sleepActions:0})),gymReplaceFighter(start('sleep-talk',['metronome']),'player',f=>({...f,status:'sleep',sleepActions:2}))]){
  const n=turn(s,'sleep-talk');
  expect(n.leader.fighters[0].hp).toBe(1000);
  expect(n.player.fighters[0].sp).toBe(s.player.fighters[0].sp-kantoMoveSpCost(move('sleep-talk')));
 }
});

it('Baton Pass, Pay Day, Knock Off and Covet use exact FRLG levels and descriptions',()=>{
 for(const [id,level,name] of [[122,47,'baton-pass'],[133,36,'baton-pass'],[52,18,'pay-day'],[53,18,'pay-day'],[83,21,'knock-off'],[108,18,'knock-off'],[143,45,'covet']] as const){
  expect(onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)?.move).toEqual(move(name));
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));
  expect(kantoMoveSpCost(move(name))).toBeGreaterThan(0);
 }
});
it('Baton Pass consumes a voluntary switch and transfers stages without copying them',()=>{
 const s=gymReplaceFighter(start('baton-pass'),'player',f=>({...f,effects:{attackDrops:0,defenseDrops:0,speedDrops:0,specialDefenseDrops:0,attackBoosts:2},substituteHp:100}));
 const n=turn(s,'baton-pass');
 expect(n.player.activeIndex).toBe(1);expect(n.player.voluntarySwitchesUsed).toBe(1);
 expect(n.player.fighters[0].effects?.attackBoosts??0).toBe(0);
 expect(n.player.fighters[0].substituteHp).toBeUndefined();
 expect(n.player.fighters[1].effects?.attackBoosts).toBe(2);
 expect(n.player.fighters[1].substituteHp).toBeGreaterThan(0);
 expect(n.player.fighters[0].hp).toBe(1000);expect(n.player.fighters[1].hp).toBe(1000);
 const blocked=turn({...s,player:{...s.player,voluntarySwitchesUsed:3}},'baton-pass');
 expect(blocked.player.activeIndex).toBe(0);expect(blocked.player.voluntarySwitchesUsed).toBe(3);
 expect(blocked.player.fighters[0].effects?.attackBoosts).toBe(2);
});
it('Remaining damage portions use normal SP and damage with no inventory effects',()=>{
 for(const name of ['pay-day','knock-off','covet']){
  const s=start(name),n=turn(s,name);
  expect(n.leader.fighters[0].hp).toBeLessThan(1000);
  expect(n.player.fighters[0].sp).toBe(s.player.fighters[0].sp-kantoMoveSpCost(move(name)));
 }
});

it('archived doubles, abilities and held-item supports remain unavailable in the active natural catalogue',()=>{
 for(const [id,name] of [[133,'helping-hand'],[35,'follow-me'],[64,'role-play'],[122,'trick'],[137,'recycle']] as const){
  expect(onlineNativeLevelMoves(id,100).some(e=>e.move.name===name)).toBe(false);
 }
});
