import {expect,it} from 'vitest';
import {KANTO_GYMS} from '../src/gyms/kantoGyms.js';
import {prepareGymOpponent,gymLegalMoves} from '../src/gyms/gymTactics.js';
import {gymSignatureTm} from '../src/gyms/gymSignatureTms.js';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import {gymLegalTurnActions,resolveGymTurn} from '../src/gyms/gymTurn.js';
import {gymChooseAiAction} from '../src/gyms/gymAiTurn.js';
import {kantoMoveSpCost} from '../src/combat/kantoSkillEnergy.js';
it('expanded gym leaders use only implemented level moves plus their own signature',()=>{
 let changed=0;
 for(const gym of KANTO_GYMS){
  const legacy=prepareGymOpponent(gym),expanded=prepareGymOpponent(gym,true);
  expect(expanded).toEqual(prepareGymOpponent(gym,true));
  if(JSON.stringify(legacy.team)!==JSON.stringify(expanded.team))changed++;
  expect(expanded.trainer).toEqual(legacy.trainer);
  for(const mon of expanded.team){
   const signature=gymSignatureTm(gym.id,mon.speciesId)?.move;
   const native=onlineNativeLevelMoves(mon.speciesId,mon.level).map(e=>e.move);
   const moves=mon.moves!;
   expect(moves.length).toBeGreaterThan(0);
   expect(moves.length).toBeLessThanOrEqual(4);
   expect(new Set(moves.map(m=>m.name)).size).toBe(moves.length);
   if(signature)expect(moves[0]).toEqual(signature);
   expect(moves.every(m=>m.name!=='teleport'&&(m.name===signature?.name||native.some(n=>n.name===m.name)))).toBe(true);
   expect(moves.every(m=>kantoMoveSpCost(m)>0)).toBe(true);
   const state=createGymBattleState([{uid:1,combatant:mon},{uid:2,combatant:mon},{uid:3,combatant:mon}],[mon,mon,mon]);
   const chosen=gymChooseAiAction(state,'leader');
   expect(gymLegalTurnActions(state,'leader')).toContainEqual(chosen);
   expect(resolveGymTurn(state,{kind:'basic'},chosen,1234).status).toBe('applied');
  }
 }
 expect(changed).toBeGreaterThan(0);
 expect(gymLegalMoves(100,27,true).some(m=>m.name==='sonic-boom')).toBe(true);
 expect(gymLegalMoves(64,17,true).some(m=>m.name==='disable')).toBe(false);
 expect(gymLegalMoves(64,18,true).some(m=>m.name==='disable')).toBe(true);
});
