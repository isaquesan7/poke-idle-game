/** GYM04: fixed NPC-only FRLG signature techniques. Actual original parties
 * cross-checked at https://pokemondungeon.com/gym-leaders-strategy-guide-2/
 * and https://www.serebii.net/fireredleafgreen/gyms.shtml .
 * Only species present in both the original party and our adapted trio.
 * No player teaching, regional encounters, learnset mutation or TM rewards.
 */
import type {KantoMove} from '../combat/kantoBattle.js';
import {GYM_NPC_SUPPORT_MOVES} from './gymNpcSupportMoves.js';
import {KANTO_BATTLE_MOVES} from '../combat/kantoBattle.js';
const move=(name:string,type:string,category:'physical'|'special'|'status',power:number,accuracy:number):KantoMove=>({name,type,category,power,accuracy,priority:0});
const SIGNATURES:Readonly<Record<string,Readonly<{tm:number;species:readonly number[];move:KantoMove}>>>={
 boulder:{tm:39,species:[95],move:move('rock-tomb','rock','physical',50,80)},
 cascade:{tm:3,species:[120,121],move:move('water-pulse','water','special',60,100)},
 thunder:{tm:34,species:[100,25,26],move:move('shock-wave','electric','special',60,100)},
 rainbow:{tm:19,species:[114,71,45],move:KANTO_BATTLE_MOVES['giga-drain']!},
 soul:{tm:6,species:[109,89,110],move:GYM_NPC_SUPPORT_MOVES.toxic!},
 marsh:{tm:4,species:[122,64,65],move:GYM_NPC_SUPPORT_MOVES['calm-mind']!},
 volcano:{tm:38,species:[77,78,59],move:KANTO_BATTLE_MOVES['fire-blast']!},
 earth:{tm:26,species:[51,31,34],move:move('earthquake','ground','physical',100,100)}
};
export function gymSignatureTm(gymId:string,speciesId:number){
 const tm=SIGNATURES[gymId];
 return tm?.species.includes(speciesId)?tm:null;
}
/** Shared online Gym/region turns recognize these effects; no native learnset grant. */
export function gymSignatureSupport(name:string):'toxic'|'calm-mind'|'bulk-up'|'reflect'|'light-screen'|'safeguard'|'protect'|'sunny-day'|'rain-dance'|'sandstorm'|'hail'|'rest'|'taunt'|'double-team'|'roar'|'torment'|'snatch'|null{
 if(name==='detect')return 'protect';
 if(name==='minimize')return 'double-team';
 if(name==='whirlwind')return 'roar';
 return name==='toxic'||name==='calm-mind'||name==='bulk-up'||name==='reflect'||name==='light-screen'||name==='safeguard'||name==='protect'||name==='sunny-day'||name==='rain-dance'||name==='sandstorm'||name==='hail'||name==='rest'||name==='taunt'||name==='double-team'||name==='roar'||name==='torment'||name==='snatch'?name:null;
}
