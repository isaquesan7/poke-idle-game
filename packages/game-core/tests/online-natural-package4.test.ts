import {it,expect} from 'vitest';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {pokedexLevelMoves} from '../src/catalog/pokedexMoveCatalog.js';
import {KANTO_EXTENDED_SUPPORT} from '../src/catalog/kantoExtendedSupport.js';
import {KANTO_SPECIAL_DAMAGE_MOVES} from '../src/catalog/kantoSpecialDamageMoves.js';
import {KANTO_BATTLE_MOVES} from '../src/combat/kantoBattle.js';
import type {Combatant,KantoMove} from '../src/combat/kantoBattle.js';
import {createGymBattleState,applyGymDamage,switchGymPokemon,gymEffectiveCombatant} from '../src/gyms/gymBattleState.js';
import {gymReplaceFighter} from '../src/gyms/gymEffects.js';
import {resolveGymTurn,gymLegalTurnActions} from '../src/gyms/gymTurn.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
const examples=[[15,30,'pursuit'],[16,47,'mirror-move'],[35,5,'encore'],[37,25,'imprison'],[39,39,'mimic'],[64,30,'future-sight'],[79,1,'curse'],[84,33,'uproar'],[92,33,'destiny-bond'],[120,19,'camouflage'],[137,1,'conversion'],[137,1,'conversion-2']] as const;
const move=(name:string):KantoMove=>KANTO_EXTENDED_SUPPORT[name]??KANTO_SPECIAL_DAMAGE_MOVES[name]??KANTO_BATTLE_MOVES[name]!;
const stats={hp:1000,attack:100,defense:100,specialAttack:100,specialDefense:100,speed:100};
function start(name:string,extra:string[]=[],types:string[]=['normal']){
 const p:Combatant={speciesId:143,name:'Tester',types,level:50,stats,move:move(name),moves:[move(name),...extra.map(move)],rank:0};
 const f:Combatant={speciesId:74,name:'Target',types:['normal'],level:30,stats:{...stats,speed:10},move:move('tackle'),rank:0};
 return createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[f,f,f]);
}
const action=(name:string)=>name==='basic'?{kind:'basic' as const}:{kind:'move' as const,moveName:name};
const turn=(s:ReturnType<typeof start>,name:string,enemy='basic')=>{
 const r=resolveGymTurn(s,action(name),action(enemy),123);
 if(r.status!=='applied')throw Error(r.reason);
 return r.state;
};
it('all twelve skills are legal at FRLG levels and described in Pokédex',()=>{
 for(const [id,level,name] of examples){expect(onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)?.move).toEqual(move(name));expect(kantoMoveSpCost(move(name))).toBeGreaterThan(0);expect(pokedexLevelMoves(id)).toContainEqual(expect.objectContaining({name,learnedAt:level,description:expect.any(String)}));}
});
it('Pursuit hits outgoing opponent before switch',()=>{
 const s=start('pursuit');
 const r=resolveGymTurn(s,action('pursuit'),{kind:'switch',toIndex:1},123);
 if(r.status!=='applied')throw Error(r.reason);
 expect(r.state.leader.activeIndex).toBe(1);expect(r.state.leader.fighters[0].hp).toBeLessThan(1000);expect(r.state.leader.fighters[1].hp).toBe(1000);
});
it('Mimic temporarily replaces a slot and Mirror Move copies damage',()=>{
 const prepare=(name:string)=>gymReplaceFighter(start(name),'leader',f=>({...f,lastUsedSkill:'tackle'}));
 const m=turn(prepare('mimic'),'mimic');expect(gymEffectiveCombatant(m.player.fighters[0]).move.name).toBe('tackle');
 const r=switchGymPokemon(m,'player',1);if(r.status!=='applied')throw Error('switch blocked');
 expect(gymEffectiveCombatant(r.state.player.fighters[0]).move.name).toBe('mimic');
 expect(turn(prepare('mirror-move'),'mirror-move').leader.fighters[0].hp).toBeLessThan(1000);
});
it('Encore limits actions, Imprison blocks common moves, basic remains available',()=>{
 const e=turn(gymReplaceFighter(start('encore'),'leader',f=>({...f,lastUsedSkill:'tackle'})),'encore');
 expect(e.leader.fighters[0].encore?.name).toBe('tackle');expect(gymLegalTurnActions(e,'leader')).not.toContainEqual({kind:'basic'});
 const i=turn(start('imprison',['tackle']),'imprison');expect(gymLegalTurnActions(i,'leader')).not.toContainEqual(action('tackle'));expect(gymLegalTurnActions(i,'leader')).toContainEqual(action('basic'));
});
it('Future Sight schedules side damage, Curse has both branches',()=>{
 const f=turn(start('future-sight'),'future-sight');expect(f.leader.futureSight?.at).toBe(2);expect(f.leader.fighters[0].hp).toBe(1000);
 const next=turn(turn(f,'basic'),'basic');expect(next.leader.futureSight).toBeUndefined();expect(next.leader.fighters[0].hp).toBeLessThan(1000);
 const c=turn(start('curse'),'curse');expect(c.player.fighters[0].effects?.attackBoosts).toBe(1);expect(c.player.fighters[0].effects?.speedDrops).toBe(1);
 const g=turn(start('curse',[],['ghost']),'curse');expect(g.leader.fighters[0].cursed).toBe(true);expect(g.leader.fighters[0].hp).toBe(750);
});
it('Uproar forces continuation and wakes targets; Destiny Bond KOs attacker',()=>{
 const sleeping=gymReplaceFighter(start('uproar'),'leader',f=>({...f,status:'sleep',sleepActions:3}));
 const u=turn(sleeping,'uproar');expect(u.player.fighters[0].pendingAction).toBe('uproar');expect(u.leader.fighters[0].status).toBeNull();
 const d=turn(applyGymDamage(start('destiny-bond'),'player',999),'destiny-bond');expect(d.player.fighters[0].hp).toBe(0);expect(d.leader.fighters[0].hp).toBe(0);
});
it('Type changes use terrain, equipped type, or resistance; switch restores type',()=>{
 const c=turn({...start('camouflage'),regionId:1},'camouflage');expect(gymEffectiveCombatant(c.player.fighters[0]).types).toEqual(['grass']);
 const v=turn(start('conversion',['ember']),'conversion');expect(gymEffectiveCombatant(v.player.fighters[0]).types).toEqual(['fire']);
 const v2=turn(gymReplaceFighter(start('conversion-2'),'player',f=>({...f,lastHitType:'normal'})),'conversion-2');expect(['rock','steel','ghost']).toContain(gymEffectiveCombatant(v2.player.fighters[0]).types[0]);
 const r=switchGymPokemon(v2,'player',1);if(r.status!=='applied')throw Error('switch blocked');expect(gymEffectiveCombatant(r.state.player.fighters[0]).types).toEqual(['normal']);
});
