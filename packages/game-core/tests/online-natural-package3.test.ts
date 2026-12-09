import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_EXTENDED_SUPPORT} from '../src/catalog/kantoExtendedSupport.js';
import {KANTO_SPECIAL_DAMAGE_MOVES,kantoMagnitudePower} from '../src/catalog/kantoSpecialDamageMoves.js';
import {KANTO_BATTLE_MOVES,kantoTypeMultiplier} from '../src/combat/kantoBattle.js';
import type {Combatant} from '../src/combat/kantoBattle.js';
import {createGymBattleState,applyGymDamage,switchGymPokemon,gymSwitchLocked} from '../src/gyms/gymBattleState.js';
import {gymReplaceFighter} from '../src/gyms/gymEffects.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
const examples=[[48,1,'foresight'],[58,19,'odor-sleuth'],[92,8,'spite'],[92,41,'nightmare'],[114,1,'ingrain'],[100,1,'charge'],[91,36,'spikes'],[7,23,'rapid-spin'],[50,9,'magnitude'],[88,53,'memento'],[37,37,'grudge'],[131,25,'perish-song']] as const;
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
it('all twelve moves are natural at exact FRLG levels, priced and visible in Pokédex',()=>{
 for(const [id,level,name] of examples){
  if(level>1)expect(onlineNativeLevelMoves(id,level-1).some(e=>e.move.name===name)).toBe(false);
  expect(onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)?.move).toEqual(move(name));
  expect(kantoMoveSpCost(move(name))).toBeGreaterThan(0);
  expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));
 }
});
it('identification lifts Ghost immunity and resets on target switch',()=>{
 for(const name of ['foresight','odor-sleuth']){
  const s=turn(start(name),name);
  expect(s.leader.fighters[0].identified).toBe(true);
  expect(kantoTypeMultiplier('normal',['ghost'],true)).toBe(1);
  expect(kantoTypeMultiplier('fighting',['ghost','poison'],true)).toBe(.5);
  expect(kantoTypeMultiplier('normal',['ghost'])).toBe(0);
  const r=switchGymPokemon(s,'leader',1);if(r.status!=='applied')throw Error('switch blocked');
  expect(r.state.leader.fighters[0].identified).toBeUndefined();
 }
});
it('Spite drains bounded shared SP and Nightmare hurts sleeping target',()=>{
 const s=gymReplaceFighter(start('spite'),'leader',f=>({...f,lastUsedSkill:'tackle'}));
 const r=turn(s,'spite');expect(s.leader.fighters[0].sp-r.leader.fighters[0].sp).toBeGreaterThanOrEqual(8);
 const sleeping=gymReplaceFighter(start('nightmare'),'leader',f=>({...f,status:'sleep',sleepActions:3}));
 const n=turn(sleeping,'nightmare');expect(n.leader.fighters[0].hp).toBe(750);
});
it('Ingrain heals and locks switch; Charge is consumed on next action',()=>{
 const s=turn(applyGymDamage(start('ingrain'),'player',400),'ingrain');
 expect(s.player.fighters[0].rooted).toBe(true);expect(gymSwitchLocked(s,'player')).toBe(true);
 expect(s.player.fighters[0].hp).toBeGreaterThan(600);
 const c=turn(start('charge'),'charge');expect(c.player.fighters[0].charged).toBe(true);
 expect(turn(c,'basic').player.fighters[0].charged).toBeUndefined();
});
it('Spikes hit incoming grounded reserves; Rapid Spin clears hazards and seed',()=>{
 const s=turn(start('spikes'),'spikes');expect(s.leader.spikes).toBe(1);
 const r=switchGymPokemon(s,'leader',1);if(r.status!=='applied')throw Error('switch blocked');
 expect(r.state.leader.fighters[1].hp).toBe(875);
 const base=start('rapid-spin'),seeded=gymReplaceFighter({...base,player:{...base.player,spikes:3}},'player',f=>({...f,leechSeeded:true}));
 const cleared=turn(seeded,'rapid-spin');expect(cleared.player.spikes).toBeUndefined();expect(cleared.player.fighters[0].leechSeeded).toBeUndefined();
});
it('Magnitude ranges, Memento sacrifices, Grudge drains SP on paid lethal hit',()=>{
 expect([0,.1,.2,.5,.7,.9,.99].map(kantoMagnitudePower)).toEqual([10,30,50,70,90,110,150]);
 const m=turn(start('memento'),'memento');expect(m.player.fighters[0].hp).toBe(0);expect(m.leader.fighters[0].effects?.attackDrops).toBe(2);expect(m.leader.fighters[0].effects?.specialAttackDrops).toBe(2);
 const g=turn(applyGymDamage(start('grudge'),'player',999),'grudge','tackle');expect(g.player.fighters[0].hp).toBe(0);expect(g.leader.fighters[0].sp).toBe(0);
});
it('Perish Song expires on third following round and clears on switch',()=>{
 const s=turn(start('perish-song'),'perish-song');expect(s.player.fighters[0].perishAt).toBe(3);
 const swapped=switchGymPokemon(s,'player',1);if(swapped.status!=='applied')throw Error('switch blocked');expect(swapped.state.player.fighters[0].perishAt).toBeUndefined();
 let next=s;for(let i=0;i<3;i++)next=turn(next,'basic');
 expect(next.player.fighters[0].hp).toBe(0);expect(next.leader.fighters[0].hp).toBe(0);
});

it('Spite prevents an already-selected paid action when the remaining SP is insufficient',()=>{
 const cost=kantoMoveSpCost(move('tackle'));
 const base=start('spite');
 const party=base.leader;
 const fighters=[...party.fighters] as unknown as [typeof party.fighters[0],typeof party.fighters[1],typeof party.fighters[2]];
 fighters[0]={...fighters[0],sp:cost,lastUsedSkill:'tackle'};
 const r=turn({...base,leader:{...party,fighters}},'spite','tackle');
 expect(r.leader.fighters[0].sp).toBeLessThan(cost);
 expect(r.player.fighters[0].hp).toBe(1000);
});
