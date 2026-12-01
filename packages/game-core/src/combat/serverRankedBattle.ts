/** PVP02: pure server-side ranked simulation. No HTTP, rating or writes.
 * Both sides use the existing legal Gym AI and resolver.
 * Caller must supply authoritative saves and private independent seeds.
 */
import {canonicalOnlineGymTrainerBonuses,canonicalOnlineOwnedCombatant} from './serverGymPreparation.js';
import {createGymBattleState} from '../gyms/gymBattleState.js';
import type {GymBattleState,GymFighterState} from '../gyms/gymBattleState.js';
import {gymChooseAiAction} from '../gyms/gymAiTurn.js';
import {resolveGymTurn,GYM_MAX_TURNS} from '../gyms/gymTurn.js';
import type {GymTurnAction} from '../gyms/gymTurn.js';
import type {Combatant,KantoBattleVisualFrame} from './kantoBattle.js';
type Slot={readonly uid:number;readonly combatant:Combatant};
type Trio=readonly [Slot,Slot,Slot];
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const uid=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
const seedValid=(v:number)=>Number.isSafeInteger(v)&&v>=0&&v<=0xffffffff;

export function prepareRankedTeam(source:unknown):Trio|null{
 if(!record(source)||!Array.isArray(source.competitiveTeam)||source.competitiveTeam.length!==3||
    !source.competitiveTeam.every(uid)||new Set(source.competitiveTeam).size!==3||
    !Array.isArray(source.roster)||!source.roster.every(p=>record(p)&&uid(p.uid))||
    new Set(source.roster.map(p=>p.uid)).size!==source.roster.length||
    !uid(source.nextUid)||source.roster.some(p=>p.uid>=Number(source.nextUid)))return null;
 const bonuses=canonicalOnlineGymTrainerBonuses(source);
 if(!bonuses)return null;
 const team:Slot[]=[];
 // Scope flat team bonuses to the competitive team without modifying PvE.
 const scoped={...source,team:source.competitiveTeam};
 for(const id of source.competitiveTeam){
  const member=source.roster.find(p=>p.uid===id);
  const combatant=canonicalOnlineOwnedCombatant(scoped,member,bonuses);
  if(!combatant)return null;
  team.push({uid:id,combatant});
 }
 return team as unknown as Trio;
}
export function prepareRankedBattle(challenger:unknown,defender:unknown):GymBattleState|null{
 const a=prepareRankedTeam(challenger),b=prepareRankedTeam(defender);
 if(!a||!b)return null;
 const start=createGymBattleState(a,[b[0].combatant,b[1].combatant,b[2].combatant]);
 const fighters=start.leader.fighters.map((f,i)=>({...f,uid:b[i]!.uid})) as unknown as
  [GymFighterState,GymFighterState,GymFighterState];
 return {...start,leader:{...start.leader,fighters}};
}
export function resolvePreparedRankedBattle(start:GymBattleState,seedForTurn:(round:number)=>number){
 let state=start;
 const log:string[]=[],frames:KantoBattleVisualFrame[]=[],snapshots:GymBattleState[]=[];
 const actions:{round:number;player:GymTurnAction;leader:GymTurnAction}[]=[];
 let steps=0;
 // Forced replacements do not increment turn. At most four such phases
 // (two reserves per side), in addition to the normal round limit.
 while(state.outcome==='ongoing'&&steps<GYM_MAX_TURNS+4){
  const seed=seedForTurn(state.turn+1);
  if(!seedValid(seed))return {status:'invalid-seed'} as const;
  const player=gymChooseAiAction(state,'player'),leader=gymChooseAiAction(state,'leader');
  const forced=state.player.needsReplacement||state.leader.needsReplacement;
  const result=resolveGymTurn(state,player,leader,seed);
  if(result.status!=='applied'||(!forced&&result.state.turn!==state.turn+1)||
    (forced&&(result.state.turn!==state.turn||result.state.player.needsReplacement||result.state.leader.needsReplacement)))
   return {status:'invalid-turn'} as const;
  actions.push({round:state.turn+1,player,leader});
  state=result.state;steps++;
  log.push(...result.log);frames.push(...result.frames);snapshots.push(...result.snapshots);
 }
 if(state.outcome==='ongoing')return {status:'invalid-turn'} as const;
 return {status:'ok',outcome:state.outcome==='player-win'?'win':state.outcome==='leader-win'?'loss':'draw',
  turns:state.turn,final:state,log,frames,snapshots,actions} as const;
}
