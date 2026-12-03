/** MOVES02: explicit Gen III stat boosts. Growth raises only Sp.Atk in FRLG.
 * Defense Curl is excluded until its Rollout interaction is implemented.
 */
import type {KantoMove} from '../combat/kantoBattle.js';
import {KANTO_FRLG_MOVE_META} from './kantoFrlgLevelupSnapshot.js';
export type StageBoostKey='attackBoosts'|'defenseBoosts'|'specialAttackBoosts'|'specialDefenseBoosts'|'speedBoosts';
export type StageBoost=Readonly<Partial<Record<StageBoostKey,number>>>;
const BOOSTS:Readonly<Record<string,StageBoost>>=Object.freeze({
 'swords-dance':{attackBoosts:2},'dragon-dance':{attackBoosts:1,speedBoosts:1},
 agility:{speedBoosts:2},harden:{defenseBoosts:1},withdraw:{defenseBoosts:1},
 barrier:{defenseBoosts:2},'acid-armor':{defenseBoosts:2},amnesia:{specialDefenseBoosts:2},
 meditate:{attackBoosts:1},sharpen:{attackBoosts:1},growth:{specialAttackBoosts:1},'cosmic-power':{defenseBoosts:1,specialDefenseBoosts:1}
});
export function kantoStageBoost(name:string):StageBoost|null{
 return Object.hasOwn(BOOSTS,name)?BOOSTS[name]!:null;
}
export const KANTO_STAGE_BOOST_MOVES:Readonly<Record<string,KantoMove>>=Object.freeze(
 Object.fromEntries(Object.values(KANTO_FRLG_MOVE_META).filter(meta=>kantoStageBoost(meta.name)!==null&&meta.category==='status')
 .map(meta=>[meta.name,{name:meta.name,type:meta.type,category:'status' as const,power:0,accuracy:100,priority:meta.priority}])));
const LABELS:Record<StageBoostKey,string>={attackBoosts:'Ataque',defenseBoosts:'Defesa',specialAttackBoosts:'Ataque Especial',specialDefenseBoosts:'Defesa Especial',speedBoosts:'Velocidade'};
export function kantoStageBoostDescription(name:string):string|null{
 const effect=kantoStageBoost(name);
 return effect?Object.entries(effect).map(([key,amount])=>'+'+amount+' estágio(s) de '+LABELS[key as StageBoostKey]).join(' · '):null;
}
