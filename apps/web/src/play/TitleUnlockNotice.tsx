import {useEffect,useRef,useState} from 'react';
import {LEGACY_TITLES,legacyTitleIsUnlocked,STATS} from '@kanto/game-core';
import type {StatBonus} from '@kanto/game-core';
import {STAT_LABELS} from '../features/trainer/legacyProjection';
import styles from './TitleUnlockNotice.module.css';

export function TitleUnlockNotice({wins,seenCount,badgeCount,onlineTitles}:{wins:number;seenCount:number;badgeCount:number;onlineTitles?:readonly {id:string;name:string;stats:StatBonus;unlocked:boolean;directPokemon?:boolean}[]|undefined}){
 const known=useRef<Set<string>|null>(null);
 const [queue,setQueue]=useState<string[]>([]);
 useEffect(()=>{
  const unlocked=(onlineTitles??LEGACY_TITLES.filter(t=>legacyTitleIsUnlocked(t.id,wins,seenCount,badgeCount)).map(t=>({...t,unlocked:true}))).filter(t=>t.unlocked).map(t=>t.id);
  if(known.current===null){known.current=new Set(unlocked);return;}
  const added=unlocked.filter(id=>!known.current!.has(id));
  for(const id of added)known.current.add(id);
  if(added.length)setQueue(q=>[...q,...added]);
 },[wins,seenCount,badgeCount,onlineTitles]);
 const id=queue[0];
 useEffect(()=>{
  if(!id)return;
  const timer=window.setTimeout(()=>setQueue(q=>q[0]===id?q.slice(1):q),4500);
  return()=>window.clearTimeout(timer);
 },[id]);
 const title=onlineTitles?.find(t=>t.id===id)??LEGACY_TITLES.find(t=>t.id===id);
 return <div className={styles.live} role="status" aria-live="polite" aria-atomic="true">
  {title&&<div key={title.id} className={styles.notice} data-testid="title-unlock-notice">
   <i className={'fa-solid fa-award '+styles.medal} aria-hidden="true"/>
   <div className={styles.copy}><small>NOVO TÍTULO CONQUISTADO</small><strong>{title.name}</strong>
    <span>{STATS.filter(s=>title.stats[s]).map(s=>STAT_LABELS[s]+' +'+title.stats[s]).join(' · ')} · {title&&'directPokemon' in title&&title.directPokemon?'Pokémon da equipe':'Treinador'}</span></div>
   <button type="button" aria-label="Fechar aviso de título" onClick={()=>setQueue(q=>q.slice(1))}>×</button>
  </div>}
 </div>;
}
