import {narrateGymAction} from './gymLogText';
import type {RankedReplay} from './onlinePlay';
/** Uses the recorded snapshots, never guesses species or changes the transcript. */
export function rankedNarratedLog(value:RankedReplay):string[]{
 const {replay,match,perspective}=value;
 const coach=(side:'player'|'leader')=>side===perspective?'Sua equipe':match.opponentName;
 return replay.log.map((line,i)=>{
  const m=/^(player|leader)\s+(.+)$/.exec(line);
  const before=i===0?replay.initial:replay.snapshots[i-1];
  const after=replay.snapshots[i];
  if(!before||!after||!m||replay.snapshots.length!==replay.log.length)
   return line.replace(/\bplayer\b/g,()=>coach('player')).replace(/\bleader\b/g,()=>coach('leader'));
  const side=m[1] as 'player'|'leader',other=side==='player'?'leader':'player';
  const actor=before[side].fighters[before[side].activeIndex],foe=before[other].fighters[before[other].activeIndex],entered=after[side].fighters[after[side].activeIndex];
  if(!actor||!foe||!entered)return line.replace(/\bplayer\b/g,()=>coach('player')).replace(/\bleader\b/g,()=>coach('leader'));
  return narrateGymAction(Math.max(1,after.round),m[2]!,actor.name,foe.name,coach(side),entered.name);
 });
}
