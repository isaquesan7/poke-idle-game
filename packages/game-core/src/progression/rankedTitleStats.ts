import type {StatBonus,StatValues} from '../stats/types.js';
import {STATS} from '../stats/types.js';
// Historical name: shared registry of direct-Pokémon titles; unlocks are server-owned.
export const RANKED_TITLE_STATS:Readonly<Record<string,Readonly<StatBonus>>>=Object.freeze({
 'ranked-duelist':Object.freeze({attack:2}),
 'ranked-elite':Object.freeze({attack:3,speed:3}),
 'ranked-master':Object.freeze({attack:6,speed:6}),
 'ranked-legend':Object.freeze({attack:8,specialAttack:8}),
 'ranked-season-champion':Object.freeze({hp:3,attack:3,defense:3,specialAttack:3,specialDefense:3,speed:3}),
 'league-kanto-champion':Object.freeze({hp:5,attack:5,defense:5,specialAttack:5,specialDefense:5,speed:5})
});
export function rankedTitleBonus(selected:unknown,unlocked:unknown):Readonly<StatBonus>{
 if(typeof selected!=='string'||!Object.hasOwn(RANKED_TITLE_STATS,selected)||!Array.isArray(unlocked)||!unlocked.includes(selected))return {};
 return RANKED_TITLE_STATS[selected]!;
}
export function applyRankedTitleStats(stats:Readonly<StatValues>,selected:unknown,unlocked:unknown,inTeam:boolean):StatValues{
 const result={...stats};
 if(inTeam){const bonus=rankedTitleBonus(selected,unlocked);for(const stat of STATS)result[stat]+=bonus[stat]??0;}
 return result;
}
