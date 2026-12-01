import {describe,it,expect} from 'vitest';
import {rankedSeasonReward,rankedAchievements} from './rankedRewards.js';
describe('ranked rewards',()=>{
 it('requires twenty matches and uses final division',()=>{
  expect(rankedSeasonReward(2000,19)).toBeNull();
  for(const [rating,coins,fragments] of [[999,2000,50],[1000,5000,100],[1200,10000,200],[1400,20000,350],[1600,35000,500],[1800,50000,750],[2000,100000,1000]]){
   expect(rankedSeasonReward(rating!,20)).toMatchObject({coins,fragments});
  }
 });
 it('unlocks only achieved lifetime titles',()=>{
  expect(rankedAchievements(9,false)).toEqual([]);
  expect(rankedAchievements(10,false)).toEqual(['ranked-duelist']);
  expect(rankedAchievements(150,false)).toEqual(['ranked-duelist','ranked-elite','ranked-master']);
  expect(rankedAchievements(500,true)).toHaveLength(5);
  expect(rankedAchievements(0,true)).toEqual(['ranked-season-champion']);
 });
});
