import {describe,expect,it} from 'vitest';
import {
  affinityAfterInactivity,affinityIdlePenaltyDays,
  AFFINITY_IDLE_DAY_MS,AFFINITY_LOSS_ON_DEFEAT,AFFINITY_LOSS_ON_DRAW
} from '../src/index.js';
const D=AFFINITY_IDLE_DAY_MS;
describe('D064BG — dinâmica da afinidade',()=>{
  it('concede 48 horas de carência, depois perde 1 ponto diário',()=>{
    expect(affinityIdlePenaltyDays(1000,1000)).toBe(0);
    expect(affinityIdlePenaltyDays(1000,1000+2*D-1)).toBe(0);
    expect(affinityIdlePenaltyDays(1000,1000+2*D)).toBe(1);
    expect(affinityIdlePenaltyDays(1000,1000+3*D)).toBe(2);
    expect(affinityAfterInactivity(70,1000,1000+3*D)).toBe(68);
    expect(affinityAfterInactivity(1,1000,1000+400*D)).toBe(0);
    expect(affinityIdlePenaltyDays(1000,0)).toBe(0);
  });
  it('derrotas/empates têm penalidades explícitas, sem números negativos',()=>{
    expect(AFFINITY_LOSS_ON_DEFEAT).toBe(3);
    expect(AFFINITY_LOSS_ON_DRAW).toBe(1);
    expect(Math.max(0,1-AFFINITY_LOSS_ON_DEFEAT)).toBe(0);
  });
  it('rejeita horas ou afinidade não seguras',()=>{
    expect(()=>affinityIdlePenaltyDays(-1,100)).toThrow();
    expect(()=>affinityAfterInactivity(101,0,100)).toThrow();
    expect(()=>affinityAfterInactivity(NaN,0,100)).toThrow();
  });
});

import {reconcileOnlineAffinity} from '../src/affinity/affinityDynamics.js';
describe('AFF01 — reconciliação online por UID',()=>{
 const initial=JSON.stringify({mode:'normal',coins:42,roster:[{uid:1,affinity:100,affinityLastUsedAt:1000,affinityIdleDaysApplied:0},{uid:2,affinity:80,affinityLastUsedAt:1000,affinityIdleDaysApplied:0}]});
 it('repara âncora com pagamento certificado e desconta somente o Pokémon inativo',()=>{
  const now=1000+3*D;
  const raw=reconcileOnlineAffinity(initial,now,{'1':now-D})!;
  const state=JSON.parse(raw);
  expect(state.roster[0]).toMatchObject({affinity:100,affinityLastUsedAt:now-D,affinityIdleDaysApplied:0});
  expect(state.roster[1]).toMatchObject({affinity:78,affinityIdleDaysApplied:2});
  expect(state.coins).toBe(42);
  expect(reconcileOnlineAffinity(raw,now,{'1':now-D})).toBe(raw);
  expect(JSON.parse(reconcileOnlineAffinity(raw,now+D,{'1':now-D})!).roster.map((p:{affinity:number})=>p.affinity)).toEqual([99,77]);
 });
 it('não perde antes de 48h e não deduz afinidade zero',()=>{
  expect(reconcileOnlineAffinity(initial,1000+2*D-1)).toBe(initial);
  const zero=JSON.stringify({mode:'normal',roster:[{uid:1,affinity:0}]});
  expect(reconcileOnlineAffinity(zero,1000+300*D)).toBe(zero);
 });
});
