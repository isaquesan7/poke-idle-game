import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {KANTO_SPECIAL_DAMAGE_MOVES} from '../src/catalog/kantoSpecialDamageMoves.js';
import {kantoDamage,KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
import {frozenValidatedEquippedMoves} from '../src/combat/serverFrozenBattle.js';
it('fixed damage moves unlock at actual FRLG levels and respect immunities',()=>{
 const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
 for(const [name,species,level,amount,immune] of [['seismic-toss',66,19,19,'ghost'],['sonic-boom',81,16,20,'ghost'],['dragon-rage',147,22,40,'fairy']] as const){
  const m=KANTO_SPECIAL_DAMAGE_MOVES[name]!;
  expect(onlineNativeLevelMoves(species,level-1).some(x=>x.move.name===name)).toBe(false);
  expect(onlineNativeLevelMoves(species,level).find(x=>x.move.name===name)?.move).toEqual(m);
  expect(frozenValidatedEquippedMoves(species,level,[name])).toEqual([m]);
  const p:Combatant={speciesId:species,name:'Player',types:[m.type],level,stats,move:m,rank:0};
  const f:Combatant={speciesId:19,name:'Opponent',types:['normal'],level:50,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
  expect(kantoDamage(p,f,0,0,.5).damage).toBe(amount);
  expect(kantoDamage(p,{...f,stats:{...stats,defense:999,specialDefense:999}},.99,.99).damage).toBe(amount);
  expect(kantoDamage(p,{...f,types:[immune]},.5,.5).damage).toBe(0);
  const state=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
  const outcomes=Array.from({length:16},(_,i)=>resolveGymTurn(state,{kind:'move',moveName:name},{kind:'basic'},Math.imul(i+1,0x9e3779b9)>>>0));
  const hit=outcomes.find(x=>x.status==='applied'&&x.state.leader.fighters[0].hp===1000-amount);
  if(hit?.status!=='applied')throw Error('no hit');
  expect(hit.state.player.fighters[0].sp).toBe(state.player.fighters[0].sp-kantoMoveSpCost(m));
 }
});
