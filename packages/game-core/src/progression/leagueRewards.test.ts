import {describe,it,expect} from 'vitest';
import {applyLeagueVictoryReward,LEAGUE_CHAMPION_TITLE} from './leagueRewards.js';
import {KANTO_LEAGUE} from '../league/kantoLeague.js';
import type {LeagueAttempt} from '../league/kantoLeague.js';
import {KANTO_GYMS} from '../gyms/kantoGyms.js';
import {grantXp} from './xp.js';
const raw=()=>JSON.stringify({version:1,mode:'normal',coins:100,trainer:{level:88,xp:0},badges:KANTO_GYMS.map(g=>g.id),rankedTitles:['ranked-duelist']});
// Pure settlement boundary fixtures; the PG test exercises the actual motor.
const won=(index:number)=>({index,phase:index===4?'champion':'between',cleared:KANTO_LEAGUE.slice(0,index+1).map(o=>o.id),battle:{outcome:'player-win',player:{fighters:[{hp:1},{hp:0},{hp:0}]},leader:{fighters:[{hp:0},{hp:0},{hp:0}]}}}) as unknown as LeagueAttempt;
describe('LIGA05 first wins',()=>{
 it('awards exactly 250k coins and 19k trainer XP, champion only at Blue, no duplicate payouts',()=>{
  let save=raw(),total=0;
  expect(applyLeagueVictoryReward(save,won(4))).toBeNull();
  for(let i=0;i<5;i++){
   const r=applyLeagueVictoryReward(save,won(i))!;
   expect(r.reward.first).toBe(true);expect(r.reward.titleUnlocked).toBe(i===4);
   total+=r.reward.trainerXp;save=r.raw;
   const replay=applyLeagueVictoryReward(save,won(i))!;
   expect(replay.raw).toBe(save);expect(replay.reward.coins).toBe(0);expect(replay.reward.trainerXp).toBe(0);
  }
  const after=JSON.parse(save),expected=grantXp('trainer',{level:88,xp:0},19000);
  expect(after.coins).toBe(250100);expect(total).toBe(19000);
  expect(after.trainer).toEqual({level:expected.level,xp:expected.xp});
  expect(after.rankedTitles).toEqual(['ranked-duelist',LEAGUE_CHAMPION_TITLE]);
  expect(after.leaguePaid).toEqual(KANTO_LEAGUE.map(o=>o.id));
 });
 it('rejects a loss, forged sequence and invalid account rewards',()=>{
  const bad={...won(0),phase:'defeated'} as LeagueAttempt;
  expect(applyLeagueVictoryReward(raw(),bad)).toBeNull();
  expect(applyLeagueVictoryReward(raw(),{...won(0),cleared:['bruno']})).toBeNull();
  const save=JSON.parse(raw());save.rankedTitles.push(LEAGUE_CHAMPION_TITLE);
  expect(applyLeagueVictoryReward(JSON.stringify(save),won(0))).toBeNull();
 });
});
