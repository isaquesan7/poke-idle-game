/**
 * GYM-02C1: resolvedor puro de rodadas 3x3 para dano, ataques e trocas.
 *
 * Deliberadamente NÃO conecta save/UI, recompensas ou ataques de status.
 * O catálogo de suporte, drenagem, efeitos secundários, Concentrar e duração
 * de condições exigem o próximo recorte antes dos Ginásios jogáveis.
 */
import type {Combatant,KantoMove,KantoBattleVisualFrame} from '../combat/kantoBattle.js';
import {kantoDamage,kantoTypeMultiplier} from '../combat/kantoBattle.js';
import {gymReplaceFighter,gymCleanseStatus,gymApplyStatus,gymDropStat,gymApplyStageBoost,GYM_EMPTY_EFFECTS,
  gymApplyConfusion,gymTickConfusion,gymConfusionSelfDamage,
  gymApplySleep,gymTickSleep,gymApplyToxic,gymTickToxic,gymCalmMind,gymSpecialStat,gymBulkUp,gymSteelWingBoost,gymOverheatDrop,gymBarrierActive,gymSetBarrier,gymBreakScreens,gymProtectedDamage,gymProtectAttempt,gymPendingAction,gymRestSleep,gymTaunt,gymTickTaunt,gymDoubleTeam,gymAccuracyAfterEvasion,gymThaw,gymTorment,gymRememberSkill,gymDisable,gymTickDisable,gymDropAccuracy} from './gymEffects.js';
import {gymWeatherMove,gymActiveWeather,gymSetWeather,gymWeatherAccuracy,gymWeatherDamage,gymWeatherResidual} from './gymWeather.js';
import {gymSecretPowerEffect,gymSnatchable,gymCamouflageType} from './gymTerrain.js';
import {gymMetronomeMove,gymCopyableMove,gymSleepTalkMoves} from './gymMetronome.js';
import {gymEffectiveMove} from './gymVariableMoves.js';
import {kantoSacrificeMove,kantoReactiveDamageCategory,kantoOnlineFlinchChance,kantoOnlineFreezeChance,kantoOnlineDamageDrop,kantoOnlineConfusionChance,kantoOnlineSelfBoost,kantoRecoilFraction,kantoCrashMove,kantoBindingMove,kantoChargedNaturalMove,kantoCanHitAirborne,kantoOhkoMove,kantoOhkoAccuracy,kantoRampageMove,kantoMagnitudePower} from '../catalog/kantoSpecialDamageMoves.js';
import {kantoNaturalInflictedStatus,kantoNaturalStatDrop,describeNaturalStatDrop,kantoExtendedSupport,kantoExtendedHealingFraction} from '../catalog/kantoExtendedSupport.js';
import {kantoStageBoost,kantoStageBoostDescription} from '../catalog/kantoStageBoostMoves.js';
import {gymSignatureSupport} from './gymSignatureTms.js';
import {gymPsychicSecondary} from './gymPsychicMoves.js';
import {kantoMoveSecondaryEffect,kantoPerHitSecondaryEffect} from '../combat/kantoStatusEffects.js';
import {kantoRollHitCount} from '../combat/kantoMultiHit.js';
import {kantoSupportEffect} from '../catalog/kantoSupportMoves.js';
import {kantoMoveSpCost,KANTO_BASIC_ATTACK,KANTO_SP_BALANCE} from '../combat/kantoSkillEnergy.js';
import {gymActiveBinding,gymActiveSwitchLock,gymSwitchLocked,gymUproarActive,applyGymDamage,applyGymDirectDamage,createGymSubstitute,gymSubstituteCost,gymEffectiveCombatant,transformGymFighter,applyGymResidual,spendGymSp,switchGymPokemon,gymBatonPass,healGymHp,focusGymSp,forceGymSwitch} from './gymBattleState.js';
import type {GymBattleState,GymSide,GymFighterState} from './gymBattleState.js';

export const GYM_MAX_TURNS=120;

export type GymTurnAction=
  | {readonly kind:'switch';readonly toIndex:number}
  | {readonly kind:'basic'}
  | {readonly kind:'focus'}
  | {readonly kind:'move';readonly moveName:string};

export type GymTurnResult=
  | {readonly status:'applied';readonly state:GymBattleState;
      readonly log:readonly string[];readonly frames:readonly KantoBattleVisualFrame[];
      readonly snapshots:readonly GymBattleState[];
      readonly seedAfter:number}
  | {readonly status:'blocked';readonly state:GymBattleState;readonly reason:string};

const other=(side:GymSide):GymSide=>side==='player'?'leader':'player';
/** O mesmo contrato de frames usado pelo BattleStage regional.
 * Cada quadro corresponde a UMA linha do log, derivado de estados
 * já resolvidos pelo core (sem rolls ou efeitos adicionais).
 */
function gymLogFrame(
  before:GymBattleState,after:GymBattleState,line:string,
  override:Partial<KantoBattleVisualFrame>={}
):KantoBattleVisualFrame{
  const previous=(side:GymSide)=>before[side].fighters[before[side].activeIndex]!;
  const next=(side:GymSide)=>after[side].fighters[after[side].activeIndex]!;
  const changed=(side:GymSide)=>before[side].activeIndex===after[side].activeIndex;
  const pLost=changed('player')?Math.max(0,previous('player').hp-next('player').hp):0;
  const lLost=changed('leader')?Math.max(0,previous('leader').hp-next('leader').hp):0;
  const pGain=changed('player')?Math.max(0,next('player').hp-previous('player').hp):0;
  const lGain=changed('leader')?Math.max(0,next('leader').hp-previous('leader').hp):0;
  const pSp=changed('player')?Math.max(0,next('player').sp-previous('player').sp):0;
  const lSp=changed('leader')?Math.max(0,next('leader').sp-previous('leader').sp):0;
  const statusChanged=(side:GymSide)=>changed(side)&&(
    previous(side).status!==next(side).status||
    previous(side).confusionTurns!==next(side).confusionTurns||
    previous(side).sleepActions!==next(side).sleepActions||
    previous(side).effects!==next(side).effects);
  const pStatus=statusChanged('player'),lStatus=statusChanged('leader');
  const target=pLost?'player':lLost?'wild':pGain?'player':lGain?'wild':
    pSp?'player':lSp?'wild':pStatus?'player':lStatus?'wild':null;
  const amount=pLost||lLost||pGain||lGain;
  const kind=pLost||lLost?line.includes('residual')?'residual':'attack':
    pGain||lGain?'heal':pSp||lSp?'focus':
      pStatus||lStatus?'status':line.includes('errou')?'miss':'info';
  return {
    playerHp:next('player').hp,wildHp:next('leader').hp,
    playerSp:next('player').sp,wildSp:next('leader').sp,
    kind,target,amount,
    spRecovery:pSp||lSp,
    ...override
  };
}

const failure=(state:GymBattleState,reason:string):GymTurnResult=>
  ({status:'blocked',state,reason});
type Validated={readonly action:GymTurnAction;readonly move:KantoMove|null;
  readonly priority:number};

function gymImprisoned(state:GymBattleState,side:GymSide,name:string):boolean{
 const foe=state[side==='player'?'leader':'player'],f=foe.fighters[foe.activeIndex]!,c=gymEffectiveCombatant(f);
 return f.hp>0&&!!f.imprison&&(c.moves??[c.move]).some(m=>m.name===name);
}
function gymEncoreMove(state:GymBattleState,side:GymSide):string|undefined{
 const p=state[side],f=p.fighters[p.activeIndex]!,c=gymEffectiveCombatant(f);
 const m=f.encore&&(c.moves??[c.move]).find(m=>m.name===f.encore?.name);
 return m&&f.sp>=kantoMoveSpCost(m)&&f.disabledSkill?.name!==m.name&&!(f.tormented&&f.lastSkill===m.name)&&!(f.tauntActions&&m.category==='status')&&!gymImprisoned(state,side,m.name)?m.name:undefined;
}
function validateAction(
  state:GymBattleState,side:GymSide,action:GymTurnAction
):Validated|null{
  const party=state[side];
  if(!action||typeof action!=='object'||!('kind' in action))return null;
  if(party.needsReplacement){
    if(action.kind!=='switch')return null;
    const target=party.fighters[action.toIndex];
    return target&&action.toIndex!==party.activeIndex&&target.hp>0
      ?{action,move:null,priority:99}:null;
  }
  // A free forced substitution must not consume a waiting actor's charge/recharge.
  if(state[side==='player'?'leader':'player'].needsReplacement)
    return action.kind==='basic'?{action,move:KANTO_BASIC_ATTACK,priority:0}:null;
  const waiting=party.fighters[party.activeIndex];
  if(waiting?.pendingAction){
    if(action.kind!=='basic')return null;
    if(waiting.pendingAction==='recharge')return {action,move:null,priority:0};
    const pending=(gymEffectiveCombatant(waiting).moves??[gymEffectiveCombatant(waiting).move]).find(m=>m.name===waiting.pendingAction);
    return pending?{action,move:pending,priority:pending.priority}:null;
  }
  if(action.kind==='switch'){
    if(!Number.isSafeInteger(action.toIndex)||action.toIndex<0||action.toIndex>2
      ||action.toIndex===party.activeIndex
      ||gymSwitchLocked(state,side)
      ||party.voluntarySwitchesUsed>=3
      ||party.fighters[action.toIndex]?.hp===0)return null;
    return {action,move:null,priority:6};
  }
  const active=party.fighters[party.activeIndex];
  if(!active||active.hp<=0)return null;
  const encore=gymEncoreMove(state,side);
  if(encore&&!(action.kind==='move'&&action.moveName===encore))return null;
  if(action.kind==='basic')
    return {action,move:KANTO_BASIC_ATTACK,priority:KANTO_BASIC_ATTACK.priority};
  if(action.kind==='focus'){
    if(active.sp===active.maxSp
      ||active.focusUses>=KANTO_SP_BALANCE.maxFocusUses
      ||state.turn-active.lastFocusTurn<KANTO_SP_BALANCE.focusCooldownTurns)return null;
    return {action,move:null,priority:0};
  }
  if(action.kind!=='move'||typeof action.moveName!=='string')return null;
  const move=(gymEffectiveCombatant(active).moves??[gymEffectiveCombatant(active).move])
    .find(m=>m.name===action.moveName);
  if(!move||move.name===KANTO_BASIC_ATTACK.name||gymImprisoned(state,side,move.name)
    ||kantoMoveSpCost(move)>active.sp)return null;
  if(active.disabledSkill?.name===move.name||active.tormented&&active.lastSkill===move.name)return null;
  if(move.category==='status'){
    if((active.tauntActions??0)>0)return null;
    const support=kantoSupportEffect(move.name);
    if(!support&&!gymSignatureSupport(move.name)&&!kantoStageBoost(move.name)&&!kantoExtendedSupport(move.name))return null;
    if((support?.kind==='heal'||kantoExtendedSupport(move.name)==='heal')&&active.hp===gymEffectiveCombatant(active).stats.hp)return null;
    if(move.name==='transform'&&active.transformation)return null;
    if(move.name==='substitute'&&(active.substituteHp||active.hp<=gymSubstituteCost(active)))return null;
    if(move.name==='rest'&&(gymUproarActive(state)||active.status==='sleep'||active.hp===gymEffectiveCombatant(active).stats.hp&&active.status===null))return null;
  }
  return {action,move,priority:move.priority};
}
/** Catálogo de ações efetivamente executáveis. Serve AO MESMO TEMPO
 * aos botões do jogador e à IA; nenhuma decisão pode contornar quotas.
 * Se qualquer ativo caiu, só há substituição obrigatória (ou aguardar).
 */
export function gymLegalTurnActions(
  state:GymBattleState,side:GymSide
):readonly GymTurnAction[]{
  if(state.outcome!=='ongoing')return [];
  if(state.player.needsReplacement||state.leader.needsReplacement){
    if(!state[side].needsReplacement)return [{kind:'basic'}];
    return state[side].fighters.flatMap((f,i)=>
      f.hp>0&&i!==state[side].activeIndex
        ?[{kind:'switch' as const,toIndex:i}]:[]);
  }
  const actor=state[side].fighters[state[side].activeIndex]!;
  const candidates:GymTurnAction[]=[
    {kind:'basic'}, {kind:'focus'},
    ...(gymEffectiveCombatant(actor).moves??[gymEffectiveCombatant(actor).move]).map(move=>({
      kind:'move' as const,moveName:move.name
    })),
    ...state[side].fighters.map((_,i)=>({kind:'switch' as const,toIndex:i}))
  ];
  return candidates.filter(action=>validateAction(state,side,action)!==null);
}

function combatantUsing(fighter:GymFighterState,move:KantoMove):Combatant{
  const {moves:_unused,...actor}=gymEffectiveCombatant(fighter);
  return {...actor,move,
    rank:move.name===KANTO_BASIC_ATTACK.name?0:
      gymEffectiveCombatant(fighter).ranks?.[move.name]??gymEffectiveCombatant(fighter).rank};
}

/** Cada rodada recebe seed uint32 explícita. Não consulta Date/Math.random.
 * Uma troca VOLUNTÁRIA tem prioridade e substitui a ação de ataque; o
 * oponente pode atingir o Pokémon recém-entrado no mesmo turno.
 * KO só permite substituição FORÇADA em uma etapa de entrada gratuita:
 * ninguém ganha ação extra de ataque enquanto essa escolha é feita.
 */
export function resolveGymTurn(
  input:GymBattleState,playerAction:GymTurnAction,
  leaderAction:GymTurnAction,seed:number
):GymTurnResult{
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)
    return failure(input,'Seed inválida.');
  if(input.outcome!=='ongoing')return failure(input,'Confronto concluído.');
  const p=validateAction(input,'player',playerAction);
  const l=validateAction(input,'leader',leaderAction);
  if(!p||!l)return failure(input,'Ação inválida, golpe sem SP ou troca indisponível.');
  const forced=input.player.needsReplacement||input.leader.needsReplacement;
  if(forced){
    // A escolha de substituição depois do KO nunca gera ataque gratuito.
    if(input.player.needsReplacement&&playerAction.kind!=='switch'
      ||input.leader.needsReplacement&&leaderAction.kind!=='switch')
      return failure(input,'Substituição obrigatória pendente.');
    if(!input.player.needsReplacement&&playerAction.kind!=='basic'
      ||!input.leader.needsReplacement&&leaderAction.kind!=='basic')
      return failure(input,'Durante substituição obrigatória o oponente aguarda.');
    let state=input;
    const log:string[]=[];
    const frames:KantoBattleVisualFrame[]=[];
    const snapshots:GymBattleState[]=[];
    let observed=input;
    const record=(line:string,meta:Partial<KantoBattleVisualFrame>={})=>{
      log.push(line);frames.push(gymLogFrame(observed,state,line,meta));
      snapshots.push(state);observed=state;
    };
    for(const side of ['player','leader'] as const){
      if(state.outcome!=='ongoing')break;
      if(!state[side].needsReplacement)continue;
      const action=side==='player'?playerAction:leaderAction;
      if(action.kind!=='switch')return failure(input,'Substituição obrigatória inválida.');
      const result=switchGymPokemon(state,side,action.toIndex);
      if(result.status!=='applied')return failure(input,result.reason);
      state=result.state;
      record(side+' substituiu após KO, sem restaurar HP ou SP.');
    }
    return {status:'applied',state,log,frames,snapshots,seedAfter:seed>>>0};
  }
  let current=seed>>>0;
  const roll=()=>{
    current=(Math.imul(1664525,current)+1013904223)>>>0;
    return current/0x100000000;
  };
  const speedOf=(side:GymSide)=>{
    const f=input[side].fighters[input[side].activeIndex]!;
    const raw=f.status==='paralysis'
      ?Math.max(1,Math.floor(gymEffectiveCombatant(f).stats.speed/4))
      :gymEffectiveCombatant(f).stats.speed;
    return gymSpecialStat(raw,f.effects?.speedBoosts??0,(f.effects??GYM_EMPTY_EFFECTS).speedDrops);
  };
  const pSpeed=speedOf('player');
  const lSpeed=speedOf('leader');
  const pursuitPlayer=p.move?.name==='pursuit'&&leaderAction.kind==='switch';
  const pursuitLeader=l.move?.name==='pursuit'&&playerAction.kind==='switch';
  const first:GymSide=pursuitPlayer?'player':pursuitLeader?'leader': p.priority!==l.priority
    ?p.priority>l.priority?'player':'leader'
    :pSpeed!==lSpeed?pSpeed>lSpeed?'player':'leader'
      :roll()<.5?'player':'leader';
  let state=input;
  const log:string[]=[];
  const frames:KantoBattleVisualFrame[]=[];
  const snapshots:GymBattleState[]=[];
  let observed=input;
  const record=(line:string,meta:Partial<KantoBattleVisualFrame>={})=>{
    log.push(line);frames.push(gymLogFrame(observed,state,line,meta));
      snapshots.push(state);observed=state;
  };
  const protectedSides=new Set<GymSide>();
  const enduring=new Set<GymSide>();
  const enduredDamage=(who:GymSide,damage:number)=>enduring.has(who)?Math.min(damage,Math.max(0,state[who].fighters[state[who].activeIndex]!.hp-1)):damage;
  const rageOnHit=(who:GymSide,damage:number)=>{if(damage>0&&state.outcome==='ongoing'&&!state[who].needsReplacement&&state[who].fighters[state[who].activeIndex]!.raging){state=gymApplyStageBoost(state,who,{attackBoosts:1});record(who+' aumentou Ataque com rage.');}};
  const displaced=new Set<GymSide>();
  const snatching=new Set<GymSide>();
  const flinched=new Set<GymSide>();
  const directDamage=new Map<GymSide,{category:'physical'|'special';amount:number}>();
  for(const side of [first,other(first)]){
    if(state.outcome!=='ongoing')break;
    // Depois de KO, o derrotado perde sua ação pendente nesta rodada.
    if(state[side].needsReplacement||displaced.has(side))continue;
    const chosen=side==='player'?p:l;
    if(chosen.action.kind==='switch'){
      const changed=switchGymPokemon(state,side,chosen.action.toIndex);
      if(changed.status!=='applied')return failure(input,changed.reason);
      state=changed.state;
      record(side+' trocou Pokémon (ação consumida), +'+changed.recoveredSp+
        ' SP no recolhido; HP preservado.');
      continue;
    }
    const active=state[side].fighters[state[side].activeIndex]!;
    if(active.hp<=0)continue;
    const pending=active.pendingAction;
    const encoreRequired=pending?undefined:gymEncoreMove(state,side);
    if(active.encore)state=gymReplaceFighter(state,side,old=>{const {encore,...rest}=old;return encore&&encore.actions>1?{...rest,encore:{...encore,actions:encore.actions-1}}:rest;});
    if(active.uproarRemaining)state=gymReplaceFighter(state,side,old=>{const {uproarRemaining,...rest}=old;return rest;});
    if(active.destinyBond)state=gymReplaceFighter(state,side,old=>{const {destinyBond,...rest}=old;return rest;});
    if(encoreRequired&&chosen.move?.name!==encoreRequired){record(side+' perdeu a ação devido a encore.');continue;}
    // Charge and Grudge last until the next attempted action, including status interruption.
    if(active.charged||active.grudge)state=gymReplaceFighter(state,side,old=>{const {charged,grudge,...rest}=old;return rest;});
    // A sequence is committed again only after a successful hit. All interruptions reset it.
    if(active.furyChain||active.rolloutChain||active.rampageRemaining||active.raging){
      state=gymReplaceFighter(state,side,old=>{const {furyChain,rolloutChain,rampageRemaining,raging,...rest}=old;return chosen.move?.name==='rage'&&raging?{...rest,raging}:rest;});
    }
    if(active.disabledSkill)state=gymTickDisable(state,side);
    if(flinched.has(side)){
      if(pending)state=gymPendingAction(state,side,undefined);
      record(side+' recuou e perdeu a ação.');continue;
    }
    const taunted=(active.tauntActions??0)>0;
    if(taunted)state=gymTickTaunt(state,side);
    if(pending){
      state=gymPendingAction(state,side,undefined);
      if(pending==='recharge'){
        record(side+' recarregou após hyper-beam.');
        continue;
      }
    }
    if(active.status==='freeze'){
      if(chosen.move?.name!=='flame-wheel'&&roll()>=.2){record(side+' está congelado e perdeu a ação.');continue;}
      state=gymThaw(state,side);record(side+' descongelou.');
    }
    // Sono: 1–3 ações próprias; recolhimento congela a duração.
    if(active.status==='sleep'){
      state=gymTickSleep(state,side);
      if((active.sleepActions??0)>0){
        if(chosen.move?.name!=='snore'&&chosen.move?.name!=='sleep-talk'){
          record(side+' está dormindo e perdeu a ação.');
          continue;
        }
      }else record(side+' acordou.');
    }
    // Paralisia: 25% de não agir, antes de gastar SP ou executar Concentrar.
    // Recolher não é ataque: troca continua possível com as regras normais.
    if(active.status==='paralysis'&&roll()<.25){
      record(side+' ficou paralisado e perdeu a ação.');
      continue;
    }
    if((active.confusionTurns??0)>0){
      // Confusão persiste na reserva. Ao agir, dura 2–5 ações próprias;
      // 50% de autodano físico sem STAB e sem custo de SP.
      state=gymTickConfusion(state,side);
      if(roll()<.5){
        const drops=active.effects??GYM_EMPTY_EFFECTS;
        const damage=gymConfusionSelfDamage({
          level:gymEffectiveCombatant(active).level,
          attack:gymSpecialStat(gymEffectiveCombatant(active).stats.attack,drops.attackBoosts??0,drops.attackDrops),
          defense:gymSpecialStat(gymEffectiveCombatant(active).stats.defense,drops.defenseBoosts??0,drops.defenseDrops)
        });
        state=applyGymDamage(state,side,damage);
        record(side+' se feriu na confusão: '+damage+' HP.');
        continue;
      }
    }
    if(chosen.action.kind==='focus'){
      const before=active.sp;
      state=focusGymSp(state,side);
      if(active.lastSkill!==undefined)state=gymRememberSkill(state,side,null);
      record(side+' usou Concentrar e recuperou '+
        (state[side].fighters[state[side].activeIndex]!.sp-before)+' SP.');
      continue;
    }
    const defendingSide=other(side);
    if(state[defendingSide].needsReplacement)break;
    const target=state[defendingSide].fighters[state[defendingSide].activeIndex]!;
    let move=chosen.move!;
    const called=move.name==='metronome'||move.name==='mirror-move'||move.name==='sleep-talk';
    if(!pending&&gymImprisoned(state,side,move.name)){record(side+' teve '+move.name+' bloqueado por imprison.');continue;}
    if(!pending&&active.disabledSkill?.name===move.name){record(side+' não pôde usar '+move.name+' devido a Disable.');continue;}
    if(!pending&&active.tormented&&active.lastSkill===move.name){record(side+' não pôde repetir '+move.name+' devido a Torment.');continue;}
    if(taunted&&move.category==='status'){record(side+' não pôde usar '+move.name+' devido a Taunt.');continue;}
    const cost=pending?0:kantoMoveSpCost(move);
    // Spite can drain SP after both choices have been validated. The
    // selected action fails safely rather than overdrawing or throwing.
    if(cost>state[side].fighters[state[side].activeIndex]!.sp){record(side+' não teve SP suficiente para '+move.name+'.');continue;}
    state=spendGymSp(state,side,cost);
    if(!pending){
      if(move.name===KANTO_BASIC_ATTACK.name){if(active.lastSkill!==undefined)state=gymRememberSkill(state,side,null);}
      else state=gymRememberSkill(state,side,move.name);
    }
    if(called){
      const caller=move.name,enemy=gymEffectiveCombatant(target);
      if(caller==='sleep-talk'&&state[side].fighters[state[side].activeIndex]!.status!=='sleep'){record(side+' usou sleep-talk, mas está acordado (-'+cost+' SP).');continue;}
      const own=gymEffectiveCombatant(active);
      const pool=caller==='sleep-talk'?gymSleepTalkMoves(own.moves??[own.move]):[];
      const copied=caller==='metronome'?gymMetronomeMove(roll()):caller==='sleep-talk'?(pool.length?pool[Math.floor(roll()*pool.length)]:undefined):gymCopyableMove(target.lastUsedSkill,enemy.moves??[enemy.move]);
      if(!copied){record(side+' usou '+caller+' sem habilidade compatível.');continue;}
      move=copied;
      record(side+' usou '+caller+(caller==='mirror-move'?' e executou ':' e sorteou ')+move.name+' (-'+cost+' SP).',{moveName:caller,moveType:'normal'});
    }
    // Hidden Power type must be effective for damage, weather, logs, immunity and barriers.
    if(move.name==='hidden-power')move=gymEffectiveMove(move,undefined,null,gymEffectiveCombatant(active).speciesId);
    // Focus Punch has priority -3. Only earlier direct HP loss interrupts;
    // residual is after actions. The attempt still costs its canonical SP.
    if(move.name==='focus-punch'&&input[side].activeIndex===state[side].activeIndex&&active.hp<input[side].fighters[input[side].activeIndex]!.hp){
      record(side+' perdeu a concentração de focus-punch (-'+cost+' SP).');
      continue;
    }
    if(!pending&&(move.name==='dig'||move.name==='solar-beam'&&gymActiveWeather(state)!=='sunny-day'||kantoChargedNaturalMove(move.name))){
      state=gymPendingAction(state,side,move.name);
      if(move.name==='skull-bash')state=gymApplyStageBoost(state,side,{defenseBoosts:1});
      record(side+' preparou '+move.name+' (-'+cost+' SP).');
      continue;
    }
    if(move.name==='spit-up'){
      if(!active.stockpile){record(side+' usou spit-up sem cargas (-'+cost+' SP).');continue;}
      state=gymReplaceFighter(state,side,old=>{const {stockpile,...rest}=old;return rest;});
    }
    if(move.name==='fake-out'&&state.turn!==(active.enteredTurn??0)){
      record(side+' usou fake-out fora da primeira rodada em campo (-'+cost+' SP).');continue;
    }
    if(move.name==='snore'&&state[side].fighters[state[side].activeIndex]!.status!=='sleep'){
      record(side+' usou snore, mas está acordado (-'+cost+' SP).');continue;
    }
    if(move.name==='dream-eater'&&target.status!=='sleep'){
      record(side+' usou dream-eater, mas o alvo está acordado (-'+cost+' SP).');continue;
    }
    const crash=()=>{
      const fighter=state[side].fighters[state[side].activeIndex]!;
      const loss=Math.min(fighter.hp,Math.max(1,Math.floor(fighter.combatant.stats.hp/2)));
      state=applyGymDamage(state,side,loss);record(side+' sofreu '+loss+' HP de dano por falhar '+move.name+'.');
    };
    const sacrifice=kantoSacrificeMove(move.name);
    const selfKo=(damage:number,why:string)=>{
      const ownHp=state[side].fighters[state[side].activeIndex]!.hp;
      const decoy=state[defendingSide].fighters[state[defendingSide].activeIndex]!.substituteHp;
      if(decoy&&damage>0){
        state=applyGymDirectDamage(state,defendingSide,damage);
        why='atingiu o substituto por '+Math.min(decoy,damage)+' HP';damage=0;
      }
      const foeHp=state[defendingSide].fighters[state[defendingSide].activeIndex]!.hp;
      damage=enduredDamage(defendingSide,damage);
      if(!decoy&&target.grudge&&damage>=foeHp){const loss=state[side].fighters[state[side].activeIndex]!.sp;state=spendGymSp(state,side,loss);record(side+' perdeu '+loss+' SP por grudge.');}
      state=applyGymResidual(state,side==='player'?{player:ownHp,leader:damage}:{player:damage,leader:ownHp});
      record(side+' usou '+move.name+': '+why+'; desmaiou (-'+cost+' SP).',{moveName:move.name,moveType:move.type,kind:damage>0?'attack':'info',target:damage>0?(defendingSide==='player'?'player':'wild'):null,amount:Math.min(foeHp,damage)});
      if(state.outcome==='draw')record('Empate: ambos os times desmaiaram.');
    };
    const supportEffect=kantoSupportEffect(move.name);
    const boost=kantoStageBoost(move.name);
    const extended=kantoExtendedSupport(move.name);
    const selfDirected=extended==='baton-pass'||extended==='substitute'||extended==='heal'||extended==='cleanse'||extended==='haze'||extended==='copy-stages'||extended==='no-effect'||extended==='mist'||extended==='focus-energy'||extended==='sport'||extended==='defense-curl'||extended==='stockpile'||extended==='swallow'||extended==='belly-drum'||extended==='endure'||extended==='ingrain'||extended==='charge'||extended==='spikes'||extended==='grudge'||extended==='perish-song'||extended==='imprison'||extended==='destiny-bond'||extended==='camouflage'||extended==='conversion'||extended==='conversion-2'||extended==='curse'&&!gymEffectiveCombatant(active).types.includes('ghost')||move.name==='future-sight'||!!boost||!!gymWeatherMove(move.name)||supportEffect?.kind==='heal'||['bulk-up','calm-mind','reflect','light-screen','safeguard','protect','detect','rest','double-team','minimize','snatch'].includes(move.name);
    const ohko=kantoOhkoMove(move.name);
    const aimed=!selfDirected&&active.aimTarget===state[defendingSide].activeIndex;
    if(aimed)state=gymReplaceFighter(state,side,old=>{const {aimTarget,...clean}=old;return clean;});
    const accuracy=ohko?kantoOhkoAccuracy(active.combatant.level,target.combatant.level):gymWeatherAccuracy(gymActiveWeather(state),move);
    const chance=ohko?(aimed&&accuracy>0?100:accuracy):selfDirected?accuracy:aimed||move.name==='stomp'&&target.minimized?100:gymAccuracyAfterEvasion(move.name,accuracy,(target.identified?0:target.effects?.evasionBoosts??0)-(target.effects?.evasionDrops??0),active.effects?.accuracyDrops??0);
    if(roll()*100>=chance){
      if(sacrifice){selfKo(0,'errou');continue;}
      if(kantoCrashMove(move.name))crash();
      record(side+' errou '+move.name+' (-'+cost+' SP).');
      continue;
    }
    if(!selfDirected&&protectedSides.has(defendingSide)){
      if(sacrifice){selfKo(0,'bloqueado por Protect');continue;}
      if(kantoCrashMove(move.name))crash();
      record(defendingSide+' bloqueou '+move.name+' com Protect (-'+cost+' SP).');
      continue;
    }
    // Dig is underground until the forced attack or an interrupted attempt.
    if(!selfDirected&&!aimed&&target.pendingAction==='dig'&&move.name!=='earthquake'&&move.name!=='magnitude'){
      if(sacrifice){selfKo(0,'alvo no subsolo');continue;}
      if(kantoCrashMove(move.name))crash();
      record(defendingSide+' evitou '+move.name+' enquanto estava no subsolo.');
      continue;
    }
    if(!selfDirected&&!aimed&&target.pendingAction==='bounce'&&!kantoCanHitAirborne(move.name)){
      if(sacrifice){selfKo(0,'alvo no ar');continue;}
      if(kantoCrashMove(move.name))crash();
      record(defendingSide+' evitou '+move.name+' enquanto estava no ar.');continue;
    }
    if(move.name==='future-sight'){
      if(state[defendingSide].futureSight){record(side+' já tem uma previsão de future-sight.');continue;}
      const source=combatantUsing(active,move),foe=gymEffectiveCombatant(target);
      const attacker={...source,stats:{...source.stats,specialAttack:gymSpecialStat(source.stats.specialAttack,active.effects?.specialAttackBoosts??0,active.effects?.specialAttackDrops??0)}};
      const defender={...foe,stats:{...foe.stats,specialDefense:gymSpecialStat(foe.stats.specialDefense,target.effects?.specialDefenseBoosts??0,target.effects?.specialDefenseDrops??0)}};
      const damage=kantoDamage(attacker,defender,.5,roll()).damage;
      state={...state,[defendingSide]:{...state[defendingSide],futureSight:{at:state.turn+2,damage}}};record(side+' previu '+damage+' HP com future-sight.');continue;
    }
    if(move.category==='status'){
      if(!selfDirected&&target.substituteHp&&!['roar','whirlwind'].includes(move.name)){record(side+' usou '+move.name+', mas o substituto protegeu o alvo.');continue;}
      const support=supportEffect;
      const signature=gymSignatureSupport(move.name);
      if(signature==='snatch'){
        snatching.add(side);record(side+' usou snatch e aguarda um suporte roubável.');continue;
      }
      const stolen=snatching.has(defendingSide)&&gymSnatchable(move.name);
      const recipient=stolen?defendingSide:side;
      const beneficiary=state[recipient].fighters[state[recipient].activeIndex]!;
      if(stolen){snatching.delete(defendingSide);record(defendingSide+' roubou '+move.name+' com snatch.');}
      if(extended==='baton-pass'){
        const changed=gymBatonPass(state,side);
        if(changed.status!=='applied'){record(side+' usou baton-pass: '+changed.reason);continue;}
        state=changed.state;record(side+' transferiu estágios com baton-pass; troca consumida, +'+changed.recoveredSp+' SP no recolhido.');continue;
      }
      if(extended==='transform'){
        const next=transformGymFighter(state,side);
        const changed=next!==state;state=next;
        record(side+' usou transform'+(changed?' e copiou os atributos, tipos e golpes de '+target.combatant.name+'.':': sem efeito.'));continue;
      }
      if(extended==='substitute'){
        const next=createGymSubstitute(state,recipient);
        const created=next!==state;state=next;
        record(recipient+' usou substitute'+(!created?': sem efeito.':' e criou um substituto com '+gymSubstituteCost(beneficiary)+' HP.'));continue;
      }
      if(extended==='heal'){
        const healing=Math.max(1,Math.floor(beneficiary.combatant.stats.hp*kantoExtendedHealingFraction(move.name,gymActiveWeather(state))));
        state=healGymHp(state,recipient,healing);
        record(recipient+' usou '+move.name+' e recuperou HP (-'+cost+' SP).');
        continue;
      }
      if(extended==='mimic'){
        const enemy=gymEffectiveCombatant(target),own=gymEffectiveCombatant(active),slots=own.moves??[own.move];
        const copied=gymCopyableMove(target.lastUsedSkill,enemy.moves??[enemy.move]);
        if(!copied||slots.some(m=>m.name===copied.name)||active.mimickedMove){record(side+' usou mimic sem habilidade compatível.');continue;}
        state=gymReplaceFighter(state,side,old=>({...old,mimickedMove:copied}));record(side+' copiou '+copied.name+' com mimic.');continue;
      }
      if(extended==='encore'){
        const enemy=gymEffectiveCombatant(target),name=target.lastUsedSkill;
        if(!name||target.encore||!(enemy.moves??[enemy.move]).some(m=>m.name===name)){record(side+' usou encore sem habilidade válida.');continue;}
        const actions=2+Math.floor(roll()*4);state=gymReplaceFighter(state,defendingSide,old=>({...old,encore:{name,actions}}));record(defendingSide+' recebeu encore em '+name+' por '+actions+' ações.');continue;
      }
      if(extended==='imprison'){
        state=gymReplaceFighter(state,side,old=>({...old,imprison:true}));record(side+' selou habilidades em comum com imprison.');continue;
      }
      if(extended==='destiny-bond'){
        state=gymReplaceFighter(state,side,old=>({...old,destinyBond:true}));record(side+' preparou destiny-bond.');continue;
      }
      if(extended==='curse'){
        if(gymEffectiveCombatant(active).types.includes('ghost')){
          if(target.cursed){record(side+' usou curse: alvo já amaldiçoado.');continue;}
          state=gymReplaceFighter(state,defendingSide,old=>({...old,cursed:true}));
          state=applyGymDamage(state,side,Math.min(active.hp,Math.max(1,Math.floor(active.combatant.stats.hp/2))));record(side+' sacrificou HP para amaldiçoar o alvo.');
        }else{state=gymApplyStageBoost(state,side,{attackBoosts:1,defenseBoosts:1});state=gymDropStat(state,side,'speedDrops',true);record(side+' elevou Ataque e Defesa e reduziu Velocidade com curse.');}
        continue;
      }
      if(extended==='camouflage'||extended==='conversion'||extended==='conversion-2'){
        const own=gymEffectiveCombatant(active);
        const allTypes=['normal','fire','water','electric','grass','ice','fighting','poison','ground','flying','psychic','bug','rock','ghost','dragon','dark','steel'];
        const options=(extended==='camouflage'?[gymCamouflageType(state.regionId)]:extended==='conversion'?[...new Set((own.moves??[own.move]).map(m=>m.type))]:active.lastHitType?allTypes.filter(t=>kantoTypeMultiplier(active.lastHitType!,[t])<1):[]).filter(t=>!own.types.includes(t));
        if(!options.length){record(side+' usou '+move.name+': sem tipo alternativo.');continue;}
        const type=options[Math.floor(roll()*options.length)]!;
        state=gymReplaceFighter(state,side,old=>({...old,typeOverride:type}));record(side+' tornou-se tipo '+type+' com '+move.name+'.');continue;
      }
      if(extended==='identify'){
        state=gymReplaceFighter(state,defendingSide,old=>({...old,identified:true}));record(side+' identificou o alvo com '+move.name+'.');continue;
      }
      if(extended==='spite'){
        if(!target.lastUsedSkill||target.sp===0){record(side+' usou spite, mas não havia habilidade anterior ou SP.');continue;}
        const loss=Math.min(target.sp,8+4*Math.floor(roll()*4));state=spendGymSp(state,defendingSide,loss);record(defendingSide+' perdeu '+loss+' SP por spite.');continue;
      }
      if(extended==='nightmare'){
        if(target.status!=='sleep'||target.nightmare){record(side+' usou nightmare: sem efeito.');continue;}
        state=gymReplaceFighter(state,defendingSide,old=>({...old,nightmare:true}));record(defendingSide+' sofreu nightmare.');continue;
      }
      if(extended==='ingrain'){
        state=gymReplaceFighter(state,recipient,old=>({...old,rooted:true}));record(recipient+' criou raízes com ingrain.');continue;
      }
      if(extended==='charge'){
        state=gymReplaceFighter(state,recipient,old=>({...old,charged:true}));record(recipient+' acumulou energia elétrica com charge.');continue;
      }
      if(extended==='spikes'){
        const layers=state[defendingSide].spikes??0;
        if(layers<3)state={...state,[defendingSide]:{...state[defendingSide],spikes:layers+1}};
        record(side+' espalhou spikes ('+Math.min(3,layers+1)+'/3).');continue;
      }
      if(extended==='memento'){
        for(let i=0;i<2;i++)state=gymDropStat(gymDropStat(state,defendingSide,'attackDrops'),defendingSide,'specialAttackDrops');
        state=applyGymDamage(state,side,active.hp);record(side+' sacrificou-se com memento.');continue;
      }
      if(extended==='grudge'){
        state=gymReplaceFighter(state,recipient,old=>({...old,grudge:true}));record(recipient+' preparou grudge.');continue;
      }
      if(extended==='perish-song'){
        for(const who of ['player','leader'] as const)state=gymReplaceFighter(state,who,old=>old.perishAt===undefined?{...old,perishAt:state.turn+3}:old);
        record(side+' cantou perish-song: três rodadas restantes.');continue;
      }
      if(extended==='defense-curl'){
        state=gymApplyStageBoost(state,recipient,{defenseBoosts:1});state=gymReplaceFighter(state,recipient,old=>({...old,curled:true}));record(recipient+' usou defense-curl e elevou Defesa.');continue;
      }
      if(extended==='stockpile'){
        const count=beneficiary.stockpile??0;
        if(count>=3){record(recipient+' já tem três cargas de stockpile.');continue;}
        state=gymReplaceFighter(state,recipient,old=>({...old,stockpile:count+1}));record(recipient+' acumulou '+(count+1)+' carga(s) de stockpile.');continue;
      }
      if(extended==='swallow'){
        const count=beneficiary.stockpile??0;
        if(!count){record(recipient+' usou swallow sem cargas.');continue;}
        state=gymReplaceFighter(state,recipient,old=>{const {stockpile,...rest}=old;return rest;});
        state=healGymHp(state,recipient,Math.max(1,Math.floor(beneficiary.combatant.stats.hp*[0,.25,.5,1][count]!)));record(recipient+' consumiu stockpile e recuperou HP com swallow.');continue;
      }
      if(extended==='belly-drum'){
        const loss=Math.max(1,Math.floor(beneficiary.combatant.stats.hp/2));
        const effect=beneficiary.effects??GYM_EMPTY_EFFECTS;
        if(beneficiary.hp<=loss||(effect.attackBoosts??0)-effect.attackDrops>=6){record(recipient+' usou belly-drum: sem efeito.');continue;}
        state=applyGymDamage(state,recipient,loss);state=gymReplaceFighter(state,recipient,old=>({...old,effects:{...(old.effects??GYM_EMPTY_EFFECTS),attackBoosts:6,attackDrops:0}}));record(recipient+' sacrificou '+loss+' HP e maximizou Ataque com belly-drum.');continue;
      }
      if(extended==='endure'){
        const attempt=gymProtectAttempt(state,recipient,roll);state=attempt.state;
        if(attempt.success)enduring.add(recipient);record(recipient+' usou endure'+(attempt.success?' e resistirá a dano letal direto.':', mas falhou.'));continue;
      }
      if(extended==='focus-energy'){
        if(beneficiary.focusedCritical){record(recipient+' já está concentrado.');continue;}
        state=gymReplaceFighter(state,recipient,old=>({...old,focusedCritical:true}));record(recipient+' aumentou a chance de crítico com focus-energy.');continue;
      }
      if(extended==='sport'){
        const key=move.name==='mud-sport'?'mudSport':'waterSport';
        if(beneficiary[key]){record(recipient+' já mantém '+move.name+'.');continue;}
        state=gymReplaceFighter(state,recipient,old=>({...old,[key]:true}));record(recipient+' reduziu o dano elemental em campo com '+move.name+'.');continue;
      }
      if(extended==='aim-lock'){
        if(aimed){record(side+' já estava mirando o alvo; renovou a mira.');}
        state=gymReplaceFighter(state,side,old=>({...old,aimTarget:state[defendingSide].activeIndex}));record(side+' mirou o alvo com '+move.name+'.');continue;
      }
      if(extended==='evasion-drop'){
        if(gymBarrierActive(state,defendingSide,'mist')){record(defendingSide+' bloqueou sweet-scent com mist.');continue;}
        state=gymReplaceFighter(state,defendingSide,old=>({...old,effects:{...(old.effects??GYM_EMPTY_EFFECTS),evasionDrops:Math.min(6,(old.effects?.evasionDrops??0)+1)}}));record(defendingSide+' perdeu evasão com sweet-scent.');continue;
      }
      if(extended==='leech-seed'){
        if(target.leechSeeded||gymEffectiveCombatant(target).types.includes('grass')){record(side+' usou leech-seed: sem efeito.');continue;}
        state=gymReplaceFighter(state,defendingSide,old=>({...old,leechSeeded:true}));
        record(defendingSide+' foi semeado por leech-seed.');continue;
      }
      if(extended==='yawn'){
        if(target.status!==null||target.yawnAt!==undefined||gymBarrierActive(state,defendingSide,'safeguard')){record(side+' usou yawn: sem efeito.');continue;}
        state=gymReplaceFighter(state,defendingSide,old=>({...old,yawnAt:state.turn+1}));
        record(defendingSide+' ficou sonolento após yawn.');continue;
      }
      if(extended==='switch-lock'){
        if(gymActiveSwitchLock(state,defendingSide)){record(side+' usou '+move.name+', mas o alvo já está impedido de trocar.');continue;}
        const moveName=move.name==='mean-look'?'mean-look':'block';
        state=gymReplaceFighter(state,defendingSide,old=>({...old,switchLock:{moveName,sourceIndex:state[side].activeIndex}}));
        record(defendingSide+' não pode trocar voluntariamente nem fugir com Teleport devido a '+move.name+'.');continue;
      }
      if(extended==='no-effect'){
        record(side+' usou '+move.name+', mas nada aconteceu.');continue;
      }
      if(extended==='copy-stages'){
        state=gymReplaceFighter(state,side,old=>({...old,effects:{...(target.effects??GYM_EMPTY_EFFECTS)}}));
        record(side+' copiou os estágios do alvo com psych-up.');continue;
      }
      if(extended==='confuse-boost'){
        state=gymApplyStageBoost(state,defendingSide,move.name==='swagger'?{attackBoosts:2}:{specialAttackBoosts:1});
        const next=gymApplyConfusion(state,defendingSide,2+Math.floor(roll()*4));
        const applied=next!==state;state=next;
        record(side+' usou '+move.name+' e elevou o atributo do alvo'+(applied?' e o confundiu.':'.'));continue;
      }
      if(extended==='haze'){
        for(const who of ['player','leader'] as const)state=gymReplaceFighter(state,who,old=>({...old,effects:{...GYM_EMPTY_EFFECTS}}));
        record(side+' usou haze e zerou os estágios dos dois Pokémon ativos.');continue;
      }
      if(extended==='cleanse'){
        const next=gymCleanseStatus(state,recipient,move.name==='aromatherapy');
        record(recipient+' usou '+move.name+(next===state?': sem efeito.':' e removeu condições de status.'));state=next;continue;
      }
      if(extended==='inflict-status'){
        const status=kantoNaturalInflictedStatus(move.name)!;
        const next=status==='sleep'?(target.status===null?gymApplySleep(state,defendingSide,1+Math.floor(roll()*3)):state):gymApplyStatus(state,defendingSide,status);
        record(side+' usou '+move.name+(next===state?': sem efeito.':' e aplicou '+status+'.'));state=next;continue;
      }
      if(extended==='confusion'){
        const next=gymApplyConfusion(state,defendingSide,2+Math.floor(roll()*4));
        record(side+' usou '+move.name+(next[defendingSide].fighters[next[defendingSide].activeIndex]!.confusionTurns!==target.confusionTurns?' e confundiu o alvo.':': sem efeito.'));
        state=next;
        continue;
      }
      if(extended==='disable'){
        const next=gymDisable(state,defendingSide,2+Math.floor(roll()*4));
        record(side+' usou disable'+(next===state?': sem efeito.':' e bloqueou '+target.lastUsedSkill+'.'));
        state=next;
        continue;
      }
      if(extended==='mist'){
        const next=gymSetBarrier(state,recipient,'mist');
        record(recipient+' usou mist'+(next===state?': névoa já ativa.':' e protegeu a equipe por cinco turnos.'));
        state=next;continue;
      }
      if((extended==='accuracy-drop'||extended==='stat-drop'||extended==='defense-drop'||support?.kind==='lower-attack'||support?.kind==='lower-defense')&&gymBarrierActive(state,defendingSide,'mist')){
        record(defendingSide+' bloqueou a redução de atributo de '+move.name+' com mist.');continue;
      }
      if(extended==='accuracy-drop'){
        state=gymDropAccuracy(state,defendingSide);
        record(side+' usou '+move.name+' e reduziu Precisão.');
        continue;
      }
      if(extended==='stat-drop'){
        const drop=kantoNaturalStatDrop(move.name)!;
        for(const stat of ['attackDrops','defenseDrops','speedDrops','specialDefenseDrops'] as const)for(let i=0;i<(drop[stat]??0);i++)state=gymDropStat(state,defendingSide,stat);
        record(side+' usou '+move.name+': '+describeNaturalStatDrop(drop)+'.');continue;
      }
      if(extended==='defense-drop'){
        state=gymDropStat(gymDropStat(state,defendingSide,'defenseDrops'),defendingSide,'defenseDrops');
        record(side+' usou '+move.name+' e reduziu Defesa em até dois estágios.');
        continue;
      }
      if(boost){
        state=gymApplyStageBoost(state,recipient,boost);
        record(recipient+' recebeu '+move.name+': '+kantoStageBoostDescription(move.name)+'.');
        continue;
      }
      const weather=gymWeatherMove(move.name);
      if(weather){
        const next=gymSetWeather(state,weather);
        record(side+' usou '+move.name+(next===state?': clima já ativo.':' por cinco turnos.'));
        state=next;
        continue;
      }
      if(signature==='roar'){
        const reserves=state[defendingSide].fighters.flatMap((f,i)=>f.hp>0&&i!==state[defendingSide].activeIndex?[i]:[]);
        if(!reserves.length||target.rooted){record(side+' usou '+move.name+', mas o alvo não pode ser expulso.');continue;}
        state=forceGymSwitch(state,defendingSide,reserves[Math.floor(roll()*reserves.length)]!);
        displaced.add(defendingSide);
        record(side+' usou '+move.name+' e forçou uma troca sem recuperar HP/SP.');
        continue;
      }
      if(signature==='torment'){
        state=gymTorment(state,defendingSide);
        record(side+' usou torment: alvo não pode repetir a mesma habilidade consecutivamente.');
        continue;
      }
      if(signature==='taunt'){
        const next=gymTaunt(state,defendingSide);
        state=next;
        record(side+' usou taunt: alvo impedido de usar suporte por duas ações.');
        continue;
      }
      if(signature==='double-team'){
        state=gymDoubleTeam(state,recipient);
        if(move.name==='minimize'){state=gymDoubleTeam(state,recipient);state=gymReplaceFighter(state,recipient,old=>({...old,minimized:true}));}
        record(recipient+' usou '+move.name+' e elevou evasão.');
        continue;
      }
      if(signature==='rest'){
        if(gymUproarActive(state)){record(side+' não conseguiu dormir devido a uproar.');continue;}
        state=healGymHp(state,recipient,beneficiary.combatant.stats.hp);
        state=gymRestSleep(state,recipient);
        record(recipient+' recebeu rest, recuperou todo o HP e adormeceu por duas ações.');
        continue;
      }
      if(signature==='protect'){
        const attempt=gymProtectAttempt(state,side,roll);
        state=attempt.state;
        if(attempt.success)protectedSides.add(side);
        record(side+' usou '+move.name+(attempt.success?' e ficou protegido.':', mas falhou.'));
        continue;
      }
      if(signature==='reflect'||signature==='light-screen'||signature==='safeguard'){
        const next=gymSetBarrier(state,recipient,signature);
        record(side+' usou '+signature+(next===state?': barreira já ativa.':' por cinco turnos.'));
        state=next;
        continue;
      }
      if(signature==='toxic'){
        const next=gymApplyToxic(state,defendingSide);
        const applied=next!==state;
        state=next;
        record(side+' usou toxic'+(applied?' e aplicou veneno crescente.':': sem efeito.'));
        continue;
      }
      if(signature==='bulk-up'){
        state=gymBulkUp(state,recipient);
        record(side+' usou bulk-up e elevou Ataque e Defesa.');
        continue;
      }
      if(signature==='calm-mind'){
        const capped=(beneficiary.effects?.specialAttackBoosts??0)>=6&&(beneficiary.effects?.specialDefenseBoosts??0)>=6;
        state=gymCalmMind(state,recipient);
        record(side+' usou calm-mind'+(capped?': limite de estágios atingido.':' e elevou Ataque Especial e Defesa Especial.'));
        continue;
      }
      if(!support)throw new RangeError('Suporte não resolvido.');
      if(support.kind==='heal'){
        const healing=Math.max(1,Math.floor(beneficiary.combatant.stats.hp*.5));
        state=healGymHp(state,recipient,healing);
        record(side+' usou '+move.name+' e recuperou HP (-'+cost+' SP).');
      }else if(kantoTypeMultiplier(move.type,gymEffectiveCombatant(target).types)===0){
        record(side+' usou '+move.name+', mas o alvo é imune.');
      }else if(support.kind==='status'){
        const previous=state[defendingSide].fighters[state[defendingSide].activeIndex]!.status;
        if(support.status==='sleep'){
          if(previous===null)state=gymApplySleep(state,defendingSide,1+Math.floor(roll()*3));
        }else state=gymApplyStatus(state,defendingSide,support.status);
        record(side+' usou '+move.name+(previous===null&&
          state[defendingSide].fighters[state[defendingSide].activeIndex]!.status!==null
          ?' e aplicou '+support.status:': sem efeito')+'.');
      }else{
        state=gymDropStat(state,defendingSide,
          support.kind==='lower-attack'?'attackDrops':'defenseDrops');
        record(side+' usou '+move.name+' e reduziu '+support.kind+'.');
      }
      continue;
    }
    if(move.name==='brick-break'&&kantoTypeMultiplier(move.type,gymEffectiveCombatant(target).types)>0){
      const next=gymBreakScreens(state,defendingSide);
      if(next!==state){state=next;record(side+' quebrou Reflect/Light Screen com brick-break.');}
    }
    const ownDrops=active.effects??GYM_EMPTY_EFFECTS;
    const foeDrops=target.effects??GYM_EMPTY_EFFECTS;
    const cleanAttacker=combatantUsing(active,gymEffectiveMove(move,gymEffectiveCombatant(active).affinity,active.status,gymEffectiveCombatant(active).speciesId));
    const attacker={...cleanAttacker,...(called?{rank:0,ranks:{}}:{}),stats:{...cleanAttacker.stats,
      attack:gymSpecialStat(cleanAttacker.stats.attack,ownDrops.attackBoosts??0,ownDrops.attackDrops),
      specialAttack:gymSpecialStat(cleanAttacker.stats.specialAttack,ownDrops.specialAttackBoosts??0,ownDrops.specialAttackDrops??0)}};
    const defender={...gymEffectiveCombatant(target),stats:{...gymEffectiveCombatant(target).stats,
      defense:gymSpecialStat(gymEffectiveCombatant(target).stats.defense,foeDrops.defenseBoosts??0,foeDrops.defenseDrops),
      specialDefense:gymSpecialStat(gymEffectiveCombatant(target).stats.specialDefense,
        foeDrops.specialDefenseBoosts??0,foeDrops.specialDefenseDrops??0)}};
    if(sacrifice){
      // Gen III: Explosion/Self-Destruct halve target Defense for this calculation.
      const damage=kantoDamage(attacker,{...defender,stats:{...defender.stats,defense:Math.max(1,Math.floor(defender.stats.defense/2))}},roll(),roll(),active.status==='burn'?.5:1);
      const inflicted=gymProtectedDamage(state,defendingSide,move.category,move.name,gymWeatherDamage(gymActiveWeather(state),move,damage.damage),damage.critical);
      selfKo(inflicted,inflicted>0?'causou '+inflicted+' de dano':'alvo imune');
      continue;
    }
    const reactive=kantoReactiveDamageCategory(move.name);
    if(reactive){
      const previous=directDamage.get(side);
      const effective=kantoTypeMultiplier(move.type,gymEffectiveCombatant(target).types)>0;
      const amount=previous?.category===reactive&&effective?previous.amount*2:0;
      if(amount>0){
        const actualAmount=target.substituteHp?amount:enduredDamage(defendingSide,amount);
        if(!target.substituteHp&&target.grudge&&actualAmount>=target.hp){const loss=state[side].fighters[state[side].activeIndex]!.sp;state=spendGymSp(state,side,loss);record(side+' perdeu '+loss+' SP por grudge.');}
        if(!target.substituteHp&&target.destinyBond&&actualAmount>=target.hp){const ownHp=state[side].fighters[state[side].activeIndex]!.hp;state=applyGymResidual(state,side==='player'?{player:ownHp,leader:actualAmount}:{player:actualAmount,leader:ownHp});record(side+' também desmaiou por destiny-bond.');continue;}
        state=applyGymDirectDamage(state,defendingSide,actualAmount);
        if(!target.substituteHp){directDamage.set(defendingSide,{category:reactive,amount:Math.min(actualAmount,target.hp)});rageOnHit(defendingSide,actualAmount);}
        record(side+' usou '+move.name+' e devolveu '+Math.min(amount,target.substituteHp??target.hp)+' HP de dano'+(target.substituteHp?' ao substituto':'')+' (-'+cost+' SP).',{moveName:move.name,moveType:move.type});
      }else record(side+' usou '+move.name+', mas não recebeu dano compatível nesta rodada (-'+cost+' SP).');
      continue;
    }
    const hits=kantoRollHitCount(move.name,roll);
    const magnitude=move.name==='magnitude'?kantoMagnitudePower(roll()):70;
    if(move.name==='magnitude')record(side+' sorteou magnitude de poder '+magnitude+'.');
    let decoyHit=false;
    let directHit=false;
    for(let hit=1;hit<=hits;hit++){
      if(state[defendingSide].needsReplacement||state.outcome!=='ongoing')break;
      const actual=state[defendingSide].fighters[state[defendingSide].activeIndex]!;
      if(actual.hp===0)break;
      const damage=kantoDamage(attacker,defender,roll(),roll(),
        active.status==='burn'&&move.category==='physical'?.5:1,actual.hp,active.hp,(directDamage.get(side)?.amount??0)>0,!!active.focusedCritical,{chain:move.name==='rollout'?active.rolloutChain??0:active.furyChain??0,stock:active.stockpile??0,curled:!!active.curled,magnitude,identified:!!target.identified});
      const sport=!kantoOhkoMove(move.name)&&((move.type==='electric'&&(active.mudSport||target.mudSport))||(move.type==='fire'&&(active.waterSport||target.waterSport)));
      const sportDamage=sport&&damage.damage>0?Math.max(1,Math.floor(damage.damage/2)):damage.damage;
      const computed=gymProtectedDamage(state,defendingSide,move.category,move.name,gymWeatherDamage(gymActiveWeather(state),move,sportDamage)*(move.name==='pursuit'&&(side==='player'?pursuitPlayer:pursuitLeader)?2:1)*(active.charged&&move.type==='electric'?2:1)*(move.name==='stomp'&&target.minimized?2:1)*(target.pendingAction==='dig'&&['earthquake','magnitude'].includes(move.name)||target.pendingAction==='bounce'&&['gust','twister'].includes(move.name)?2:1),damage.critical);
      const inflicted=actual.substituteHp?computed:move.name==='false-swipe'?Math.min(computed,Math.max(0,actual.hp-1)):enduredDamage(defendingSide,computed);
      if(!actual.substituteHp&&actual.grudge&&inflicted>=actual.hp&&move.name!==KANTO_BASIC_ATTACK.name){
        const loss=state[side].fighters[state[side].activeIndex]!.sp;state=spendGymSp(state,side,loss);record(side+' perdeu '+loss+' SP por grudge.');
      }
      if(!actual.substituteHp&&actual.destinyBond&&inflicted>=actual.hp){
        const ownHp=state[side].fighters[state[side].activeIndex]!.hp;state=applyGymResidual(state,side==='player'?{player:ownHp,leader:inflicted}:{player:inflicted,leader:ownHp});record(side+' e '+defendingSide+' desmaiaram por destiny-bond.',{moveName:move.name,moveType:move.type});break;
      }
      const recoilFraction=kantoRecoilFraction(move.name);
      if(recoilFraction>0){
        const dealt=Math.min(actual.substituteHp??actual.hp,inflicted);
        const own=state[side].fighters[state[side].activeIndex]!;
        const recoil=dealt>0?Math.min(own.hp,Math.max(1,Math.floor(dealt*recoilFraction))):0;
        if(actual.substituteHp){state=applyGymDirectDamage(state,defendingSide,inflicted);if(recoil>0)state=applyGymDamage(state,side,recoil);}
        else{
          state=applyGymResidual(state,side==='player'?{player:recoil,leader:inflicted}:{player:inflicted,leader:recoil});
          if(dealt>0)directDamage.set(defendingSide,{category:move.category,amount:dealt});
        }
        record(side+' usou '+move.name+' e causou '+dealt+' HP'+(actual.substituteHp?' ao substituto':'')+' (-'+cost+' SP).',{moveName:move.name,moveType:move.type,critical:damage.critical,effectiveness:damage.effectiveness,hitIndex:hit,hitTotal:hits});
        if(recoil>0)record(side+' sofreu '+recoil+' HP de recuo.');
        if(state.outcome==='draw')record('Empate: ambos os times desmaiaram.');
        break;
      }
      if(kantoCrashMove(move.name)&&inflicted===0){record(side+' usou '+move.name+' sem causar dano (-'+cost+' SP).');crash();break;}
      if(actual.substituteHp){
        state=applyGymDirectDamage(state,defendingSide,inflicted);
        if(inflicted>0)decoyHit=true;
        record(side+' usou '+move.name+' ('+hit+'/'+hits+'), '+Math.min(actual.substituteHp,inflicted)+' dano ao substituto'+(state[defendingSide].fighters[state[defendingSide].activeIndex]!.substituteHp?'':' (quebrado)')+'.',{moveName:move.name,moveType:move.type,hitIndex:hit,hitTotal:hits});
        if(inflicted===0)break;
        continue;
      }
      state=applyGymDamage(state,defendingSide,inflicted);
      if(inflicted>0&&state.outcome==='ongoing'&&!state[defendingSide].needsReplacement&&move.name!==KANTO_BASIC_ATTACK.name)state=gymReplaceFighter(state,defendingSide,old=>({...old,lastHitType:move.type}));
      if(inflicted>0)directHit=true;
      if(inflicted>0)directDamage.set(defendingSide,{category:move.category,amount:(directDamage.get(defendingSide)?.amount??0)+Math.min(actual.hp,inflicted)});
      record(side+' usou '+move.name+' ('+hit+'/'+hits+'), causando '+
        inflicted+' de dano'+(hit===1?' (-'+cost+' SP)':'')+'.',{
          moveName:move.name,moveType:move.type,critical:damage.critical,
          effectiveness:damage.effectiveness,hitIndex:hit,hitTotal:hits
        });
      rageOnHit(defendingSide,inflicted);
      // Twineedle: veneno é testado EM CADA impacto efetivo, com uma
      // precisão e um pagamento de SP por ação. Após KO não há efeito.
      const afterTarget=state[defendingSide].fighters[state[defendingSide].activeIndex]!;
      const onHit=kantoPerHitSecondaryEffect(move.name);
      if(damage.damage>0&&afterTarget.hp>0&&onHit?.kind==='status'
        &&afterTarget.status===null
        &&roll()*100<onHit.chance){
        state=gymApplyStatus(state,defendingSide,onHit.status);
        if(state[defendingSide].fighters[state[defendingSide].activeIndex]!.status
          ===onHit.status)
          record(defendingSide+' recebeu '+onHit.status+
            ' pelo impacto '+hit+'/'+hits+' de '+move.name+'.');
      }
      if(damage.damage===0)break;
    }
    if(kantoRecoilFraction(move.name)>0||kantoCrashMove(move.name)&&!directHit&&!decoyHit){
      if(state[side].needsReplacement)record(side+' sofreu KO: aguarda substituição grátis.');
      if(state[defendingSide].needsReplacement)record(defendingSide+' sofreu KO: aguarda substituição grátis.');
      continue;
    }
    if(move.name==='dream-eater'&&directHit&&state.outcome==='ongoing'){
      const actualLoss=target.hp-state[defendingSide].fighters[state[defendingSide].activeIndex]!.hp;
      const current=state[side].fighters[state[side].activeIndex]!;
      const restored=Math.min(current.combatant.stats.hp-current.hp,Math.max(1,Math.floor(actualLoss/2)));
      if(restored>0){state=healGymHp(state,side,restored);record(side+' drenou '+restored+' HP com dream-eater.');}
    }
    if(state.outcome==='ongoing'&&!state[side].needsReplacement&&(directHit||decoyHit)){
      if(move.name==='fury-cutter')state=gymReplaceFighter(state,side,old=>({...old,furyChain:Math.min(2,(active.furyChain??0)+1)}));
      if(move.name==='rollout'&&(active.rolloutChain??0)<4){state=gymReplaceFighter(state,side,old=>({...old,rolloutChain:(active.rolloutChain??0)+1}));state=gymPendingAction(state,side,'rollout');record(side+' continuará rollout.');}
      if(kantoRampageMove(move.name)){
        const left=pending?Math.max(0,(active.rampageRemaining??1)-1):1+Math.floor(roll()*2);
        if(left>0){state=gymReplaceFighter(state,side,old=>({...old,rampageRemaining:left}));state=gymPendingAction(state,side,move.name);record(side+' continuará '+move.name+'.');}
        else{state=gymApplyConfusion(state,side,2+Math.floor(roll()*4));record(side+' encerrou '+move.name+' e ficou confuso.');}
      }
      if(move.name==='rage')state=gymReplaceFighter(state,side,old=>({...old,raging:true}));
      if(move.name==='uproar'){
        const left=pending?Math.max(0,(active.uproarRemaining??1)-1):1+Math.floor(roll()*4);
        for(const who of ['player','leader'] as const){const party=state[who],f=party.fighters[party.activeIndex]!;if(!party.needsReplacement&&f.status==='sleep'){state=gymReplaceFighter(state,who,old=>({...old,status:null,sleepActions:0}));record(who+' acordou por uproar.');}}
        if(left>0){state=gymReplaceFighter(state,side,old=>({...old,uproarRemaining:left}));state=gymPendingAction(state,side,'uproar');record(side+' continuará uproar.');}
      }
    }
    if(move.name==='rapid-spin'&&(directHit||decoyHit)&&state.outcome==='ongoing'&&!state[side].needsReplacement){
      state=gymReplaceFighter(state,side,old=>{const {binding,leechSeeded,...rest}=old;return rest;});
      const {spikes,...party}=state[side];state={...state,[side]:party};record(side+' limpou spikes, leech-seed e aprisionamento com rapid-spin.');
    }
    // Self effects occur even if this attack KOs a target with reserves.
    if(state.outcome==='ongoing'&&(directHit||decoyHit)){
      if(move.name==='hyper-beam'){
        state=gymPendingAction(state,side,'recharge');
        record(side+' precisará recarregar após hyper-beam.');
      }
      if(move.name==='overheat'){
        state=gymOverheatDrop(state,side);
        record(side+' perdeu dois estágios de Ataque Especial.');
      }
      const selfBoost=kantoOnlineSelfBoost(move.name);
      if(selfBoost&&roll()*100<selfBoost.chance){
        state=gymApplyStageBoost(state,side,selfBoost.boost);
        record(side+' elevou atributos com '+move.name+'.');
      }
      if(move.name==='superpower'){
        state=gymDropStat(gymDropStat(state,side,'attackDrops',true),side,'defenseDrops',true);
        record(side+' perdeu Ataque e Defesa com superpower.');
      }
      if(move.name==='steel-wing'&&roll()*100<10){
        state=gymSteelWingBoost(state,side);
        record(side+' elevou Defesa.');
      }
    }
    if(state[defendingSide].needsReplacement){
      record(defendingSide+' sofreu KO: aguarda substituição grátis.');
    }else if(state.outcome==='ongoing'&&(!target.substituteHp||directHit)){
      const hitTarget=state[defendingSide].fighters[state[defendingSide].activeIndex]!;
      const landed=hitTarget.hp<target.hp;
      if(landed&&kantoBindingMove(move.name)&&!gymActiveBinding(state,defendingSide)){
        const rounds=4+Math.floor(roll()*2);
        state=gymReplaceFighter(state,defendingSide,old=>({...old,binding:{moveName:move.name,sourceIndex:state[side].activeIndex,expiresAt:state.turn+rounds}}));
        record(defendingSide+' foi aprisionado por '+move.name+' por '+rounds+' rodadas.');
      }
      if(landed&&move.name==='secret-power'&&roll()<.3){
        const effect=gymSecretPowerEffect(state.regionId);
        const before=state;
        if(effect==='flinch')flinched.add(defendingSide);
        else if(effect==='attack-drop')state=gymDropStat(state,defendingSide,'attackDrops');
        else if(effect==='sleep')state=gymApplySleep(state,defendingSide,1+Math.floor(roll()*3));
        else state=gymApplyStatus(state,defendingSide,effect);
        if(before!==state||effect==='flinch')record(defendingSide+' recebeu efeito de terreno '+effect+' de secret-power.');
      }
      if(landed&&move.type==='fire'&&hitTarget.status==='freeze'){
        state=gymThaw(state,defendingSide);record(defendingSide+' descongelou pelo ataque de fogo.');
      }
      if(landed&&hitTarget.status===null&&move.name==='tri-attack'&&roll()<.2){
        const status=(['burn','paralysis','freeze'] as const)[Math.floor(roll()*3)]!;
        if(status!=='freeze'||gymActiveWeather(state)!=='sunny-day'){
          const next=gymApplyStatus(state,defendingSide,status);
          if(next!==state){state=next;record(defendingSide+' recebeu '+status+' de tri-attack.');}
        }
      }
      if(landed&&hitTarget.status===null&&move.name==='poison-fang'&&roll()<.5){
        const next=gymApplyToxic(state,defendingSide);
        if(next!==state){state=next;record(defendingSide+' recebeu veneno crescente de poison-fang.');}
      }
      const damageDrop=kantoOnlineDamageDrop(move.name);
      if(landed&&damageDrop&&roll()*100<damageDrop.chance){
        state=damageDrop.stat==='accuracyDrops'?gymDropAccuracy(state,defendingSide):gymDropStat(state,defendingSide,damageDrop.stat);
        if(gymBarrierActive(state,defendingSide,'mist'))record(defendingSide+' bloqueou a redução de atributo com mist.');else record(defendingSide+' teve atributo reduzido por '+move.name+'.');
      }
      const confusionChance=kantoOnlineConfusionChance(move.name);
      if(landed&&confusionChance>0&&roll()*100<confusionChance){
        const duration=2+Math.floor(roll()*4);
        const next=gymApplyConfusion(state,defendingSide,duration);
        if(next!==state){state=next;record(defendingSide+' ficou confuso por '+duration+' ações.');}
      }
      const flinchChance=kantoOnlineFlinchChance(move.name);
      if(landed&&side===first&&flinchChance>0&&roll()*100<flinchChance){
        flinched.add(defendingSide);record(defendingSide+' recuou após '+move.name+'.');
      }
      const freezeChance=kantoOnlineFreezeChance(move.name);
      const effect=freezeChance>0?(landed&&gymActiveWeather(state)!=='sunny-day'?{kind:'status' as const,status:'freeze' as const,chance:freezeChance}:null):move.name==='thunder'?(landed?{kind:'status' as const,status:'paralysis' as const,chance:30}:null)
        :['ice-beam','blizzard'].includes(move.name)?(landed&&gymActiveWeather(state)!=='sunny-day'?{kind:'status' as const,status:'freeze' as const,chance:10}:null)
        :move.name==='bounce'?(landed?{kind:'status' as const,status:'paralysis' as const,chance:30}:null):move.name==='flame-wheel'?(landed?{kind:'status' as const,status:'burn' as const,chance:10}:null):kantoMoveSecondaryEffect(move.name);
      if(effect?.kind==='drain'){
        const afterHp=state[defendingSide].fighters[state[defendingSide].activeIndex]!.hp;
        const inflicted=target.hp-afterHp;
        const restored=Math.min(
          state[side].fighters[state[side].activeIndex]!.combatant.stats.hp-
          state[side].fighters[state[side].activeIndex]!.hp,
          Math.max(0,Math.floor(inflicted*effect.percent/100)));
        if(restored>0){
          state=healGymHp(state,side,restored);
          record(side+' drenou '+restored+' HP com '+move.name+'.');
        }
      }else if(effect?.kind==='status'&&roll()*100<effect.chance){
        const old=state[defendingSide].fighters[state[defendingSide].activeIndex]!.status;
        state=gymApplyStatus(state,defendingSide,effect.status);
        if(old===null&&state[defendingSide].fighters[
          state[defendingSide].activeIndex]!.status!==null)
          record(defendingSide+' recebeu '+effect.status+' de '+move.name+'.');
      }else if(effect?.kind==='speed-drop'&&roll()*100<effect.chance){
        state=gymDropStat(state,defendingSide,'speedDrops');
        if(gymBarrierActive(state,defendingSide,'mist'))record(defendingSide+' bloqueou a redução de atributo com mist.');else record(defendingSide+' perdeu velocidade.');
      }
      // TM-only effects reuse the existing stage machinery, with no extra
      // roll against an immune target. Keep existing signature RNG unchanged.
      const effective=kantoTypeMultiplier(move.type,gymEffectiveCombatant(target).types)>0;
      if(effective&&move.name==='iron-tail'&&roll()*100<30){
        state=gymDropStat(state,defendingSide,'defenseDrops');
        if(gymBarrierActive(state,defendingSide,'mist'))record(defendingSide+' bloqueou a redução de atributo com mist.');else record(defendingSide+' perdeu Defense.');
      }
      const psychic=move.name==='shadow-ball'
        ?(effective?{kind:'special-defense-drop' as const,chance:20}:null)
        :move.name==='water-pulse'?{kind:'confusion' as const,chance:20}:gymPsychicSecondary(move.name);
      if(psychic&&roll()*100<psychic.chance){
        if(psychic.kind==='confusion'){
          const duration=2+Math.floor(roll()*4);
          const next=gymApplyConfusion(state,defendingSide,duration);
          if(next!==state){state=next;record(defendingSide+' ficou confuso por '+duration+' ações.');}
        }else{
          state=gymDropStat(state,defendingSide,'specialDefenseDrops');
          if(gymBarrierActive(state,defendingSide,'mist'))record(defendingSide+' bloqueou a redução de atributo com mist.');else record(defendingSide+' perdeu Special Defense.');
        }
      }
    }
  }
  // Resíduo de ambos os lados é calculado sobre o mesmo snapshot de HP.
  // Dois últimos Pokémon caindo juntos => empate, sem vitória falsa.
  // Reservas mantêm condição sem receber dano enquanto recolhidas.
  if(state.outcome==='ongoing'&&!state.player.needsReplacement
    &&!state.leader.needsReplacement){
    const amount=(side:GymSide):number=>{
      const fighter=state[side].fighters[state[side].activeIndex]!;
      if(fighter.status==='poison'&&fighter.toxicStage!==undefined)
        return Math.max(1,Math.floor(gymEffectiveCombatant(fighter).stats.hp*fighter.toxicStage/16));
      return fighter.status==='poison'||fighter.status==='burn'
        ?Math.max(1,Math.floor(gymEffectiveCombatant(fighter).stats.hp/8)):0;
    };
    const weather=gymActiveWeather(state);
    const climate=(side:GymSide)=>{
      const fighter=state[side].fighters[state[side].activeIndex]!;
      return gymWeatherResidual(weather,gymEffectiveCombatant(fighter).types,gymEffectiveCombatant(fighter).stats.hp);
    };
    const weatherAmounts={player:climate('player'),leader:climate('leader')};
    const bindingAmounts={player:0,leader:0};
    for(const side of ['player','leader'] as const){
      if(gymActiveBinding(state,side))bindingAmounts[side]=Math.max(1,Math.floor(state[side].fighters[state[side].activeIndex]!.combatant.stats.hp/8));
    }
    const seedAmounts={player:0,leader:0};
    for(const side of ['player','leader'] as const){
      const fighter=state[side].fighters[state[side].activeIndex]!;
      if(fighter.leechSeeded)seedAmounts[side]=Math.min(Math.max(0,fighter.hp-amount(side)-weatherAmounts[side]-bindingAmounts[side]),Math.max(1,Math.floor(fighter.combatant.stats.hp/8)));
    }
    const nightmareAmounts={player:0,leader:0},perishAmounts={player:0,leader:0},curseAmounts={player:0,leader:0},futureAmounts={player:0,leader:0};
    for(const side of ['player','leader'] as const){const f=state[side].fighters[state[side].activeIndex]!;
      if(f.nightmare&&f.status==='sleep')nightmareAmounts[side]=Math.max(1,Math.floor(f.combatant.stats.hp/4));
      if(f.perishAt!==undefined&&f.perishAt<=state.turn)perishAmounts[side]=f.hp;
      if(f.cursed)curseAmounts[side]=Math.max(1,Math.floor(f.combatant.stats.hp/4));
      const future=state[side].futureSight;
      if(future&&future.at<=state.turn){futureAmounts[side]=future.damage;const {futureSight,...rest}=state[side];state={...state,[side]:rest};}
    }
    const amounts={player:amount('player')+weatherAmounts.player+bindingAmounts.player+seedAmounts.player+nightmareAmounts.player+perishAmounts.player+curseAmounts.player+futureAmounts.player,leader:amount('leader')+weatherAmounts.leader+bindingAmounts.leader+seedAmounts.leader+nightmareAmounts.leader+perishAmounts.leader+curseAmounts.leader+futureAmounts.leader};
    if(amounts.player>0||amounts.leader>0){
      const residuals=(['player','leader'] as const).flatMap(side=>{
        if(amounts[side]<=0)return [];
        const fighter=state[side].fighters[state[side].activeIndex]!;
        return [{side,amount:Math.min(fighter.hp,amounts[side]),
          text:side+' sofreu '+Math.min(fighter.hp,amounts[side])+
            ' dano residual ('+[...(amount(side)>0?[fighter.toxicStage!==undefined?'toxic':fighter.status]:[]),...(weatherAmounts[side]>0?[weather]:[]),...(bindingAmounts[side]>0?[gymActiveBinding(state,side)?.moveName]:[]),...(seedAmounts[side]>0?['leech-seed']:[]),...(nightmareAmounts[side]>0?['nightmare']:[]),...(perishAmounts[side]>0?['perish-song']:[]),...(curseAmounts[side]>0?['curse']:[]),...(futureAmounts[side]>0?['future-sight']:[])].join(' + ')+').'}];
      });
      for(const event of residuals){
        if(state[event.side].fighters[state[event.side].activeIndex]!.toxicStage!==undefined)
          state=gymTickToxic(state,event.side);
      }
      state=applyGymResidual(state,amounts);
      for(const event of residuals)
        record(event.text,{kind:'residual',
          target:event.side==='player'?'player':'wild',amount:event.amount});
      if(state.outcome==='draw')record('Empate: ambos os times desmaiaram.');
      if(state.outcome==='ongoing')for(const side of ['player','leader'] as const){
        const recipient=other(side),party=state[recipient];
        const fighter=party.fighters[party.activeIndex]!;
        const heal=Math.min(seedAmounts[side],fighter.combatant.stats.hp-fighter.hp);
        if(!party.needsReplacement&&heal>0){state=healGymHp(state,recipient,heal);record(recipient+' drenou '+heal+' HP com leech-seed.');}
      }
    }
  }
  if(state.outcome==='ongoing')for(const side of ['player','leader'] as const){
    const party=state[side];const fighter=party.fighters[party.activeIndex]!;const binding=fighter.binding;
    if(!party.needsReplacement&&fighter.nightmare&&fighter.status!=='sleep')state=gymReplaceFighter(state,side,old=>{const {nightmare,...rest}=old;return rest;});
    if(!party.needsReplacement&&fighter.rooted){const heal=Math.min(fighter.combatant.stats.hp-fighter.hp,Math.max(1,Math.floor(fighter.combatant.stats.hp/16)));if(heal>0){state=healGymHp(state,side,heal);record(side+' recuperou '+heal+' HP com ingrain.');}}
    if(!party.needsReplacement&&fighter.perishAt!==undefined&&fighter.perishAt>state.turn)record(side+': perish-song '+(fighter.perishAt-state.turn)+' rodada(s).');
    if(!party.needsReplacement&&fighter.yawnAt!==undefined&&fighter.yawnAt<=state.turn){
      state=gymReplaceFighter(state,side,old=>{const {yawnAt,...clean}=old;return clean;});
      const next=gymApplySleep(state,side,1+Math.floor(roll()*3));
      const slept=next!==state;state=next;record(side+(slept?' adormeceu por yawn.':' perdeu a sonolência sem dormir.'));
    }
    if(fighter.switchLock&&!party.needsReplacement&&!gymActiveSwitchLock(state,side)){
      state=gymReplaceFighter(state,side,old=>{const {switchLock:removed,...clean}=old;return clean;});record(side+' ficou livre do bloqueio de troca.');
    }
    if(binding&&!party.needsReplacement&&(!gymActiveBinding(state,side)||binding.expiresAt===state.turn+1)){
      state=gymReplaceFighter(state,side,old=>{const {binding:removed,...clean}=old;return clean;});record(side+' ficou livre do aprisionamento.');
    }
  }
  if(gymActiveWeather(state)&&state.weather?.expiresAt===state.turn+1)record('O clima terminou.');
  const finished={...state,turn:state.turn+1};
  // Empate técnico igual para jogador e líder. Sem bônus por HP restante
  // e sem concessão de insígnias em combate sem vencedor.
  if(finished.turn>=GYM_MAX_TURNS&&finished.outcome==='ongoing'){
    record('Empate técnico: limite de '+GYM_MAX_TURNS+' rodadas.');
    return {status:'applied',state:{...finished,outcome:'draw'},log,frames,snapshots,seedAfter:current};
  }
  return {status:'applied',state:finished,log,frames,snapshots,seedAfter:current};
}
