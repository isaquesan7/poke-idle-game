import {useEffect,useRef,useState} from 'react';
import {kantoPokemonFormProfile} from '@kanto/game-core';
import {PokemonArt} from './JourneyShell';
import {BattleStage} from './BattleStage';
import {useBattleCamera} from './useBattleCamera';
import {Reserve} from './OnlineBattle';
import {RegionDialog} from '../regions/RegionDialog';
import {BattleDiary,ResultHero,ResultMetric,ResultStats,ResultNote,ResultIcon} from './BattleResult';
import {rankedNarratedLog} from './rankedLogText';
import gymStyles from './GymScreen.module.css';
import {readRankedView,rankedChallenge,rankedReplay,rankedAck,rankedClaim} from './onlinePlay';
import type {RankedView,RankedReplay,RankedMatch,RankedMember,RankedVisual} from './onlinePlay';
import styles from './PlayApp.module.css';
import css from './RankedScreen.module.css';
const divisions:Record<string,string>={bronze:'Bronze',silver:'Prata',gold:'Ouro',platinum:'Platina',diamond:'Diamante',master:'Mestre',champion:'Campeão'};
const outcome={win:'Vitória',loss:'Derrota',draw:'Empate'};
const points=(n:number)=>(n>0?'+':'')+n+' pts';
function Art({p}:{p:RankedMember}){return <PokemonArt id={kantoPokemonFormProfile(p.speciesId,p.megaForm)?.artId??p.speciesId} name={p.name}/>;}
function Replay({value,onClose}:{value:RankedReplay;onClose:()=>void}){
 const {replay,match,perspective}=value;
 const [step,setStep]=useState(0),[playing,setPlaying]=useState(true),[done,setDone]=useState(false);
 const total=replay.snapshots.length;
 const log=rankedNarratedLog(value);
 useEffect(()=>{if(!playing||step>=total)return;const timer=window.setTimeout(()=>setStep(s=>Math.min(total,s+1)),650);return()=>window.clearTimeout(timer);},[playing,step,total]);
 useEffect(()=>{if(step<total||done)return;const timer=window.setTimeout(()=>setDone(true),900);return()=>window.clearTimeout(timer);},[step,total,done]);
 const state:RankedVisual=step===0?replay.initial:step>=total?replay.final:replay.snapshots[step-1]??replay.initial;
 const own=state[perspective],enemy=state[perspective==='player'?'leader':'player'];
 const p=own.fighters[own.activeIndex],f=enemy.fighters[enemy.activeIndex];
 const stageRef=useRef<HTMLDivElement>(null);
 useBattleCamera(stageRef,!done,match.id,String(step));
 const raw=step>0?replay.frames[step-1]:undefined;
 const swap=(side:'player'|'wild'|null|undefined)=>side==='player'?'wild' as const:side==='wild'?'player' as const:side;
 const frame=raw?perspective==='player'?raw:{...raw,playerHp:raw.wildHp,wildHp:raw.playerHp,...(raw.wildSp!==undefined?{playerSp:raw.wildSp}:{}),...(raw.playerSp!==undefined?{wildSp:raw.playerSp}:{}),target:swap(raw.target)??null,...(raw.actor?{actor:raw.actor==='player'?'wild' as const:'player' as const}:{})}:null;
 const fighter=(member:RankedMember)=>({name:member.name,level:member.level,art:<PokemonArt id={kantoPokemonFormProfile(member.speciesId,member.megaForm)?.artId??member.speciesId} name={member.name} large/>});
 return <section className={gymStyles.panel} data-testid="ranked-replay"><div className={css.heading}><h2>Batalha contra {match.opponentName}</h2><button className={styles.secondary} onClick={onClose}>Voltar às Ranqueadas</button></div>
 {p&&f&&<BattleStage stageRef={stageRef} player={fighter(p)} wild={fighter(f)} frame={frame?{...frame,playerHp:p.hp,wildHp:f.hp,playerSp:p.sp,wildSp:f.sp}:null} playerMaxHp={p.maxHp} wildMaxHp={f.maxHp} playerMaxSp={p.maxSp} wildMaxSp={f.maxSp} playing={!done&&playing} cue={match.id+':'+step} opponentLabel={'Pokémon de '+match.opponentName} vitals={{playerHp:p.hp,wildHp:f.hp,playerSp:p.sp,wildSp:f.sp}}/>}
 <div className={gymStyles.benchColumns}><Reserve party={own} label="Suas reservas"/><Reserve party={enemy} label={'Reservas de '+match.opponentName}/></div>
 <p>Rodada {state.round} · evento {step}/{total}</p>
 <div className={css.actions}><button className={styles.secondary} onClick={()=>setPlaying(v=>!v)} disabled={step>=total}>{playing?'Pausar':'Continuar'}</button><button className={styles.secondary} onClick={()=>{setDone(false);setStep(0);setPlaying(true);}}>Reiniciar</button><button className={styles.secondary} onClick={()=>{setStep(total);setPlaying(false);setDone(true);}}>Ir ao resultado</button></div>
 <BattleDiary lines={log.slice(0,step)} summary="Diário da batalha"/>
 {done&&<RegionDialog title="Resultado da ranqueada" onClose={onClose}>
  <ResultHero outcome={match.outcome} mode="Ranqueadas · 3 × 3" subtitle={'Contra '+match.opponentName} detail={points(match.points)}/>
  <ResultStats><ResultMetric icon={<ResultIcon name="fa-chart-line"/>} label="Pontuação atual" value={match.rating} tone="blue"/><ResultMetric icon={<ResultIcon name="fa-trophy"/>} label="Variação de pontos" value={points(match.points)} tone={match.points<0?'red':match.points>0?'green':'gold'}/>
   <ResultMetric icon={<ResultIcon name="fa-clock"/>} label="Rodadas" value={replay.turns} tone="violet"/><ResultMetric icon={<ResultIcon name="fa-shield-halved"/>} label="Pokémon restantes" value={replay.final[perspective].fighters.filter(p=>p.hp>0).length+' / '+replay.final[perspective].fighters.length} tone="green"/>
  </ResultStats>
  <ResultNote>Recompensas da temporada são resgatadas separadamente. Não há XP ou drops por partida.</ResultNote>
  <BattleDiary lines={log}/>
  <button className={styles.primary} onClick={onClose}>Voltar às Ranqueadas</button>
 </RegionDialog>}</section>;
}
export function RankedScreen({onCollection,revision,onReward}:{onCollection:()=>void;revision:number;onReward:()=>Promise<unknown>}){
 const [view,setView]=useState<RankedView|null>(null),[section,setSection]=useState<'challenge'|'ranking'|'history'|'rewards'>('challenge'),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[replay,setReplay]=useState<RankedReplay|null>(null);
 const lock=useRef(false);
 const pending=useRef<{opponentId:string;revengeOf:string|null;actionId:string}|null>(null);
 const refresh=async()=>{const next=await readRankedView();setView(next);return next;};
 useEffect(()=>{let alive=true;void readRankedView().then(v=>{if(alive)setView(v);});return()=>{alive=false;};},[]);
 async function openReplay(match:RankedMatch){
  if(lock.current)return;lock.current=true;setBusy(true);setMessage('');
  try{const r=await rankedReplay(match.id);if(!r){setMessage('Batalha indisponível.');return;}setReplay(r);if(match.unread)await rankedAck(match.id);await refresh();}
  catch{setMessage('Não foi possível carregar a batalha.');}finally{lock.current=false;setBusy(false);}
 }
 async function challenge(opponentId:string,revengeOf:string|null){
  if(lock.current)return;lock.current=true;setBusy(true);setMessage('');
  const old=pending.current;
  const request=old?.opponentId===opponentId&&old.revengeOf===revengeOf?old:{opponentId,revengeOf,actionId:crypto.randomUUID()};
  pending.current=request;
  try{const result=await rankedChallenge(opponentId,revengeOf,request.actionId);if(result.status==='applied'||result.status==='replay'){
    pending.current=null;const match=result.match;if(match){const r=await rankedReplay(match.id);if(r)setReplay(r);else setMessage('Batalha registrada. Consulte o histórico.');}setSection('history');
   }else{pending.current=null;setMessage(({ 'daily-limit':'Limite diário atingido.','outside-matchmaking':'Adversário fora da faixa competitiva.','revenge-unavailable':'Revanche indisponível.','invalid-team':'Uma das equipes está incompleta.'} as Record<string,string>)[result.status]??'Desafio recusado pelo servidor.');}
   await refresh();
  }catch{setMessage('Resultado não confirmado. Consulte o histórico ou repita o mesmo desafio.');await refresh();}finally{lock.current=false;setBusy(false);}
 }
 async function claim(season:string){
 if(lock.current)return;lock.current=true;setBusy(true);setMessage('');
 try{const result=await rankedClaim(season,revision);setMessage(result.status==='applied'?'Recompensa resgatada!':result.status==='duplicate'?'Recompensa já resgatada.':result.status==='stack-full'?'Libere espaço para os fragmentos.':result.status==='busy'?'Finalize a atividade atual antes de resgatar.':'Não foi possível resgatar. Atualize o progresso.');await onReward();await refresh();}
 catch{setMessage('Não foi possível confirmar o resgate. Atualize antes de tentar novamente.');}finally{lock.current=false;setBusy(false);}
 }
 if(replay)return <Replay key={replay.match.id} value={replay} onClose={()=>setReplay(null)}/>;
 if(!view)return <section className={styles.panel}><h2>Ranqueadas</h2><p>Carregando ou indisponível.</p><button className={styles.secondary} onClick={()=>void refresh()}>Atualizar</button></section>;
 const {ladder,history,opponents}=view,own=ladder.self;
 const diagnostic=opponents.diagnostics;
 const emptyMessage=()=>{
  if(!opponents.teamEligible)return diagnostic?.reason==='invalid-team'?'Sua equipe competitiva contém três Pokémon, mas não passou na validação. Revise a equipe e os golpes.':'Escale três Pokémon na Equipe Competitiva para participar.';
  if(opponents.remaining===0)return 'Você atingiu o limite diário de desafios. Volte após o reinício diário UTC.';
  return 'Nenhum adversário elegível no momento.';
 };
 return <div className={css.screen} data-testid="ranked-screen">
 <section className={styles.panel}><div className={css.heading}><div><div className={styles.kicker}>COMPETIÇÃO · TEMPORADA {ladder.season.id}</div><h2>Ranqueadas</h2></div><button className={styles.secondary} disabled={busy} onClick={()=>void refresh()}>Atualizar</button></div>
 <div className={css.metrics}><div><small>Divisão</small><strong data-division={own.division}>{divisions[own.division]??own.division}</strong><span>{own.rating.toLocaleString('pt-BR')} pontos</span></div><div><small>Posição</small><strong>{own.place===null?'—':'#'+own.place}</strong><span>Ranking global</span></div><div><small>Temporada</small><strong>{own.wins} V · {own.losses} D</strong><span>{own.draws} empates</span></div><div><small>Desafios restantes hoje</small><strong>{opponents.remaining}</strong><span>Reinício diário UTC</span></div></div>
 <p>Temporada termina em {new Date(ladder.season.endMs).toLocaleString('pt-BR')} · Combate automático 3×3.</p>
 <button className={styles.secondary} onClick={onCollection}>Editar Equipe Competitiva</button>
 {history.unread>0&&<p role="status" className={css.notice}>{history.unread} desafio(s) recebido(s) ainda não lido(s).</p>}
 </section>
 <div className={css.actions} aria-label="Seções das Ranqueadas">{(['challenge','ranking','history','rewards'] as const).map((key,i)=><button key={key} aria-pressed={section===key} className={section===key?styles.primary:styles.secondary} onClick={()=>setSection(key)}>{['Desafiar','Ranking','Histórico','Recompensas'][i]}{key==='history'&&history.unread>0?' ('+history.unread+')':''}</button>)}</div>
 {message&&<p role="status" className={styles.message}>{message}</p>}
 {section==='challenge'&&<section className={styles.panel}><h2>Adversários disponíveis</h2>{opponents.allowUnequalStrength&&<p>Homologação: diferença de força liberada. Os níveis e atributos reais continuam valendo.</p>}{!opponents.opponents.length?<div role="status"><p>{emptyMessage()}</p>{diagnostic?.reason==='no-eligible-opponents'&&<><p>Contas com progresso verificadas: {diagnostic.examined}. Adversários podem estar offline; não precisam estar jogando agora.</p>{!!diagnostic.incomplete&&<p>{diagnostic.incomplete} sem equipe competitiva completa ou válida.</p>}{!!diagnostic.outsideStrength&&<p>{diagnostic.outsideStrength} fora da faixa de força (diferença máxima: 50% entre as equipes).</p>}{!!diagnostic.outsideRating&&<p>{diagnostic.outsideRating} fora da faixa de classificação (400 pontos).</p>}{!!diagnostic.pairLimit&&<p>{diagnostic.pairLimit} atingiram o limite de três partidas por par hoje.</p>}{!!diagnostic.other&&<p>Há candidatos adicionais; atualize para consultar novamente.</p>}{!diagnostic.examined&&<p>Nenhuma outra conta verificada com progresso encontrado.</p>}</>}</div>:<div className={css.opponents}>{opponents.opponents.map(p=><article className={css.opponent} key={p.accountId}><div><strong>{p.name}</strong><small>{divisions[p.division]} · {p.rating} pts</small></div><div className={css.preview}>{p.team.map((m,i)=><div key={i}><Art p={m}/><small>Nv. {m.level}</small></div>)}</div><button className={styles.primary} disabled={busy||opponents.remaining===0} onClick={()=>void challenge(p.accountId,null)}>Desafiar</button></article>)}</div>}</section>}
 {section==='ranking'&&<section className={styles.panel}><h2>Ranking da temporada</h2><div className={css.history}>{ladder.standings.map(p=><article className={css.entry} key={p.accountId}><strong>#{p.place} · {p.name}</strong><span>{divisions[p.division]}</span><strong>{p.rating} pts</strong><small>{p.wins} V / {p.losses} D / {p.draws} E</small></article>)}{!ladder.standings.length&&<p>Ainda não há partidas nesta temporada.</p>}</div></section>}
 {section==='rewards'&&<section className={styles.panel}><h2>Recompensas de temporada</h2><p>Dispute pelo menos 20 partidas. O prêmio depende da divisão final da temporada encerrada.</p>{!view.rewards?.seasons.length?<p>Nenhuma recompensa disponível.</p>:<div className={css.history}>{view.rewards.seasons.map(r=><article className={css.entry} key={r.season}><div><strong>{r.season} · {divisions[r.division]}</strong><small>{r.coins.toLocaleString('pt-BR')} moedas · {r.fragments} fragmentos</small></div><button className={styles.primary} disabled={busy||r.claimed} onClick={()=>void claim(r.season)}>{r.claimed?'Resgatado':'Resgatar'}</button></article>)}</div>}</section>}
 {section==='history'&&<section className={styles.panel}><h2>Histórico de batalhas</h2><div className={css.history}>{history.matches.map(m=><article className={css.entry} key={m.id}><div><strong>{m.opponentName}</strong><small>{m.direction==='received'?'Desafio recebido':'Desafio iniciado'}{m.revengeOf?' · Revanche':''}{m.unread?' · Novo':''}</small><small>{new Date(m.createdAt).toLocaleString('pt-BR')}</small></div><strong data-result={m.outcome}>{outcome[m.outcome]} · {points(m.points)}</strong><div className={css.actions}><button className={styles.secondary} disabled={busy} onClick={()=>void openReplay(m)}>Ver batalha</button>{m.canRevenge&&<button className={styles.primary} disabled={busy||!opponents.teamEligible||!opponents.remaining} onClick={()=>void challenge(m.opponentId,m.id)}>Revanche</button>}</div></article>)}{!history.matches.length&&<p>Nenhuma batalha registrada.</p>}</div></section>}
 </div>;
}
