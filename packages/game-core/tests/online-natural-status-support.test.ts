import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_EXTENDED_SUPPORT} from '../src/catalog/kantoExtendedSupport.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import {gymCleanseStatus,gymApplyToxic} from '../src/gyms/gymEffects.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
it('natural status support preserves exact levels and dex information',()=>{
 for(const [id,level,name] of [[35,9,'sing'],[124,1,'lovely-kiss'],[88,1,'poison-gas'],[37,17,'will-o-wisp'],[113,9,'refresh'],[45,1,'aromatherapy']] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  const move=onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)!.move;
  expect(kantoMoveSpCost(move)).toBeGreaterThan(0);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));
 }
});
it('Refresh removes toxic without restoring HP/SP; Aromatherapy cleans conscious reserves',()=>{
 const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
 const p:Combatant={speciesId:113,name:'Chansey',types:['normal'],level:30,stats,move:KANTO_EXTENDED_SUPPORT.refresh!,rank:0};
 const f:Combatant={speciesId:74,name:'Geodude',types:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 const start=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
 const poisoned=gymApplyToxic(start,'player');
 const turn=resolveGymTurn(poisoned,{kind:'move',moveName:'refresh'},{kind:'basic'},123);
 if(turn.status!=='applied')throw Error('Turn blocked');
 expect(turn.state.player.fighters[0].status).toBeNull();expect(turn.state.player.fighters[0].toxicStage).toBeUndefined();
 expect(turn.state.player.fighters[0].sp).toBe(start.player.fighters[0].sp-kantoMoveSpCost(p.move));
 const team={...poisoned,player:{...poisoned.player,fighters:[poisoned.player.fighters[0],{...poisoned.player.fighters[1],status:'sleep' as const,sleepActions:2},{...poisoned.player.fighters[2],hp:0,status:'burn' as const}] as typeof poisoned.player.fighters}};
 const clean=gymCleanseStatus(team,'player',true);
 expect(clean.player.fighters.map(f=>f.status)).toEqual([null,null,'burn']);
 expect(clean.player.fighters.map(f=>[f.hp,f.sp])).toEqual(team.player.fighters.map(f=>[f.hp,f.sp]));
});
