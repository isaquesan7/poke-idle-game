import type {KantoMove} from '../combat/kantoBattle.js';
/** Regional escape, not a competitive turn or an ordinary damage effect. */
export const KANTO_TELEPORT:KantoMove=Object.freeze({name:'teleport',type:'psychic',category:'status',power:0,accuracy:100,priority:0});
