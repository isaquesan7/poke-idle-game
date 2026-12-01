import {describe,it,expect} from 'vitest';
import {applyRankedTitleStats,rankedTitleBonus} from './rankedTitleStats.js';
import {zeroStats} from '../stats/types.js';
describe('ranked direct title bonuses',()=>{
 it('requires an unlocked title and team membership',()=>{
  const base=zeroStats(),ids=['ranked-master','ranked-legend'];
  expect(applyRankedTitleStats(base,'ranked-master',ids,true)).toEqual({...base,attack:6,speed:6});
  expect(applyRankedTitleStats(base,'ranked-legend',ids,true)).toEqual({...base,attack:8,specialAttack:8});
  expect(applyRankedTitleStats(base,'ranked-legend',ids,false)).toEqual(base);
  expect(rankedTitleBonus('ranked-season-champion',ids)).toEqual({});
  expect(rankedTitleBonus('toString',ids)).toEqual({});
  expect(base).toEqual(zeroStats());
 });
});
