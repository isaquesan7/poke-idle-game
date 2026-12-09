/**
 * GYM-02A: preparação legal de equipes e escolha tática transparente.
 *
 * Não executa turnos, não altera saves, não concede prêmios e não pode ser
 * ligado diretamente a /play. O motor 3x3 posterior consumirá esses dados.
 */
import type {Combatant,KantoMove} from '../combat/kantoBattle.js';
import {kantoDamage,kantoTypeMultiplier} from '../combat/kantoBattle.js';
import {kantoMaxSp,kantoMoveSpCost,KANTO_BASIC_ATTACK} from '../combat/kantoSkillEnergy.js';
import {kantoLevelMoves} from '../catalog/kantoLevelMoves.js';
import {onlineNativeLevelMoves} from '../combat/onlineNativeLevelMoves.js';
import {kantoSupportMoves,kantoSupportEffect} from '../catalog/kantoSupportMoves.js';
import {kantoSpecies} from '../catalog/kantoSpecies.js';
import {gymPsychicLevelMoves} from './gymPsychicMoves.js';
import {pokemonFinalStats} from '../stats/pokemon.js';
import {trainerTotals,MANUAL_TRAINER_CAP} from '../stats/trainer.js';
import {gymSnatchable} from './gymTerrain.js';
import {gymEffectiveMove} from './gymVariableMoves.js';
import {gymAccuracyAfterEvasion} from './gymEffects.js';
import {gymWeatherMove,gymWeatherMultiplier,gymWeatherAccuracy,gymWeatherResidual} from './gymWeather.js';
import type {GymWeather} from './gymWeather.js';
import {kantoOhkoMove,kantoOhkoAccuracy,kantoOnlineDamageDrop,kantoSacrificeMove,kantoReactiveDamageCategory,kantoOnlineFlinchChance,kantoOnlineFreezeChance,kantoRecoilFraction,kantoCrashMove} from '../catalog/kantoSpecialDamageMoves.js';
import {kantoNaturalInflictedStatus,kantoNaturalStatDrop,kantoExtendedSupport,kantoExtendedHealingFraction} from '../catalog/kantoExtendedSupport.js';
import {kantoStageBoost} from '../catalog/kantoStageBoostMoves.js';
import type {StageBoost,StageBoostKey} from '../catalog/kantoStageBoostMoves.js';
import {gymSignatureTm,gymSignatureSupport} from './gymSignatureTms.js';
import {LEGACY_ITEMS} from '../legacy/catalog.js';
import {legacyMoveRankLimits} from '../legacy/pokemonMoveReducer.js';
import {KANTO_GYMS} from './kantoGyms.js';
import {STATS,zeroStats} from '../stats/types.js';
import type {Stat,StatValues} from '../stats/types.js';
import type {KantoGymDefinition} from './kantoGyms.js';

export type GymTeamSlot={readonly uid:number;readonly combatant:Combatant};
/** Escolha de três UIDs distintos, sem aceitar falsificação do elenco. */
export function selectGymTeam(
  owned:readonly GymTeamSlot[],selectedUids:readonly number[],
  unavailableUids:readonly number[]=[]
):readonly [GymTeamSlot,GymTeamSlot,GymTeamSlot]|null{
  if(!Array.isArray(owned)||!Array.isArray(selectedUids)
    ||selectedUids.length!==3||new Set(selectedUids).size!==3
    ||selectedUids.some(uid=>!Number.isSafeInteger(uid)||uid<1)
    ||new Set(unavailableUids).size!==unavailableUids.length)return null;
  const selected=selectedUids.map(uid=>owned.find(p=>p.uid===uid));
  if(selected.some(p=>!p)||selectedUids.some(uid=>unavailableUids.includes(uid))
    ||new Set(owned.map(p=>p.uid)).size!==owned.length)return null;
  return selected as [GymTeamSlot,GymTeamSlot,GymTeamSlot];
}

/** Investimento legal por nível: orçamento da instância = 2*(nível-1).
 * Distribuição em inteiros pelo maior resto; não há IV/EV clandestinos.
 */
const PROFILE_WEIGHTS:readonly (Readonly<Partial<Record<Stat,number>>>)[]=[
  {defense:35,hp:30,attack:20,specialDefense:15},
  {specialAttack:40,speed:25,hp:20,specialDefense:15},
  {speed:40,specialAttack:35,hp:25},
  {specialAttack:30,specialDefense:25,hp:25,defense:20},
  {speed:40,defense:25,hp:20,specialAttack:15},
  {specialAttack:45,speed:35,hp:20},
  {specialAttack:40,speed:30,hp:20,defense:10},
  {attack:40,defense:30,hp:20,speed:10}
];
export function gymTrainerPoints(gymOrder:number,level:number):StatValues{
  if(!Number.isSafeInteger(gymOrder)||gymOrder<1||gymOrder>8
    ||!Number.isSafeInteger(level)||level<1||level>100)
    throw new RangeError('Ginásio/nível inválido.');
  const budget=2*(level-1),weights=PROFILE_WEIGHTS[gymOrder-1]!;
  const output=zeroStats();
  let spent=0;
  const remnants=STATS.map((stat,i)=>{
    const exact=budget*(weights[stat]??0)/100;
    output[stat]=Math.floor(exact);
    spent+=output[stat];
    return {stat,remainder:exact-Math.floor(exact),order:i};
  }).sort((a,b)=>b.remainder-a.remainder||a.order-b.order);
  for(let i=0;i<budget-spent;i++)output[remnants[i]!.stat]++;
  return output;
}

/** Só golpes de nível FRLG já executáveis no catálogo, nunca TM preview.
 * Prioriza golpes recentes com cobertura e preserva suporte de cura/controle.
 */
export function gymLegalMoves(speciesId:number,level:number,expanded=false):readonly KantoMove[]{
  if(!kantoSpecies(speciesId)||!Number.isSafeInteger(level)||level<1||level>100)
    throw new RangeError('Espécie/nível inválido.');
  const candidates=(expanded?[...onlineNativeLevelMoves(speciesId,level)].filter(e=>e.move.name!=='teleport'):[...kantoLevelMoves(speciesId,level),
    ...gymPsychicLevelMoves(speciesId,level),
    ...kantoSupportMoves(speciesId,level)])
    .sort((a,b)=>b.learnedAt-a.learnedAt||a.move.name.localeCompare(b.move.name));
  const seen=new Set<string>();
  const options:KantoMove[]=[];
  for(const {move} of candidates){
    if(seen.has(move.name))continue;
    seen.add(move.name);
    options.push(move);
    if(options.length===4)break;
  }
  if(!options.length)throw new RangeError('Espécie '+speciesId+' nível '+level+' sem golpe executável: ampliar motor antes de liberar ginásio.');
  return options;
}

/** Integer proportional allocation with legal cap; reallocate capped excess. */
function allocateTraining(budget:number,weights:Readonly<Partial<Record<Stat,number>>>,cap:number):StatValues{
 const points=zeroStats();
 for(let i=0;i<budget;i++){
  const choices=STATS.filter(s=>points[s]<cap);
  const stat=choices.sort((a,b)=>(weights[b]??0)/(points[b]+1)-(weights[a]??0)/(points[a]+1)||STATS.indexOf(a)-STATS.indexOf(b))[0];
  if(!stat)throw new RangeError('Orçamento incompatível com teto.');
  points[stat]++;
 }
 return points;
}
/** Recommendation uses species base stats AND the actual offensive categories.
 * No special-attack investment for a physical-only loadout, and vice versa.
 */
export function gymPokemonTraining(speciesId:number,level:number,moves:readonly KantoMove[]):StatValues{
 const species=kantoSpecies(speciesId);
 if(!species||!Number.isSafeInteger(level)||level<1||level>100)throw new RangeError('Espécie/nível inválido.');
 const b=species.base;
 return allocateTraining(2*(level-1),{
  hp:b.hp*1.2,defense:b.defense*1.4,specialDefense:b.specialDefense,
  speed:b.speed*1.2,
  attack:moves.some(m=>m.category==='physical'&&m.power>0)?b.attack*1.5:0,
  specialAttack:moves.some(m=>m.category==='special'&&m.power>0)?b.specialAttack*1.5:0
 },198);
}
/** NPC equipment is an explicit legal loadout, not a grant to the player.
 * Early leaders have fewer slots; later leaders have more. Prior badges only,
 * exclusive NPC title, never exposed in player catalogue.
 */
const LEADER_ITEMS:readonly (readonly string[])[]=[
 ['cap','coat'],
 ['gloves-tech','shoes','necklace'],
 ['visor','gloves-tech','shoes','necklace'],
 ['battle-jacket','gloves-tech','pants','necklace','ring-b'],
 ['visor','coat','pants','shoes','ring-d'],
 ['visor','gloves-tech','shoes','necklace','earrings','ring-d'],
 ['battle-jacket','gloves','shoes','necklace','earrings','ring-a','ring-d'],
 ['cap','coat','gloves','pants','shoes','ring-a','ring-c','earrings']
];
export const GYM_LEADER_TITLE=Object.freeze({id:'gym-leader',name:'Líder de Ginásio',stats:Object.freeze({hp:6,attack:6,defense:6,specialAttack:6,specialDefense:6,speed:6})});
export function prepareGymLeader(gym:KantoGymDefinition){
 const level=gym.trainerLevel;
 if(!Number.isSafeInteger(level)||level<1||level>100||!Number.isSafeInteger(gym.order)||gym.order<1||gym.order>8)throw new RangeError('Líder inválido.');
 // Give even low-priority attributes a weight so late leaders redistribute
 // excess beyond 40 across all six attributes rather than lose points.
 const weights=Object.fromEntries(STATS.map(s=>[s,(PROFILE_WEIGHTS[gym.order-1]![s]??0)+1]));
 const manual=allocateTraining(2*(level-1),weights,MANUAL_TRAINER_CAP);
 const equipment=LEADER_ITEMS[gym.order-1]!.map(id=>{
  const item=LEGACY_ITEMS.find(item=>item.id===id);
  if(!item)throw new RangeError('Equipamento inválido.');
  return {itemId:id,slot:item.slot,stats:item.stats};
 });
 const title=GYM_LEADER_TITLE;
 const badges=KANTO_GYMS.slice(0,gym.order-1).map(g=>({id:g.id,stats:g.badgeStats}));
 const totals=trainerTotals({manual,equipment,activeTitle:title.stats,badges});
 return {level,manual,equipment,activeTitle:title.id,badges:badges.map(b=>b.id),totals,affinity:100};
}
/** Prioritize strong, accurate STAB attacks aligned with the species.
 * Spend every feasible point without exceeding per-move caps.
 * Never rank support, basic or fixed-damage attacks with zero power.
 */
export function gymOpponentRanks(speciesId:number,level:number,moves:readonly KantoMove[]):Record<string,number>{
 const species=kantoSpecies(speciesId)!;
 const limits=legacyMoveRankLimits(level);
 const attacks=moves.filter(m=>m.category!=='status'&&m.power>0);
 const score=(m:KantoMove)=>m.power*m.accuracy/100*
  (species.types.includes(m.type)?1.5:1)*(m.category==='physical'?species.base.attack:species.base.specialAttack);
 const ordered=[...attacks].sort((a,b)=>score(b)-score(a)||a.name.localeCompare(b.name));
 const ranks:Record<string,number>=Object.fromEntries(moves.map(m=>[m.name,0]));
 let remaining=limits.skillPoints;
 for(const move of ordered){
  const rank=Math.min(remaining,limits.maxRankPerMove);
  ranks[move.name]=rank;remaining-=rank;
 }
 return ranks;
}
/** Preserve the normal loadout unless more legal attacks are needed to spend
 * the rank budget. Replace the least recent support first, never invent TM.
 */
export function gymTrainedMoves(speciesId:number,level:number,gymId?:string,expanded=false):readonly KantoMove[]{
 const signature=gymId?gymSignatureTm(gymId,speciesId)?.move:undefined;
 const moves=[...(signature?[signature]:[]),...gymLegalMoves(speciesId,level,expanded).filter(m=>m.name!==signature?.name)].slice(0,4);
 const {skillPoints,maxRankPerMove}=legacyMoveRankLimits(level);
 const offensive=(m:KantoMove)=>m.category!=='status'&&m.power>0;
 const required=Math.min(4,Math.max(1,Math.ceil(skillPoints/maxRankPerMove)));
 const candidates=(expanded?[...onlineNativeLevelMoves(speciesId,level)].filter(e=>e.move.name!=='teleport'):[...kantoLevelMoves(speciesId,level),...gymPsychicLevelMoves(speciesId,level)])
  .sort((a,b)=>b.learnedAt-a.learnedAt||a.move.name.localeCompare(b.move.name));
 for(const {move} of candidates){
  if(moves.filter(offensive).length>=required)break;
  if(!offensive(move)||moves.some(m=>m.name===move.name))continue;
  if(moves.length<4)moves.push(move);
  else {
   let index=moves.length-1;
   while(index>=0&&(offensive(moves[index]!)||moves[index]!.name===signature?.name))index--;
   if(index<0)break;
   moves[index]=move;
  }
 }
 return moves;
}
export interface GymPreparedOpponent {
  readonly gymId:string;
  readonly trainer:ReturnType<typeof prepareGymLeader>;
  readonly team:readonly [Combatant,Combatant,Combatant];
}
export function prepareGymOpponent(gym:KantoGymDefinition,expanded=false):GymPreparedOpponent{
  if(!Number.isSafeInteger(gym.order)||gym.order<1||gym.order>8||gym.team.length!==3)
    throw new RangeError('Definição de ginásio inválida.');
  const trainer=prepareGymLeader(gym);
  const team=gym.team.map(({speciesId,level})=>{
    const species=kantoSpecies(speciesId);
    if(!species)throw new RangeError('Espécie inválida.');
    const moves=gymTrainedMoves(speciesId,level,gym.id,expanded);
    const manual=gymPokemonTraining(speciesId,level,moves);
    const ranks=gymOpponentRanks(speciesId,level,moves);
    return {
      speciesId,name:species.name,level,types:species.types,
      stats:pokemonFinalStats(species.base,level,manual,trainer.totals,trainer.affinity),
      move:moves[0]!,moves,rank:ranks[moves[0]!.name]??0,ranks
    } satisfies Combatant;
  });
  return {gymId:gym.id,trainer,team:team as unknown as [Combatant,Combatant,Combatant]};
}

export type GymAiDecision=
 | {readonly action:'move';readonly moveName:string;readonly score:number}
 | {readonly action:'switch';readonly toIndex:number;readonly score:number}
 | {readonly action:'concentrate';readonly score:number}
 | {readonly action:'basic';readonly score:number};

/** Uma heurística, não um resultado de batalha. Não lê RNG futuro.
 * Precisa receber HP/SP presentes e estado público antes da decisão.
 * Troca é tratada como consumo de turno no motor futuro.
 */
export function gymAiDecision(args:{
  readonly actor:Combatant;readonly defender:Combatant;
  readonly actorHp:number;readonly actorSp:number;readonly defenderHp?:number;
  readonly bench:readonly {readonly index:number;readonly combatant:Combatant;readonly hp:number}[];
  readonly consecutiveSwitches?:number;
  /** False quando Concentrar esgotou quotas ou cooldown no motor 3×3. */
  readonly allowConcentrate?:boolean;
  readonly defenderStatus?:string|null;
  readonly actorStatus?:string|null;
  readonly ownStatusCount?:number;
  readonly hazeBenefit?:number;
  readonly evasionStage?:number;
  readonly targetEvasionStage?:number;
  readonly targetTauntActions?:number;
  readonly targetTormented?:boolean;
  readonly targetHasReserve?:boolean;
  readonly targetSwitchLocked?:boolean;
  readonly calmMindStage?:number;
  readonly bulkUpStage?:number;
  readonly actorBoostStages?:StageBoost;
  readonly targetConfusionTurns?:number;
  readonly targetDefenseDrops?:number;
  readonly targetAttackDrops?:number;readonly targetSpeedDrops?:number;readonly targetSpecialDefenseDrops?:number;
  readonly actorTransformed?:boolean;
  readonly targetTransformed?:boolean;
  readonly actorSubstituteHp?:number;
  readonly targetSubstituteHp?:number;
  readonly targetAccuracyDrops?:number;
  readonly actorAccuracyDrops?:number;
  readonly targetLastUsedSkill?:string;
  readonly targetDisabledSkill?:string;
  readonly activeBarriers?:readonly string[];
   readonly targetMist?:boolean;
   readonly actorImprison?:boolean;readonly actorDestiny?:boolean;readonly actorLastHitType?:string;readonly targetCursed?:boolean;readonly targetEncore?:boolean;readonly targetFutureSight?:boolean;
   readonly actorRooted?:boolean;readonly actorCharged?:boolean;readonly targetIdentified?:boolean;readonly targetNightmare?:boolean;readonly targetSp?:number;readonly targetSpikes?:number;readonly actorPerish?:boolean;readonly targetPerish?:boolean;
   readonly actorStockpile?:number;readonly actorCurled?:boolean;readonly actorFuryChain?:number;
   readonly actorFocused?:boolean;readonly actorAiming?:boolean;readonly actorMudSport?:boolean;readonly actorWaterSport?:boolean;readonly targetEvasionDrops?:number;readonly targetMinimized?:boolean;readonly firstActiveTurn?:boolean;
   readonly targetSeeded?:boolean;
   readonly targetDrowsy?:boolean;
   readonly targetSafeguard?:boolean;
  readonly protectRepeated?:boolean;
  readonly weather?:GymWeather|null;
}):GymAiDecision{
  const {actor,defender,actorHp,actorSp,bench}=args;
  const maxSp=kantoMaxSp(actor.level,actor.speciesId);
  if(!Number.isSafeInteger(actorHp)||actorHp<1||actorHp>actor.stats.hp
    ||!Number.isSafeInteger(actorSp)||actorSp<0||actorSp>maxSp
    ||!Number.isSafeInteger(args.consecutiveSwitches??0)
    ||(args.consecutiveSwitches??0)<0)throw new RangeError('Estado da IA inválido.');
  const moves=actor.moves??[actor.move];
  // A avaliação muda só o golpe temporário, sem reescrever o loadout.
  // A propriedade opcional 'moves' deve ser OMITIDA (exactOptionalPropertyTypes).
  const {moves: _loadout,...combatantWithoutSlots}=actor;
  const estimate=(move:KantoMove)=>kantoDamage(
    {...combatantWithoutSlots,move:gymEffectiveMove(move,actor.affinity,args.actorStatus,actor.speciesId),rank:move.name===KANTO_BASIC_ATTACK.name?0:actor.ranks?.[move.name]??(move.name===actor.move.name?actor.rank:0)},defender,.5,.5,1,args.defenderHp??defender.stats.hp,actorHp,false,!!args.actorFocused,{stock:args.actorStockpile??0,chain:args.actorFuryChain??0,curled:!!args.actorCurled,identified:!!args.targetIdentified});
  // Ataque básico gratuito permanece disponível mesmo com SP esgotado.
  const basicDamage=estimate(KANTO_BASIC_ATTACK).damage;
  const decisions:GymAiDecision[]=[{action:'basic',score:Math.round(
    100*basicDamage/Math.max(1,defender.stats.hp))}];
  for(const move of moves){
    const cost=kantoMoveSpCost(move);
    if(cost>actorSp)continue;
    if(move.category==='status'){
      const support=kantoSupportEffect(move.name);
      const signature=gymSignatureSupport(move.name);
      const boost=kantoStageBoost(move.name);
      const extended=kantoExtendedSupport(move.name);
      if(extended){
        const ratio=actorHp/actor.stats.hp;
        const heal=kantoExtendedHealingFraction(move.name,args.weather??null);
        const score=extended==='mirror-move'||extended==='mimic'?(!args.targetLastUsedSkill?-100:extended==='mimic'?30:25):extended==='encore'?(args.targetEncore||!args.targetLastUsedSkill?-100:28):extended==='imprison'?(args.actorImprison||!moves.some(m=>(defender.moves??[defender.move]).some(x=>x.name===m.name))?-100:35):extended==='curse'?(actor.types.includes('ghost')?args.targetCursed||ratio<=.5?-100:35:ratio>.35&&(args.actorBoostStages?.attackBoosts??0)<6?30:-100):extended==='destiny-bond'?(args.actorDestiny||ratio>.2||!bench.some(b=>b.hp>0)?-100:45):extended==='camouflage'||extended==='conversion'||extended==='conversion-2'?(extended==='conversion-2'&&!args.actorLastHitType?-100:5):extended==='identify'?(args.targetIdentified?-100:(args.targetEvasionStage??0)>0||defender.types.includes('ghost')&&moves.some(m=>m.type==='normal'||m.type==='fighting')?35:5):extended==='spite'?(!args.targetLastUsedSkill||!(args.targetSp??0)?-100:28):extended==='nightmare'?(args.defenderStatus==='sleep'&&!args.targetNightmare?42:-100):extended==='ingrain'?(args.actorRooted||args.actorPerish?-100:ratio<.8?36:20):extended==='charge'?(args.actorCharged||!moves.some(m=>m.type==='electric'&&m.category!=='status')?-100:32):extended==='spikes'?(args.targetHasReserve&&(args.targetSpikes??0)<3?30:-100):extended==='memento'?(ratio<.15&&bench.some(b=>b.hp>0)&&!args.targetMist?45:-100):extended==='grudge'?(ratio<.18&&(args.targetSp??0)>0?40:-100):extended==='perish-song'?(args.actorPerish||args.targetPerish||!bench.some(b=>b.hp>0)||args.actorRooted?-100:!args.targetHasReserve?60:15):extended==='defense-curl'?(args.actorCurled&&(args.actorBoostStages?.defenseBoosts??0)>=6?-100:!args.actorCurled&&moves.some(m=>m.name==='rollout')?40:16):extended==='stockpile'?((args.actorStockpile??0)>=3||!moves.some(m=>m.name==='swallow'||m.name==='spit-up')?-100:30):extended==='swallow'?((args.actorStockpile??0)>0&&ratio<.65?Math.round(100*Math.min(1-ratio,[0,.25,.5,1][args.actorStockpile??0]!)):-100):extended==='belly-drum'?(ratio>.7&&(args.actorBoostStages?.attackBoosts??0)<4&&moves.some(m=>m.category==='physical')?40:-100):extended==='endure'?(!args.protectRepeated&&ratio<.2&&args.defenderStatus==='poison'?32:-100):extended==='focus-energy'?(args.actorFocused?-100:35):extended==='aim-lock'?(args.actorAiming||(args.targetSubstituteHp??0)>0?-100:moves.some(m=>kantoOhkoMove(m.name)&&actor.level>=defender.level||m.category!=='status'&&m.accuracy<80)?38:10):extended==='evasion-drop'?(args.targetMist||(args.targetSubstituteHp??0)>0||(args.targetEvasionDrops??0)>=6?-100:24):extended==='sport'?(move.name==='mud-sport'?args.actorMudSport?-100:(defender.moves??[defender.move]).some(m=>m.type==='electric'&&m.category!=='status')?30:-100:args.actorWaterSport?-100:(defender.moves??[defender.move]).some(m=>m.type==='fire'&&m.category!=='status')?30:-100):
           extended==='leech-seed'?(args.targetSeeded||defender.types.includes('grass')||(args.targetSubstituteHp??0)>0?-100:ratio<.6?48:30):
           extended==='yawn'?(args.targetDrowsy||args.defenderStatus||args.targetSafeguard||(args.targetSubstituteHp??0)>0?-100:args.targetHasReserve?25:40):
           extended==='mist'?(args.activeBarriers?.includes('mist')?-100:(defender.moves??[defender.move]).some(m=>{const e=kantoExtendedSupport(m.name);const k=kantoSupportEffect(m.name)?.kind;return e==='stat-drop'||e==='accuracy-drop'||e==='defense-drop'||k==='lower-attack'||k==='lower-defense'||!!kantoOnlineDamageDrop(m.name)})?32:5):
           args.targetMist&&(extended==='stat-drop'||extended==='accuracy-drop'||extended==='defense-drop')?-100:
           extended==='heal'?(ratio<=.55?Math.round(110*Math.min(heal,1-ratio)):-100):
          extended==='switch-lock'?((args.targetSubstituteHp??0)>0||args.targetSwitchLocked?-100:args.targetHasReserve?24:(defender.moves??[defender.move]).some(m=>m.name==='teleport')?35:-100):
          extended==='no-effect'?-100:
          extended==='copy-stages'?((args.hazeBenefit??0)>0?Math.min(60,15*(args.hazeBenefit??0)):-100):
          extended==='confuse-boost'?((args.targetSubstituteHp??0)>0||(args.targetConfusionTurns??0)>0?-100:Math.round((move.name==='swagger'&&defender.move.category==='physical'||move.name==='flatter'&&defender.move.category==='special'?12:30)*move.accuracy/100)):
          extended==='haze'?((args.hazeBenefit??0)>0?Math.min(60,15*(args.hazeBenefit??0)):-100):
          extended==='cleanse'?(move.name==='aromatherapy'?(args.ownStatusCount??(args.actorStatus?1:0))>0?45:-100:['burn','poison','paralysis'].includes(args.actorStatus??'')?40:-100):
          extended==='inflict-status'?((args.targetSubstituteHp??0)>0||args.defenderStatus||kantoNaturalInflictedStatus(move.name)==='burn'&&defender.types.includes('fire')||kantoNaturalInflictedStatus(move.name)==='poison'&&defender.types.some(t=>t==='poison'||t==='steel')?-100:Math.round(35*move.accuracy/100)):
          extended==='baton-pass'?(bench.some(b=>b.hp>0)&&Object.values(args.actorBoostStages??{}).some(v=>v>0)&&ratio<.65?40:-100):
          extended==='sleep-talk'?-100:
          extended==='metronome'?(ratio>.3?24:12):
          extended==='transform'?(!args.actorTransformed&&!args.targetTransformed&&!(args.targetSubstituteHp??0)&&(defender.moves??[defender.move]).some(m=>!['transform','teleport'].includes(m.name))?85:-100):
          extended==='substitute'?((args.actorSubstituteHp??0)>0||ratio<.65?-100:26):
          (args.targetSubstituteHp??0)>0?-100:
          extended==='confusion'?((args.targetConfusionTurns??0)>0?-100:Math.round(38*move.accuracy/100)):
          extended==='disable'?(!args.targetLastUsedSkill||args.targetDisabledSkill?-100:24):
          extended==='stat-drop'?(Object.keys(kantoNaturalStatDrop(move.name)!).some(key=>({attackDrops:args.targetAttackDrops??0,defenseDrops:args.targetDefenseDrops??0,speedDrops:args.targetSpeedDrops??0,specialDefenseDrops:args.targetSpecialDefenseDrops??0}[key as 'attackDrops'|'defenseDrops'|'speedDrops'|'specialDefenseDrops']<6))?24:-100):
          extended==='accuracy-drop'?((args.targetAccuracyDrops??0)>=6?-100:22):
          ((args.targetDefenseDrops??0)>=6||!moves.some(m=>m.category==='physical'&&m.power>0)?-100:24);
        decisions.push({action:'move',moveName:move.name,score});continue;
      }
      if(boost){
        const relevant=(key:StageBoostKey)=>key==='attackBoosts'?moves.some(m=>m.category==='physical'&&m.power>0):key==='specialAttackBoosts'?moves.some(m=>m.category==='special'&&m.power>0):key==='defenseBoosts'?defender.move.category==='physical':key==='specialDefenseBoosts'?defender.move.category==='special':actor.stats.speed<=defender.stats.speed;
        const useful=(Object.entries(boost) as [StageBoostKey,number][]).filter(([key])=>relevant(key)&&(args.actorBoostStages?.[key]??0)<6);
        const score=actorHp/actor.stats.hp<.35||!useful.length?-100:useful.some(([key])=>(args.actorBoostStages?.[key]??0)===0)?35:15;
        decisions.push({action:'move',moveName:move.name,score});continue;
      }
      if(signature){
        const weather=gymWeatherMove(move.name);
        if(weather){
          const ownHurt=gymWeatherResidual(weather,actor.types,actor.stats.hp)>0;
          const foeHurt=gymWeatherResidual(weather,defender.types,defender.stats.hp)>0;
          const benefit=moves.some(m=>m.category!=='status'&&gymWeatherMultiplier(weather,m.type)>1);
          const risk=gymWeatherMultiplier(weather,defender.move.type)>1;
          const score=args.weather===weather?-100:weather==='hail'||weather==='sandstorm'?(foeHurt&&!ownHurt?30:-100):benefit&&!risk?28:-100;
          decisions.push({action:'move',moveName:move.name,score});continue;
        }
        const score=signature==='snatch'?((defender.moves??[defender.move]).some(m=>gymSnatchable(m.name))?26:-100)
          :signature==='roar'?(args.targetHasReserve?10:-100)
          :signature==='torment'?(args.targetTormented?-100:(defender.moves??[defender.move]).length<=2?26:12)
          :signature==='taunt'?((args.targetTauntActions??0)>0||!(defender.moves??[defender.move]).some(m=>m.category==='status')?-100:30)
          :signature==='double-team'?((args.evasionStage??0)>=6||actorHp/actor.stats.hp<.35?-100:(args.evasionStage??0)===0?28:12)
          :signature==='rest'?(actorHp/actor.stats.hp<=.4?70:actorHp/actor.stats.hp<=.6&&!!args.actorStatus?45:-100)
          :signature==='toxic'?(args.defenderStatus||defender.types.includes('poison')||defender.types.includes('steel')?-100:36)
          :signature==='protect'?(!args.protectRepeated&&args.defenderStatus==='poison'?26:-100)
          :signature==='reflect'||signature==='light-screen'||signature==='safeguard'?(args.activeBarriers?.includes(signature)?-100:signature==='safeguard'?10:(signature==='reflect'&&defender.move.category==='physical'||signature==='light-screen'&&defender.move.category==='special')?30:5)
          :signature==='bulk-up'?((args.bulkUpStage??0)>=6||actorHp/actor.stats.hp<.35?-100:(args.bulkUpStage??0)===0?35:15)
          :((args.calmMindStage??0)>=6||!moves.some(m=>m.category==='special'&&m.power>0)||actorHp/actor.stats.hp<.35?-100:(args.calmMindStage??0)===0?40:18);
        decisions.push({action:'move',moveName:move.name,score});continue;
      }
      if(!support)continue;
      const hpRatio=actorHp/actor.stats.hp;
      let score= support.kind==='heal' ? (hpRatio<=.35?75:hpRatio<=.55?45:-30)
        :support.kind==='status'?25:12;
      if(support.kind==='status'&&move.type==='electric'
        &&kantoTypeMultiplier(move.type,defender.types)===0)score=-100;
      decisions.push({action:'move',moveName:move.name,score});
      continue;
    }
    if(move.name==='future-sight'&&args.targetFutureSight)continue;
    if(move.name==='spit-up'&&!(args.actorStockpile??0))continue;
    if(move.name==='fake-out'&&args.firstActiveTurn===false)continue;
    if(kantoOhkoMove(move.name)){const accuracy=kantoOhkoAccuracy(actor.level,defender.level);decisions.push({action:'move',moveName:move.name,score:accuracy===0||kantoTypeMultiplier(move.type,defender.types)===0||(args.targetSubstituteHp??0)>0?-100:Math.round((args.actorAiming?100:accuracy)*(args.defenderHp??defender.stats.hp)/defender.stats.hp)-cost/5});continue;}
    if(move.name==='dream-eater'&&args.defenderStatus!=='sleep')continue;
    if(move.name==='snore'&&args.actorStatus!=='sleep')continue;
    const reactive=kantoReactiveDamageCategory(move.name);
    if(reactive){decisions.push({action:'move',moveName:move.name,score:defender.move.category===reactive&&kantoTypeMultiplier(move.type,defender.types)>0&&actorHp>actor.stats.hp*.35?24:-100});continue;}
    // Dano previsível com rolls médios fixos, nunca os futuros resultados do RNG.
    const expected=estimate(move);
    const accuracy=gymAccuracyAfterEvasion(move.name,gymWeatherAccuracy(args.weather??null,move),(args.targetIdentified?0:args.targetEvasionStage??0)-(args.targetEvasionDrops??0),args.actorAccuracyDrops??0)/100;
    const delayed=['future-sight','skull-bash','sky-attack','bounce'].includes(move.name)||move.name==='hyper-beam'||move.name==='dig'||move.name==='solar-beam'&&args.weather!=='sunny-day';
    const expectedDamage=move.name==='false-swipe'&&!(args.targetSubstituteHp??0)?Math.min(expected.damage,Math.max(0,(args.defenderHp??defender.stats.hp)-1)):expected.damage;
    const damage=expectedDamage*accuracy*gymWeatherMultiplier(args.weather??null,move.name==='hidden-power'?gymEffectiveMove(move,actor.affinity,args.actorStatus,actor.speciesId).type:move.type)*(delayed?.5:1)*(move.name==='focus-punch'?.25:1);
    const score=kantoSacrificeMove(move.name)&& (actorHp>actor.stats.hp*.25||!bench.some(b=>b.hp>0))?-100:expected.effectiveness===0?-100
      :Math.round(100*damage/Math.max(1,defender.stats.hp))
        +(expectedDamage>=(args.defenderHp??defender.stats.hp)?30:0)
        +(actor.stats.speed>defender.stats.speed?accuracy*kantoOnlineFlinchChance(move.name)*.15:0)
        +accuracy*kantoOnlineFreezeChance(move.name)*.15
        +(!args.defenderStatus&&!(args.targetSubstituteHp??0)?accuracy*(move.name==='tri-attack'?5:move.name==='poison-fang'&&!defender.types.some(t=>t==='poison'||t==='steel')?12:move.name==='flame-wheel'&&!defender.types.includes('fire')?3:0):0)
        +(move.name==='flame-wheel'&&args.actorStatus==='freeze'?40:0)
        +(move.name==='snore'&&args.actorStatus==='sleep'?45:0)
        +(move.name==='skull-bash'&&(args.actorBoostStages?.defenseBoosts??0)<6?12:0)
        +(move.name==='bounce'&&!args.defenderStatus?8:0)
        +(move.name==='dream-eater'&&!(args.targetSubstituteHp??0)?Math.round(100*Math.min(actor.stats.hp-actorHp,Math.min(args.defenderHp??defender.stats.hp,damage)/2)/actor.stats.hp):0)
        -Math.round(100*(Math.min(args.targetSubstituteHp||args.defenderHp||defender.stats.hp,damage)*kantoRecoilFraction(move.name)+(kantoCrashMove(move.name)?(1-accuracy)*actor.stats.hp/2:0))/Math.max(1,actorHp))
        -(cost/5);
    decisions.push({action:'move',moveName:move.name,score});
  }
  // A IA não fica em looping de trocas para esquivar sem custo do ataque.
  if((args.consecutiveSwitches??0)===0){
    for(const option of bench){
      if(!Number.isSafeInteger(option.index)||option.index<0
        ||!Number.isSafeInteger(option.hp)||option.hp<0
        ||option.hp>option.combatant.stats.hp)throw new RangeError('Reserva inválida.');
      if(option.hp===0)continue;
      const weakness=kantoTypeMultiplier(defender.move.type,actor.types);
      const replacement=kantoTypeMultiplier(defender.move.type,option.combatant.types);
      const score=Math.round((weakness-replacement)*18)
        +Math.round(12*option.hp/option.combatant.stats.hp)-18;
      decisions.push({action:'switch',toIndex:option.index,score});
    }
  }
  if(actorSp<maxSp&&args.allowConcentrate!==false){
    decisions.push({action:'concentrate',score:actorSp<15?28:actorSp<30?12:-25});
  }
  const sorted=decisions.sort((a,b)=>b.score-a.score||
    (a.action==='move'?0:a.action==='concentrate'?1:2)-
    (b.action==='move'?0:b.action==='concentrate'?1:2));
  return sorted[0]!;
}
