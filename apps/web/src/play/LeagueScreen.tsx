import {useEffect,useRef,useState} from 'react';
import {kantoPokemonFormProfile,kantoSpecies} from '@kanto/game-core';
import {PokemonArt} from './JourneyShell';
import {BattleStage} from './BattleStage';
import {Reserve} from './OnlineBattle';
import {useBattleCamera} from './useBattleCamera';
import {RegionDialog} from '../regions/RegionDialog';
import {BattleDiary,ResultHero,ResultIcon,ResultMetric,ResultNote,ResultStats,resultOutcome} from './BattleResult';
import {narrateGymAction} from './gymLogText';
import type {LeagueCommand,LeagueFighter,LeagueView} from './onlinePlay';
import styles from './PlayApp.module.css';
import gym from './GymScreen.module.css';
import css from './LeagueScreen.module.css';

const phases={battle:'Em combate',between:'Em pausa',defeated:'Derrota',champion:'Campeão',abandoned:'Abandonada'};
const name=(id:number)=>kantoSpecies(id)?.name??'Pokémon';
const panel=(p:LeagueFighter)=>({name:p.name,level:p.level,art:<PokemonArt id={kantoPokemonFormProfile(p.speciesId,p.megaForm)?.artId??p.speciesId} name={p.name} large/>});
interface Props{view:LeagueView;busy:boolean;teamCount:number;blocked:boolean;onAction:(command:LeagueCommand,revision:number)=>Promise<boolean>;onRefresh:()=>void;onCollection:()=>void}
export function LeagueScreen({view,busy,teamCount,blocked,onAction,onRefresh,onCollection}:Props){
 const [auto,setAuto]=useState(false),[confirm,setConfirm]=useState(false),[dismissed,setDismissed]=useState(''),[showLatest,setShowLatest]=useState(false);
 const [reveal,setReveal]=useState({key:'',count:0});
 const lock=useRef(false),stageRef=useRef<HTMLDivElement>(null);
 const attempt=view.active??(showLatest?view.latest:null);
 const key=attempt?attempt.id+':'+attempt.index+':'+view.revision:'';
 const last=attempt?.lastTurn;
 const total=last?.frames.length??0;
 const revealed=reveal.key===key?reveal.count:0;
 const step=Math.min(total,revealed);
 const playing=total>0&&revealed<=total;
 const display=playing?(step===0?last?.before:last?.snapshots[step-1])??attempt?.battle:attempt?.battle;
 const frame=playing&&step>0?last?.frames[step-1]??null:null;
 const own=display?.player,enemy=display?.leader;
 const p=own?.fighters[own.activeIndex],f=enemy?.fighters[enemy.activeIndex];
 const opponent=attempt?view.opponents[attempt.index]:null;
 const resultKey=attempt?attempt.id+':'+attempt.index+':'+attempt.phase:'';
 const terminal=attempt?.phase==='defeated'||attempt?.phase==='champion';
 const resultOpen=!!attempt&&!playing&&dismissed!==resultKey&&(attempt.phase==='between'||terminal);
 useBattleCamera(stageRef,!!view.active&&view.active.phase==='battle',attempt?attempt.id+':'+attempt.index:'',key+':'+step);
 useEffect(()=>{if(!playing)return;const t=window.setTimeout(()=>setReveal({key,count:revealed+1}),350);return()=>window.clearTimeout(t);},[key,revealed,playing]);
 async function act(command:LeagueCommand){
  if(lock.current||busy)return false;
  lock.current=true;
  if(command.type==='turn'||command.type==='continue')setShowLatest(true);
  try{const ok=await onAction(command,view.revision);if(!ok)setAuto(false);return ok;}
  catch{setAuto(false);return false;}finally{lock.current=false;}
 }
 useEffect(()=>{
  if(!auto||busy||playing||!view.active||view.active.phase!=='battle')return;
  const id=view.active.id;
  const timer=window.setTimeout(()=>void act({type:'turn',attemptId:id}),450);
  return()=>window.clearTimeout(timer);
 },[auto,busy,playing,view.revision,view.active?.id,view.active?.phase]);
 useEffect(()=>{if(view.active?.phase!=='battle')setAuto(false);},[view.active?.phase]);
 const begin=async()=>{setDismissed('');setShowLatest(true);if(await act({type:'start'}))setAuto(true);};
 const next=async()=>{if(!attempt||attempt.phase!=='between')return;setDismissed('');if(await act({type:'continue',attemptId:attempt.id}))setAuto(true);};
 const diary=(last?.diary??[]).map(e=>e.side&&e.actor&&e.foe&&e.entered?narrateGymAction(e.round,e.line.replace(/^(player|leader)\s+/,''),e.actor,e.foe,e.side==='player'?'Sua equipe':opponent?.name??'Adversário',e.entered):'T'+e.round+' '+e.line);
 const displayedDiary=playing?diary.slice(0,Math.max(0,diary.length-total+step)):diary;
 return <div className={css.screen} data-testid="league-screen">
 <section className={css.hero}><div><span className={styles.kicker}>KANTO · DESAFIO FINAL</span><h2><i className="fa-solid fa-crown" aria-hidden="true"/> Liga Pokémon</h2><p>Enfrente a Elite dos Quatro e o Campeão em cinco batalhas 3 × 3.</p></div><div className={css.badge} data-unlocked={view.unlocked}><i className={'fa-solid '+(view.unlocked?'fa-lock-open':'fa-lock')} aria-hidden="true"/><strong>{view.badges}/8</strong><small>Insígnias</small></div></section>
 <section className={styles.panel}><ResultStats><ResultMetric icon={<ResultIcon name="fa-medal"/>} label="Melhor progresso" value={view.best+' / 5'} tone="blue"/><ResultMetric icon={<ResultIcon name="fa-crown"/>} label="Conclusões" value={view.completions}/></ResultStats>
 <p><i className="fa-solid fa-crown" aria-hidden="true"/> Campeão de Kanto · +5 em cada atributo dos Pokémon da equipe {view.championTitleUnlocked?'· Conquistado':'· Primeira vitória sobre Blue'}</p>
 <p>{view.unlocked?'Sobreviventes recuperam 100% do HP e SP entre duelos. Pokémon nocauteados permanecem fora.':'Conquiste todas as oito insígnias para desbloquear a Liga.'}</p>
 {!view.active&&<div className={css.actions}><button className={styles.primary} disabled={busy||blocked||!view.unlocked||teamCount!==3} onClick={()=>void begin()}>Iniciar tentativa</button><button className={styles.secondary} disabled={busy} onClick={onCollection}>Minha equipe ({teamCount}/3)</button>{view.latest&&<button className={styles.secondary} onClick={()=>{setDismissed('');setShowLatest(true);}}>Último resultado</button>}</div>}
 <button className={styles.secondary} disabled={busy} onClick={onRefresh}>Atualizar progresso</button></section>
 {attempt&&opponent&&p&&f&&own&&enemy&&<section className={gym.panel} data-testid="league-battle">
 <div className={css.heading}><div><small>Confronto {attempt.index+1} de 5</small><h2>{opponent.name}</h2></div><strong>{phases[attempt.phase]}</strong></div>
 <BattleStage stageRef={stageRef} player={panel(p)} wild={panel(f)} frame={frame?{...frame,playerHp:p.hp,wildHp:f.hp,playerSp:p.sp,wildSp:f.sp}:null} playerMaxHp={p.maxHp} wildMaxHp={f.maxHp} playerMaxSp={p.maxSp} wildMaxSp={f.maxSp} cue={key+':'+step} playing={playing} opponentLabel={'Pokémon de '+opponent.name} vitals={{playerHp:p.hp,wildHp:f.hp,playerSp:p.sp,wildSp:f.sp}}/>
 <div className={gym.benchColumns}><Reserve party={own} label="Suas reservas"/><Reserve party={enemy} label={'Reservas de '+opponent.name}/></div>
 <p>Rodada {display?.round??0} · {attempt.cleared.length}/5 adversários vencidos</p>
 <div className={css.actions}>{attempt.phase==='battle'&&<><button className={styles.primary} disabled={busy} onClick={()=>setAuto(v=>!v)}>{auto?'Pausar combate':'Continuar combate'}</button><button className={styles.secondary} disabled={busy||auto||playing} onClick={()=>void act({type:'turn',attemptId:attempt.id})}>Executar turno</button></>}{attempt.phase==='between'&&<button className={styles.primary} disabled={busy||playing} onClick={()=>setDismissed('')}>Ver resultado e continuar</button>}{view.active&&<button className={styles.secondary} disabled={busy} onClick={()=>{setAuto(false);setConfirm(true);}}>Abandonar tentativa</button>}</div>
 <BattleDiary lines={displayedDiary} summary="Diário da batalha"/>
 {resultOpen&&<RegionDialog title={'Resultado · '+opponent.name} onClose={()=>{setAuto(false);setDismissed(resultKey);}}>
 <ResultHero outcome={resultOutcome(attempt.battle.outcome)} mode="Liga Pokémon · 3 × 3" subtitle={'Contra '+opponent.name} detail={attempt.phase==='champion'?'Campeão de Kanto!':attempt.phase==='between'?'Adversário vencido':null}/>
 <ResultStats><ResultMetric icon={<ResultIcon name="fa-trophy"/>} label="Adversários vencidos" value={attempt.cleared.length+' / 5'}/><ResultMetric icon={<ResultIcon name="fa-heart"/>} label="Sobreviventes" value={attempt.battle.player.fighters.filter(x=>x.hp>0).length+' / 3'} tone="green"/></ResultStats>
 {last?.reward&&<><ResultStats><ResultMetric icon={<ResultIcon name="fa-coins"/>} label="Moedas recebidas" value={last.reward.coins.toLocaleString('pt-BR')}/><ResultMetric icon={<ResultIcon name="fa-star"/>} label="XP treinador" value={last.reward.trainerXp.toLocaleString('pt-BR')} tone="blue"/></ResultStats>{last.reward.titleUnlocked&&<ResultNote><strong>Campeão de Kanto desbloqueado!</strong> +5 em todos os atributos dos Pokémon da equipe enquanto equipado.</ResultNote>}{!last.reward.first&&<ResultNote>Prêmio da primeira vitória já recebido.</ResultNote>}</>}
 <ResultNote>{attempt.phase==='between'?'Ao continuar, os sobreviventes recuperam todo HP e SP. Se parar, a tentativa fica salva.':'Tentativa encerrada e registrada no histórico.'}</ResultNote>
 <BattleDiary lines={diary}/>
 <div className={css.actions}>{attempt.phase==='between'?<><button className={styles.primary} disabled={busy} onClick={()=>void next()}>Continuar para {view.opponents[attempt.index+1]?.name??'o próximo adversário'}</button><button className={styles.secondary} onClick={()=>{setAuto(false);setDismissed(resultKey);}}>Parar por aqui</button></>:<button className={styles.primary} onClick={()=>{setDismissed(resultKey);setShowLatest(false);}}>Confirmar</button>}</div>
 </RegionDialog>}
 {confirm&&view.active&&<RegionDialog title="Abandonar tentativa?" onClose={()=>setConfirm(false)} size="compact"><p>O progresso desta tentativa será encerrado. Você poderá iniciar outra.</p><div className={css.actions}><button className={styles.secondary} onClick={()=>setConfirm(false)}>Cancelar</button><button className={styles.primary} disabled={busy} onClick={()=>{void act({type:'abandon',attemptId:attempt.id}).then(ok=>{if(ok){setConfirm(false);setShowLatest(false);}});}}>Confirmar</button></div></RegionDialog>}
 </section>}
 <section className={styles.panel}><h2>Elite dos Quatro e Campeão</h2><div className={css.cards}>{view.opponents.map((o,i)=><article key={o.id} className={css.card} data-testid={'league-opponent-'+o.id} data-current={view.active?.index===i} data-cleared={view.active?.cleared.includes(o.id)??false}><small>{i===4?'Campeão':'Elite '+(i+1)} · Nv. {o.trainerLevel}</small><h3>{o.name}</h3><div className={css.team}>{o.team.map(m=><div key={m.speciesId}><PokemonArt id={m.speciesId} name={name(m.speciesId)}/><strong>{name(m.speciesId)}</strong><small>Nv. {m.level}</small></div>)}</div><span>{view.active?.cleared.includes(o.id)?'Vencido':view.active?.index===i?'Atual':'Aguardando'}</span><small><i className="fa-solid fa-coins" aria-hidden="true"/> {o.reward.coins.toLocaleString('pt-BR')} moedas · {o.reward.trainerXp.toLocaleString('pt-BR')} XP</small><small>{o.reward.paid?'Recompensa recebida':'Prêmio da primeira vitória'}</small></article>)}</div></section>
 <section className={styles.panel}><h2>Histórico de tentativas</h2>{!view.history.length?<p>Nenhuma tentativa registrada.</p>:<div className={css.history}>{view.history.map(h=><div key={h.id}><strong>{phases[h.phase]}</strong><span>{h.cleared.length}/5 adversários</span><small>{new Date(h.created_at).toLocaleString('pt-BR')}</small></div>)}</div>}</section>
 </div>;
}
