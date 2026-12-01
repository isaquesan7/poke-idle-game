import {onlineShopProjection} from '../combat/serverShop.js';
import {onlineInventoryProjection} from '../inventory/serverInventory.js';
import {REFORGE_FRAGMENT_CAP} from '../inventory/reforgeRules.js';
import {rankedDivision} from './rankedRating.js';
const rewards={
 bronze:[2000,50],silver:[5000,100],gold:[10000,200],platinum:[20000,350],
 diamond:[35000,500],master:[50000,750],champion:[100000,1000]
} as const;
export const RANKED_MIN_SEASON_MATCHES=20;
export function rankedSeasonReward(rating:number,matches:number){
 if(!Number.isSafeInteger(matches)||matches<RANKED_MIN_SEASON_MATCHES)return null;
 const division=rankedDivision(rating).id;
 const [coins,fragments]=rewards[division];
 return {division,coins,fragments};
}
export const RANKED_ACHIEVEMENTS=[
 {id:'ranked-duelist',name:'Duelista',wins:10},
 {id:'ranked-elite',name:'Competidor de Elite',wins:50},
 {id:'ranked-master',name:'Mestre do PvP',wins:150},
 {id:'ranked-legend',name:'Lenda do PvP',wins:500},
 {id:'ranked-season-champion',name:'Campeão da Temporada',wins:0}
] as const;
export function rankedAchievements(lifetimeWins:number,championSeason:boolean){
 if(!Number.isSafeInteger(lifetimeWins)||lifetimeWins<0||typeof championSeason!=='boolean')throw new RangeError('Conquistas inválidas');
 return RANKED_ACHIEVEMENTS.filter(a=>a.wins===0?championSeason:lifetimeWins>=a.wins).map(a=>a.id);
}

export function applyRankedSeasonReward(raw:string,rating:number,matches:number){
 const reward=rankedSeasonReward(rating,matches);
 if(!reward)return {status:'ineligible'} as const;
 const shop=onlineShopProjection(raw),inventory=onlineInventoryProjection(raw);
 if(!shop||!inventory)return {status:'invalid-save'} as const;
 if(shop.busy)return {status:'busy'} as const;
 const coins=shop.coins+reward.coins,fragments=inventory.reforge.fragments+reward.fragments;
 if(!Number.isSafeInteger(coins)||fragments>REFORGE_FRAGMENT_CAP)return {status:'stack-full'} as const;
 const state=JSON.parse(raw);
 state.coins=coins;state.inventory.reforgeFragments=fragments;
 const next=JSON.stringify(state);
 if(!onlineShopProjection(next))return {status:'invalid-save'} as const;
 return {status:'ok',raw:next,reward} as const;
}
