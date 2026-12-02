/** MOVES01: strictly FRLG level-up additions, using existing online effects.
 * Keep the legacy automatic battle catalogue independent. No new TM permission.
 */
import {kantoLevelMoves} from '../catalog/kantoLevelMoves.js';
import {KANTO_SUPPORT_MOVES,kantoSupportMoves} from '../catalog/kantoSupportMoves.js';
import {KANTO_FRLG_LEVELUP_ROWS,KANTO_FRLG_MOVE_META} from '../catalog/kantoFrlgLevelupSnapshot.js';
import {GYM_NPC_SUPPORT_MOVES} from '../gyms/gymNpcSupportMoves.js';
import {KANTO_SPECIAL_DAMAGE_MOVES,kantoHighCriticalMove} from '../catalog/kantoSpecialDamageMoves.js';
import {KANTO_EXTENDED_SUPPORT} from '../catalog/kantoExtendedSupport.js';
import {KANTO_TELEPORT} from '../catalog/kantoTeleport.js';
import {KANTO_STAGE_BOOST_MOVES} from '../catalog/kantoStageBoostMoves.js';
import {KANTO_MACHINES} from '../catalog/kantoMachines.js';
import {executableMachineMove} from './machineLessonCatalog.js';
import {gymPsychicLevelMoves} from '../gyms/gymPsychicMoves.js';
import type {KantoLearnableMove} from '../catalog/kantoLevelMoves.js';

const MACHINE_NAMES=new Set<string>(KANTO_MACHINES.map(tm=>tm.moveName));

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
  if(!meta)continue;
  // Existing canonical TM definitions are reused only for genuine natural learnsets.
  const move=meta.category==='status'?(KANTO_SUPPORT_MOVES[meta.name]??GYM_NPC_SUPPORT_MOVES[meta.name]??KANTO_STAGE_BOOST_MOVES[meta.name]??KANTO_EXTENDED_SUPPORT[meta.name]??(meta.name==='teleport'?KANTO_TELEPORT:undefined)):KANTO_SPECIAL_DAMAGE_MOVES[meta.name]??(kantoHighCriticalMove(meta.name)&&meta.effectId===44&&meta.power!==null&&meta.power>0?{name:meta.name,type:meta.type,category:meta.category,power:meta.power,accuracy:meta.accuracy??100,priority:meta.priority}:MACHINE_NAMES.has(meta.name)?executableMachineMove(meta.name):null);
  if(move)add({learnedAt,move});
 }
 return [...found.values()].sort((a,b)=>a.learnedAt-b.learnedAt||a.move.name.localeCompare(b.move.name));
}
