import {validReforgeRank,reforgeArenaExclusive,REFORGE_FRAGMENT_CAP} from './reforgeRules.js';
import {arenaLegendaryTemplate} from '../shop/arenaGearCatalog.js';
import {arenaGearOffer,arenaGearStats,arenaShopOffer} from '../shop/arenaShopCatalog.js';
import {basicGearOffer} from '../shop/basicGearCatalog.js';
/** D4B: online-only individual gear. Local /play inventory is a different contract. */
import {LEGACY_ITEMS} from '../legacy/catalog.js';
import {regionalLootPolicy,LOOT_RARITIES,LOOT_AFFIX_COUNT} from './regionalLoot.js';
import type {ProceduralGearRoll,LootRarity} from './regionalLoot.js';
import {STATS} from '../stats/types.js';
import type {StatBonus} from '../stats/types.js';
import {KANTO_BALLS} from '../capture/kantoBalls.js';
import {KANTO_EVOLUTION_STONES} from '../catalog/kantoEvolution.js';
import {kantoMachine} from '../catalog/kantoMachines.js';
export const ONLINE_BASE_BAG_SLOTS=15;
export const WAREHOUSE_SLOTS=20;
export const WAREHOUSE_STACK_CAP=100000;
export function warehouseStackKind(id:string){return Object.prototype.hasOwnProperty.call(KANTO_BALLS,id)?'ball' as const:KANTO_EVOLUTION_STONES.some(s=>s.id===id)?'stone' as const:kantoMachine(id)?'tm' as const:null;}
export interface OnlineWarehouse {readonly gear:readonly OnlineGearInstance[];readonly stacks:Readonly<Record<string,number>>;}
export interface OnlineGearInstance extends ProceduralGearRoll {
 readonly id:string;
 readonly source:'drop'|'shop'|'arena';
 readonly enhancement?:number;
 readonly favorite?:boolean;
}
export interface OnlineInventory {
 readonly version:1;
 readonly gear:readonly OnlineGearInstance[];
 readonly extraBagSlots:number;
 readonly reforgeFragments?:number;
 readonly warehouse?:OnlineWarehouse;
 readonly arenaSetDiscovered?:true;
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
export function inspectOnlineGear(v:unknown):OnlineGearInstance|null{
 if(!rec(v)||Object.keys(v).filter(k=>k!=='enhancement'&&k!=='favorite').sort().join(',')!=='id,rarity,regionId,requiredLevel,slot,source,stats,templateId'||
  typeof v.id!=='string'||!/^gear-[a-z0-9-]{1,64}$/.test(v.id)||!['drop','shop','arena'].includes(String(v.source))||!int(v.regionId,1,10)||
  typeof v.templateId!=='string'||typeof v.rarity!=='string'||!LOOT_RARITIES.includes(v.rarity as LootRarity)||!rec(v.stats))return null;
 const rarity=v.rarity as LootRarity,exclusive=arenaLegendaryTemplate(v.templateId);
 if(('enhancement' in v&&!validReforgeRank(rarity,v.enhancement,reforgeArenaExclusive({rarity,source:v.source,templateId:v.templateId})))||('favorite' in v&&typeof v.favorite!=='boolean'))return null;
 const metadata={...(typeof v.enhancement==='number'?{enhancement:v.enhancement}:{}),...(typeof v.favorite==='boolean'?{favorite:v.favorite}:{})};
 if(exclusive&&(v.source!=='arena'||rarity!=='legendary'))return null;
 if(v.source==='arena'&&rarity==='legendary'&&!exclusive)return null;
 const model=exclusive??LEGACY_ITEMS.find(i=>i.id===v.templateId&&i.slot===v.slot),policy=regionalLootPolicy(v.regionId);
 if(!model||model.slot!==v.slot||!policy||!policy.weights[LOOT_RARITIES.indexOf(rarity)]||!int(v.requiredLevel,policy.requiredMin,policy.requiredMax))return null;
 if(v.source==='shop'){
  const offer=basicGearOffer(model.id);
  if(!offer||!/^gear-shop-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v.id)||
   rarity!=='common'||v.regionId!==1||v.requiredLevel!==offer.requiredLevel||
   Object.keys(v.stats).length!==1||Object.entries(offer.stats).some(([stat,n])=>v.stats&& (v.stats as Record<string,unknown>)[stat]!==n))return null;
  return {...metadata,id:v.id,source:'shop',templateId:model.id,slot:model.slot,rarity,regionId:1,requiredLevel:1,stats:{...offer.stats}};
 }
 if(v.source==='arena'){
  const offer=arenaGearOffer(model.id,rarity);
  if(!offer||offer.kind!=='gear'||!/^gear-arena-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v.id)||
   v.regionId!==offer.gear.regionId||v.requiredLevel!==offer.gear.requiredLevel)return null;
  const stats=arenaGearStats(offer,offer.attributeSelection?Object.keys(v.stats):undefined);
  if(!stats||Object.keys(v.stats).length!==Object.keys(stats).length||Object.entries(stats).some(([k,n])=>(v.stats as Record<string,unknown>)[k]!==n))return null;
  return {...offer.gear,...metadata,stats,id:v.id,source:'arena'};
 }
 if(v.id.startsWith('gear-shop-')||v.id.startsWith('gear-arena-'))return null;
 const min=Math.min(policy.maxBonus,policy.minBonus+(rarity==='common'?0:1));
 const entries=Object.entries(v.stats);
 if(entries.length!==LOOT_AFFIX_COUNT[rarity]||entries.some(([k,n])=>!(STATS as readonly string[]).includes(k)||!int(n,min,policy.maxBonus)))return null;
 return {...metadata,id:v.id,source:'drop',templateId:model.id,slot:model.slot,rarity,regionId:v.regionId,requiredLevel:v.requiredLevel,stats:Object.fromEntries(entries) as StatBonus};
}
export function inspectOnlineInventory(v:unknown):OnlineInventory|null{
 if(!rec(v)||Object.keys(v).filter(k=>k!=='reforgeFragments'&&k!=='warehouse'&&k!=='arenaSetDiscovered').sort().join(',')!=='extraBagSlots,gear,version'||v.version!==1||!int(v.extraBagSlots,0,1000)||!Array.isArray(v.gear)||v.gear.length>ONLINE_BASE_BAG_SLOTS+v.extraBagSlots+9)return null;
 if('arenaSetDiscovered' in v&&v.arenaSetDiscovered!==true)return null;
 if('reforgeFragments' in v&&!int(v.reforgeFragments,0,REFORGE_FRAGMENT_CAP))return null;
 const gear:OnlineGearInstance[]=[],ids=new Set<string>();
 for(const raw of v.gear){const item=inspectOnlineGear(raw);if(!item||ids.has(item.id))return null;ids.add(item.id);gear.push(item);}
 let warehouse:OnlineWarehouse|undefined;
 if('warehouse' in v){
  const w=v.warehouse;if(!rec(w)||Object.keys(w).sort().join(',')!=='gear,stacks'||!Array.isArray(w.gear)||!rec(w.stacks))return null;
  const stored:OnlineGearInstance[]=[];for(const raw of w.gear){const item=inspectOnlineGear(raw);if(!item||ids.has(item.id))return null;ids.add(item.id);stored.push(item);}
  const entries=Object.entries(w.stacks);if(entries.some(([id,q])=>!warehouseStackKind(id)||!int(q,1,WAREHOUSE_STACK_CAP))||stored.length+entries.length>WAREHOUSE_SLOTS)return null;
  warehouse={gear:stored,stacks:Object.fromEntries(entries) as Record<string,number>};
 }
 const discovered=v.arenaSetDiscovered===true||[...gear,...(warehouse?.gear??[])].some(reforgeArenaExclusive);
 return {version:1,extraBagSlots:v.extraBagSlots,gear,...(discovered?{arenaSetDiscovered:true as const}:{}),...(warehouse?{warehouse}:{}),...(typeof v.reforgeFragments==='number'?{reforgeFragments:v.reforgeFragments}:{})};
}
export function onlineGearForSlot(inventory:OnlineInventory,itemId:string,slot:string,trainerLevel:number){
 return inventory.gear.find(i=>i.id===itemId&&i.slot===slot&&i.requiredLevel<=trainerLevel)??null;
}
/** Server constructs ID from encounter identity, never from the browser. */
export function createOnlineDropGear(encounterId:string,roll:ProceduralGearRoll){
 if(typeof encounterId!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(encounterId))return null;
 return inspectOnlineGear({...roll,id:'gear-'+encounterId.toLowerCase(),source:'drop'});
}

export function createOnlineShopGear(serverId:string,templateId:string){
 const offer=basicGearOffer(templateId);if(!offer||typeof serverId!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(serverId))return null;
 return inspectOnlineGear({id:'gear-shop-'+serverId.toLowerCase(),source:'shop',templateId:offer.id,slot:offer.slot,rarity:offer.rarity,regionId:offer.regionId,requiredLevel:offer.requiredLevel,stats:offer.stats});
}

export function createOnlineArenaGear(serverId:string,offerId:string,attributes?:unknown){
 const offer=arenaShopOffer(offerId);
 if(!offer||offer.kind!=='gear'||typeof serverId!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(serverId))return null;
 const stats=arenaGearStats(offer,attributes);if(!stats)return null;
 return inspectOnlineGear({...offer.gear,stats,id:'gear-arena-'+serverId.toLowerCase(),source:'arena'});
}
