/** ARENA01 candidate: pure weekly calendar and capped sequential rewards.
 * No clock read, persistence, battle, public writer or item grant. Caller must
 * obtain time from the trusted server/database and certify a real victory.
 * Brasília UTC-03:00 fixed game calendar, Monday 00:00 = 03:00 UTC.
 */
export const ARENA_FLOORS=40;
export const ARENA_HARD_FLOORS=10;
export type ArenaMode='normal'|'hard';
export function arenaFloorCount(mode:ArenaMode){return mode==='hard'?ARENA_HARD_FLOORS:ARENA_FLOORS;}
export const ARENA_WEEK_MS=7*24*60*60*1000;
const MONDAY_ANCHOR=Date.UTC(1970,0,5,3);
export const ARENA_WEEKLY_POINTS_CAP=100;
export function arenaWeek(nowMs:number){
 if(!Number.isSafeInteger(nowMs)||nowMs<MONDAY_ANCHOR||nowMs>8.64e15-ARENA_WEEK_MS)return null;
 const startMs=MONDAY_ANCHOR+Math.floor((nowMs-MONDAY_ANCHOR)/ARENA_WEEK_MS)*ARENA_WEEK_MS;
 return {startMs,endMs:startMs+ARENA_WEEK_MS};
}
export function arenaFloorPoints(floor:number,mode:ArenaMode='normal'):number|null{
 return Number.isSafeInteger(floor)&&floor>=1&&floor<=arenaFloorCount(mode)?mode==='hard'?10:Math.ceil(floor/10):null;
}
export function arenaEarnedPoints(cleared:number,mode:ArenaMode='normal'):number|null{
 if(!Number.isSafeInteger(cleared)||cleared<0||cleared>arenaFloorCount(mode))return null;
 let sum=0;for(let i=1;i<=cleared;i++)sum+=arenaFloorPoints(i,mode)!;
 return sum;
}
/** The weekly reward watermark and current run are distinct. A run may replay
 * paid floors, but only a new weekly record is eligible for ANY reward. */
export interface ArenaRun {
 readonly id:string;
 readonly team:readonly number[];
 readonly cleared:number;
 /** Only members defeated in this attempt. Absent on older active runs. */
 readonly defeated?:readonly number[];
}
export interface ArenaWeeklyProgress {
 readonly weekStartMs:number;
 readonly paidThrough:number;
 readonly run:ArenaRun|null;
}
const validTeam=(team:unknown):team is readonly number[]=>Array.isArray(team)&&team.length===3&&
 team.every(uid=>Number.isSafeInteger(uid)&&uid>0)&&new Set(team).size===3;
const validId=(id:unknown):id is string=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(id);
function validProgress(prior:ArenaWeeklyProgress,weekStartMs:number,mode:ArenaMode){
 if(!prior||typeof prior!=='object'||arenaWeek(prior.weekStartMs)?.startMs!==prior.weekStartMs||
    prior.weekStartMs>weekStartMs||arenaEarnedPoints(prior.paidThrough,mode)===null)return false;
 const run=prior.run;
 return run===null||!!run&&validId(run.id)&&validTeam(run.team)&&
  arenaEarnedPoints(run.cleared,mode)!==null&&run.cleared<arenaFloorCount(mode)&&
  run.cleared<=prior.paidThrough&&prior.paidThrough<arenaFloorCount(mode)&&
  (run.defeated===undefined||Array.isArray(run.defeated)&&run.defeated.length<3&&new Set(run.defeated).size===run.defeated.length&&run.defeated.every(uid=>run.team.includes(uid)));
}
export function arenaWeeklyProjection(nowMs:number,prior:ArenaWeeklyProgress|null,mode:ArenaMode='normal'){
 const week=arenaWeek(nowMs);if(!week)return null;
 if(prior!==null&&!validProgress(prior,week.startMs,mode))return null;
 const current=prior?.weekStartMs===week.startMs?prior:null;
 const paidThrough=current?.paidThrough??0,run=current?.run??null;
 return {...week,paidThrough,run,nextFloor:run?run.cleared+1:null,
  earned:arenaEarnedPoints(paidThrough,mode)!,cap:ARENA_WEEKLY_POINTS_CAP,
  complete:paidThrough===arenaFloorCount(mode)};
}
/** Team and run ID must come from the authoritative save/server respectively.
 * A fresh run always starts at floor 1. An active run must be ended first. */
export function startArenaRun(nowMs:number,prior:ArenaWeeklyProgress|null,id:string,team:readonly number[],mode:ArenaMode='normal'){
 const view=arenaWeeklyProjection(nowMs,prior,mode);
 if(!view||!validId(id)||!validTeam(team))return {status:'invalid'} as const;
 if(view.complete)return {status:'weekly-complete'} as const;
 if(view.run)return {status:'run-active'} as const;
 const next:ArenaWeeklyProgress={weekStartMs:view.startMs,paidThrough:view.paidThrough,
  run:{id,team:[...team],cleared:0,defeated:[]}};
 return {status:'ok',next} as const;
}
export function abandonArenaRun(nowMs:number,prior:ArenaWeeklyProgress|null,runId:string,mode:ArenaMode='normal'){
 const view=arenaWeeklyProjection(nowMs,prior,mode);
 if(!view)return {status:'invalid'} as const;
 if(!view.run||view.run.id!==runId)return {status:'stale-run'} as const;
 const next:ArenaWeeklyProgress={weekStartMs:view.startMs,paidThrough:view.paidThrough,run:null};
 return {status:'ok',next} as const;
}
/** Preview only: no client-selected opponent, no outside-team UID or skipped
 * floor. The future writer must enforce the real save and run identity. */
export function quoteArenaFloor(nowMs:number,prior:ArenaWeeklyProgress|null,weekStartMs:number,runId:string,floor:number,uid:number,mode:ArenaMode='normal'){
 const view=arenaWeeklyProjection(nowMs,prior,mode);
 if(!view||arenaFloorPoints(floor,mode)===null||!Number.isSafeInteger(uid)||uid<=0)return {status:'invalid'} as const;
 if(weekStartMs!==view.startMs)return {status:'stale-week'} as const;
 if(!view.run||view.run.id!==runId)return {status:'stale-run'} as const;
 if(floor!==view.nextFloor)return {status:'locked-floor'} as const;
 if(!view.run.team.includes(uid))return {status:'outside-team'} as const;
 if(view.run.defeated?.includes(uid))return {status:'defeated-member'} as const;
 const firstClear=floor>view.paidThrough;
 return {status:'ok',floor,uid,firstClear,points:firstClear?arenaFloorPoints(floor,mode)!:0} as const;
}
/** PRIVATE pure transition, not an HTTP command. Outcome must be derived from
 * a certified server battle and committed with XP, gold, points and receipt
 * under one lock. Loss/draw eliminate the selected member, not the team.
 * Reattempt the same floor with a survivor; no rewards on replayed floors. */
export function settleCertifiedArenaFloor(nowMs:number,prior:ArenaWeeklyProgress|null,weekStartMs:number,runId:string,floor:number,uid:number,outcome:'win'|'loss'|'draw',mode:ArenaMode='normal'){
 const q=quoteArenaFloor(nowMs,prior,weekStartMs,runId,floor,uid,mode);
 if(q.status!=='ok')return q;
 if(!['win','loss','draw'].includes(outcome))return {status:'invalid'} as const;
 const view=arenaWeeklyProjection(nowMs,prior,mode)!;
 const won=outcome==='win',rewardEligible=won&&q.firstClear;
 const paidThrough=rewardEligible?floor:view.paidThrough;
 const defeated=[...(view.run!.defeated??[]),...(won?[]:[uid])];
 const run=won?(floor<arenaFloorCount(mode)?{...view.run!,cleared:floor,defeated}:null):defeated.length<3?{...view.run!,defeated}:null;
 const next:ArenaWeeklyProgress={weekStartMs:view.startMs,paidThrough,run};
 return {status:'ok',outcome,floor,defeated,runEnded:run===null,rewardEligible,points:rewardEligible?q.points:0,
  earned:arenaEarnedPoints(paidThrough,mode)!,next} as const;
}
