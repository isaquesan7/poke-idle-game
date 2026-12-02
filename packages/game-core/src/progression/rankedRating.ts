/** PVP05 candidate balance. UTC calendar months; fresh rating per season.
 * Integer zero-sum Elo, symmetric rounding, no artificial stat scaling.
 */
export const RANKED_INITIAL_RATING=1000;
export const RANKED_K=32;
export const RANKED_DIVISIONS=Object.freeze([
 {id:'bronze',name:'Bronze',min:0},{id:'silver',name:'Prata',min:1000},
 {id:'gold',name:'Ouro',min:1200},{id:'platinum',name:'Platina',min:1400},
 {id:'diamond',name:'Diamante',min:1600},{id:'master',name:'Mestre',min:1800},
 {id:'champion',name:'Campeão',min:2000}
] as const);
export const RANKED_LIMITS=Object.freeze({dailyChallenges:20,pairMatchesPerUtcDay:3,ratingWindow:400,teamStrengthRatio:1.5});
const validRating=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=1000000;
export function rankedDivision(rating:number){
 if(!validRating(rating))throw new RangeError('Rating inválido');
 return [...RANKED_DIVISIONS].reverse().find(d=>rating>=d.min)!;
}
export function rankedSeason(nowMs:number){
 if(!Number.isSafeInteger(nowMs)||nowMs<0||nowMs>253402300799999)throw new RangeError('Data inválida');
 const date=new Date(nowMs),year=date.getUTCFullYear(),month=date.getUTCMonth();
 return {id:String(year).padStart(4,'0')+'-'+String(month+1).padStart(2,'0'),
 startMs:Date.UTC(year,month,1),endMs:Date.UTC(year,month+1,1)};
}
export function rankedRatingChange(a:number,b:number,outcome:'win'|'loss'|'draw'){
 if(!validRating(a)||!validRating(b)||!['win','loss','draw'].includes(outcome))throw new RangeError('Resultado inválido');
 const expected=1/(1+10**((b-a)/400));
 const actual=outcome==='win'?1:outcome==='loss'?0:.5;
 const difference=RANKED_K*(actual-expected);
 const rounded=Math.sign(difference)*Math.round(Math.abs(difference));
 const delta=Math.max(-a,b-1000000,Math.min(b,1000000-a,rounded))||0;
 return {challengerDelta:delta,defenderDelta:-delta||0,challengerRating:a+delta,defenderRating:b-delta};
}
export function rankedMatchEligible(aRating:number,bRating:number,aStrength:number,bStrength:number,allowUnequalStrength=false){
 if(!validRating(aRating)||!validRating(bRating)||!Number.isFinite(aStrength)||!Number.isFinite(bStrength)||aStrength<=0||bStrength<=0)return false;
 return Math.abs(aRating-bRating)<=RANKED_LIMITS.ratingWindow&&(allowUnequalStrength||Math.max(aStrength,bStrength)/Math.min(aStrength,bStrength)<=RANKED_LIMITS.teamStrengthRatio);
}
