/** MOVES01: strictly FRLG level-up additions, using existing online effects.
 * Keep the legacy automatic battle catalogue independent. No new TM permission.
 */
import {kantoLevelMoves} from '../catalog/kantoLevelMoves.js';
import {KANTO_SUPPORT_MOVES,kantoSupportMoves} from '../catalog/kantoSupportMoves.js';
import {KANTO_FRLG_LEVELUP_ROWS,KANTO_FRLG_MOVE_META} from '../catalog/kantoFrlgLevelupSnapshot.js';
import {GYM_NPC_SUPPORT_MOVES} from '../gyms/gymNpcSupportMoves.js';
import {gymPsychicLevelMoves} from '../gyms/gymPsychicMoves.js';
import type {KantoLearnableMove} from '../catalog/kantoLevelMoves.js';

export function onlineNativeLevelMoves(speciesId:number,level:number):readonly KantoLearnableMove[]{
 if(!Number.isSafeInteger(speciesId)||speciesId<1||speciesId>151||!Number.isSafeInteger(level)||level<1||level>100)return [];
 const found=new Map<string,KantoLearnableMove>();
 const add=(entry:KantoLearnableMove)=>{
  const previous=found.get(entry.move.name);
  if(!previous||entry.learnedAt<previous.learnedAt)found.set(entry.move.name,entry);
 };
 for(const entry of [...kantoLevelMoves(speciesId,level),...kantoSupportMoves(speciesId,level),...gymPsychicLevelMoves(speciesId,level)])add(entry);
 // Only named, implemented effects from the exact level-up rows; no generic status fallback.
 for(const [learnedAt,id] of KANTO_FRLG_LEVELUP_ROWS[speciesId]??[]){
  if(learnedAt>level)continue;
  const meta=KANTO_FRLG_MOVE_META[id];
  if(!meta||meta.category!=='status')continue;
  const move=KANTO_SUPPORT_MOVES[meta.name]??GYM_NPC_SUPPORT_MOVES[meta.name];
  if(move)add({learnedAt,move});
 }
 return [...found.values()].sort((a,b)=>a.learnedAt-b.learnedAt||a.move.name.localeCompare(b.move.name));
}
