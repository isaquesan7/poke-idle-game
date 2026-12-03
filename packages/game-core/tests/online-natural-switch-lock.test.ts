import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_EXTENDED_SUPPORT} from '../src/catalog/kantoExtendedSupport.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
import {createGymBattleState,gymActiveSwitchLock,gymSwitchLocked,gymActiveBinding,switchGymPokemon,forceGymSwitch,applyGymDamage} from '../src/gyms/gymBattleState.js';
import {gymApplySleep} from '../src/gyms/gymEffects.js';
import {resolveGymTurn,gymLegalTurnActions} from '../src/gyms/gymTurn.js';
it('Mean Look and Block are natural moves with exact levels and dex descriptions',()=>{
 for(const [id,level,name] of [[41,36,'mean-look'],[143,41,'block']] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  const move=onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)!.move;
  expect(kantoMoveSpCost(move)).toBeGreaterThan(0);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.stringContaining('trocas voluntárias')}));
 }
});
const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
function start(name:string){
 const p:Combatant={speciesId:41,name:'Zubat',types:['poison','flying'],level:50,stats,move:KANTO_EXTENDED_SUPPORT[name]!,rank:0};
 const f:Combatant={speciesId:74,name:'Geodude',types:['rock','ground'],level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 return gymApplySleep(createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]),'leader',3);
}
it('non-damaging lock prevents voluntary switches until source leaves or faints',()=>{
 for(const name of ['mean-look','block']){
  const result=resolveGymTurn(start(name),{kind:'move',moveName:name},{kind:'basic'},123);
  if(result.status!=='applied')throw Error('Turn blocked');
  expect(result.state.leader.fighters[0].hp).toBe(1000);
  expect(gymActiveBinding(result.state,'leader')).toBeUndefined();
  expect(gymActiveSwitchLock(result.state,'leader')?.moveName).toBe(name);
  expect(gymLegalTurnActions(result.state,'leader').some(a=>a.kind==='switch')).toBe(false);
  expect(switchGymPokemon(result.state,'leader',1).status).toBe('blocked');
  const released=forceGymSwitch(result.state,'player',1);
  expect(gymSwitchLocked(released,'leader')).toBe(false);
  expect(released.leader.fighters[0].switchLock).toBeUndefined();
  expect(gymSwitchLocked(applyGymDamage(result.state,'player',1000),'leader')).toBe(false);
  expect(gymSwitchLocked(forceGymSwitch(result.state,'leader',1),'leader')).toBe(false);
 }
});
