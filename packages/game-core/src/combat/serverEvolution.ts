/** 23F11B — private evolution adapter. Reuses D-033 without granting test items. */
import {kantoEvolutionOptions,KANTO_EVOLUTION_STONES} from '../catalog/kantoEvolution.js';
import {reduceKantoEvolutionJson} from '../legacy/pokemonEvolutionReducer.js';
import {prepareRewardJournal} from '../legacy/rewardEvents.js';
import {frozenValidatedEquippedMoves} from './serverFrozenBattle.js';
import {regionalNativeMoves} from './serverInheritedMoves.js';
import {canonicalOnlineGymEquippedMoves} from './serverGymPreparation.js';
import {obsoleteCaptureFallbackReplacement} from '../capture/serverCapturedStartingMove.js';

export function applyOnlineEvolution(raw:string,uid:number,targetSpeciesId:number){
 if(!Number.isSafeInteger(uid)||uid<1||!Number.isSafeInteger(targetSpeciesId)||targetSpeciesId<1||targetSpeciesId>151)
  return {status:'invalid'} as const;
 if(!prepareRewardJournal(raw))return {status:'invalid-save'} as const;
 const state=JSON.parse(raw);
 if(state.mode!=='normal'||state.evolutionTestKitClaimed===true)return {status:'invalid-save'} as const;
 if(state.expedition!==null||state.pendingBattle!=null||state.gymSession!=null||state.lastBattle?.captureStatus==='available')
  return {status:'busy'} as const;
 const member=state.roster.find((p:{uid:number})=>p.uid===uid);
 if(!member)return {status:'missing-pokemon'} as const;
 const result=reduceKantoEvolutionJson(raw,{type:'evolve',uid,targetSpeciesId});
 if(result.status!=='ok')return {status:'unavailable'} as const;
 const after=JSON.parse(result.json);
 if(!prepareRewardJournal(result.json))return {status:'invalid-save'} as const;
 const evolved=after.roster.find((p:{uid:number})=>p.uid===uid);
 if(!evolved||evolved.pokemonId!==targetSpeciesId)return {status:'invalid-save'} as const;
 let equipped=member.equippedMoveNames===undefined?[member.moveName]:member.equippedMoveNames;
 let legal=frozenValidatedEquippedMoves(member.pokemonId,member.level,equipped,member.evolutionHistory,member.machineLessons);
 let repaired=false;
 if(!legal&&Array.isArray(equipped)&&equipped.length===1&&equipped[0]===member.moveName&&
    member.evolutionHistory===undefined&&member.upgrades?.[member.moveName]===undefined){
  const replacement=obsoleteCaptureFallbackReplacement(member.pokemonId,member.level,member.moveName);
  if(replacement){
   equipped=[replacement];legal=frozenValidatedEquippedMoves(member.pokemonId,member.level,equipped,member.evolutionHistory,member.machineLessons);
   repaired=!!legal;
  }
 }
 if(!legal||(!repaired&&equipped[0]!==member.moveName))return {status:'loadout-incompatible'} as const;
 const history=[...(member.evolutionHistory??[]),{from:member.pokemonId,to:targetSpeciesId,level:member.level,moves:[...equipped]}];
 // A lawful support-only precursor (e.g. Splash or Teleport) can evolve.
 // Keep its actual historical skills, and choose a currently legal natural
 // attack if the resulting loadout otherwise lacks one. No new ranks/lessons.
 let nextNames:string[]=[...equipped];
 if(!legal.some(m=>m.category!=='status')){
  const native=regionalNativeMoves(targetSpeciesId,evolved.level);
  // Magikarp evolves with Bite as its default attack, even when Thrash
  // becomes available. Do not auto-equip a forced multi-turn attack.
  const attack=(member.pokemonId===129&&targetSpeciesId===130?native.get('bite'):undefined)
   ??[...native.values()].find(m=>m.category!=='status');
  if(!attack)return {status:'loadout-incompatible'} as const;
  nextNames=[attack.name,...nextNames.slice(0,3)];
 }
 const region=frozenValidatedEquippedMoves(targetSpeciesId,evolved.level,nextNames,history,member.machineLessons);
 const gym=canonicalOnlineGymEquippedMoves(targetSpeciesId,evolved.level,nextNames,history,member.machineLessons);
 if(!region?.some(m=>m.category!=='status')||!gym?.some(m=>m.category!=='status'))return {status:'loadout-incompatible'} as const;
 evolved.evolutionHistory=history;
 if(repaired||!legal.some(m=>m.category!=='status')){
  evolved.moveName=nextNames[0];
  evolved.equippedMoveNames=nextNames;
 }
 return {status:'ok',raw:JSON.stringify(after),fromSpeciesId:member.pokemonId,targetSpeciesId} as const;
}

/** Requirements derived only from canonical catalog and persisted account save. */
export function onlineEvolutionProjection(raw:string){
 if(!prepareRewardJournal(raw))return null;
 const state=JSON.parse(raw);
 if(state.mode!=='normal'||state.evolutionTestKitClaimed===true)return null;
 const busy=state.expedition!==null||state.pendingBattle!=null||state.gymSession!=null||state.lastBattle?.captureStatus==='available';
 const pokemon=state.roster.map((p:{uid:number,pokemonId:number,level:number})=>({
  uid:p.uid,speciesId:p.pokemonId,level:p.level,
  options:kantoEvolutionOptions(p.pokemonId).map(rule=>{
   const stock=rule.trigger==='stone'?(state.evolutionStones?.[rule.stone]??0):0;
   const requirement=rule.trigger==='level'?'Nível '+rule.minLevel:rule.trigger==='trade'?'Troca (indisponível)':KANTO_EVOLUTION_STONES.find(s=>s.id===rule.stone)?.name??rule.stone;
   const available=!busy&&rule.trigger!=='trade'&&applyOnlineEvolution(raw,p.uid,rule.to).status==='ok';
   return {targetSpeciesId:rule.to,trigger:rule.trigger,requirement,stock,available};
  })
 }));
 return {busy,pokemon};
}
