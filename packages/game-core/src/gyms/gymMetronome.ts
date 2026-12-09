import type {KantoMove} from '../combat/kantoBattle.js';
import {executableMachineMove} from '../combat/machineLessonCatalog.js';
import {KANTO_EXTENDED_SUPPORT} from '../catalog/kantoExtendedSupport.js';
import {KANTO_STAGE_BOOST_MOVES} from '../catalog/kantoStageBoostMoves.js';
/** Idle adaptation: only immediate, implemented moves, no recursion,
 * forced future actions, escape, sacrifice or copying. Stable order for replay. */
const NAMES=['tackle','scratch','ember','water-gun','vine-whip','thunder-shock','gust','absorb','rock-throw','bubble','ice-beam','blizzard','thunder','brick-break','steel-wing','overheat','water-pulse','earthquake','psychic','dragon-claw','shadow-ball','iron-tail','rock-tomb','shock-wave','double-kick','bullet-seed','growl','tail-whip','leer','thunder-wave','poison-powder','hypnosis','sleep-powder','recover','reflect','light-screen','safeguard','calm-mind','bulk-up','swords-dance','agility','barrier','amnesia','harden','confuse-ray','supersonic','screech','soft-boiled','synthesis','moonlight'] as const;
export const GYM_METRONOME_MOVES:readonly KantoMove[]=Object.freeze(NAMES.map(name=>{
 const move=executableMachineMove(name)??KANTO_STAGE_BOOST_MOVES[name]??KANTO_EXTENDED_SUPPORT[name];
 if(!move||move.priority!==0)throw new Error('Invalid Metronome call: '+name);
 return move;
}));
/** Copy only immediate, nonrecursive supported actions from the actual enemy slots. */
export function gymCopyableMove(name:string|undefined,moves:readonly KantoMove[]):KantoMove|undefined{
 return name&&GYM_METRONOME_MOVES.some(m=>m.name===name)?moves.find(m=>m.name===name):undefined;
}
export function gymMetronomeMove(roll:number):KantoMove{
 if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Invalid Metronome roll');
 return GYM_METRONOME_MOVES[Math.floor(roll*GYM_METRONOME_MOVES.length)]!;
}

/** Sleep Talk uses only the equipped immediate whitelist, never the global pool. */
export function gymSleepTalkMoves(moves:readonly KantoMove[]):readonly KantoMove[]{
 return moves.filter(m=>GYM_METRONOME_MOVES.some(allowed=>allowed.name===m.name));
}
