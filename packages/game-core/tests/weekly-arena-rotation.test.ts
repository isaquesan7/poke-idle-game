import {describe,it,expect} from 'vitest';
import {weeklyArenaRotation,arenaOpponentLevel,arenaTrainingFraction,ARENA_ROTATION_VERSION,ARENA_EXPANDED_ROTATION_VERSION,ARENA_EXPANDED_START_MS} from '../src/progression/weeklyArenaRotation.js';
import {ARENA_WEEK_MS} from '../src/progression/weeklyArena.js';
import {compatibleMachineSpecies} from '../src/catalog/kantoMachineCompatibility.js';
import {kantoMachine} from '../src/catalog/kantoMachines.js';
import {kantoCaptureStartingLevel} from '../src/catalog/kantoEvolution.js';
import {kantoSpecies} from '../src/catalog/kantoSpecies.js';
import {gymTrainedMoves} from '../src/gyms/gymTactics.js';
import {executableMachineMove} from '../src/combat/machineLessonCatalog.js';
import {legacyMoveRankLimits} from '../src/legacy/pokemonMoveReducer.js';
const monday=Date.UTC(2026,10,23,3);
describe('ARENA02: weekly deterministic legal opponent schedule',()=>{
 it('publishes the same preview to every run, with a different schedule next week',()=>{
  const current=weeklyArenaRotation(monday);
  expect(current).not.toBeNull();
  expect(current).toEqual(weeklyArenaRotation(monday));
  expect(current?.opponents.map(x=>x.speciesId)).not.toEqual(weeklyArenaRotation(monday+ARENA_WEEK_MS)?.opponents.map(x=>x.speciesId));
  expect(weeklyArenaRotation(monday+1)).toBeNull();
  expect(arenaOpponentLevel(0)).toBeNull();
  expect(arenaOpponentLevel(41)).toBeNull();
 });
 it('builds 40 increasing opponents across eight weeks, using only legal attacks and existing compatible TM effects',()=>{
  for(let week=0;week<16;week++){
   const schedule=weeklyArenaRotation(monday+week*ARENA_WEEK_MS);
   if(!schedule)throw Error('missing schedule week '+week);
   expect(schedule.version).toBe(schedule.weekStartMs>=ARENA_EXPANDED_START_MS?ARENA_EXPANDED_ROTATION_VERSION:ARENA_ROTATION_VERSION);
   expect(schedule.opponents).toHaveLength(40);
   expect(schedule.opponents.filter(x=>x.guardian).map(x=>x.floor)).toEqual([10,20,30,40]);
   expect(schedule.opponents[0]?.level).toBe(5);
   expect(schedule.opponents[39]?.level).toBe(100);
   expect(new Set(schedule.opponents.map(p=>p.speciesId)).size).toBe(40);
   expect(schedule.opponents.slice(0,5).every(p=>kantoSpecies(p.speciesId)?.evolvesFrom===null)).toBe(true);
   const strength=schedule.opponents.slice(0,35).map(p=>Object.values(kantoSpecies(p.speciesId)!.base).reduce((a,b)=>a+b,0));
   expect(strength).toEqual([...strength].sort((a,b)=>a-b));
   expect(schedule.opponents.slice(15,35).every(p=>!([69,43,16,4,1,7,10,13].includes(p.speciesId)))).toBe(true);
   expect(schedule.opponents[34]?.speciesId).toBe(149);
   expect(schedule.opponents.slice(35,38).map(p=>p.speciesId).sort((a,b)=>a-b)).toEqual([144,145,146]);
   expect(schedule.opponents.slice(38).map(p=>p.speciesId)).toEqual([151,150]);
   expect(schedule.opponents.slice(0,35).every(p=>!kantoSpecies(p.speciesId)?.legendary&&!kantoSpecies(p.speciesId)?.mythical)).toBe(true);
   expect(arenaTrainingFraction(40)).toBe(1);
   for(const [index,p] of schedule.opponents.entries()){
    expect(p.floor).toBe(index+1);
    expect(p.level).toBe(arenaOpponentLevel(p.floor));
    expect(p.level).toBeGreaterThanOrEqual(kantoCaptureStartingLevel(p.speciesId));
    expect(p.name).toBe(kantoSpecies(p.speciesId)?.name);
    expect(p.moves.length).toBeLessThanOrEqual(4);
    expect(new Set(p.moves.map(m=>m.name)).size).toBe(p.moves.length);
    expect(p.moves.some(m=>m.category!=='status'&&m.power>0)).toBe(true);
    expect(p.floor<=20?p.tmIds.length===0:p.tmIds.length>0).toBe(true);
    const native=gymTrainedMoves(p.speciesId,p.level,undefined,schedule.version===ARENA_EXPANDED_ROTATION_VERSION).map(m=>m.name);
    const lessons=p.tmIds.map(id=>{
     const tm=kantoMachine(id)!;
     expect(compatibleMachineSpecies(id)).toContain(p.speciesId);
     expect(executableMachineMove(tm.moveName)).not.toBeNull();
     expect(p.moves.map(m=>m.name)).toContain(tm.moveName);
     return tm.moveName;
    });
    expect(p.moves.every(m=>native.includes(m.name)||lessons.some(name=>name===m.name))).toBe(true);
    expect(lessons.every(n=>!['roar','secret-power','sunny-day','rain-dance','sandstorm','hail'].includes(n))).toBe(true);
    const limits=legacyMoveRankLimits(p.level);
    expect(Object.values(p.ranks).reduce((a,b)=>a+b,0)).toBeLessThanOrEqual(limits.skillPoints);
    expect(Object.values(p.ranks).every(rank=>Number.isInteger(rank)&&rank>=0&&rank<=limits.maxRankPerMove)).toBe(true);
   }
  }
 });
});

describe('Hard rotation',()=>{it('contains 10 fully evolved endgame opponents, actual Mega forms and compatible effects',()=>{
 for(let week=0;week<8;week++){
 const schedule=weeklyArenaRotation(monday+week*ARENA_WEEK_MS,'hard')!;expect(schedule.opponents).toHaveLength(10);
 expect(schedule.opponents.filter(p=>p.megaForm)).toHaveLength(4);expect(schedule.opponents.at(-1)?.speciesId).toBe(150);
 for(const p of schedule.opponents){expect(p.level).toBe(100);expect(p.effectTmId).toBeDefined();expect(p.tmIds).toContain(p.effectTmId);expect(compatibleMachineSpecies(p.effectTmId!)).toContain(p.speciesId);expect(p.moves.map(m=>m.name)).toContain(kantoMachine(p.effectTmId!)?.moveName);expect(p.moves.some(m=>m.category!=='status'&&m.power>0)).toBe(true);}
 }
});});

it('changes native catalogue only at Brasília weekly reset in both modes',()=>{
 for(const mode of ['normal','hard'] as const){
  const previous=weeklyArenaRotation(ARENA_EXPANDED_START_MS-ARENA_WEEK_MS,mode)!;
  const next=weeklyArenaRotation(ARENA_EXPANDED_START_MS,mode)!;
  expect(previous.version).toBe(ARENA_ROTATION_VERSION);
  expect(next.version).toBe(ARENA_EXPANDED_ROTATION_VERSION);
  expect(next).toEqual(weeklyArenaRotation(ARENA_EXPANDED_START_MS,mode));
  expect(next.opponents).toHaveLength(mode==='normal'?40:10);
  expect(next.opponents.every(p=>p.moves.every(m=>m.name!=='teleport'))).toBe(true);
 }
});
