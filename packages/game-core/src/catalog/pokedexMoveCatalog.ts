/** Read-only species encyclopedia, shared by the browser and authoritative API.
 * Never grant moves: actual lessons and inherited skills remain per individual. */
import {onlineNativeLevelMoves} from '../combat/onlineNativeLevelMoves.js';
import {compatibleSpeciesMachines} from './kantoMachineCompatibility.js';
import {executableMachineMove} from '../combat/machineLessonCatalog.js';
import {kantoMoveSpCost} from '../combat/kantoSkillEnergy.js';
import {kantoSpecialDamageDescription} from './kantoSpecialDamageMoves.js';
import {kantoExtendedSupportDescription} from './kantoExtendedSupport.js';
import {kantoStageBoostDescription} from './kantoStageBoostMoves.js';
import {kantoHiddenPowerType} from '../gyms/gymVariableMoves.js';
import type {KantoMove} from '../combat/kantoBattle.js';
function describeMove(speciesId:number,move:KantoMove){
 const description=move.name==='hidden-power'?'Tipo fixo da família evolutiva; poder 60.':move.name==='night-shade'?'Dano fixo igual ao nível do usuário, respeitando imunidades.':move.name==='teleport'?'Foge de encontros regionais; não concede recompensas.':kantoSpecialDamageDescription(move.name)??kantoExtendedSupportDescription(move.name)??kantoStageBoostDescription(move.name);
 return {name:move.name,type:move.name==='hidden-power'?(kantoHiddenPowerType(speciesId)??move.type):move.type,category:move.category,power:move.power,accuracy:move.accuracy,sp:kantoMoveSpCost(move),description:description??null};
}
export function pokedexLevelMoves(speciesId:number){
 return onlineNativeLevelMoves(speciesId,100).map(({learnedAt,move})=>({learnedAt,...describeMove(speciesId,move)}));
}
export function pokedexMachineMoves(speciesId:number){
 return compatibleSpeciesMachines(speciesId).map(tm=>{
  const move=executableMachineMove(tm.moveName);
  return {id:tm.id,moveName:tm.moveName,implemented:!!move,move:move?describeMove(speciesId,move):null};
 });
}
