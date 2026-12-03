import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {KANTO_SPECIAL_DAMAGE_MOVES} from '../src/catalog/kantoSpecialDamageMoves.js';
import {kantoDamage,KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
import {gymProtectedDamage} from '../src/gyms/gymEffects.js';
import {frozenValidatedEquippedMoves} from '../src/combat/serverFrozenBattle.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
it('Super Fang uses current HP, real natural levels and no scaling',()=>{
 const move=KANTO_SPECIAL_DAMAGE_MOVES['super-fang']!;
 for(const [id,level] of [[19,34],[20,40]] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===move.name)).toBe(false);
  expect(frozenValidatedEquippedMoves(id,level,[move.name])).toEqual([move]);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name:move.name,learnedAt:level,description:expect.stringContaining('HP atual')}));
 }
 const stats={hp:200,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
 const p:Combatant={speciesId:19,name:'Rattata',types:['normal'],level:34,stats,move,rank:0};
 const f:Combatant={speciesId:74,name:'Geodude',types:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 expect(kantoDamage(p,f,0,0,.5,101)).toMatchObject({damage:50,critical:false});
 expect(kantoDamage(p,f,.99,.99,1,15).damage).toBe(7);
 expect(kantoDamage(p,f,.5,.5,1,1).damage).toBe(1);
 expect(kantoDamage(p,{...f,types:['ghost']},.5,.5,1,101).damage).toBe(0);
 expect(()=>kantoDamage(p,f,.5,.5,1,201)).toThrow();
 const start=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
 const state={...start,leader:{...start.leader,barriers:{...start.leader.barriers,reflect:5},fighters:[{...start.leader.fighters[0],hp:101},start.leader.fighters[1],start.leader.fighters[2]] as typeof start.leader.fighters}};
 expect(gymProtectedDamage(state,'leader','physical',move.name,50,false)).toBe(50);
 const hits=Array.from({length:16},(_,i)=>resolveGymTurn(state,{kind:'move',moveName:move.name},{kind:'basic'},Math.imul(i+1,0x9e3779b9)>>>0));
 const hit=hits.find(x=>x.status==='applied'&&x.state.leader.fighters[0].hp===51);
 if(hit?.status!=='applied')throw Error('No hit');
 expect(hit.state.player.fighters[0].sp).toBe(state.player.fighters[0].sp-kantoMoveSpCost(move));
});