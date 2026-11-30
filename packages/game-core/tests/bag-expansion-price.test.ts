import {describe,expect,it} from 'vitest';
import {bagExpanderOffer} from '../src/shop/basicGearCatalog.js';
describe('progressive bag expansion',()=>{
 it('starts at 10000 and adds 5000 per five slots, up to 100 total',()=>{
  for(let i=0;i<17;i++){
   const price=10000+5000*i;
   expect(bagExpanderOffer(i*5,price,false)).toMatchObject({price,available:true,withinLimit:true,slots:5});
   expect(bagExpanderOffer(i*5,price-1,false).available).toBe(false);
   expect(bagExpanderOffer(i*5,price,true).available).toBe(false);
  }
  expect(bagExpanderOffer(85,9999999,false)).toMatchObject({available:false,withinLimit:false});
  expect(bagExpanderOffer(1,9999999,false).available).toBe(false);
 });
});
