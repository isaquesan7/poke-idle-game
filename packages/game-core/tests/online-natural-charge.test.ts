import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_SPECIAL_DAMAGE_MOVES,kantoHighCriticalMove} from '../src/catalog/kantoSpecialDamageMoves.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import {gymApplySleep} from '../src/gyms/gymEffects.js';
import {resolveGymTurn,gymLegalTurnActions} from '../src/gyms/gymTurn.js';
it('charge and airborne moves have native levels and dex descriptions',()=>{
 for(const [id,level,name] of [[7,40,'skull-bash'],[146,85,'sky-attack'],[77,45,'bounce'],[16,9,'gust'],[107,32,'sky-uppercut']] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  expect(onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)!.move).toEqual(KANTO_SPECIAL_DAMAGE_MOVES[name]);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));
 }
 expect(kantoHighCriticalMove('sky-attack')).toBe(true);
});
const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
const start=(name:string,foeMove:string='tackle')=>{
 const p:Combatant={speciesId:7,name:'Squirtle',types:['water'],level:50,stats,move:KANTO_SPECIAL_DAMAGE_MOVES[name]!,rank:0};
 const f:Combatant={speciesId:74,name:'Geodude',types:['normal'],level:30,stats:{...stats,speed:10},move:KANTO_SPECIAL_DAMAGE_MOVES[foeMove]??KANTO_BATTLE_MOVES[foeMove]!,rank:0};
 return createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
};
it('Skull Bash raises defense on charge and spends SP only once',()=>{
 const initial=gymApplySleep(start('skull-bash'),'leader',3);
 const charge=resolveGymTurn(initial,{kind:'move',moveName:'skull-bash'},{kind:'basic'},123);
 if(charge.status!=='applied')throw Error('Charge blocked');
 expect(charge.state.player.fighters[0].pendingAction).toBe('skull-bash');
 expect(charge.state.player.fighters[0].effects?.defenseBoosts).toBe(1);
 expect(charge.state.player.fighters[0].sp).toBe(initial.player.fighters[0].sp-kantoMoveSpCost(KANTO_SPECIAL_DAMAGE_MOVES['skull-bash']!));
 expect(charge.state.leader.fighters[0].hp).toBe(1000);
 expect(gymLegalTurnActions(charge.state,'player')).toEqual([{kind:'basic'}]);
 const hit=resolveGymTurn(charge.state,{kind:'basic'},{kind:'basic'},123);
 if(hit.status!=='applied')throw Error('Release blocked');
 expect(hit.state.player.fighters[0].pendingAction).toBeUndefined();
 expect(hit.state.player.fighters[0].sp).toBe(charge.state.player.fighters[0].sp);
 expect(hit.state.leader.fighters[0].hp).toBeLessThan(1000);
});
it('Bounce avoids basic attacks but Gust strikes in the air',()=>{
 const a=resolveGymTurn(start('bounce'),{kind:'move',moveName:'bounce'},{kind:'basic'},123);
 if(a.status!=='applied')throw Error('Charge blocked');
 expect(a.state.player.fighters[0].hp).toBe(1000);
 expect(a.state.player.fighters[0].pendingAction).toBe('bounce');
 const b=resolveGymTurn(start('bounce','gust'),{kind:'move',moveName:'bounce'},{kind:'move',moveName:'gust'},123);
 if(b.status!=='applied')throw Error('Gust blocked');
 expect(b.state.player.fighters[0].hp).toBeLessThan(1000);
});
