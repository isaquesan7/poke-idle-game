/** LIGA05: first victories only. Caller supplies exclusively a server-resolved
 * League attempt under the account save lock. No caller-supplied amount. */
import {KANTO_LEAGUE,leagueUnlocked} from '../league/kantoLeague.js';
import type {LeagueAttempt,LeagueId} from '../league/kantoLeague.js';
import {grantXp} from './xp.js';
import {RANKED_TITLE_STATS} from './rankedTitleStats.js';
export const LEAGUE_CHAMPION_TITLE='league-kanto-champion';
export const LEAGUE_REWARDS=Object.freeze({
 lorelei:{coins:30000,trainerXp:2000},bruno:{coins:35000,trainerXp:2500},
 agatha:{coins:40000,trainerXp:3000},lance:{coins:45000,trainerXp:3500},
 blue:{coins:100000,trainerXp:8000}
} as const);
const natural=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export type LeaguePayout={opponentId:LeagueId;first:boolean;coins:number;trainerXp:number;titleUnlocked:boolean};
export function applyLeagueVictoryReward(raw:string,attempt:LeagueAttempt):{raw:string;reward:LeaguePayout}|null{
 let source:unknown;try{source=JSON.parse(raw);}catch{return null;}
 if(!record(source)||source.version!==1||source.mode!=='normal'||!record(source.trainer)||
  !natural(source.trainer.level)||source.trainer.level<1||source.trainer.level>100||!natural(source.trainer.xp)||
  !natural(source.coins)||!Array.isArray(source.badges)||!leagueUnlocked(source.badges))return null;
 const entry=KANTO_LEAGUE[attempt.index];
 if(!entry||attempt.phase!==(attempt.index===4?'champion':'between')||attempt.battle.outcome!=='player-win'||
  attempt.cleared.length!==attempt.index+1||!attempt.cleared.every((id,i)=>KANTO_LEAGUE[i]?.id===id)||
  !attempt.battle.player.fighters.some(f=>f.hp>0)||attempt.battle.leader.fighters.some(f=>f.hp>0))return null;
 const paid=source.leaguePaid??[];
 const unlocked=source.rankedTitles??[];
 if(!Array.isArray(paid)||paid.length>5||!paid.every((id,i)=>KANTO_LEAGUE[i]?.id===id)||
  !Array.isArray(unlocked)||new Set(unlocked).size!==unlocked.length||
  !unlocked.every(id=>typeof id==='string'&&Object.hasOwn(RANKED_TITLE_STATS,id))||
  (unlocked.includes(LEAGUE_CHAMPION_TITLE)!==paid.includes('blue')))return null;
 if(paid.includes(entry.id))return {raw,reward:{opponentId:entry.id,first:false,coins:0,trainerXp:0,titleUnlocked:false}};
 if(paid.length!==attempt.index)return null;
 const {coins,trainerXp}=LEAGUE_REWARDS[entry.id];
 if(!Number.isSafeInteger(source.coins+coins)||!Number.isSafeInteger(source.trainer.xp+trainerXp))return null;
 const progress=grantXp('trainer',{level:source.trainer.level,xp:source.trainer.xp},trainerXp);
 const titleUnlocked=entry.id==='blue';
 source.coins+=coins;source.trainer.level=progress.level;source.trainer.xp=progress.xp;
 source.leaguePaid=[...paid,entry.id];
 // rankedTitles is the existing direct-Pokémon unlock list. Ranked grants union
 // their own achievements into it, without revoking League titles.
 if(titleUnlocked)source.rankedTitles=[...unlocked,LEAGUE_CHAMPION_TITLE];
 return {raw:JSON.stringify(source),reward:{opponentId:entry.id,first:true,coins,trainerXp,titleUnlocked}};
}
