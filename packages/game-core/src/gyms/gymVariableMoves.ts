/** Online TM-only, transient effective power. Canonical slots and SP stay fixed.
 * Affinity is frozen by the server; 0–100 is this game's existing scale.
 * Facade retains the Gen III burn penalty in the damage engine.
 */
import type {KantoMove} from '../combat/kantoBattle.js';
import {kantoMasteryFamily} from '../progression/kantoMastery.js';
import {kantoSpecies} from '../catalog/kantoSpecies.js';
const HIDDEN_TYPES=['fighting','flying','poison','ground','rock','bug','ghost','steel','fire','water','grass','electric','psychic','ice','dragon','dark'] as const;
/** Idle adaptation: no individual IVs exist. Use the immutable root species base-stat parity,
 * in Gen III type-formula order; all evolutions and Mega forms share the root type. */
export function kantoHiddenPowerType(speciesId:number):string|null{
 const family=kantoMasteryFamily(speciesId),base=family?kantoSpecies(family.id)?.base:null;
 if(!base)return null;
 const bits=[base.hp,base.attack,base.defense,base.speed,base.specialAttack,base.specialDefense].reduce((sum,n,i)=>sum+(n%2)*2**i,0);
 return HIDDEN_TYPES[Math.floor(bits*15/63)]!;
}
export function gymEffectiveMove(move:KantoMove,affinity:number|undefined,status:string|null|undefined,speciesId?:number):KantoMove{
 if(move.name==='hidden-power'){
  const type=speciesId===undefined?null:kantoHiddenPowerType(speciesId);
  if(!type)throw new RangeError('Espécie congelada obrigatória para Hidden Power.');
  return {...move,type};
 }
 if(move.name==='return'||move.name==='frustration'){
  if(affinity===undefined||!Number.isSafeInteger(affinity)||affinity<0||affinity>100)
   throw new RangeError('Afinidade congelada obrigatória para Return/Frustration.');
  const bond=move.name==='return'?affinity:100-affinity;
  return {...move,power:Math.max(1,Math.floor(102*bond/100))};
 }
 if(move.name==='facade'&&(status==='burn'||status==='poison'||status==='paralysis'))
  return {...move,power:140};
 return move;
}
