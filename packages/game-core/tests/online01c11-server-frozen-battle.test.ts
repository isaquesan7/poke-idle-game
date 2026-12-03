import {describe,expect,it} from 'vitest';
import {onlineWildMoveLoadout} from '../src/combat/onlineWildMoveLoadout.js';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {createFrozenWildTurnSession} from '../src/combat/serverWildTurnSession.js';
import {legalFrozenWildTurnActions,quoteFrozenTeleportEscape,chooseFrozenWildPlayerAction,resolveFrozenWildTurn} from '../src/combat/serverWildTurnResolver.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
import {
  canonicalFrozenCombatants,previewFrozenWildBattle,
  KANTO_BATTLE_SPECIES,kantoWildMoveLoadout,simulateKantoBattle,
  pokemonFinalStats,pokemonOwnStats,zeroStats
} from '../src/index.js';
import type {ServerBattleSnapshotV1} from '../src/index.js';

const blank=()=>({hp:0,attack:0,defense:0,specialAttack:0,specialDefense:0,speed:0});
const fresh=():ServerBattleSnapshotV1=>({
  version:1,regionId:1,
  trainer:{equipped:{},title:'aprendiz',wins:0,seen:[4],badges:[],inventory:{version:1 as const,gear:[],extraBagSlots:0},level:1,manual:blank()},
  activePokemon:{uid:1,speciesId:4,level:1,affinity:0,manual:blank(),moveName:'scratch'},
  opponent:{speciesId:10,level:2}
});
describe('ONLINE-01C-11 — canonical frozen PvE adapter (no grants)',()=>{
 it('builds exactly the catalog stats, move legality and fair wild AI',()=>{
   const pair=canonicalFrozenCombatants(fresh());
   expect(pair).not.toBeNull();
   const p=pair!.player,w=pair!.wild;
   expect(p.speciesId).toBe(4);
   expect(p.move.name).toBe('scratch');
   expect(p.stats).toEqual(pokemonFinalStats(
     KANTO_BATTLE_SPECIES[4]!.base,1,blank(),{...blank(),hp:1},0));
   expect(w.speciesId).toBe(10);
   expect(w.stats).toEqual(pokemonOwnStats(
     KANTO_BATTLE_SPECIES[10]!.base,2,zeroStats()));
   expect(w.moves).toEqual(kantoWildMoveLoadout(
     10,2,KANTO_BATTLE_SPECIES[10]!.move));
   expect(w.rank).toBe(0);
 });
 it('reuses the exact official battle engine and strips legacy automatic capture',()=>{
   const input=fresh();
   const pair=canonicalFrozenCombatants(input)!;
   const canonical=simulateKantoBattle(pair.player,pair.wild,2026);
   const preview=previewFrozenWildBattle(input,2026)!;
   expect(preview.outcome).toBe(canonical.outcome);
   expect(preview.frames.length).toBe(preview.log.length);
   expect(preview.log.filter(line=>line.startsWith('Captura! '))).toEqual([]);
   expect(preview.log.some(line=>line.includes('Recompensas de combate recebidas'))).toBe(false);
   expect(preview.frames).toEqual(canonical.frames.filter((frame,index)=>
     !canonical.log[index]?.startsWith('Captura! ')));
   expect(preview.playerRemainingHp).toBe(canonical.playerRemainingHp);
   expect(preview.wildRemainingSp).toBe(canonical.wildRemainingSp);
   expect(preview).toEqual(previewFrozenWildBattle(input,2026));
   for(let seed=0;seed<50;seed++){
     const sample=previewFrozenWildBattle(input,seed)!;
     expect(sample.frames.length).toBe(sample.log.length);
     expect(sample.log.some(line=>line.startsWith('Captura! ')||
       line.includes('Recompensas de combate recebidas'))).toBe(false);
   }
   expect(Object.keys(preview)).not.toContain('captured');
   expect(Object.keys(preview)).not.toContain('affinityGain');
   expect(Object.keys(preview)).not.toContain('coins');
   expect(Object.keys(preview)).not.toContain('seed');
 });
 it('rejects forgery: future move, impossible level/budget and injected stats',()=>{
   expect(canonicalFrozenCombatants({...fresh(),regionId:8})).toBeNull();
   expect(canonicalFrozenCombatants({...fresh(),opponent:{speciesId:150,level:100}})).toBeNull();
   expect(canonicalFrozenCombatants({...fresh(),activePokemon:{
     ...fresh().activePokemon,moveName:'hyper-beam'}})).toBeNull();
   expect(canonicalFrozenCombatants({...fresh(),trainer:{
     level:1,manual:{...blank(),attack:1}}})).toBeNull();
   expect(canonicalFrozenCombatants({...fresh(),activePokemon:{
     ...fresh().activePokemon,level:1,manual:{...blank(),hp:1}}})).toBeNull();
   expect(canonicalFrozenCombatants({...fresh(),activePokemon:{
     ...fresh().activePokemon,stats:{hp:1000000}}})).not.toBeNull();
   // Unknown properties cannot influence validated canonical combatants.
   expect(canonicalFrozenCombatants({...fresh(),activePokemon:{
     ...fresh().activePokemon,stats:{hp:1000000}}})).toEqual(
     canonicalFrozenCombatants(fresh()));
   expect(previewFrozenWildBattle(fresh(),-1)).toBeNull();
   expect(previewFrozenWildBattle(fresh(),2**32)).toBeNull();
 });
 it('freezes per-slot ranks with zero fallback and rejects forged budgets',()=>{
   const input={...fresh(),version:2,activePokemon:{...fresh().activePokemon,level:30,
     moveNames:['scratch','ember','growl'],upgrades:{scratch:4,ember:2}}};
   const pair=canonicalFrozenCombatants(input)!;
   expect(pair.player.rank).toBe(4);
   expect(pair.player.ranks).toEqual({scratch:4,ember:2,growl:0});
   expect(pair.wild.rank).toBe(0);
   const bad=(upgrades:unknown)=>canonicalFrozenCombatants({...input,activePokemon:{...input.activePokemon,upgrades}});
   expect(bad({scratch:5})).toBeNull();
   expect(bad({scratch:4,ember:3})).toBeNull();
   expect(bad({growl:1})).toBeNull();
   expect(bad({'hyper-beam':1})).toBeNull();
   expect(canonicalFrozenCombatants({...fresh(),activePokemon:{...fresh().activePokemon,upgrades:{scratch:1}}})).toBeNull();
   const primaryOnly=canonicalFrozenCombatants({...input,activePokemon:{...input.activePokemon,upgrades:{scratch:4}}})!;
   expect(primaryOnly.player.ranks).toEqual({scratch:4,ember:0,growl:0});
   const legacy=canonicalFrozenCombatants({...input,activePokemon:{...input.activePokemon,upgrades:undefined}})!;
   expect(legacy.player.rank).toBe(0);
   expect(legacy.player.ranks).toBeUndefined();
 });
 it('accepts legal FRLG learned attacks and computes player investment bonuses',()=>{
   const input={...fresh(),trainer:{...fresh().trainer,level:2,manual:{...blank(),hp:1}},
     activePokemon:{...fresh().activePokemon,level:7,moveName:'ember'}};
   const pair=canonicalFrozenCombatants(input);
   expect(pair).not.toBeNull();
   expect(pair!.player.move.name).toBe('ember');
   expect(pair!.player.stats.hp).toBeGreaterThan(0);
   expect(pair!.player.stats.hp).toBeGreaterThanOrEqual(
     pokemonOwnStats(KANTO_BATTLE_SPECIES[4]!.base,7,blank()).hp);
   expect(previewFrozenWildBattle(input,148)).not.toBeNull();
 });
});

it('mastery only scales the final six player stats, never the wild opponent',()=>{
 const f=fresh(),input={...f,activePokemon:{...f.activePokemon,level:100}};
 const plain=canonicalFrozenCombatants(input)!;
 const master=canonicalFrozenCombatants({...input,masteryPoints:{'4':100}})!;
 expect(master.player.stats).toEqual(Object.fromEntries(Object.entries(plain.player.stats).map(([k,v])=>[k,Math.floor(v*103/100)])));
 expect(master.wild).toEqual(plain.wild);
 expect(canonicalFrozenCombatants({...input,masteryPoints:{'4':101}})).toBeNull();
});

it('MOVES03: Teleport is a manual regional escape, never a normal turn or payout',()=>{
 const input={...fresh(),version:2,activePokemon:{...fresh().activePokemon,speciesId:63,level:10,moveName:'tackle',moveNames:['tackle','teleport']}};
 const state=createFrozenWildTurnSession(input)!;
 expect(state).not.toBeNull();
 expect(legalFrozenWildTurnActions(input,state)).toContainEqual({kind:'move',moveName:'teleport'});
 const quote=quoteFrozenTeleportEscape(input,state)!;
 expect(quote.outcome).toBe('escaped');
 expect(quote.player.sp).toBe(state.player.sp-kantoMoveSpCost(canonicalFrozenCombatants(input)!.player.moves![1]!));
 expect(quote.player.hp).toBe(state.player.hp);
 expect(quote.wild).toEqual(state.wild);
 expect(quote.nextActions).toEqual([]);
 expect(quoteFrozenTeleportEscape(input,{...state,player:{...state.player,sp:0}})).toBeNull();
 expect(quoteFrozenTeleportEscape(input,{...state,phase:'resolved'})).toBeNull();
 expect(quoteFrozenTeleportEscape(fresh(),createFrozenWildTurnSession(fresh()))).toBeNull();
 expect(chooseFrozenWildPlayerAction(input,state)).not.toEqual({kind:'move',moveName:'teleport'});
 expect(resolveFrozenWildTurn(input,state,{kind:'move',moveName:'teleport'},1)).toEqual({status:'blocked',reason:'regional-escape-only'});
 expect(previewFrozenWildBattle(input,1)).toBeNull();
});

it('MOVES08: regional Transform keeps frozen identity and verifies copied moves after restart',()=>{
 const input={...fresh(),version:2,activePokemon:{...fresh().activePokemon,speciesId:132,level:100,moveName:'transform',moveNames:['transform']}};
 const state=createFrozenWildTurnSession(input)!;
 expect(state).not.toBeNull();
 const result=resolveFrozenWildTurn(input,state,{kind:'move',moveName:'transform'},17);
 expect(result?.status).toBe('applied');
 if(result?.status!=='applied')throw Error('Regional Transform rejected');
 const next=JSON.parse(JSON.stringify(result.turnState));
 expect(next.player.speciesId).toBe(132);
 expect(next.engine.player.fighters[0].combatant.speciesId).toBe(132);
 expect(next.engine.player.fighters[0].transformation.copiedSpeciesId).toBe(input.opponent.speciesId);
 const copied=next.engine.player.fighters[0].transformation.moves[0].name;
 expect(legalFrozenWildTurnActions(input,next)).toContainEqual({kind:'move',moveName:copied});
 const forged=JSON.parse(JSON.stringify(next));
 forged.engine.player.fighters[0].transformation.stats.attack+=1;
 expect(legalFrozenWildTurnActions(input,forged)).toBeNull();
 expect(legalFrozenWildTurnActions(input,next)).not.toContainEqual({kind:'move',moveName:'transform'});
});


it('MOVES10: wild turn loadouts are deterministic, level-legal and never auto-equip Teleport',()=>{
 for(let species=1;species<=151;species++)for(const level of [1,10,30,50,100]){
  const fallback=KANTO_BATTLE_SPECIES[species]!.move;
  const moves=onlineWildMoveLoadout(species,level,fallback);
  const legal=new Set(onlineNativeLevelMoves(species,level).map(e=>e.move.name));
  expect(moves.length).toBeGreaterThan(0);
  expect(moves.length).toBeLessThanOrEqual(4);
  expect(new Set(moves.map(m=>m.name)).size).toBe(moves.length);
  expect(moves.every(m=>m.name!=='teleport'&&(legal.has(m.name)||m.name===fallback.name))).toBe(true);
  expect(moves.some(m=>m.category!=='status')).toBe(true);
  expect(onlineWildMoveLoadout(species,level,fallback)).toEqual(moves);
 }
 expect(onlineWildMoveLoadout(132,10,KANTO_BATTLE_SPECIES[132]!.move).map(m=>m.name)).toContain('transform');
 expect(onlineWildMoveLoadout(64,30,KANTO_BATTLE_SPECIES[64]!.move).map(m=>m.name)).toContain('psybeam');
});
it('MOVES10: new regional snapshots freeze the expanded enemy slots and exclude legacy preview',()=>{
 const input={...fresh(),opponent:{speciesId:132,level:10},wildLoadoutVersion:1 as const};
 const pair=canonicalFrozenCombatants(input)!;
 expect(pair.wild.moves?.map(m=>m.name)).toContain('transform');
 expect(createFrozenWildTurnSession(input)?.wild.equippedMoves).toEqual(pair.wild.moves?.map(m=>m.name));
 expect(previewFrozenWildBattle(input,1)).toBeNull();
 expect(canonicalFrozenCombatants({...input,wildLoadoutVersion:3})).toBeNull();
 expect(canonicalFrozenCombatants({...fresh(),opponent:input.opponent})?.wild.moves).toEqual(kantoWildMoveLoadout(132,10,KANTO_BATTLE_SPECIES[132]!.move));
});

it('MOVES16: new wild snapshots may equip Teleport, old snapshots remain identical',()=>{
 const base=fresh();
 const old={...base,regionId:3,trainer:{...base.trainer,level:12},opponent:{speciesId:63,level:25},wildLoadoutVersion:1 as const};
 const input={...old,wildLoadoutVersion:2 as const};
 const initial=createFrozenWildTurnSession(input)!;
 expect(initial.wild.equippedMoves).toContain('teleport');
 expect(createFrozenWildTurnSession(old)?.wild.equippedMoves).not.toContain('teleport');
 expect(onlineWildMoveLoadout(63,25,KANTO_BATTLE_SPECIES[63]!.move,true)).toHaveLength(2);
 expect(previewFrozenWildBattle(input,1)).toBeNull();
});
