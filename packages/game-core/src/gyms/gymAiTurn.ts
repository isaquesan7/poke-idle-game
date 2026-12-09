import {gymEffectiveCombatant,gymSwitchLocked} from './gymBattleState.js';
/**
 * GYM-02D — adaptador da IA tática ao mesmo contrato de ações do treinador.
 * Sem RNG/visão futura: somente equipe, HP, SP, status e golpes atuais.
 * Nenhuma escrita em saves, badges, trainer stats ou inventário.
 */
import type {GymBattleState,GymSide} from './gymBattleState.js';
import type {GymTurnAction,GymTurnResult} from './gymTurn.js';
import {gymLegalTurnActions,resolveGymTurn} from './gymTurn.js';
import {gymActiveWeather} from './gymWeather.js';
import {gymSpecialStat,gymBarrierActive} from './gymEffects.js';
import {gymAiDecision} from './gymTactics.js';
import {gymSleepTalkMoves} from './gymMetronome.js';
import {kantoTypeMultiplier} from '../combat/kantoBattle.js';

function isLegal(action:GymTurnAction,legal:readonly GymTurnAction[]):boolean{
  return legal.some(candidate=>
    candidate.kind===action.kind&&(
      candidate.kind==='switch'
        ?action.kind==='switch'&&candidate.toIndex===action.toIndex
        :candidate.kind==='move'
          ?action.kind==='move'&&candidate.moveName===action.moveName
          :true
    ));
}

/**
 * Membros nocauteados nunca entram; substituição FORÇADA escolhe a
 * reserva com maior HP proporcional, com desempate pelo slot menor.
 * Reserva conserva HP/SP individual de antes do KO.
 */
export function gymChooseAiAction(
  state:GymBattleState,side:GymSide='leader'
):GymTurnAction{
  const legal=gymLegalTurnActions(state,side);
  if(!legal.length)throw new RangeError('Sem ação legal para este confronto.');
  const party=state[side];
  if(party.needsReplacement){
    const forced=legal.filter((a):a is Extract<GymTurnAction,{kind:'switch'}>=>
      a.kind==='switch');
    if(!forced.length)throw new RangeError('Sem substituto consciente.');
    return [...forced].sort((a,b)=>{
      const x=party.fighters[a.toIndex]!,y=party.fighters[b.toIndex]!;
      return y.hp/y.combatant.stats.hp-x.hp/x.combatant.stats.hp
        ||a.toIndex-b.toIndex;
    })[0]!;
  }
  // Se o adversário ainda precisa substituir, este lado AGUARDA
  // gratuitamente. Não inventar um turno de ataque.
  if(state.player.needsReplacement||state.leader.needsReplacement)
    return {kind:'basic'};

  const actor=party.fighters[party.activeIndex]!;
  if(actor.pendingAction)return {kind:'basic'};
  const enemySide=side==='player'?'leader':'player';
  const enemy=state[enemySide].fighters[state[enemySide].activeIndex]!;
  const own=gymEffectiveCombatant(actor), slots=own.moves??[own.move];
  const asleep=actor.status==='sleep'&&(actor.sleepActions??0)>0;
  const sleepTalk=legal.find(a=>a.kind==='move'&&a.moveName==='sleep-talk');
  if(asleep&&sleepTalk&&gymSleepTalkMoves(slots).length)return sleepTalk;
  const permittedMoves=slots.filter(m=>legal.some(a=>a.kind==='move'&&a.moveName===m.name)&&m.name!=='sleep-talk'&&(m.name!=='snore'||asleep));
  const bench=legal.flatMap(a=>a.kind==='switch'?[{
    index:a.toIndex,combatant:party.fighters[a.toIndex]!.combatant,
    hp:party.fighters[a.toIndex]!.hp
  }]:[]);
  const proposed=gymAiDecision({
    actor:{...gymEffectiveCombatant(actor),moves:permittedMoves,stats:{...gymEffectiveCombatant(actor).stats,attack:gymSpecialStat(gymEffectiveCombatant(actor).stats.attack,actor.effects?.attackBoosts??0),speed:gymSpecialStat(gymEffectiveCombatant(actor).stats.speed,actor.effects?.speedBoosts??0,actor.effects?.speedDrops??0),specialAttack:gymSpecialStat(gymEffectiveCombatant(actor).stats.specialAttack,actor.effects?.specialAttackBoosts??0,actor.effects?.specialAttackDrops??0)}},
    defender:{...gymEffectiveCombatant(enemy),stats:{...gymEffectiveCombatant(enemy).stats,defense:gymSpecialStat(gymEffectiveCombatant(enemy).stats.defense,enemy.effects?.defenseBoosts??0),speed:gymSpecialStat(gymEffectiveCombatant(enemy).stats.speed,enemy.effects?.speedBoosts??0,enemy.effects?.speedDrops??0),specialDefense:gymSpecialStat(gymEffectiveCombatant(enemy).stats.specialDefense,enemy.effects?.specialDefenseBoosts??0)}},actorHp:actor.hp,actorSp:actor.sp,defenderHp:enemy.hp,actorTransformed:!!actor.transformation,targetTransformed:!!enemy.transformation,actorSubstituteHp:actor.substituteHp??0,targetSubstituteHp:enemy.substituteHp??0,
    targetTormented:enemy.tormented??false,targetSwitchLocked:gymSwitchLocked(state,enemySide),targetHasReserve:state[enemySide].fighters.some((f,i)=>i!==state[enemySide].activeIndex&&f.hp>0),
    evasionStage:actor.effects?.evasionBoosts??0,targetEvasionStage:enemy.effects?.evasionBoosts??0,targetTauntActions:enemy.tauntActions??0,
    hazeBenefit:Object.entries(enemy.effects??{}).reduce((n,[k,v])=>n+(k.endsWith('Boosts')?v:-v),0)-Object.entries(actor.effects??{}).reduce((n,[k,v])=>n+(k.endsWith('Boosts')?v:-v),0),ownStatusCount:party.fighters.filter(f=>f.hp>0&&f.status!==null).length,actorStatus:actor.status,defenderStatus:enemy.status,actorBoostStages:actor.effects??{},targetConfusionTurns:enemy.confusionTurns??0,targetDefenseDrops:enemy.effects?.defenseDrops??0,targetAttackDrops:enemy.effects?.attackDrops??0,targetSpeedDrops:enemy.effects?.speedDrops??0,targetSpecialDefenseDrops:enemy.effects?.specialDefenseDrops??0,targetAccuracyDrops:enemy.effects?.accuracyDrops??0,actorAccuracyDrops:actor.effects?.accuracyDrops??0,...(enemy.lastUsedSkill===undefined?{}:{targetLastUsedSkill:enemy.lastUsedSkill}),...(enemy.disabledSkill===undefined?{}:{targetDisabledSkill:enemy.disabledSkill.name}),calmMindStage:actor.effects?.specialAttackBoosts??0,bulkUpStage:Math.min(actor.effects?.attackBoosts??0,actor.effects?.defenseBoosts??0),
    weather:gymActiveWeather(state),
    activeBarriers:(['reflect','light-screen','safeguard','mist'] as const).filter(b=>gymBarrierActive(state,side,b)),
     targetMist:gymBarrierActive(state,enemySide,'mist'),
     actorImprison:!!actor.imprison,actorDestiny:!!actor.destinyBond,...(actor.lastHitType?{actorLastHitType:actor.lastHitType}:{}),targetCursed:!!enemy.cursed,targetEncore:!!enemy.encore,targetFutureSight:!!state[enemySide].futureSight,
     actorRooted:!!actor.rooted,actorCharged:!!actor.charged,targetIdentified:!!enemy.identified,targetNightmare:!!enemy.nightmare,targetSp:enemy.sp,targetSpikes:state[enemySide].spikes??0,actorPerish:actor.perishAt!==undefined,targetPerish:enemy.perishAt!==undefined,
     actorStockpile:actor.stockpile??0,actorCurled:!!actor.curled,actorFuryChain:actor.furyChain??0,
     actorFocused:!!actor.focusedCritical,actorAiming:actor.aimTarget===state[enemySide].activeIndex,actorMudSport:!!actor.mudSport,actorWaterSport:!!actor.waterSport,targetEvasionDrops:enemy.effects?.evasionDrops??0,targetMinimized:!!enemy.minimized,firstActiveTurn:state.turn===(actor.enteredTurn??0),
     targetSeeded:!!enemy.leechSeeded,targetDrowsy:enemy.yawnAt!==undefined,targetSafeguard:gymBarrierActive(state,enemySide,'safeguard'),
    protectRepeated:party.protectChain?.index===party.activeIndex&&party.protectChain.lastTurn===state.turn-1,
    bench,consecutiveSwitches:bench.length?0:1,
    allowConcentrate:legal.some(a=>a.kind==='focus')
  });
  // Troca defensiva: quando o ativo corre risco de KO, avalia reserva
  // CONSCIENTE com HP alto e menor vulnerabilidade ao golpe atualmente
  // conhecido do adversário. Sem prever RNG, HP futuro ou golpes ocultos.
  // Mesma regra para o treinador e para o líder; switch consome ação.
  const hpRatio=actor.hp/gymEffectiveCombatant(actor).stats.hp;
  const incomingType=gymEffectiveCombatant(enemy).move.type;
  const currentWeakness=kantoTypeMultiplier(incomingType,gymEffectiveCombatant(actor).types);
  const defensive=party.voluntarySwitchesUsed<3&&hpRatio<=.3
    ?bench.filter(item=>item.hp/item.combatant.stats.hp>=.65)
      .map(item=>({
        ...item,
        weakness:kantoTypeMultiplier(incomingType,item.combatant.types)
      }))
      .filter(item=>item.weakness<currentWeakness)
      .sort((a,b)=>a.weakness-b.weakness
        ||b.hp/b.combatant.stats.hp-a.hp/a.combatant.stats.hp
        ||a.index-b.index)[0]
    :undefined;
  const action:GymTurnAction=defensive?{kind:'switch',toIndex:defensive.index}
    :proposed.action==='concentrate'
    ?{kind:'focus'}
    :proposed.action==='move'
      ?{kind:'move',moveName:proposed.moveName}
      :proposed.action==='switch'
        ?{kind:'switch',toIndex:proposed.toIndex}
        :{kind:'basic'};
  // Nunca confiar apenas na heurística: o resolvedor é autoridade.
  return isLegal(action,legal)?action:legal.find(a=>a.kind==='move')??legal[0]??{kind:'basic'};
}

/** O treinador fornece APENAS sua ação. Líder decide pelas mesmas regras
 * antes de resolver a rodada com seed explícita.
 */
export function resolveGymAiTurn(
  state:GymBattleState,playerAction:GymTurnAction,seed:number
):GymTurnResult{
  if(state.outcome!=='ongoing')
    return {status:'blocked',state,reason:'Confronto concluído.'};
  return resolveGymTurn(state,playerAction,gymChooseAiAction(state,'leader'),seed);
}
