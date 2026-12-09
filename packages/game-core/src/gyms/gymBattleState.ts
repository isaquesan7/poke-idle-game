/**
 * GYM-02B — estado imutável dos três Pokémon durante UM confronto.
 *
 * Uma troca/KO não cria um Pokémon novo: HP, SP e condição permanecem
 * vinculados à posição (UID no lado jogador). A recuperação de SP ocorre
 * somente ao RECOLHER voluntariamente um Pokémon ainda consciente.
 * Este módulo é a fronteira de estado; o resolvedor de golpes por turnos
 * e o writer de insígnias serão implementados separadamente.
 */
import type {Combatant,KantoMove} from '../combat/kantoBattle.js';
import type {KantoBattleStatus} from '../combat/kantoStatusEffects.js';
import type {GymEffects} from './gymEffects.js';
import {kantoMaxSp,kantoFocusRecovery,KANTO_SP_BALANCE} from '../combat/kantoSkillEnergy.js';

export const GYM_SWITCH_RULES=Object.freeze({
  maxVoluntarySwitchesPerSide:3,
  maxRetreatRecoveryPerPokemon:1,
  retreatSpRecoveryPercent:20
});

export type GymSide='player'|'leader';
export interface GymFighterState {
  readonly combatant:Combatant;
  readonly uid:number|null;
  readonly hp:number;
  readonly sp:number;
  readonly maxSp:number;
  readonly status:KantoBattleStatus|null;
  /** Ações próprias de sono restantes, não correm na reserva. */
  readonly sleepActions?:number;
  /** Próximo multiplicador residual de Toxic (1–15); ausente = veneno comum. */
  readonly toxicStage?:number;
  readonly effects?:GymEffects;
  readonly confusionTurns?:number;
  readonly tauntActions?:number;
  readonly tormented?:boolean;
  readonly lastSkill?:string;
  readonly lastUsedSkill?:string;
  readonly substituteHp?:number;
  readonly typeOverride?:string;
  readonly mimickedMove?:KantoMove;
  readonly encore?:Readonly<{name:string;actions:number}>;
  readonly imprison?:true;
  readonly cursed?:true;
  readonly destinyBond?:true;
  readonly lastHitType?:string;
  readonly uproarRemaining?:number;
  readonly identified?:true;
  readonly rooted?:true;
  readonly nightmare?:true;
  readonly charged?:true;
  readonly grudge?:true;
  readonly perishAt?:number;
  readonly curled?:true;
  readonly stockpile?:number;
  readonly furyChain?:number;
  readonly rolloutChain?:number;
  readonly rampageRemaining?:number;
  readonly raging?:true;
  readonly enteredTurn?:number;
  readonly focusedCritical?:true;
  readonly minimized?:true;
  readonly aimTarget?:number;
  readonly mudSport?:true;
  readonly waterSport?:true;
  readonly leechSeeded?:true;
  readonly yawnAt?:number;
  readonly binding?:Readonly<{moveName:string;sourceIndex:number;expiresAt:number}>;
  readonly switchLock?:Readonly<{moveName:'mean-look'|'block';sourceIndex:number}>;
  /** Server-derived temporary combat view. Original combatant is never replaced. */
  readonly transformation?:GymTransformation;
  readonly disabledSkill?:Readonly<{name:string;actions:number}>;
  /** Forced next action; not a new move slot or a second SP payment. */
  readonly pendingAction?:'solar-beam'|'dig'|'recharge'|'skull-bash'|'sky-attack'|'bounce'|'rollout'|'thrash'|'petal-dance'|'outrage'|'uproar';
  readonly retreatRecoveriesUsed:number;
  readonly focusUses:number;
  readonly lastFocusTurn:number;
}
export interface GymSideState {
  readonly fighters:readonly [GymFighterState,GymFighterState,GymFighterState];
  readonly activeIndex:number;
  /** Exclusive turn expiry for team-wide barriers; retained across switches. */
  readonly barriers?:Readonly<Partial<Record<'reflect'|'light-screen'|'safeguard'|'mist',number>>>;
  readonly futureSight?:Readonly<{at:number;damage:number}>;
  readonly spikes?:number;
  readonly protectChain?:Readonly<{index:number;lastTurn:number;uses:number}>;
  readonly voluntarySwitchesUsed:number;
  /** True após o Pokémon ativo cair; a substituição é obrigatória e grátis. */
  readonly needsReplacement:boolean;
}
export interface GymBattleState {
  readonly player:GymSideState;
  readonly leader:GymSideState;
  readonly outcome:'ongoing'|'player-win'|'leader-win'|'draw';
  readonly turn:number;
  /** Server-derived regional terrain; absent in indoor gym arenas. */
  readonly regionId?:number;
  readonly weather?:Readonly<{kind:import('./gymWeather.js').GymWeather;expiresAt:number}>;
}
export type GymStateResult=
  | {readonly status:'applied';readonly state:GymBattleState;
     readonly recoveredSp:number}
  | {readonly status:'blocked';readonly state:GymBattleState;
     readonly reason:string};

/** Cria HP/SP máximos APENAS no início de um novo confronto. */
export function createGymBattleState(
  player:readonly [Readonly<{uid:number;combatant:Combatant}>,
    Readonly<{uid:number;combatant:Combatant}>,
    Readonly<{uid:number;combatant:Combatant}>],
  leader:readonly [Combatant,Combatant,Combatant]
):GymBattleState{
  if(player.length!==3||leader.length!==3||
    new Set(player.map(p=>p.uid)).size!==3
    ||player.some(p=>!Number.isSafeInteger(p.uid)||p.uid<1))
    throw new RangeError('Cada jogador precisa de três Pokémon válidos e UIDs únicos.');
  const fighter=(combatant:Combatant,uid:number|null):GymFighterState=>{
    if(!combatant||!Number.isSafeInteger(combatant.stats?.hp)
      ||combatant.stats.hp<1||combatant.stats.hp>100000
      ||!Number.isSafeInteger(combatant.level)
      ||!Number.isSafeInteger(combatant.speciesId))
      throw new RangeError('Combatente inválido.');
    const maxSp=kantoMaxSp(combatant.level,combatant.speciesId);
    return {combatant,uid,hp:combatant.stats.hp,maxSp,sp:maxSp,
      status:null,sleepActions:0,confusionTurns:0,
      effects:{attackDrops:0,defenseDrops:0,speedDrops:0,specialDefenseDrops:0},
      retreatRecoveriesUsed:0,focusUses:0,lastFocusTurn:-100};
  };
  const p=player.map(p=>fighter(p.combatant,p.uid)) as
    unknown as [GymFighterState,GymFighterState,GymFighterState];
  const l=leader.map(c=>fighter(c,null)) as
    unknown as [GymFighterState,GymFighterState,GymFighterState];
  return {
    player:{fighters:p,activeIndex:0,voluntarySwitchesUsed:0,needsReplacement:false},
    leader:{fighters:l,activeIndex:0,voluntarySwitchesUsed:0,needsReplacement:false},
    outcome:'ongoing',turn:0
  };
}
function blocked(state:GymBattleState,reason:string):GymStateResult{
  return {status:'blocked',state,reason};
}
function sideState(state:GymBattleState,side:GymSide):GymSideState{
  return state[side];
}
function replaceSide(state:GymBattleState,side:GymSide,updated:GymSideState):GymBattleState{
  return {...state,[side]:updated};
}
function updateFighter(
  side:GymSideState,index:number,updated:GymFighterState
):GymSideState{
  const fighters=[...side.fighters] as
    [GymFighterState,GymFighterState,GymFighterState];
  fighters[index]=updated;
  return {...side,fighters};
}
function checkFighter(f:GymFighterState):void{
  if(!f||!Number.isSafeInteger(f.hp)||f.hp<0||f.hp>f.combatant.stats.hp
    ||!Number.isSafeInteger(f.sp)||f.sp<0||f.sp>f.maxSp
    ||!Number.isSafeInteger(f.retreatRecoveriesUsed)||f.retreatRecoveriesUsed<0
    ||f.retreatRecoveriesUsed>GYM_SWITCH_RULES.maxRetreatRecoveryPerPokemon
    ||!Number.isSafeInteger(f.sleepActions??0)||(f.sleepActions??0)<0
    ||(f.sleepActions??0)>3
    ||(f.toxicStage!==undefined&&(!Number.isSafeInteger(f.toxicStage)||f.toxicStage<1||f.toxicStage>15||f.status!=='poison'))
    ||!Number.isSafeInteger(f.confusionTurns??0)||(f.confusionTurns??0)<0
    ||(f.confusionTurns??0)>5
    ||!Number.isSafeInteger(f.tauntActions??0)||(f.tauntActions??0)<0||(f.tauntActions??0)>2
    ||[f.stockpile??0,f.furyChain??0,f.rolloutChain??0,f.rampageRemaining??0].some(n=>!Number.isSafeInteger(n)||n<0)
    ||(f.stockpile??0)>3||(f.furyChain??0)>2||(f.rolloutChain??0)>4||(f.rampageRemaining??0)>2
    ||(f.encore!==undefined&&(!Number.isSafeInteger(f.encore.actions)||f.encore.actions<1||f.encore.actions>5))
    ||(f.uproarRemaining!==undefined&&(!Number.isSafeInteger(f.uproarRemaining)||f.uproarRemaining<1||f.uproarRemaining>4))
    ||(f.perishAt!==undefined&&(!Number.isSafeInteger(f.perishAt)||f.perishAt<3))
    ||(f.enteredTurn!==undefined&&(!Number.isSafeInteger(f.enteredTurn)||f.enteredTurn<0))
    ||(f.aimTarget!==undefined&&(!Number.isSafeInteger(f.aimTarget)||f.aimTarget<0||f.aimTarget>2))
    ||(f.leechSeeded!==undefined&&f.leechSeeded!==true)
    ||(f.yawnAt!==undefined&&(!Number.isSafeInteger(f.yawnAt)||f.yawnAt<1))
    ||(f.switchLock!==undefined&&(!['mean-look','block'].includes(f.switchLock.moveName)||!Number.isSafeInteger(f.switchLock.sourceIndex)||f.switchLock.sourceIndex<0||f.switchLock.sourceIndex>2))
    ||(f.binding!==undefined&&(!['bind','wrap','fire-spin','clamp','sand-tomb'].includes(f.binding.moveName)||!Number.isSafeInteger(f.binding.sourceIndex)||f.binding.sourceIndex<0||f.binding.sourceIndex>2||!Number.isSafeInteger(f.binding.expiresAt)||f.binding.expiresAt<1))
    ||(f.substituteHp!==undefined&&(!Number.isSafeInteger(f.substituteHp)||f.substituteHp<1||f.substituteHp>gymSubstituteCost(f)))
    ||(f.disabledSkill!==undefined&&(!Number.isSafeInteger(f.disabledSkill.actions)||f.disabledSkill.actions<1||f.disabledSkill.actions>5||!(gymEffectiveCombatant(f).moves??[gymEffectiveCombatant(f).move]).some(m=>m.name===f.disabledSkill?.name)))
    ||!Number.isSafeInteger(f.focusUses)||f.focusUses<0
    ||f.focusUses>KANTO_SP_BALANCE.maxFocusUses
    ||!Number.isSafeInteger(f.lastFocusTurn))
    throw new RangeError('Estado individual inválido.');
}
/**
 * Somente o adversário ativo recebe dano; nenhuma restauração automática ao
 * derrotar Pokémon. Quando os três chegam a zero, o confronto acaba.
 * Esta transição recebe dano já calculado pelo motor; não concede prêmio.
 */
export function applyGymDamage(
  state:GymBattleState,side:GymSide,amount:number
):GymBattleState{
  if(state.outcome!=='ongoing'||!Number.isSafeInteger(amount)||amount<0)
    throw new RangeError('Dano ou confronto inválido.');
  const current=sideState(state,side);
  if(current.needsReplacement)throw new RangeError('Troca obrigatória pendente.');
  const active=current.fighters[current.activeIndex]!;
  checkFighter(active);
  if(active.hp===0)throw new RangeError('Pokémon já derrotado.');
  const updated=updateFighter(current,current.activeIndex,{
    ...active,hp:Math.max(0,active.hp-amount)
  });
  if(updated.fighters[current.activeIndex]!.hp>0)
    return replaceSide(state,side,updated);
  const alive=updated.fighters.some(f=>f.hp>0);
  if(!alive)return {
    ...replaceSide(state,side,{...updated,needsReplacement:false}),
    outcome:side==='leader'?'player-win':'leader-win'
  };
  return replaceSide(state,side,{...updated,needsReplacement:true});
}
/**
 * Cobrança de habilidade para o Pokémon ativo sem afetar seus companheiros.
 * A recuperação deliberada por Concentrar terá comando próprio do motor.
 */
export type GymTransformation=Combatant&Readonly<{copiedSpeciesId:number;copiedMegaForm?:Combatant['megaForm']}>;
export function gymBuildTransformation(own:Combatant,copy:Combatant):GymTransformation|null{
 if(!(own.moves??[own.move]).some(m=>m.name==='transform'))return null;
 const moves=(copy.moves??[copy.move]).filter(m=>!['transform','teleport'].includes(m.name));
 if(!moves.length)return null;
 return {...own,types:[...copy.types],stats:{...copy.stats,hp:own.stats.hp},move:moves[0]!,moves:[...moves],rank:0,ranks:{},copiedSpeciesId:copy.speciesId,...(copy.megaForm?{copiedMegaForm:copy.megaForm}:{})};
}
export function gymEffectiveCombatant(fighter:GymFighterState):Combatant{
 const base=fighter.transformation??fighter.combatant;
 const typed=fighter.typeOverride?{...base,types:[fighter.typeOverride]}:base;
 if(!fighter.mimickedMove)return typed;
 const copied=fighter.mimickedMove,slots=typed.moves??[typed.move];
 const moves=slots.map(m=>m.name==='mimic'?copied:m);
 return {...typed,move:typed.move.name==='mimic'?copied:typed.move,moves,ranks:{...typed.ranks,[copied.name]:0},rank:typed.move.name==='mimic'?0:typed.rank};
}
/** Copy the target's frozen battle loadout, not its identity, level, HP,
 * trainer progression or ranks. Escape/recursive Transform are not copied. */
export function transformGymFighter(state:GymBattleState,side:GymSide):GymBattleState{
 const party=state[side],old=party.fighters[party.activeIndex]!;
 const foe=state[side==='player'?'leader':'player'],target=foe.fighters[foe.activeIndex]!;
 if(state.outcome!=='ongoing'||party.needsReplacement||foe.needsReplacement||old.hp<=0||target.hp<=0||old.transformation||target.transformation||target.substituteHp)return state;
 const own=old.combatant,copy=target.combatant;
 const transformation=gymBuildTransformation(own,copy);
 if(!transformation)return state;
 const {disabledSkill,lastSkill,lastUsedSkill,...clean}=old;
 return replaceSide(state,side,updateFighter(party,party.activeIndex,{...clean,transformation,effects:{...(target.effects??{attackDrops:0,defenseDrops:0,speedDrops:0,specialDefenseDrops:0})}}));
}
export function gymSubstituteCost(fighter:GymFighterState):number{
 return Math.max(1,Math.floor(fighter.combatant.stats.hp/4));
}
export function createGymSubstitute(state:GymBattleState,side:GymSide):GymBattleState{
 const party=state[side],fighter=party.fighters[party.activeIndex]!;
 checkFighter(fighter);
 const cost=gymSubstituteCost(fighter);
 if(state.outcome!=='ongoing'||party.needsReplacement||fighter.substituteHp||fighter.hp<=cost)return state;
 return replaceSide(state,side,updateFighter(party,party.activeIndex,{...fighter,hp:fighter.hp-cost,substituteHp:cost}));
}
/** Only direct enemy damage uses this function; residual and self-cost bypass it.
 * Excess from a single hit is discarded, subsequent multi-hits can hit the user. */
export function applyGymDirectDamage(state:GymBattleState,side:GymSide,amount:number):GymBattleState{
 const party=state[side],fighter=party.fighters[party.activeIndex]!;
 if(!fighter.substituteHp)return applyGymDamage(state,side,amount);
 if(state.outcome!=='ongoing'||party.needsReplacement||!Number.isSafeInteger(amount)||amount<0||fighter.hp<=0)throw new RangeError('Dano inválido no substituto.');
 checkFighter(fighter);
 if(amount===0)return state;
 const {substituteHp,...rest}=fighter;
 const left=substituteHp-amount;
 return replaceSide(state,side,updateFighter(party,party.activeIndex,left>0?{...rest,substituteHp:left}:rest));
}
export function spendGymSp(
  state:GymBattleState,side:GymSide,amount:number
):GymBattleState{
  if(state.outcome!=='ongoing'||!Number.isSafeInteger(amount)||amount<0)
    throw new RangeError('Custo inválido.');
  const current=sideState(state,side);
  if(current.needsReplacement)throw new RangeError('Substituição pendente.');
  const active=current.fighters[current.activeIndex]!;
  checkFighter(active);
  if(active.hp===0||active.sp<amount)throw new RangeError('SP insuficiente ou KO.');
  return replaceSide(state,side,updateFighter(current,current.activeIndex,{
    ...active,sp:active.sp-amount
  }));
}
/** Binding expires at the end of the last affected round; source must remain active and alive. */
export function gymActiveBinding(state:GymBattleState,side:GymSide):GymFighterState['binding']{
 const party=state[side],foe=state[side==='player'?'leader':'player'];
 const trap=party.fighters[party.activeIndex]!.binding;
 return trap&&trap.expiresAt>state.turn&&foe.activeIndex===trap.sourceIndex&&foe.fighters[foe.activeIndex]!.hp>0?trap:undefined;
}
/** Non-damaging lock can coexist with a timed binding. */
export function gymActiveSwitchLock(state:GymBattleState,side:GymSide):GymFighterState['switchLock']{
 const party=state[side],foe=state[side==='player'?'leader':'player'];
 const lock=party.fighters[party.activeIndex]!.switchLock;
 return lock&&foe.activeIndex===lock.sourceIndex&&foe.fighters[foe.activeIndex]!.hp>0?lock:undefined;
}
export function gymUproarActive(state:GymBattleState):boolean{
 return (['player','leader'] as const).some(side=>{const p=state[side],f=p.fighters[p.activeIndex]!;return f.hp>0&&!!f.uproarRemaining;});
}
export function gymSwitchLocked(state:GymBattleState,side:GymSide):boolean{
 return !!(state[side].fighters[state[side].activeIndex]!.rooted||gymActiveBinding(state,side)||gymActiveSwitchLock(state,side));
}
export function gymClearBindingOnSwitch(state:GymBattleState,side:GymSide):GymBattleState{
 for(const who of [side,side==='player'?'leader':'player'] as const){
  const party=state[who];const fighter=party.fighters[party.activeIndex]!;
  if(fighter.binding||fighter.switchLock||fighter.aimTarget!==undefined){const {binding,switchLock,aimTarget,...clean}=fighter;state=replaceSide(state,who,updateFighter(party,party.activeIndex,clean));}
 }
 return state;
}
/** Entry hazards are team-wide; Flying types do not touch Spikes. */
export function gymApplySpikesOnEntry(state:GymBattleState,side:GymSide):GymBattleState{
 const party=state[side],fighter=party.fighters[party.activeIndex]!,layers=party.spikes??0;
 if(!layers||gymEffectiveCombatant(fighter).types.includes('flying')||state.outcome!=='ongoing'||party.needsReplacement)return state;
 return applyGymDamage(state,side,Math.max(1,Math.floor(fighter.combatant.stats.hp/[1,8,6,4][layers]!)));
}
/** Roar forces a conscious reserve without HP/SP restoration or voluntary quota. */
export function forceGymSwitch(state:GymBattleState,side:GymSide,toIndex:number):GymBattleState{
 let party=state[side];
 if(state.outcome!=='ongoing'||party.needsReplacement||party.fighters[party.activeIndex]!.rooted||toIndex===party.activeIndex||!party.fighters[toIndex]||party.fighters[toIndex]!.hp<=0)return state;
 state=gymClearBindingOnSwitch(state,side);party=state[side];
 const {pendingAction,tormented,lastSkill,lastUsedSkill,disabledSkill,substituteHp,transformation,leechSeeded,yawnAt,focusedCritical,minimized,mudSport,waterSport,aimTarget,curled,stockpile,furyChain,rolloutChain,rampageRemaining,raging,identified,rooted,nightmare,charged,grudge,perishAt,typeOverride,mimickedMove,encore,imprison,cursed,destinyBond,lastHitType,uproarRemaining,...clean}=party.fighters[party.activeIndex]!;
 return gymApplySpikesOnEntry(replaceSide(state,side,{...updateFighter(updateFighter(party,party.activeIndex,transformation?{...clean,effects:{attackDrops:0,defenseDrops:0,speedDrops:0,specialDefenseDrops:0}}:clean),toIndex,{...party.fighters[toIndex]!,enteredTurn:state.turn+1}),activeIndex:toIndex}),side);
}
/** Recuperação por recolhimento somente em trocas VOLUNTÁRIAS;
 * o adversário tem exatamente o mesmo limite do jogador.
 *
 * Cada lado tem três trocas voluntárias no confronto, cada Pokémon só pode
 * ganhar SP ao ser recolhido uma vez; a troca consome uma ação (motor futuro).
 * Uma substituição obrigatória após KO é grátis, mas não recupera SP.
 */
export function switchGymPokemon(
  state:GymBattleState,side:GymSide,toIndex:number
):GymStateResult{
  if(state.outcome!=='ongoing')return blocked(state,'Confronto concluído.');
  const current=sideState(state,side);
  if(!Number.isSafeInteger(toIndex)||toIndex<0||toIndex>2||
    toIndex===current.activeIndex)return blocked(state,'Destino inválido.');
  const incoming=current.fighters[toIndex]!;
  const outgoing=current.fighters[current.activeIndex]!;
  checkFighter(incoming);checkFighter(outgoing);
  if(incoming.hp===0)return blocked(state,'Não é possível trazer um Pokémon derrotado.');
  const forced=current.needsReplacement;
  if(forced&&outgoing.hp!==0)return blocked(state,'Substituição incoerente.');
  if(!forced&&gymSwitchLocked(state,side))return blocked(state,'Pokémon aprisionado.');
  if(!forced&&(outgoing.hp===0||current.voluntarySwitchesUsed>=
    GYM_SWITCH_RULES.maxVoluntarySwitchesPerSide))
    return blocked(state,'Limite de trocas ou Pokémon ativo derrotado.');
  state=gymClearBindingOnSwitch(state,side);
  let updated=state[side];
  let recoveredSp=0;
  if(!forced&&outgoing.retreatRecoveriesUsed<
    GYM_SWITCH_RULES.maxRetreatRecoveryPerPokemon){
    recoveredSp=Math.min(outgoing.maxSp-outgoing.sp,Math.floor(
      outgoing.maxSp*GYM_SWITCH_RULES.retreatSpRecoveryPercent/100));
    updated=updateFighter(updated,current.activeIndex,{
      ...updated.fighters[current.activeIndex]!,
      sp:outgoing.sp+recoveredSp,
      // Marcar a oportunidade mesmo se SP estava cheio: evita ping-pong.
      retreatRecoveriesUsed:outgoing.retreatRecoveriesUsed+1
    });
  }
  if(outgoing.tormented||outgoing.lastSkill!==undefined||outgoing.lastUsedSkill!==undefined||outgoing.disabledSkill!==undefined||outgoing.substituteHp!==undefined||outgoing.transformation!==undefined||outgoing.leechSeeded||outgoing.yawnAt!==undefined||outgoing.focusedCritical||outgoing.minimized||outgoing.mudSport||outgoing.waterSport||outgoing.aimTarget!==undefined||outgoing.curled||outgoing.stockpile||outgoing.furyChain||outgoing.rolloutChain||outgoing.rampageRemaining||outgoing.raging||outgoing.pendingAction||outgoing.identified||outgoing.rooted||outgoing.nightmare||outgoing.charged||outgoing.grudge||outgoing.perishAt!==undefined||outgoing.typeOverride||outgoing.mimickedMove||outgoing.encore||outgoing.imprison||outgoing.cursed||outgoing.destinyBond||outgoing.lastHitType||outgoing.uproarRemaining){
    const {tormented,lastSkill,lastUsedSkill,disabledSkill,substituteHp,transformation,leechSeeded,yawnAt,focusedCritical,minimized,mudSport,waterSport,aimTarget,curled,stockpile,furyChain,rolloutChain,rampageRemaining,raging,pendingAction,identified,rooted,nightmare,charged,grudge,perishAt,typeOverride,mimickedMove,encore,imprison,cursed,destinyBond,lastHitType,uproarRemaining,...clean}=updated.fighters[current.activeIndex]!;
    updated=updateFighter(updated,current.activeIndex,transformation?{...clean,effects:{attackDrops:0,defenseDrops:0,speedDrops:0,specialDefenseDrops:0}}:clean);
  }
  updated=updateFighter(updated,toIndex,{...updated.fighters[toIndex]!,enteredTurn:state.turn+(forced?0:1)});
  updated={
    ...updated,activeIndex:toIndex,needsReplacement:false,
    voluntarySwitchesUsed:current.voluntarySwitchesUsed+(forced?0:1)
  };
  return {status:'applied',state:gymApplySpikesOnEntry(replaceSide(state,side,updated),side),recoveredSp};
}

/** Ações de HP legalmente curativas (ex.: Recover) serão resolvidas
 * explicitamente pelo motor, nunca por troca, KO ou substituição.
 * A API abaixo não expõe nenhuma cura implícita.
 */
export function gymTeamIsDefeated(state:GymBattleState,side:GymSide):boolean{
  return state[side].fighters.every(f=>f.hp===0);
}

/** Baton Pass uses the existing voluntary switch quota and recovery. The receiver's
 * stages are replaced, never stacked; the source's transferred stages are cleared. */
export function gymBatonPass(state:GymBattleState,side:GymSide):GymStateResult{
 const party=state[side],source=party.fighters[party.activeIndex]!;
 const to=party.fighters.findIndex((f,i)=>i!==party.activeIndex&&f.hp>0);
 if(to<0||party.needsReplacement)return blocked(state,'Sem reserva consciente.');
 const swapped=switchGymPokemon(state,side,to);
 if(swapped.status!=='applied')return swapped;
 const after=swapped.state[side];
 const empty={attackDrops:0,defenseDrops:0,speedDrops:0,specialDefenseDrops:0};
 let next=updateFighter(after,party.activeIndex,{...after.fighters[party.activeIndex]!,effects:empty});
 const receiver=next.fighters[to]!;
 if(receiver.hp>0&&swapped.state.outcome==='ongoing'){
  const {substituteHp:_oldSub,...clean}=receiver;
  const hp=Math.min(source.substituteHp??0,gymSubstituteCost(receiver));
  next=updateFighter(next,to,{...clean,effects:{...(source.effects??empty)},...(hp>0?{substituteHp:hp}:{})});
 }
 return {...swapped,state:replaceSide(swapped.state,side,next)};
}

/** Cura EXPLÍCITA por golpe legal, jamais efeito de troca/KO. */
export function healGymHp(state:GymBattleState,side:GymSide,amount:number):GymBattleState{
  if(state.outcome!=='ongoing'||!Number.isSafeInteger(amount)||amount<0)
    throw new RangeError('Cura inválida.');
  const party=state[side];
  if(party.needsReplacement)throw new RangeError('Substituição pendente.');
  const active=party.fighters[party.activeIndex]!;
  checkFighter(active);
  if(active.hp===0)throw new RangeError('Pokémon derrotado.');
  const healed=Math.min(active.combatant.stats.hp,active.hp+amount);
  return replaceSide(state,side,updateFighter(party,party.activeIndex,{
    ...active,hp:healed
  }));
}

/** Concentrar: até 2 vezes por instância, intervalo >=4 turnos GLOBAIS.
 * Retirar e retornar não reinicia contador/cooldown. Recuperação de troca
 * não consome Concentrar, porque tem sua própria quota de recolhimento.
 */
export function focusGymSp(state:GymBattleState,side:GymSide):GymBattleState{
  if(state.outcome!=='ongoing')throw new RangeError('Confronto concluído.');
  const party=state[side];
  if(party.needsReplacement)throw new RangeError('Substituição pendente.');
  const active=party.fighters[party.activeIndex]!;
  checkFighter(active);
  if(active.hp===0||active.sp===active.maxSp
    ||active.focusUses>=KANTO_SP_BALANCE.maxFocusUses
    ||state.turn-active.lastFocusTurn<KANTO_SP_BALANCE.focusCooldownTurns)
    throw new RangeError('Concentrar indisponível ou intervalo insuficiente.');
  const recovered=kantoFocusRecovery(active.maxSp,active.sp);
  return replaceSide(state,side,updateFighter(party,party.activeIndex,{
    ...active,sp:active.sp+recovered,focusUses:active.focusUses+1,
    lastFocusTurn:state.turn
  }));
}

/**
 * Aplicação ATÔMICA de dano residual nos dois ativos após a rodada.
 * Se ambos os ÚLTIMOS Pokémon caírem juntos, o resultado é empate.
 * Se apenas um lado perder a equipe, o outro vence mesmo que seu ativo
 * tenha desmaiado com membros na reserva. Nenhuma restauração de HP/SP.
 */
export function applyGymResidual(
  state:GymBattleState,
  amounts:Readonly<{player:number;leader:number}>
):GymBattleState{
  if(state.outcome!=='ongoing'||state.player.needsReplacement
    ||state.leader.needsReplacement
    ||!Number.isSafeInteger(amounts.player)||amounts.player<0
    ||!Number.isSafeInteger(amounts.leader)||amounts.leader<0)
    throw new RangeError('Dano residual ou confronto inválido.');
  let updated=state;
  for(const side of ['player','leader'] as const){
    const party=updated[side];
    const old=party.fighters[party.activeIndex]!;
    checkFighter(old);
    if(old.hp<=0)throw new RangeError('Ativo derrotado na fase residual.');
    const newParty=updateFighter(party,party.activeIndex,{
      ...old,hp:Math.max(0,old.hp-amounts[side])
    });
    updated=replaceSide(updated,side,newParty);
  }
  const playerAlive=updated.player.fighters.some(f=>f.hp>0);
  const leaderAlive=updated.leader.fighters.some(f=>f.hp>0);
  const outcome=!playerAlive&&!leaderAlive?'draw'
    :!leaderAlive?'player-win':!playerAlive?'leader-win':'ongoing';
  return {...updated,outcome,
    player:{...updated.player,needsReplacement:outcome==='ongoing'
      &&updated.player.fighters[updated.player.activeIndex]!.hp===0},
    leader:{...updated.leader,needsReplacement:outcome==='ongoing'
      &&updated.leader.fighters[updated.leader.activeIndex]!.hp===0}};
}
