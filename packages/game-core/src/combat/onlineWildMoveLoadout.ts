/** Online turn-only wild loadouts. No TM grants, inherited moves, future levels or ranks. */
import type {KantoMove} from './kantoBattle.js';
import {onlineNativeLevelMoves} from './onlineNativeLevelMoves.js';

export function onlineWildMoveLoadout(speciesId:number,level:number,fallback:KantoMove,allowEscape=false):readonly KantoMove[]{
 if(!Number.isSafeInteger(speciesId)||speciesId<1||speciesId>151||!Number.isSafeInteger(level)||level<1||level>100)throw new RangeError('Espécie/nível selvagem inválidos.');
 const entries=[...onlineNativeLevelMoves(speciesId,level)].filter(e=>allowEscape||e.move.name!=='teleport')
  .sort((a,b)=>b.learnedAt-a.learnedAt||a.move.name.localeCompare(b.move.name));
 const attacks=entries.filter(e=>e.move.category!=='status').slice(0,3).map(e=>e.move);
 const support=entries.find(e=>e.move.name==='transform'&&speciesId===132)??(allowEscape?entries.find(e=>e.move.name==='teleport'):undefined)??entries.find(e=>e.move.category==='status');
 return Object.freeze([...new Map([...(attacks.length?attacks:[fallback]),...(support?[support.move]:[])].map(m=>[m.name,m])).values()]);
}
