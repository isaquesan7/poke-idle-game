import type {ReactNode} from 'react';
import styles from './PlayApp.module.css';
import css from './BattleResult.module.css';
type Outcome='win'|'loss'|'draw';
export function resultOutcome(value:string|null):Outcome{return value==='win'||value==='player-win'?'win':value==='draw'?'draw':'loss';}
export function ResultHero({outcome,mode,subtitle,detail}:{outcome:Outcome;mode:string;subtitle:string;detail?:ReactNode}){
 const name=outcome==='win'?'Vitória!':outcome==='draw'?'Empate':'Derrota';
 return <header className={css.hero} data-outcome={outcome} data-testid="battle-result-hero">
  <span className={css.emblem}><i className={'fa-solid '+(outcome==='win'?'fa-trophy':outcome==='draw'?'fa-handshake':'fa-shield-halved')} aria-hidden="true"/></span>
  <div><small>{mode}</small><h2>{name}</h2><p>{subtitle}</p>{detail&&<strong className={css.detail}>{detail}</strong>}</div>
 </header>;
}
export function ResultStats({children,testId}:{children:ReactNode;testId?:string}){
 return <div className={css.stats} data-testid={testId}>{children}</div>;
}
export function ResultMetric({icon,label,value,tone='gold'}:{icon:ReactNode;label:string;value:ReactNode;tone?:'gold'|'blue'|'green'|'violet'|'red'}){
 return <div className={css.metric} data-tone={tone}><span className={css.metricIcon}>{icon}</span><div><small>{label}</small><strong>{value}</strong></div></div>;
}
export function ResultNote({children}:{children:ReactNode}){
 return <div className={css.note}><i className="fa-solid fa-circle-info" aria-hidden="true"/><div>{children}</div></div>;
}
export function BattleDiary({lines,summary='Consultar diário da batalha'}:{lines:readonly string[];summary?:string}){
 return <details className={css.diary}><summary><i className="fa-solid fa-book-open" aria-hidden="true"/> {summary}<span>{lines.length} registros</span></summary>
 <ol className={styles.battleLog+' '+css.lines} aria-label="Diário da batalha" data-testid="result-battle-diary">
 {lines.map((line,i)=><li key={i}>{line}</li>)}
 </ol></details>;
}
export const ResultIcon=({name}:{name:string})=><i className={'fa-solid '+name} aria-hidden="true"/>;
