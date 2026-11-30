/** D4D: fixed starter gear, never a randomized shop roll.
 * Provisional coin prices. Expansion economic policy is a candidate pending owner approval.
 */
import {LEGACY_ITEMS} from '../legacy/catalog.js';
import type {Stat,StatBonus} from '../stats/types.js';
export const BASIC_GEAR_PRICE=1200;
export const BAG_EXPANDER_SLOTS=5;
// Candidate only: approve this economic policy before release.
export const BAG_EXPANDER_PRICE=5000;
export const BAG_EXPANDER_MAX_EXTRA=85;
export const BASIC_GEAR_CATALOG=LEGACY_ITEMS.map(model=>{
 const stat=Object.keys(model.stats)[0] as Stat;
 return {id:model.id,name:model.name,slot:model.slot,stats:{[stat]:1} as StatBonus,
  rarity:'common' as const,requiredLevel:1,regionId:1,unitPrice:BASIC_GEAR_PRICE,currency:'coins' as const};
});
export function basicGearOffer(id:unknown){return BASIC_GEAR_CATALOG.find(i=>i.id===id)??null;}
export function bagExpanderOffer(extraSlots:number,coins:number,busy:boolean){
 const withinLimit=Number.isSafeInteger(extraSlots)&&extraSlots>=0&&extraSlots+BAG_EXPANDER_SLOTS<=BAG_EXPANDER_MAX_EXTRA;
 return {id:'bag-expander',name:'Expansor de mochila',slots:BAG_EXPANDER_SLOTS,
  available:withinLimit&&!busy&&coins>=BAG_EXPANDER_PRICE,price:BAG_EXPANDER_PRICE,currency:'coins' as const,withinLimit,maxExtra:BAG_EXPANDER_MAX_EXTRA};
}
