/** Captures must use the same online learnset as Collection, Region and Gym.
 * Keep the historical fallback only for species without an executable
 * natural attack at the actual owned level (e.g. early Magikarp/Abra).
 * Never choose TM, inherited or future-level moves for a new capture. */
import {KANTO_BATTLE_SPECIES} from '../combat/kantoBattle.js';
import {onlineNativeLevelMoves} from '../combat/onlineNativeLevelMoves.js';
import {regionalNativeMoves} from '../combat/serverInheritedMoves.js';
import {kantoWildMoveLoadout} from '../catalog/kantoWildMoves.js';
import {kantoCaptureStartingLevel} from '../catalog/kantoEvolution.js';
export function onlineCapturedStartingMove(speciesId:number,level:number):string|null{
 const species=KANTO_BATTLE_SPECIES[speciesId];
 if(!species||!Number.isSafeInteger(level)||level<1||level>100)return null;
 const native=onlineNativeLevelMoves(speciesId,level).filter(e=>e.move.category!=='status')
  .sort((a,b)=>b.learnedAt-a.learnedAt||a.move.name.localeCompare(b.move.name));
 const name=native[0]?.move.name??species.move.name;
 const move=regionalNativeMoves(speciesId,level).get(name);
 return move&&move.category!=='status'?name:null;
}
/** Narrow repair of the single unranked provisional attack written by the
 * previous capture code. No arbitrary illegal moves, no extra slots, no
 * invented evolution provenance, no loss of invested move ranks. */
export function obsoleteCaptureFallbackReplacement(speciesId:number,level:number,name:string):string|null{
 const species=KANTO_BATTLE_SPECIES[speciesId];
 if(!species||name!==species.move.name||regionalNativeMoves(speciesId,level).has(name))return null;
 const start=kantoCaptureStartingLevel(speciesId);
 if(kantoWildMoveLoadout(speciesId,start,species.move)[0]?.name!==name)return null;
 const preferred=onlineCapturedStartingMove(speciesId,start);
 const legal=regionalNativeMoves(speciesId,level);
 if(preferred&&preferred!==name&&legal.get(preferred)?.category!=='status'&&legal.has(preferred))return preferred;
 const current=onlineCapturedStartingMove(speciesId,level);
 return current!==name?current:null;
}
