import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_EXTENDED_SUPPORT} from '../src/catalog/kantoExtendedSupport.js';
import {KANTO_SPECIAL_DAMAGE_MOVES,kantoSequencePower} from '../src/catalog/kantoSpecialDamageMoves.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {createGymBattleState,applyGymDamage,switchGymPokemon} from '../src/gyms/gymBattleState.js';
import {gymReplaceFighter} from '../src/gyms/gymEffects.js';
import {resolveGymTurn,gymLegalTurnActions} from '../src/gyms/gymTurn.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
const moves=[[27,6,'defense-curl'],[39,19,'rollout'],[83,26,'fury-cutter'],[34,22,'thrash'],[43,39,'petal-dance'],[147,50,'outrage'],[23,37,'stockpile'],[23,37,'spit-up'],[23,37,'swallow'],[15,25,'rage'],[60,37,'belly-drum'],[106,41,'endure']] as const;
const move=(name:string)=>KANTO_EXTENDED_SUPPORT[name]??KANTO_SPECIAL_DAMAGE_MOVES[name]??KANTO_BATTLE_MOVES[name]!;
const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
function start(name:string,enemy='tackle'){
 const p:Combatant={speciesId:143,name:'Tester',types:['normal'],level:50,stats,move:move(name),rank:0};
 const f:Combatant={speciesId:74,name:'Target',types:['normal'],level:30,stats:{...stats,speed:10},move:move(enemy),rank:0};
 return createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
}
const turn=(s:ReturnType<typeof start>,name:string,enemy='basic')=>{
 const r=resolveGymTurn(s,name==='basic'?{kind:'basic'}:{kind:'move',moveName:name},enemy==='basic'?{kind:'basic'}:{kind:'move',moveName:enemy},123);
 if(r.status!=='applied')throw Error(r.reason);
 return r.state;
};
it('all twelve moves have exact natural learning levels, SP and Pokédex metadata',()=>{
 for(const [id,level,name] of moves){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  expect(onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)?.move).toEqual(move(name));
  expect(kantoMoveSpCost(move(name))).toBeGreaterThan(0);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));
 }
});
it('Rollout and Fury Cutter scale, Curl doubles Rollout',()=>{
 expect(kantoSequencePower('rollout',30,4,0,true)).toBe(960);
 expect(kantoSequencePower('fury-cutter',40,2)).toBe(160);
 const curled=turn(start('defense-curl'),'defense-curl');
 expect(curled.player.fighters[0].curled).toBe(true);
 expect(curled.player.fighters[0].effects?.defenseBoosts).toBe(1);
 const s=start('rollout'),first=turn(s,'rollout');
 expect(first.player.fighters[0].pendingAction).toBe('rollout');
 expect(first.player.fighters[0].rolloutChain).toBe(1);
 expect(gymLegalTurnActions(first,'player')).toEqual([{kind:'basic'}]);
 const second=turn(first,'basic');
 expect(second.player.fighters[0].sp).toBe(first.player.fighters[0].sp);
 expect(second.player.fighters[0].rolloutChain).toBe(2);
 expect(first.leader.fighters[0].hp-second.leader.fighters[0].hp).toBeGreaterThan(s.leader.fighters[0].hp-first.leader.fighters[0].hp);
 const fury=turn(start('fury-cutter'),'fury-cutter');
 expect(fury.player.fighters[0].furyChain).toBe(1);
 expect(turn(fury,'basic').player.fighters[0].furyChain).toBeUndefined();
});
it('rampages force 2–3 attacks, one SP payment, then confusion',()=>{
 for(const name of ['thrash','petal-dance','outrage']){
  const first=turn(start(name),name);
  expect(first.player.fighters[0].pendingAction).toBe(name);
  let next=first;
  for(let i=0;i<2&&next.player.fighters[0].pendingAction;i++)next=turn(next,'basic');
  expect(next.player.fighters[0].pendingAction).toBeUndefined();
  expect(next.player.fighters[0].confusionTurns).toBeGreaterThan(0);
  expect(next.player.fighters[0].sp).toBe(first.player.fighters[0].sp);
 }
});
it('Stockpile stacks and Spit Up/Swallow consume charges',()=>{
 const stocked=turn(start('stockpile'),'stockpile');
 expect(stocked.player.fighters[0].stockpile).toBe(1);
 expect(kantoSequencePower('spit-up',100,0,3)).toBe(300);
 const prepared=gymReplaceFighter(start('spit-up'),'player',f=>({...f,stockpile:3}));
 const spit=turn(prepared,'spit-up');
 expect(spit.player.fighters[0].stockpile).toBeUndefined();
 expect(spit.leader.fighters[0].hp).toBeLessThan(1000);
 const injured=gymReplaceFighter(applyGymDamage(start('swallow'),'player',600),'player',f=>({...f,stockpile:3}));
 const swallowed=turn(injured,'swallow');
 expect(swallowed.player.fighters[0].stockpile).toBeUndefined();
 expect(swallowed.player.fighters[0].hp).toBeGreaterThan(900);
 const swapped=switchGymPokemon(stocked,'player',1);
 if(swapped.status!=='applied')throw Error('switch blocked');
 expect(swapped.state.player.fighters[0].stockpile).toBeUndefined();
});
it('Rage increases Attack on a hit; Belly Drum spends HP; Endure survives direct lethal damage',()=>{
 const rage=turn(start('rage'),'rage');
 expect(rage.player.fighters[0].effects?.attackBoosts).toBe(1);
 const drum=turn(start('belly-drum'),'belly-drum');
 expect(drum.player.fighters[0].effects?.attackBoosts).toBe(6);
 expect(drum.player.fighters[0].hp).toBeLessThan(500);
 const critical=applyGymDamage(start('endure'),'player',999);
 const endured=turn(critical,'endure');
 expect(endured.player.fighters[0].hp).toBe(1);
});
