import {describe,it,expect} from 'vitest';
import {KANTO_GYMS} from '../src/gyms/kantoGyms.js';
import {KANTO_LEAGUE,LEAGUE_RECOVERY_PERCENT,leagueUnlocked,prepareLeagueOpponent,startLeagueAttempt,stepLeagueAttempt,advanceLeagueAttempt,abandonLeagueAttempt} from '../src/league/kantoLeague.js';
import type {LeagueAttempt,LeagueSlot,LeagueTrio} from '../src/league/kantoLeague.js';
import {legacyMoveRankLimits} from '../src/legacy/pokemonMoveReducer.js';
const badges=KANTO_GYMS.map(g=>g.id);
const team=prepareLeagueOpponent('blue').map((combatant,i)=>({uid:i+1,combatant})) as unknown as LeagueTrio<LeagueSlot>;
function fixture():LeagueAttempt{
 const a=startLeagueAttempt(badges,team,123);
 const [f,g,h]=a.battle.player.fighters;
 return {...a,phase:'between',cleared:['lorelei'],battle:{...a.battle,outcome:'player-win',player:{...a.battle.player,fighters:[
  {...f,hp:0,sp:0},{...g,hp:1,sp:1,status:'burn',focusUses:2,retreatRecoveriesUsed:1},{...h,hp:h.combatant.stats.hp,sp:h.maxSp}
 ],voluntarySwitchesUsed:3}}};
}
describe('LIGA02 — progressão pura candidata',()=>{
 it('exige as oito insígnias distintas, sem exigência de nível ou Arena',()=>{
  expect(leagueUnlocked(badges)).toBe(true);
  expect(leagueUnlocked(badges.slice(0,7))).toBe(false);
  expect(leagueUnlocked([...badges.slice(0,7),badges[0]!])).toBe(false);
  expect(leagueUnlocked([...badges,'invalid'])).toBe(false);
  expect(()=>startLeagueAttempt(badges.slice(0,7),team,1)).toThrow();
  expect(()=>startLeagueAttempt(badges,[team[0],team[0],team[2]],1)).toThrow();
  expect(()=>startLeagueAttempt(badges,team,-1)).toThrow();
 });
 it('cinco trios válidos com ranks e níveis legais',()=>{
  expect(KANTO_LEAGUE.map(e=>e.id)).toEqual(['lorelei','bruno','agatha','lance','blue']);
  for(const entry of KANTO_LEAGUE){
   const opponents=prepareLeagueOpponent(entry.id);
   expect(opponents).toHaveLength(3);
   expect(opponents.map(p=>[p.speciesId,p.level])).toEqual(entry.team);
   for(const p of opponents){
    const limits=legacyMoveRankLimits(p.level),ranks=Object.values(p.ranks??{});
    expect(ranks.reduce((a,b)=>a+b,0)).toBeLessThanOrEqual(limits.skillPoints);
    expect(ranks.every(rank=>rank<=limits.maxRankPerMove)).toBe(true);
    expect(p.moves?.length).toBeGreaterThan(0);
   }
  }
 });
 it('mantém equipe e KO, recupera 75% apenas dos vivos, reseta cotas e status',()=>{
  const before=fixture(),after=advanceLeagueAttempt(before);
  const [f,g,h]=after.battle.player.fighters;
  expect(LEAGUE_RECOVERY_PERCENT).toBe(75);
  expect(after.phase).toBe('battle');expect(after.index).toBe(1);
  expect(after.cleared).toEqual(['lorelei']);expect(after.seed).toBe(before.seed);
  expect(f.hp).toBe(0);expect(f.sp).toBe(0);
  expect(g.hp).toBe(Math.min(g.combatant.stats.hp,1+Math.floor(g.combatant.stats.hp*.75)));
  expect(g.sp).toBe(Math.min(g.maxSp,1+Math.floor(g.maxSp*.75)));
  expect(g.status).toBeNull();expect(g.focusUses).toBe(0);expect(g.retreatRecoveriesUsed).toBe(0);
  expect(h.hp).toBe(h.combatant.stats.hp);expect(h.sp).toBe(h.maxSp);
  expect(after.battle.player.activeIndex).toBe(1);expect(after.battle.player.voluntarySwitchesUsed).toBe(0);
  expect(after.battle.player.fighters.map(p=>p.uid)).toEqual([1,2,3]);
  expect(after.battle.player.fighters.map(p=>p.combatant)).toEqual(team.map(p=>p.combatant));
  expect(before.battle.player.fighters[1].hp).toBe(1);
  expect(()=>advanceLeagueAttempt(after)).toThrow();
 });
 it('não avança durante combate, em derrota, após abandono ou campeão',()=>{
  const initial=startLeagueAttempt(badges,team,321),between=fixture();
  expect(()=>advanceLeagueAttempt(initial)).toThrow();
  expect(()=>advanceLeagueAttempt({...between,phase:'defeated'})).toThrow();
  expect(()=>advanceLeagueAttempt({...between,cleared:['bruno']})).toThrow();
  const abandoned=abandonLeagueAttempt(between);
  expect(abandoned.phase).toBe('abandoned');
  expect(()=>stepLeagueAttempt(abandoned)).toThrow();
  expect(()=>advanceLeagueAttempt(abandoned)).toThrow();
  const champion={...between,phase:'champion',index:4,cleared:KANTO_LEAGUE.map(e=>e.id)} as const;
  expect(()=>advanceLeagueAttempt(champion)).toThrow();
  expect(()=>abandonLeagueAttempt(champion)).toThrow();
 });
 it('executa o motor real e produz sequência determinística de frames',()=>{
  const a=startLeagueAttempt(badges,team,456);
  const first=stepLeagueAttempt(a);
  expect(first).toEqual(stepLeagueAttempt(a));
  expect(first.log.length).toBe(first.frames.length);
  expect(first.log.length).toBe(first.snapshots.length);
  expect(first.attempt.index).toBe(0);
 });
});
