import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {kantoNaturalStatDrop,KANTO_EXTENDED_SUPPORT} from '../src/catalog/kantoExtendedSupport.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
it('new stage effects use exact natural lessons and supported costs',()=>{
 for(const [id,level,name] of [[10,1,'string-shot'],[4,25,'scary-face'],[16,31,'feather-dance'],[124,41,'fake-tears'],[81,1,'metal-sound'],[114,46,'tickle'],[35,33,'cosmic-power']] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  const move=onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)!.move;
  expect(kantoMoveSpCost(move)).toBeGreaterThan(0);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));
 }
 expect(kantoNaturalStatDrop('string-shot')).toEqual({speedDrops:1});
});
it('Scary Face lowers actual speed stages and charges SP',()=>{
 const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
 const p:Combatant={speciesId:4,name:'Charmander',types:['fire'],level:25,stats,move:KANTO_EXTENDED_SUPPORT['scary-face']!,rank:0};
 const f:Combatant={speciesId:74,name:'Geodude',types:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 const start=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
 const result=Array.from({length:16},(_,i)=>resolveGymTurn(start,{kind:'move',moveName:'scary-face'},{kind:'basic'},Math.imul(i+1,0x9e3779b9)>>>0)).find(x=>x.status==='applied'&&x.state.leader.fighters[0].effects?.speedDrops===2);
 if(result?.status!=='applied')throw Error('Missing speed drop');
 expect(result.state.player.fighters[0].sp).toBe(start.player.fighters[0].sp-kantoMoveSpCost(p.move));
});
