/** REF01: approved material costs, independent of gold and base affixes. */
import {arenaLegendaryTemplate} from '../shop/arenaGearCatalog.js';
import type {LootRarity} from './regionalLoot.js';
import type {StatBonus} from '../stats/types.js';
export const REFORGE_SALVAGE:Readonly<Record<LootRarity,number>>=Object.freeze({common:5,uncommon:10,rare:25,epic:60,legendary:150});
const FIRST_COST:Readonly<Record<LootRarity,number>>={common:10,uncommon:20,rare:40,epic:80,legendary:150};
const CHANCES=[
 [100,0,0],[85,15,0],[65,25,10],[40,40,20],[20,45,35],[10,40,50]
] as const;
export const REFORGE_FRAGMENT_CAP=1_000_000_000;
/** The sixth rank requires a genuine exclusive Arena template and source. */
export function reforgeArenaExclusive(item:{rarity:unknown;source:unknown;templateId:unknown}){
 return item.rarity==='legendary'&&item.source==='arena'&&arenaLegendaryTemplate(item.templateId)!==null;
}
export function reforgeMaxRank(rarity:LootRarity,arenaExclusive=false){return rarity==='legendary'&&arenaExclusive?6:5;}
export function validReforgeRank(rarity:LootRarity,rank:unknown,arenaExclusive=false):rank is number{
 return typeof rank==='number'&&Number.isSafeInteger(rank)&&rank>=0&&rank<=reforgeMaxRank(rarity,arenaExclusive);
}
export function reforgeQuote(rarity:LootRarity,rank:number,arenaExclusive=false){
 if(!validReforgeRank(rarity,rank,arenaExclusive)||rank===reforgeMaxRank(rarity,arenaExclusive))return null;
 const [success,stay,regress]=CHANCES[rank]!;
 return {rank,target:rank+1,cost:FIRST_COST[rarity]*2**rank,success,stay,regress,bonusPercent:(rank+1)*10};
}
/** Base rolls are immutable; compute the effective stats exactly once. */
export function reforgeStats(base:Readonly<StatBonus>,rank:number):StatBonus{
 if(!Number.isSafeInteger(rank)||rank<0||rank>6)throw new RangeError('Invalid reinforcement rank');
 return Object.fromEntries(Object.entries(base).map(([key,value])=>[key,value+Math.max(rank,Math.floor(value*rank/10))])) as StatBonus;
}
/** Preserve the rank-scaled salvage base, plus 80% of the costs represented by the current rank. Failed attempts and lost ranks are not refundable. */
export function reforgeSalvage(rarity:LootRarity,rank:number,arenaExclusive=false){
 if(!validReforgeRank(rarity,rank,arenaExclusive))return null;
 return Math.floor(REFORGE_SALVAGE[rarity]*(100+10*rank)/100)+Math.floor(FIRST_COST[rarity]*(2**rank-1)*80/100);
}
export function reforgeRoll(rarity:LootRarity,rank:number,roll:number,arenaExclusive=false){
 const q=reforgeQuote(rarity,rank,arenaExclusive);
 if(!q||!Number.isSafeInteger(roll)||roll<0||roll>=10000)return null;
 if(roll<q.success*100)return {outcome:'success',rank:rank+1} as const;
 if(roll<(q.success+q.stay)*100)return {outcome:'stay',rank} as const;
 return {outcome:'regress',rank:rank-1} as const;
}

export function reforgedGearName(name:string,rank:number){return rank>0?name+' +'+rank:name;}

/** REF06: small, independent regional currency drop, also available to high-level farmers. */
export const REFORGE_DROP_BPS=3000;
export function reforgeRegionalFragmentRange(regionId:number){return Number.isInteger(regionId)&&regionId>=1&&regionId<=10?(regionId<=3?{min:4,max:6}:regionId<=7?{min:7,max:10}:{min:11,max:15}):null;}
