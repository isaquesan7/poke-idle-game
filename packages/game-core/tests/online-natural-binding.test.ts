import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_SPECIAL_DAMAGE_MOVES} from '../src/catalog/kantoSpecialDamageMoves.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {createGymBattleState,gymActiveBinding,switchGymPokemon,forceGymSwitch} from '../src/gyms/gymBattleState.js';
import {gymApplySleep} from '../src/gyms/gymEffects.js';
import {resolveGymTurn,gymLegalTurnActions} from '../src/gyms/gymTurn.js';
it('binding moves follow exact FRLG learning levels and dex descriptions',()=>{
 for(const [id,level,name] of [[95,8,'bind'],[23,1,'wrap'],[4,49,'fire-spin'],[90,43,'clamp'],[27,45,'sand-tomb']] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  expect(onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)!.move).toEqual(KANTO_SPECIAL_DAMAGE_MOVES[name]);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.stringContaining('Aprisiona')}));
 }
});
it('binding deals residual damage, blocks voluntary switching and clears when source leaves',()=>{
 const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
 const p:Combatant={speciesId:23,name:'Ekans',types:['poison'],level:30,stats,move:KANTO_SPECIAL_DAMAGE_MOVES.wrap!,rank:0};
 const f:Combatant={speciesId:74,name:'Geodude',types:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 const initial=gymApplySleep(createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]),'leader',3);
 const hit=Array.from({length:32},(_,i)=>resolveGymTurn(initial,{kind:'move',moveName:'wrap'},{kind:'basic'},Math.imul(i+1,0x9e3779b9)>>>0)).find(x=>x.status==='applied'&&gymActiveBinding(x.state,'leader'));
 if(hit?.status!=='applied')throw Error('Missing binding');
 expect(hit.state.leader.fighters[0].hp).toBeLessThan(875);
 expect(gymLegalTurnActions(hit.state,'leader').some(a=>a.kind==='switch')).toBe(false);
 expect(switchGymPokemon(hit.state,'leader',1).status).toBe('blocked');
 const released=forceGymSwitch(hit.state,'player',1);
 expect(gymActiveBinding(released,'leader')).toBeUndefined();
 expect(released.leader.fighters[0].binding).toBeUndefined();
});
