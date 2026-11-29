import {describe,it,expect} from 'vitest';
import {prepareArenaFloorBattle,resolvePreparedArenaDuel} from '../src/combat/serverArenaBattle.js';
import {weeklyArenaRotation} from '../src/progression/weeklyArenaRotation.js';
import {ARENA_WEEK_MS} from '../src/progression/weeklyArena.js';
import {createOnlineArenaGear} from '../src/inventory/onlineOwnership.js';
import {ARENA_LEGENDARY_TEMPLATES} from '../src/shop/arenaGearCatalog.js';
import {KANTO_GYMS} from '../src/gyms/kantoGyms.js';
import {kantoMachine} from '../src/catalog/kantoMachines.js';
import {regionalNativeMoves} from '../src/combat/serverInheritedMoves.js';
import {zeroStats} from '../src/stats/types.js';
import type {StatValues} from '../src/stats/types.js';
import type {KantoMachineId} from '../src/catalog/kantoMachines.js';
import type {KantoMegaFormId} from '../src/catalog/kantoMegaForms.js';
const monday=Date.UTC(2026,10,23,3);
function member(uid:number,pokemonId:number,manual:Partial<StatValues>,tms:KantoMachineId[],megaForm?:KantoMegaFormId){
 const names=tms.map(id=>kantoMachine(id)!.moveName),native=regionalNativeMoves(pokemonId,100);
 return {uid,pokemonId,level:100,xp:0,affinity:100,manual:{...zeroStats(),...manual},moveName:names[0],equippedMoveNames:names,
  machineLessons:tms.filter(id=>!native.has(kantoMachine(id)!.moveName)).map(tmId=>({speciesId:pokemonId,tmId})),upgrades:{[names[0]!]:10,[names[1]!]:10},...(megaForm?{megaForm,megaTrialForm:megaForm}:{})};
}
function fixture(){
 const gear=ARENA_LEGENDARY_TEMPLATES.map((t,i)=>({...createOnlineArenaGear('01234567-89ab-4cde-8fab-'+String(i+1).padStart(12,'0'),'arena-legendary-'+t.slot,['hp','attack','specialAttack','speed'])!,enhancement:6}));
 const roster=[
 member(1,150,{hp:60,attack:78,speed:40,specialAttack:20},['tm30','tm13','tm29','tm04']),
 member(2,9,{hp:40,specialAttack:100,speed:30,defense:28},['tm13','tm03','tm26','tm17'],'blastoise-mega'),
 member(3,6,{hp:40,attack:98,specialAttack:40,speed:20},['tm26','tm50','tm02','tm06'],'charizard-mega-x')
 ];
 return JSON.stringify({version:1,mode:'normal',trainer:{level:100,xp:0,manual:{hp:40,attack:40,defense:38,specialAttack:40,specialDefense:0,speed:40},equipped:Object.fromEntries(gear.map(g=>[g.slot,g.id])),title:'aprendiz'},inventory:{version:1,extraBagSlots:0,gear},seen:[150,9,6],badges:KANTO_GYMS.map(g=>g.id),coins:0,wins:0,losses:0,roster,team:[1,2,3],nextUid:4,expedition:null,research:{points:{'150':100,'7':100,'4':100},favorites:[],totalSent:0,history:[]}});
}
describe('Hard balance sample with legal max-level, mastered and reforged trio',()=>{
 it('samples actual engine matchups and checks all floors have at least one winning matchup',()=>{
  const raw=fixture(),week=monday+ARENA_WEEK_MS,rotation=weeklyArenaRotation(week,'hard')!;
  const matrix=[];
  for(const opponent of rotation.opponents){
   const floor=opponent.floor,prior={weekStartMs:week,paidThrough:floor-1,run:{id:'sample',team:[1,2,3],cleared:floor-1,defeated:[]}};
   const wins=[];
   for(const uid of [1,2,3]){
    const prepared=prepareArenaFloorBattle(raw,week,prior,week,'sample',floor,uid,'hard');
    if(prepared.status!=='ok')throw Error('Endgame sample '+floor+'/'+uid+': '+prepared.status);
    let count=0;
    for(let trial=1;trial<=12;trial++){
     const duel=resolvePreparedArenaDuel(prepared.battle,turn=>Math.imul(turn+trial*137+floor*1009+uid*17,2654435761)>>>0);
     if(duel.status!=='ok')throw Error(duel.status);
     if(duel.outcome==='win')count++;
    }
    wins.push(count);
   }
   matrix.push({floor,name:opponent.name,wins});
  }
  // game-core intentionally has no DOM/Node lib; Vitest runs in Node.
  (globalThis as unknown as {console?:{info:(message:string)=>void}}).console?.info('HARD_ENDGAME_SAMPLE '+JSON.stringify(matrix));
  expect(matrix.every(row=>row.wins.some(n=>n>0)),JSON.stringify(matrix)).toBe(true);
 },30000);
});
