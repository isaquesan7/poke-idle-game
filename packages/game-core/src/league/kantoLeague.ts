/** LIGA02 — pure, server-owned candidate. No save/API/writer or grants. */
import type {Combatant} from '../combat/kantoBattle.js';
import {kantoSpecies} from '../catalog/kantoSpecies.js';
import {KANTO_GYMS} from '../gyms/kantoGyms.js';
import {prepareGymLeader,gymTrainedMoves,gymPokemonTraining,gymOpponentRanks,GYM_LEADER_TITLE} from '../gyms/gymTactics.js';
import {trainerTotals} from '../stats/trainer.js';
import {pokemonFinalStats} from '../stats/pokemon.js';
import {createGymBattleState} from '../gyms/gymBattleState.js';
import type {GymBattleState,GymFighterState} from '../gyms/gymBattleState.js';
import {gymChooseAiAction} from '../gyms/gymAiTurn.js';
import {resolveGymTurn} from '../gyms/gymTurn.js';

export type LeagueTrio<T>=readonly [T,T,T];
export type LeagueSlot=Readonly<{uid:number;combatant:Combatant}>;
export const LEAGUE_RECOVERY_PERCENT=100;
export const KANTO_LEAGUE=Object.freeze([
 {id:'lorelei',name:'Lorelei',trainer:88,profile:2,team:[[87,85],[91,86],[131,88]]},
 {id:'bruno',name:'Bruno',trainer:90,profile:8,team:[[95,87],[106,89],[68,90]]},
 {id:'agatha',name:'Agatha',trainer:93,profile:5,team:[[42,89],[93,91],[94,93]]},
 {id:'lance',name:'Lance',trainer:96,profile:8,team:[[130,92],[142,94],[149,96]]},
 {id:'blue',name:'Blue',trainer:100,profile:8,team:[[59,96],[103,98],[9,100]]}
] as const);
export type LeagueId=typeof KANTO_LEAGUE[number]['id'];
export function leagueUnlocked(badges:readonly string[]):boolean{
 return Array.isArray(badges)&&badges.length===KANTO_GYMS.length&&
  KANTO_GYMS.every(g=>badges.includes(g.id));
}
/** Exactly the NPC formula/loadout measured in LIGA01. No new trainer buffs. */
export function prepareLeagueOpponent(id:LeagueId):LeagueTrio<Combatant>{
 const entry=KANTO_LEAGUE.find(e=>e.id===id);
 if(!entry)throw new RangeError('Adversário da Liga inválido.');
 const npc=prepareGymLeader({...KANTO_GYMS[entry.profile-1]!,trainerLevel:entry.trainer});
 const totals=trainerTotals({manual:npc.manual,equipment:npc.equipment,
  badges:KANTO_GYMS.map(g=>({id:g.id,stats:g.badgeStats})),activeTitle:GYM_LEADER_TITLE.stats});
 return entry.team.map(([speciesId,level])=>{
  const s=kantoSpecies(speciesId)!;
  const moves=gymTrainedMoves(speciesId,level,undefined,true);
  const ranks=gymOpponentRanks(speciesId,level,moves);
  const manual=gymPokemonTraining(speciesId,level,moves);
  return {speciesId,name:s.name,level,types:s.types,stats:pokemonFinalStats(s.base,level,manual,totals,100),move:moves[0]!,moves,rank:ranks[moves[0]!.name]??0,ranks,affinity:100};
 }) as unknown as LeagueTrio<Combatant>;
}
export type LeaguePhase='battle'|'between'|'defeated'|'champion'|'abandoned';
/** Persist this trusted state atomically with a revision in the future writer.
 * Never deserialize a client-supplied attempt as authoritative. */
export interface LeagueAttempt{
 readonly phase:LeaguePhase;
 readonly index:number;
 readonly cleared:readonly LeagueId[];
 readonly battle:GymBattleState;
 readonly seed:number;
}
const validSeed=(seed:number)=>Number.isSafeInteger(seed)&&seed>=0&&seed<=0xffffffff;
export function startLeagueAttempt(badges:readonly string[],team:LeagueTrio<LeagueSlot>,seed:number):LeagueAttempt{
 if(!leagueUnlocked(badges))throw new RangeError('Conquiste as oito insígnias de Kanto.');
 if(!validSeed(seed))throw new RangeError('Seed inválida.');
 return {phase:'battle',index:0,cleared:[],battle:createGymBattleState(team,prepareLeagueOpponent('lorelei')),seed};
}
/** Both sides use the existing 3x3 AI. No new RNG or damage mechanics. */
export function stepLeagueAttempt(attempt:LeagueAttempt){
 if(attempt.phase!=='battle'||attempt.battle.outcome!=='ongoing')throw new RangeError('Confronto indisponível.');
 const entry=KANTO_LEAGUE[attempt.index];
 if(!entry||attempt.cleared.length!==attempt.index)throw new RangeError('Progressão inválida.');
 const b=attempt.battle;
 const result=resolveGymTurn(b,gymChooseAiAction(b,'player'),gymChooseAiAction(b,'leader'),attempt.seed);
 if(result.status!=='applied')throw new RangeError(result.reason);
 const won=result.state.outcome==='player-win';
 const phase:LeaguePhase=won?(attempt.index===KANTO_LEAGUE.length-1?'champion':'between'):result.state.outcome==='ongoing'?'battle':'defeated';
 const next:LeagueAttempt={...attempt,phase,battle:result.state,seed:result.seedAfter,
  cleared:won?[...attempt.cleared,entry.id]:attempt.cleared};
 return {attempt:next,log:result.log,frames:result.frames,snapshots:result.snapshots};
}
const recover=(value:number,max:number)=>Math.min(max,value+Math.floor(max*LEAGUE_RECOVERY_PERCENT/100));
/** Called exactly once per transition by the server; pausing is leaving the
 * attempt in 'between'. Only conscious members recover. KO never revives.
 * Clear volatile effects and status via fresh fighter state; reset per-duel
 * quotas and choose first conscious member. Preserve original combatants/UIDs. */
export function advanceLeagueAttempt(attempt:LeagueAttempt):LeagueAttempt{
 const entry=KANTO_LEAGUE[attempt.index+1];
 if(attempt.phase!=='between'||attempt.battle.outcome!=='player-win'||!entry||
    attempt.cleared.length!==attempt.index+1||
    !attempt.cleared.every((id,i)=>KANTO_LEAGUE[i]?.id===id))
  throw new RangeError('Próximo confronto indisponível.');
 const old=attempt.battle.player.fighters;
 const slots=old.map(f=>{
  if(f.uid===null)throw new RangeError('UID inválido.');
  return {uid:f.uid,combatant:f.combatant};
 }) as unknown as LeagueTrio<LeagueSlot>;
 const opening=createGymBattleState(slots,prepareLeagueOpponent(entry.id));
 const fighters=opening.player.fighters.map((f,i)=>{
  const previous=old[i]!;
  if(previous.hp<0||previous.hp>f.combatant.stats.hp||previous.sp<0||previous.sp>f.maxSp||
    !Number.isSafeInteger(previous.hp)||!Number.isSafeInteger(previous.sp))throw new RangeError('HP/SP inválido.');
  return {...f,hp:previous.hp===0?0:recover(previous.hp,f.combatant.stats.hp),sp:previous.hp===0?previous.sp:recover(previous.sp,f.maxSp)};
 }) as unknown as LeagueTrio<GymFighterState>;
 const activeIndex=fighters.findIndex(f=>f.hp>0);
 if(activeIndex<0)throw new RangeError('Nenhum sobrevivente.');
 return {...attempt,index:attempt.index+1,phase:'battle',battle:{...opening,player:{...opening.player,fighters,activeIndex}}};
}
export function abandonLeagueAttempt(attempt:LeagueAttempt):LeagueAttempt{
 if(attempt.phase!=='battle'&&attempt.phase!=='between')throw new RangeError('Tentativa encerrada.');
 return {...attempt,phase:'abandoned'};
}
