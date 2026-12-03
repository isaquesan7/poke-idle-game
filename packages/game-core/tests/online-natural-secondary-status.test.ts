import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_SPECIAL_DAMAGE_MOVES} from '../src/catalog/kantoSpecialDamageMoves.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import {gymApplyStatus} from '../src/gyms/gymEffects.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
it('special status damage has exact native learning levels and dex descriptions',()=>{
 for(const [id,level,name] of [[84,21,'tri-attack'],[41,41,'poison-fang'],[58,31,'flame-wheel'],[116,29,'twister']] as const){
  expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  expect(onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)!.move).toEqual(KANTO_SPECIAL_DAMAGE_MOVES[name]);
  expect(kantoMoveSpCost(KANTO_SPECIAL_DAMAGE_MOVES[name]!)).toBeGreaterThan(0);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));
 }
});
const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
const start=(name:string,types:Combatant['types']=['normal'])=>{
 const p:Combatant={speciesId:58,name:'Growlithe',types:['fire'],level:50,stats,move:KANTO_SPECIAL_DAMAGE_MOVES[name]!,rank:0};
 const f:Combatant={speciesId:74,name:'Geodude',types,level:30,stats:{...stats,speed:10},move:KANTO_BATTLE_MOVES.tackle!,rank:0};
 return createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
};
it('Poison Fang applies toxic and respects poison immunity; Tri Attack picks a primary condition',()=>{
 const results=(name:string,types:Combatant['types']=['normal'])=>Array.from({length:128},(_,i)=>resolveGymTurn(start(name,types),{kind:'move',moveName:name},{kind:'basic'},Math.imul(i+1,0x9e3779b9)>>>0));
 const toxic=results('poison-fang').find(x=>x.status==='applied'&&x.state.leader.fighters[0].toxicStage!==undefined);
 if(toxic?.status!=='applied')throw Error('Missing toxic');
 expect(toxic.state.leader.fighters[0].status).toBe('poison');
 expect(toxic.state.leader.fighters[0].toxicStage).toBe(2);
 expect(results('poison-fang',['poison']).every(x=>x.status==='applied'&&x.state.leader.fighters[0].status===null)).toBe(true);
 const statuses=new Set(results('tri-attack').flatMap(x=>x.status==='applied'?[x.state.leader.fighters[0].status]:[]));
 expect(statuses.has('burn')&&statuses.has('paralysis')&&statuses.has('freeze')).toBe(true);
});
it('Flame Wheel thaws its user before attacking',()=>{
 const state=gymApplyStatus(start('flame-wheel'),'player','freeze');
 const result=resolveGymTurn(state,{kind:'move',moveName:'flame-wheel'},{kind:'basic'},123);
 if(result.status!=='applied')throw Error('Turn blocked');
 expect(result.state.player.fighters[0].status).toBeNull();
 expect(result.state.leader.fighters[0].hp).toBeLessThan(1000);
});
