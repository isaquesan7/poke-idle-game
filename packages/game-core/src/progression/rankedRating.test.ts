import {describe,it,expect} from 'vitest';
import {rankedRatingChange,rankedDivision,rankedSeason,rankedMatchEligible,RANKED_DIVISIONS} from './rankedRating.js';
describe('ranked rating candidate',()=>{
 it('starts equal, rewards upsets, and conserves total points',()=>{
  expect(rankedRatingChange(1000,1000,'win')).toEqual({challengerDelta:16,defenderDelta:-16,challengerRating:1016,defenderRating:984});
  expect(rankedRatingChange(1000,1000,'draw').challengerDelta).toBe(0);
  expect(rankedRatingChange(800,1200,'win').challengerDelta).toBeGreaterThan(16);
  for(const a of [0,1,800,1000,2000,1000000])for(const b of [0,1,900,1000,2400,1000000])for(const outcome of ['win','loss','draw'] as const){
   const x=rankedRatingChange(a,b,outcome),y=rankedRatingChange(b,a,outcome==='win'?'loss':outcome==='loss'?'win':'draw');
   expect(x.challengerRating+x.defenderRating).toBe(a+b);
   expect(x.challengerRating).toBe(y.defenderRating);
   expect(x.defenderRating).toBe(y.challengerRating);
   expect(x.challengerRating).toBeGreaterThanOrEqual(0);
   expect(x.defenderRating).toBeGreaterThanOrEqual(0);
  }
 });
 it('has seven divisions and UTC monthly boundaries',()=>{
  for(const d of RANKED_DIVISIONS)expect(rankedDivision(d.min).id).toBe(d.id);
  const dec=rankedSeason(Date.UTC(2026,11,31,23,59,59));
  expect(dec.id).toBe('2026-12');expect(dec.endMs).toBe(Date.UTC(2027,0,1));
  expect(rankedSeason(dec.endMs).id).toBe('2027-01');
 });
 it('rejects extreme rating and strength gaps',()=>{
  expect(rankedMatchEligible(1000,1400,100,150)).toBe(true);
  expect(rankedMatchEligible(1000,1401,100,150)).toBe(false);
  expect(rankedMatchEligible(1000,1000,100,151)).toBe(false);
  expect(rankedMatchEligible(1000,1000,0,100)).toBe(false);
  expect(rankedMatchEligible(1000,1000,100,10000,true)).toBe(true);
  expect(rankedMatchEligible(1000,1401,100,10000,true)).toBe(false);
  expect(rankedMatchEligible(1000,1000,0,100,true)).toBe(false);
 });
});
