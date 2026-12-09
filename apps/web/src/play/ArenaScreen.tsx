import {ItemArt} from './ItemArt';
import {useEffect,useRef,useState} from 'react';
import {useBattleCamera} from './useBattleCamera';
import {kantoPokemonFormProfile,kantoMachine} from '@kanto/game-core';
import type {ArenaCommand,ArenaDuel,ArenaView} from './onlinePlay';
import {ArenaShop} from './ArenaShop';
import {PokemonArt} from './JourneyShell';
import {BattleStage} from './BattleStage';
import {BattlePlayback} from './BattlePlayback';
import {RegionDialog} from '../regions/RegionDialog';
import {BattleDiary,ResultHero,ResultMetric,ResultStats,ResultNote,ResultIcon} from './BattleResult';
import styles from './PlayApp.module.css';
import css from './ArenaScreen.module.css';
type Mutate=(command:ArenaCommand,revision:number)=>Promise<boolean>;
const types:Record<string,string>={normal:'Normal',fire:'Fogo',water:'Água',grass:'Planta',electric:'Elétrico',ice:'Gelo',fighting:'Lutador',poison:'Venenoso',ground:'Terrestre',flying:'Voador',psychic:'Psíquico',bug:'Inseto',rock:'Pedra',ghost:'Fantasma',dragon:'Dragão',dark:'Sombrio',steel:'Aço',fairy:'Fada'};
function Replay({duel,onClose,onContinue,nextLabel,busy}:{duel:ArenaDuel;onClose:()=>void;onContinue?:()=>Promise<boolean>;nextLabel:string;busy:boolean}){
 const [visible,setVisible]=useState(1),[done,setDone]=useState(false);
 const [advancing,setAdvancing]=useState(false),[error,setError]=useState('');
 const advancingRef=useRef(false),stageRef=useRef<HTMLDivElement>(null);
 useBattleCamera(stageRef,!done,duel.id,String(visible));
 async function advance(){if(!onContinue||advancingRef.current||busy)return;advancingRef.current=true;setAdvancing(true);setError('');try{if(!await onContinue())setError('Não foi possível iniciar o próximo duelo. Confira a tentativa e tente novamente.');}catch{setError('Não foi possível confirmar o próximo duelo.');}finally{advancingRef.current=false;setAdvancing(false);}}
 const close=()=>{if(!advancingRef.current)onClose();};
 const fighter=(f:ArenaDuel['player'])=>({name:f.name,level:f.level,art:<PokemonArt id={kantoPokemonFormProfile(f.speciesId,f.megaForm)?.artId??f.speciesId} name={f.name} large/>});
 const frame=duel.frames[Math.max(0,Math.min((done?duel.frames.length:visible)-1,duel.frames.length-1))]??null;
 return <section className={styles.panel} data-testid="arena-replay"><h2>Andar {duel.floor} · Batalha da Arena</h2>
 <BattleStage stageRef={stageRef} player={fighter(duel.player)} wild={fighter(duel.opponent)} frame={frame} playerMaxHp={duel.player.maxHp} wildMaxHp={duel.opponent.maxHp} playerMaxSp={duel.player.maxSp} wildMaxSp={duel.opponent.maxSp} playing={!done} cue={duel.id+':'+visible} opponentLabel="Adversário da Arena" vitals={{playerHp:duel.player.hp,wildHp:duel.opponent.hp,playerSp:duel.player.sp,wildSp:duel.opponent.sp}}/>
 <BattlePlayback log={duel.log} turns={duel.turns} playing={!done} onProgress={setVisible} onFinished={()=>setDone(true)} holdLastFrame/>
 {done && (
  <RegionDialog title={'Resultado · Andar '+duel.floor} onClose={close}>
   <div className={css.result} data-testid="arena-result">
    <ResultHero outcome={duel.outcome} mode="Arena semanal" subtitle={'Andar '+duel.floor+' · '+duel.opponent.name} detail={duel.outcome==='win'?'Andar concluído':null}/>
    <p>{duel.outcome==='win'?'Progresso confirmado pelo servidor.':duel.runEnded===false?'Combatente eliminado. Escolha outro Pokémon disponível para desafiar novamente este andar.':'Tentativa encerrada. Você pode reiniciar no andar 1, sem perder os pontos conquistados.'}</p>
    {duel.reward && (
     <ResultStats testId="arena-reward">
      <ResultMetric icon={<ItemArt id="arena-coin"/>} label="Pontos de Arena" value={'+'+(duel.points??0)}/>
      <ResultMetric icon={<ItemArt id="gold-coin"/>} label="Ouro" value={'+'+duel.reward.coins}/>
      <ResultMetric icon={<ResultIcon name="fa-dragon"/>} label="XP Pokémon" value={'+'+duel.reward.pokemonXp} tone="blue"/>
      <ResultMetric icon={<ResultIcon name="fa-user"/>} label="XP Treinador" value={'+'+duel.reward.trainerXp} tone="violet"/>
     </ResultStats>
    )}
    {duel.outcome==='win' && duel.rewardEligible===false && <p>Andar já recompensado nesta semana.</p>}
    <ResultNote>Nenhum drop de itens neste modo. {onContinue?'Deseja continuar a tentativa ou parar por aqui?':'Confira o progresso da tentativa ao voltar à Arena.'}</ResultNote>
    <BattleDiary lines={duel.log}/>
    {error ? <p role="alert">{error}</p> : null}
    <div className={css.replayActions}>
     <button className={styles.secondary} disabled={advancing} onClick={close}>Voltar à Arena</button>
     {onContinue ? <button className={styles.primary} disabled={busy||advancing} onClick={()=>void advance()}>{advancing?'Iniciando…':nextLabel}</button> : null}
    </div>
   </div>
  </RegionDialog>
 )}
 </section>;
}
export function ArenaScreen({view:root,busy,onAction,onRefresh,onCollection}:{view:ArenaView;busy:boolean;onAction:Mutate;onRefresh:()=>void;onCollection:()=>void}){
 const [chosenMode,setChosenMode]=useState<'normal'|'hard'>(root.activeMode??'normal');
 const mode=root.activeMode??chosenMode;
 const view={...root,...(mode==='hard'&&root.hard?root.hard:{}),mode};
 const floors=mode==='hard'?10:40;
 const [uid,setUid]=useState<number|null>(null),[confirm,setConfirm]=useState(false),[show,setShow]=useState(false);
 const [live,setLive]=useState(false);
 useEffect(()=>{if(root.activeMode)setChosenMode(root.activeMode);},[root.activeMode]);
 const challengeLock=useRef(false);
 const [shopOpen,setShopOpen]=useState(false);
 const [remaining,setRemaining]=useState(Math.max(0,view.endMs-view.serverNowMs));
 useEffect(()=>{const sampled=performance.now();const tick=()=>setRemaining(Math.max(0,view.endMs-view.serverNowMs-(performance.now()-sampled)));tick();const t=window.setInterval(tick,1000);return()=>clearInterval(t);},[view.serverNowMs,view.endMs]);
 const hours=Math.floor(remaining/3600000),minutes=Math.floor(remaining/60000)%60;
 const next=view.nextFloor??1,opponent=view.opponents.find(p=>p.floor===next);
 const available=view.team.filter(p=>!p.defeated&&!view.run?.defeated?.includes(p.uid));
 const selected=available.find(p=>p.uid===uid)??available[0];
 const blocked=busy||view.busy||remaining===0;
 const duel=view.lastDuel;
 async function challenge(combatantUid:number){
  if(challengeLock.current||blocked||!view.run||!opponent||!view.teamEligible||!available.some(p=>p.uid===combatantUid))return false;
  challengeLock.current=true;try{const ok=await onAction({type:'challenge',mode,weekStartMs:view.startMs,runId:view.run.id,floor:opponent.floor,uid:combatantUid},view.revision);if(ok){setUid(combatantUid);setLive(true);setShow(true);}return ok;}finally{challengeLock.current=false;}
 }
 const continuation=duel&&live&&!view.complete&&view.run?.id===duel.runId&&view.startMs===duel.weekStartMs&&opponent&&view.teamEligible?available.find(p=>p.uid===duel.uid)??available[0]:undefined;
 if(shopOpen&&view.shop)return <ArenaShop view={view.shop} revision={view.revision} busy={busy||remaining===0} onAction={onAction} onBack={()=>setShopOpen(false)} onRefresh={onRefresh}/>;
 if(show&&duel)return <Replay key={duel.id} duel={duel} busy={blocked} onClose={()=>{setShow(false);setLive(false);}} {...(continuation?{onContinue:()=>challenge(continuation.uid)}:{})} nextLabel={duel.outcome==='win'?'Continuar para o andar '+next:'Tentar andar '+next+' com '+(continuation?kantoPokemonFormProfile(continuation.speciesId,continuation.megaForm)?.name??'outro Pokémon':'outro Pokémon')}/>;
 return <div className={css.workspace} data-testid="arena-screen">
  <section className={styles.hero}><div><div className={styles.kicker}>DESAFIO SEMANAL · KANTO</div><h2>Arena semanal</h2><p>Enfrente {floors} andares com a equipe definida na Coleção. Escolha um dos seus três Pokémon para cada duelo automático.</p><small>HP e SP completos a cada duelo · Sem captura · Derrota ou empate elimina apenas o combatente. A tentativa termina quando os três forem eliminados.</small></div><i className={'fa-solid fa-trophy '+css.trophy} aria-hidden="true"/></section>
  <div className={css.modeTabs} role="group" aria-label="Modo da Arena"><button className={mode==='normal'?styles.primary:styles.secondary} disabled={busy||root.activeMode==='hard'} aria-pressed={mode==='normal'} onClick={()=>{setChosenMode('normal');setUid(null)}}>Arena Normal</button><button className={mode==='hard'?styles.primary:styles.secondary} disabled={busy||!root.hard||root.activeMode==='normal'} aria-pressed={mode==='hard'} onClick={()=>{setChosenMode('hard');setUid(null)}}>Arena Difícil</button></div>
  {mode==='hard'&&<p className={css.hardNotice}><i className="fa-solid fa-skull" aria-hidden="true"/> Late game · equipe de três Pokémon nível 100 · adversários Mega e lendários, com TMs e atributos reforçados.</p>}
  <section className={styles.panel+' '+css.panel}><div className={css.summary}><div><small><ItemArt id="arena-coin"/> Saldo de Pontos de Arena</small><strong>{view.balance}</strong></div><div><small><ItemArt id="arena-coin"/> Ganhos nesta semana</small><strong>{view.earned} / {view.cap}</strong></div><div><small>PA ganhos nos dois modos</small><strong>{root.totalEarned??root.earned} / 200</strong></div><div><small>Recorde semanal</small><strong>{view.paidThrough} / {floors}</strong></div><div><small>Reinício em</small><strong>{Math.floor(hours/24)}d {hours%24}h {minutes}min</strong></div></div>{view.shop&&<button className={styles.secondary} type="button" onClick={()=>setShopOpen(true)}><i className="fa-solid fa-store" aria-hidden="true"/> Loja da Arena</button>}<progress className={css.progress} value={view.earned} max={view.cap}/>{remaining===0&&<button className={styles.secondary} onClick={onRefresh}>Atualizar semana</button>}</section>
  <section className={styles.panel+' '+css.panel}><h2>{view.complete?'Semana concluída':view.run?'Próximo adversário':'Preparar tentativa'}</h2>
   {view.complete?<p>Você conquistou todas as recompensas semanais. Volte após o reinício.</p>:<>
    {opponent&&<div className={css.opponent}><PokemonArt id={kantoPokemonFormProfile(opponent.speciesId,opponent.megaForm)?.artId??opponent.speciesId} name={opponent.name} large/><div><small>Andar {opponent.floor}{opponent.guardian?' · Guardião':''}</small><h3>{opponent.name} · Nv. {opponent.level}</h3><p>{opponent.types.map(t=>types[t]??t).join(' / ')}</p><p>{opponent.paid?'Recompensa já recebida nesta semana':opponent.points+' Pontos de Arena + XP e ouro elegíveis'}</p>{opponent.effectTmId&&<p><i className="fa-solid fa-bolt" aria-hidden="true"/> TM de destaque: {kantoMachine(opponent.effectTmId)?.moveName??opponent.effectTmId}</p>}{opponent.tmIds.length>0&&<small>TMs: {opponent.tmIds.map(t=>kantoMachine(t)?.moveName??t).join(' · ')}</small>}</div></div>}
    <h3>{view.run?'Escolha o combatente':'Sua equipe da Coleção'}</h3>{view.run&&<p role="status" data-testid="arena-remaining">{available.length}/3 Pokémon disponíveis · {view.run.cleared} andares vencidos nesta tentativa</p>}
    <div className={css.team}>{view.team.map(p=>{const form=kantoPokemonFormProfile(p.speciesId,p.megaForm),defeated=!!view.run&&(p.defeated||view.run.defeated?.includes(p.uid));return <button type="button" key={p.uid} className={css.member} data-testid={'arena-member-'+p.uid} aria-pressed={view.run?selected?.uid===p.uid:undefined} data-defeated={!!defeated} disabled={!view.run||blocked||!!defeated} onClick={()=>setUid(p.uid)}><PokemonArt id={form?.artId??p.speciesId} name={form?.name??'Pokémon'}/><strong>{form?.name??'Pokémon'}</strong><small>Nv. {p.level} · #{p.uid}</small>{defeated&&<strong className={css.ko}><i className="fa-solid fa-ban" aria-hidden="true"/> Derrotado</strong>}</button>})}</div>
    {view.run?<div className={css.actions}><button className={styles.primary} disabled={blocked||!selected||!view.teamEligible||!opponent} onClick={()=>{if(selected)void challenge(selected.uid);}}>Desafiar andar {next}</button><button className={styles.secondary} disabled={busy} onClick={()=>setConfirm(true)}>Abandonar tentativa</button></div>:<div className={css.actions}><button className={styles.primary} disabled={blocked||!view.teamEligible} onClick={()=>void onAction({type:'start',mode},view.revision)}>Iniciar tentativa</button><button className={styles.secondary} onClick={onCollection}>Ir para Coleção</button></div>}
    {!view.teamEligible&&<p role="status">{mode==='hard'?'Defina três Pokémon válidos de nível 100 na Coleção.':'Defina exatamente três Pokémon válidos na Coleção.'}</p>}{view.busy&&<p role="status">Finalize a atividade em andamento antes de desafiar.</p>}
   </>}
   {duel&&<div className={css.replayActions}><button className={styles.secondary} onClick={()=>{setLive(false);setShow(true);}}>Rever último combate</button></div>}
  </section>
  <section className={styles.panel}><h2>Andares da semana</h2><div className={css.floors}>{view.opponents.map(p=><article key={p.floor} className={css.floor} data-testid={'arena-floor-'+p.floor} data-current={view.nextFloor===p.floor} data-paid={p.paid}><small>#{p.floor}{p.guardian?' ★':''}</small><PokemonArt id={kantoPokemonFormProfile(p.speciesId,p.megaForm)?.artId??p.speciesId} name={p.name}/><strong>{p.name}</strong><small>Nv. {p.level}</small><small>{p.paid?'Recebido':p.points+' PA'} · {view.complete||view.run&&view.run.cleared>=p.floor?'Vencido':view.nextFloor===p.floor?'Próximo':'Bloqueado'}</small></article>)}</div></section>
  {confirm&&view.run&&<RegionDialog title="Abandonar tentativa?" size="compact" onClose={()=>setConfirm(false)}><p>Você começará novamente no andar 1. Os pontos e recompensas já recebidos nesta semana serão preservados.</p><div className={styles.evolutionConfirmActions}><button className={styles.secondary} onClick={()=>setConfirm(false)}>Cancelar</button><button className={styles.primary} disabled={busy} onClick={()=>{if(view.run)void onAction({type:'abandon',mode,runId:view.run.id},view.revision);setConfirm(false)}}>Confirmar</button></div></RegionDialog>}
 </div>;
}
