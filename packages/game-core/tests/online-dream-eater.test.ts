import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_SPECIAL_DAMAGE_MOVES} from '../src/catalog/kantoSpecialDamageMoves.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import {gymApplySleep} from '../src/gyms/gymEffects.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
it('Dream Eater has exact natural FRLG learning levels and description',()=>{
 for(const [id,level] of [[92,28],[93,31],[94,31]] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name==='dream-eater')).toBe(false);
  expect(onlineNativeLevelMoves(id,level).find(e=>e.move.name==='dream-eater')!.move).toEqual(KANTO_SPECIAL_DAMAGE_MOVES['dream-eater']);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name:'dream-eater',learnedAt:level,description:expect.stringContaining('adormecidos')}));
 }
});
it('Dream Eater costs SP even when the target is awake and drains actual damage against sleep',()=>{
 const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
 const p:Combatant={speciesId:92,name:'Gastly',types:['ghost','poison'],level:30,stats,move:KANTO_SPECIAL_DAMAGE_MOVES['dream-eater']!,rank:0};
 const f:Combatant={speciesId:74,name:'Geodude',types:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 const initial=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
 const start={...initial,player:{...initial.player,fighters:[{...initial.player.fighters[0],hp:500},initial.player.fighters[1],initial.player.fighters[2]] as typeof initial.player.fighters}};
 const awake=resolveGymTurn(start,{kind:'move',moveName:'dream-eater'},{kind:'basic'},123);
 if(awake.status!=='applied')throw Error('Turn blocked');
 expect(awake.state.leader.fighters[0].hp).toBe(1000);
 expect(awake.state.player.fighters[0].sp).toBe(start.player.fighters[0].sp-kantoMoveSpCost(p.move));
 const sleeping=resolveGymTurn(gymApplySleep(start,'leader',2),{kind:'move',moveName:'dream-eater'},{kind:'basic'},123);
 if(sleeping.status!=='applied')throw Error('Turn blocked');
 const loss=1000-sleeping.state.leader.fighters[0].hp;
 expect(loss).toBeGreaterThan(0);
 expect(sleeping.state.player.fighters[0].hp).toBe(500+Math.max(1,Math.floor(loss/2)));
 const lowHp={...start,leader:{...start.leader,fighters:[{...start.leader.fighters[0],hp:5},start.leader.fighters[1],start.leader.fighters[2]] as typeof start.leader.fighters}};
 const ko=resolveGymTurn(gymApplySleep(lowHp,'leader',2),{kind:'move',moveName:'dream-eater'},{kind:'basic'},123);
 if(ko.status!=='applied')throw Error('Turn blocked');
 expect(ko.state.leader.needsReplacement).toBe(true);
 expect(ko.state.player.fighters[0].hp).toBe(502);
});
