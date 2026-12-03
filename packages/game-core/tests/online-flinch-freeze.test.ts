import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {KANTO_SPECIAL_DAMAGE_MOVES,kantoOnlineFlinchChance,kantoOnlineFreezeChance} from '../src/catalog/kantoSpecialDamageMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
import {frozenValidatedEquippedMoves} from '../src/combat/serverFrozenBattle.js';
it('natural flinch and freeze moves have exact FRLG lessons and shared dex metadata',()=>{
 for(const [id,level,name,chance] of [[7,18,'bite',30],[106,11,'rolling-kick',30],[143,17,'headbutt',30],[104,9,'bone-club',10],[118,38,'waterfall',20],[19,13,'hyper-fang',10],[41,6,'astonish',30],[107,26,'ice-punch',10],[144,1,'powder-snow',10]] as const){
  const move=KANTO_SPECIAL_DAMAGE_MOVES[name]!;
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  expect(frozenValidatedEquippedMoves(id,level,[name])).toEqual([move]);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.stringContaining(chance+'%')}));
  expect(kantoOnlineFlinchChance(name)+kantoOnlineFreezeChance(name)).toBe(chance);
 }
});
it('Bite flinches a slower target after real damage and prevents its action',()=>{
 const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
 const p:Combatant={speciesId:7,name:'Squirtle',types:['water'],level:30,stats,move:KANTO_SPECIAL_DAMAGE_MOVES.bite!,rank:0};
 const f:Combatant={speciesId:74,name:'Geodude',types:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 const start=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
 const outcomes=Array.from({length:64},(_,i)=>resolveGymTurn(start,{kind:'move',moveName:'bite'},{kind:'basic'},Math.imul(i+1,0x9e3779b9)>>>0));
 expect(outcomes.some(x=>x.status==='applied'&&x.state.leader.fighters[0].hp<1000&&x.state.player.fighters[0].hp===1000)).toBe(true);
 expect(outcomes.some(x=>x.status==='applied'&&x.state.player.fighters[0].hp<1000)).toBe(true);
});
