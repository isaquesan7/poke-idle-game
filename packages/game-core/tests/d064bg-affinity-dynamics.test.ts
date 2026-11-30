import {describe,expect,it} from 'vitest';
import {affinityAfterInactivity,affinityIdlePenaltyDays,AFFINITY_IDLE_DAY_MS,AFFINITY_IDLE_LOSS_PER_DAY,AFFINITY_LOSS_ON_DEFEAT,AFFINITY_LOSS_ON_DRAW} from '../src/index.js';
import {reconcileOnlineAffinity} from '../src/affinity/affinityDynamics.js';
const D=AFFINITY_IDLE_DAY_MS;
describe('D064BG/AFF02 — dinâmica da afinidade',()=>{
 it('concede 24 horas de carência, depois perde 5 pontos por dia, zero em 20 dias',()=>{
  expect(AFFINITY_IDLE_LOSS_PER_DAY).toBe(5);
  expect(affinityIdlePenaltyDays(1000,1000+D-1)).toBe(0);
  expect(affinityIdlePenaltyDays(1000,1000+D)).toBe(1);
  expect(affinityIdlePenaltyDays(1000,1000+3*D)).toBe(3);
  expect(affinityAfterInactivity(70,1000,1000+3*D)).toBe(55);
  expect(affinityAfterInactivity(100,1000,1000+20*D-1)).toBe(5);
  expect(affinityAfterInactivity(100,1000,1000+20*D)).toBe(0);
  expect(affinityAfterInactivity(1,1000,1000+400*D)).toBe(0);
  expect(affinityIdlePenaltyDays(1000,0)).toBe(0);
 });
 it('preserva derrota e empate',()=>{expect(AFFINITY_LOSS_ON_DEFEAT).toBe(3);expect(AFFINITY_LOSS_ON_DRAW).toBe(1);});
 it('rejeita horas ou afinidade não seguras',()=>{
  expect(()=>affinityIdlePenaltyDays(-1,100)).toThrow();
  expect(()=>affinityAfterInactivity(101,0,100)).toThrow();
  expect(()=>affinityAfterInactivity(NaN,0,100)).toThrow();
 });
});
describe('AFF01/AFF02 — reconciliação online por UID',()=>{
 const initial=JSON.stringify({mode:'normal',coins:42,roster:[{uid:1,affinity:100,affinityLastUsedAt:1000,affinityIdleDaysApplied:0},{uid:2,affinity:80,affinityLastUsedAt:1000,affinityIdleDaysApplied:0}]});
 it('recupera âncora certificada e desconta apenas os dias efetivamente vencidos',()=>{
  const now=1000+3*D,paid=now-D/2;
  const raw=reconcileOnlineAffinity(initial,now,{'1':paid})!;
  const state=JSON.parse(raw);
  expect(state.roster[0]).toMatchObject({affinity:100,affinityLastUsedAt:paid,affinityIdleDaysApplied:0});
  expect(state.roster[1]).toMatchObject({affinity:65,affinityIdleDaysApplied:3});
  expect(state.coins).toBe(42);
  expect(reconcileOnlineAffinity(raw,now,{'1':paid})).toBe(raw);
  expect(JSON.parse(reconcileOnlineAffinity(raw,now+D,{'1':paid})!).roster.map((p:{affinity:number})=>p.affinity)).toEqual([95,60]);
 });
 it('não perde antes de 24h e não deduz afinidade zero',()=>{
  expect(reconcileOnlineAffinity(initial,1000+D-1)).toBe(initial);
  const zero=JSON.stringify({mode:'normal',roster:[{uid:1,affinity:0}]});
  expect(reconcileOnlineAffinity(zero,1000+300*D)).toBe(zero);
 });
});
