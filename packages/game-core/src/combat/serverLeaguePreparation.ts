/** Private League entry: validate only canonical server-owned Collection data. */
import {canonicalOnlineGymTrainerBonuses,canonicalOnlineOwnedCombatant} from './serverGymPreparation.js';
import {KANTO_GYMS} from '../gyms/kantoGyms.js';
export const LEAGUE_BADGE_IDS=KANTO_GYMS.map(g=>g.id);
import {leagueUnlocked,startLeagueAttempt} from '../league/kantoLeague.js';
import type {LeagueSlot,LeagueTrio} from '../league/kantoLeague.js';
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const uid=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
export function prepareOnlineLeagueAttempt(source:unknown,seed:number){
 const bonus=canonicalOnlineGymTrainerBonuses(source);
 if(!bonus||!record(source))return {status:'invalid-save'} as const;
 if(!leagueUnlocked(bonus.badges))return {status:'locked'} as const;
 if(source.expedition!==null||(source.gymSession!==undefined&&source.gymSession!==null)||
  (source.pendingBattle!==undefined&&source.pendingBattle!==null)||
  (record(source.lastBattle)&&source.lastBattle.captureStatus==='available'))return {status:'busy'} as const;
 if(!Array.isArray(source.team)||source.team.length!==3||!source.team.every(uid)||
  new Set(source.team).size!==3||!Array.isArray(source.roster)||
  !uid(source.nextUid)||!source.roster.every(p=>record(p)&&uid(p.uid)&&p.uid<Number(source.nextUid))||
  new Set(source.roster.map(p=>p.uid)).size!==source.roster.length)return {status:'invalid-team'} as const;
 const slots:LeagueSlot[]=[];
 for(const id of source.team){
  const fighter=canonicalOnlineOwnedCombatant(source,source.roster.find(p=>p.uid===id),bonus);
  if(!fighter)return {status:'invalid-team'} as const;
  slots.push({uid:id,combatant:fighter});
 }
 return {status:'ok',attempt:startLeagueAttempt(bonus.badges,slots as unknown as LeagueTrio<LeagueSlot>,seed)} as const;
}
