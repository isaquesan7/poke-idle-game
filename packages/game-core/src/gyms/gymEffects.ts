import {kantoNonScalingDamage} from '../catalog/kantoSpecialDamageMoves.js';
/**
 * GYM-02C2b: efeitos de status próprios da equipe 3x3.
 *
 * Estados permanecem na INSTÂNCIA ao recolher o Pokémon, sem curar HP.
 * O motor regional não é alterado. Efeitos ainda não contemplados (sono,
 * confusão e acerto secundário por impacto) devem ser recusados no turno.
 */
import {gymEffectiveCombatant,gymUproarActive} from './gymBattleState.js';
import type {GymBattleState,GymFighterState,GymSide} from './gymBattleState.js';
import type {StageBoost,StageBoostKey} from '../catalog/kantoStageBoostMoves.js';
import type {KantoBattleStatus} from '../combat/kantoStatusEffects.js';

export type GymStage='attackDrops'|'defenseDrops'|'speedDrops'|'specialDefenseDrops'|'specialAttackDrops';
export interface GymEffects {
  readonly attackDrops:number;
  readonly defenseDrops:number;
  readonly speedDrops:number;
  readonly specialDefenseDrops:number;
  readonly evasionBoosts?:number;
  readonly evasionDrops?:number;
  readonly accuracyDrops?:number;
  readonly attackBoosts?:number;
  readonly defenseBoosts?:number;
  readonly specialAttackDrops?:number;
  readonly specialAttackBoosts?:number;
  readonly specialDefenseBoosts?:number;
  readonly speedBoosts?:number;
}
export const GYM_EMPTY_EFFECTS:GymEffects=Object.freeze({
  attackDrops:0,defenseDrops:0,speedDrops:0,specialDefenseDrops:0
});

export function gymStatusAllowed(status:KantoBattleStatus,types:readonly string[]):boolean{
  if(status==='freeze')return !types.includes('ice');
  if(status==='burn')return !types.includes('fire');
  if(status==='poison')return !types.includes('poison')&&!types.includes('steel');
  return true;
}
export function gymReplaceFighter(
  state:GymBattleState,side:GymSide,
  change:(fighter:GymFighterState)=>GymFighterState
):GymBattleState{
  if(state.outcome!=='ongoing'||state[side].needsReplacement)
    throw new RangeError('Combatente indisponível.');
  const party=state[side],idx=party.activeIndex,old=party.fighters[idx]!;
  if(old.hp<=0)throw new RangeError('Combatente desmaiado.');
  const replacement=change(old);
  if(replacement.combatant!==old.combatant||replacement.uid!==old.uid
    ||replacement.hp!==old.hp||replacement.sp!==old.sp
    ||replacement.retreatRecoveriesUsed!==old.retreatRecoveriesUsed)
    throw new RangeError('Mutação de HP/SP ou identidade não permitida.');
  if(replacement===old)return state;
  const fighters=[...party.fighters] as [
    GymFighterState,GymFighterState,GymFighterState
  ];
  fighters[idx]=replacement;
  return {...state,[side]:{...party,fighters}};
}
export type GymBarrier='reflect'|'light-screen'|'safeguard'|'mist';
export function gymBarrierActive(state:GymBattleState,side:GymSide,barrier:GymBarrier):boolean{
 return (state[side].barriers?.[barrier]??0)>state.turn;
}
export function gymSetBarrier(state:GymBattleState,side:GymSide,barrier:GymBarrier):GymBattleState{
 if(gymBarrierActive(state,side,barrier))return state;
 return {...state,[side]:{...state[side],barriers:{...state[side].barriers,[barrier]:state.turn+5}}};
}
export function gymBreakScreens(state:GymBattleState,side:GymSide):GymBattleState{
 if(!gymBarrierActive(state,side,'reflect')&&!gymBarrierActive(state,side,'light-screen'))return state;
 return {...state,[side]:{...state[side],barriers:{...state[side].barriers,reflect:0,'light-screen':0}}};
}
export function gymProtectedDamage(state:GymBattleState,side:GymSide,category:string,name:string,damage:number,critical:boolean):number{
 if(damage<=0||critical||kantoNonScalingDamage(name))return damage;
 if((category==='physical'&&gymBarrierActive(state,side,'reflect'))||
    (category==='special'&&gymBarrierActive(state,side,'light-screen')))return Math.max(1,Math.floor(damage/2));
 return damage;
}
export function gymProtectAttempt(state:GymBattleState,side:GymSide,roll:()=>number):{state:GymBattleState;success:boolean}{
 const party=state[side],old=party.protectChain;
 const repeats=old?.index===party.activeIndex&&old.lastTurn===state.turn-1?old.uses:0;
 const success=repeats===0||roll()<2**(-Math.min(8,repeats));
 return {success,state:{...state,[side]:{...party,protectChain:{index:party.activeIndex,lastTurn:state.turn,uses:success?Math.min(8,repeats+1):0}}}};
}
/** Set/clear the next forced action without modifying HP/SP or move slots. */
export function gymPendingAction(state:GymBattleState,side:GymSide,pending:GymFighterState['pendingAction']):GymBattleState{
 return gymReplaceFighter(state,side,old=>{
  const {pendingAction:previous,...rest}=old;
  return pending?{...rest,pendingAction:pending}:rest;
 });
}
/** Rest replaces the primary condition, including toxic's counter.
 * Self-induced sleep is independent of Safeguard; confusion is not a primary status.
 */
export function gymRestSleep(state:GymBattleState,side:GymSide):GymBattleState{
 return gymReplaceFighter(state,side,old=>{
  const {toxicStage,...rest}=old;
  return {...rest,status:'sleep',sleepActions:2};
 });
}
export function gymTorment(state:GymBattleState,side:GymSide):GymBattleState{
 return gymReplaceFighter(state,side,old=>old.tormented?old:{...old,tormented:true});
}
export function gymRememberSkill(state:GymBattleState,side:GymSide,name:string|null):GymBattleState{
 return gymReplaceFighter(state,side,old=>{const {lastSkill,...rest}=old;return name===null?rest:{...rest,lastSkill:name,lastUsedSkill:name};});
}
/** Disable targets the last used equipped skill, not the free basic attack. */
export function gymDisable(state:GymBattleState,side:GymSide,actions:number):GymBattleState{
 if(!Number.isSafeInteger(actions)||actions<2||actions>5)throw new RangeError('Disable duration invalid');
 return gymReplaceFighter(state,side,old=>{
  const name=old.lastUsedSkill;
  if(old.disabledSkill||!name||!(gymEffectiveCombatant(old).moves??[gymEffectiveCombatant(old).move]).some(m=>m.name===name))return old;
  return {...old,disabledSkill:{name,actions}};
 });
}
export function gymTickDisable(state:GymBattleState,side:GymSide):GymBattleState{
 return gymReplaceFighter(state,side,old=>{
  const {disabledSkill,...rest}=old;
  return !disabledSkill?old:disabledSkill.actions<=1?rest:{...rest,disabledSkill:{...disabledSkill,actions:disabledSkill.actions-1}};
 });
}
export function gymDropAccuracy(state:GymBattleState,side:GymSide):GymBattleState{
 if(gymBarrierActive(state,side,'mist'))return state;
 return gymReplaceFighter(state,side,old=>{
  const effects=old.effects??GYM_EMPTY_EFFECTS;
  return (effects.accuracyDrops??0)>=6?old:{...old,effects:{...effects,accuracyDrops:Math.min(6,(effects.accuracyDrops??0)+1)}};
 });
}
export function gymTaunt(state:GymBattleState,side:GymSide):GymBattleState{
 return gymReplaceFighter(state,side,old=>(old.tauntActions??0)>0?old:{...old,tauntActions:2});
}
export function gymTickTaunt(state:GymBattleState,side:GymSide):GymBattleState{
 return gymReplaceFighter(state,side,old=>({...old,tauntActions:Math.max(0,(old.tauntActions??0)-1)}));
}
export function gymDoubleTeam(state:GymBattleState,side:GymSide):GymBattleState{
 return gymReplaceFighter(state,side,old=>{
  const e=old.effects??GYM_EMPTY_EFFECTS;
  return {...old,effects:{...e,evasionBoosts:Math.min(6,(e.evasionBoosts??0)+1)}};
 });
}
export function gymAccuracyAfterEvasion(name:string,accuracy:number,evasion:number,accuracyDrops=0):number{
 if(['shock-wave','aerial-ace','swift','feint-attack','faint-attack','magical-leaf','shadow-punch','vital-throw','yawn','mind-reader','lock-on','foresight','odor-sleuth','perish-song'].includes(name))return 100;
 const stage=Math.max(-6,Math.min(6,evasion+accuracyDrops));
 return Math.min(100,stage>=0?accuracy*3/(3+stage):accuracy*(3-stage)/3);
}
export function gymThaw(state:GymBattleState,side:GymSide):GymBattleState{
 return gymReplaceFighter(state,side,old=>old.status==='freeze'?{...old,status:null}:old);
}
export function gymApplyStatus(
  state:GymBattleState,side:GymSide,status:KantoBattleStatus
):GymBattleState{
  const current=state[side].fighters[state[side].activeIndex]!;
  if(gymBarrierActive(state,side,'safeguard')||current.status!==null||!gymStatusAllowed(status,gymEffectiveCombatant(current).types))
    return state;
  return gymReplaceFighter(state,side,old=>({...old,status}));
}
/** Toxic occupies the ordinary poison slot but tracks its own residual counter. */
export function gymApplyToxic(state:GymBattleState,side:GymSide):GymBattleState{
 const poisoned=gymApplyStatus(state,side,'poison');
 return poisoned===state?state:gymReplaceFighter(poisoned,side,old=>({...old,toxicStage:1}));
}
export function gymTickToxic(state:GymBattleState,side:GymSide):GymBattleState{
 return gymReplaceFighter(state,side,old=>old.toxicStage===undefined?old:{...old,toxicStage:Math.min(15,old.toxicStage+1)});
}
/** Positive stages persist per instance, as existing Gym debuffs do. */
export function gymCalmMind(state:GymBattleState,side:GymSide):GymBattleState{
 return gymReplaceFighter(state,side,old=>{
  const effects=old.effects??GYM_EMPTY_EFFECTS;
  const a=effects.specialAttackBoosts??0,d=effects.specialDefenseBoosts??0;
  return a>=6&&d>=6?old:{...old,effects:{...effects,specialAttackBoosts:Math.min(6,a+1),specialDefenseBoosts:Math.min(6,d+1)}};
 });
}
/** Same individual stages/caps as Calm Mind; no permanent training change. */
export function gymBulkUp(state:GymBattleState,side:GymSide):GymBattleState{
 return gymReplaceFighter(state,side,old=>{
  const e=old.effects??GYM_EMPTY_EFFECTS;
  return {...old,effects:{...e,attackBoosts:Math.min(6,(e.attackBoosts??0)+1),defenseBoosts:Math.min(6,(e.defenseBoosts??0)+1)}};
 });
}
export function gymApplyStageBoost(state:GymBattleState,side:GymSide,boost:StageBoost):GymBattleState{
 return gymReplaceFighter(state,side,old=>{
  const effects={...(old.effects??GYM_EMPTY_EFFECTS)};
  let changed=false;
  for(const [key,amount] of Object.entries(boost) as [StageBoostKey,number][]){
   const previous=effects[key]??0;
   const next=Math.min(6,previous+amount);
   if(next!==previous){Object.assign(effects,{[key]:next});changed=true;}
  }
  return changed?{...old,effects}:old;
 });
}
export function gymSteelWingBoost(state:GymBattleState,side:GymSide):GymBattleState{
 return gymReplaceFighter(state,side,old=>{
  const e=old.effects??GYM_EMPTY_EFFECTS;
  return {...old,effects:{...e,defenseBoosts:Math.min(6,(e.defenseBoosts??0)+1)}};
 });
}
export function gymOverheatDrop(state:GymBattleState,side:GymSide):GymBattleState{
 return gymReplaceFighter(state,side,old=>{
  const e=old.effects??GYM_EMPTY_EFFECTS;
  return {...old,effects:{...e,specialAttackDrops:Math.min(6,(e.specialAttackDrops??0)+2)}};
 });
}
export function gymSpecialStat(value:number,boosts:number,drops=0):number{
 const stage=boosts-drops;
 return stage>=0?Math.max(1,Math.floor(value*(2+stage)/2)):gymDamageStat(value,-stage);
}
export function gymDropStat(
  state:GymBattleState,side:GymSide,stage:GymStage,selfInflicted=false
):GymBattleState{
   if(!selfInflicted&&gymBarrierActive(state,side,'mist'))return state;
  return gymReplaceFighter(state,side,old=>{
    const effects=old.effects??GYM_EMPTY_EFFECTS;
    const previous=effects[stage]??0;
    if(previous>=6)return old;
    return {...old,effects:{...effects,[stage]:previous+1}};
  });
}
export function gymDamageStat(value:number,drops:number):number{
  return Math.max(1,Math.floor(value*2/(2+drops)));
}

/** Confusão não ocupa o slot de burn/poison/paralysis/sleep.
 * Duração entre 2 e 5 AÇÕES DO PRÓPRIO Pokémon, congelada na reserva.
 * Não substituir duração existente com novos acertos; válido nos dois lados.
 */
export function gymApplyConfusion(
  state:GymBattleState,side:GymSide,actions:number
):GymBattleState{
  if(!Number.isSafeInteger(actions)||actions<2||actions>5)
    throw new RangeError('Duração de confusão inválida.');
  if(gymBarrierActive(state,side,'safeguard'))return state;
  return gymReplaceFighter(state,side,old=>
    (old.confusionTurns??0)>0?old:{...old,confusionTurns:actions});
}
export function gymTickConfusion(state:GymBattleState,side:GymSide):GymBattleState{
  return gymReplaceFighter(state,side,old=>{
    const remaining=old.confusionTurns??0;
    if(remaining===0)return old;
    return {...old,confusionTurns:remaining-1};
  });
}
/** Autodano de confusão: poder40, físico, sem STAB, crítico nem vantagem
 * de tipo, fórmula base Kanto. Não é um golpe equipável e não gasta SP.
 */
export function gymConfusionSelfDamage(
  stats:Readonly<{level:number;attack:number;defense:number}>
):number{
  if(!Number.isSafeInteger(stats.level)||stats.level<1||stats.level>100
    ||!Number.isSafeInteger(stats.attack)||stats.attack<1
    ||!Number.isSafeInteger(stats.defense)||stats.defense<1)
    throw new RangeError('Atributos de confusão inválidos.');
  return Math.max(1,Math.floor(
    ((2*stats.level/5+2)*40*stats.attack/Math.max(1,stats.defense))/50+2));
}

/** Sono do motor Kanto: 1 a 3 AÇÕES próprias perdidas, preservadas ao
 * recolher Pokémon. O alvo acorda antes da próxima ação após chegar a zero.
 * Um status principal já existente não pode ser sobrescrito por sono.
 */
export function gymApplySleep(
  state:GymBattleState,side:GymSide,actions:number
):GymBattleState{
  if(!Number.isSafeInteger(actions)||actions<1||actions>3)
    throw new RangeError('Duração de sono inválida.');
  const actor=state[side].fighters[state[side].activeIndex]!;
  // Não gerar sequer uma cópia de estado quando o status já está ocupado.
  if(actor.status!==null||gymBarrierActive(state,side,'safeguard')||gymUproarActive(state))return state;
  return gymReplaceFighter(state,side,old=>({
    ...old,status:'sleep',sleepActions:actions
  }));
}
export function gymTickSleep(state:GymBattleState,side:GymSide):GymBattleState{
  return gymReplaceFighter(state,side,old=>{
    if(old.status!=='sleep')return old;
    const remaining=old.sleepActions??0;
    return remaining>0?{...old,sleepActions:remaining-1}:
      {...old,status:null,sleepActions:0};
  });
}

/** Cleanse only major status, not volatile effects, HP, SP or knocked-out members. */
export function gymCleanseStatus(state:GymBattleState,side:GymSide,team:boolean):GymBattleState{
 const party=state[side];
 const clean=(f:GymFighterState):GymFighterState=>{
  if(f.hp<=0||f.status===null||(!team&&!['burn','poison','paralysis'].includes(f.status)))return f;
  const {toxicStage,...rest}=f;return {...rest,status:null,sleepActions:0};
 };
 if(!team)return gymReplaceFighter(state,side,clean);
 const fighters:[GymFighterState,GymFighterState,GymFighterState]=[clean(party.fighters[0]),clean(party.fighters[1]),clean(party.fighters[2])];
 return fighters.every((f,i)=>f===party.fighters[i])?state:{...state,[side]:{...party,fighters}};
}
