import {ItemArt} from './ItemArt';
import {GearArt,GearStars} from './GearArt';
import {PokeballArt,isBallArtId} from './PokeballArt';
/**
 * D-052 · Cubos reutilizáveis do inventário de interface.
 * Um stack (itemId + quantidade) ocupa UM cubo; não altera o domínio/save.
 * Tooltip é visual; nome, quantidade e descrição ficam acessíveis por teclado.
 */
import {useEffect,useRef,useState} from 'react';
import type {ReactNode,DragEvent} from 'react';
import {createPortal} from 'react-dom';
import styles from './InventoryGrid.module.css';

export interface InventorySlotItem {
  readonly id:string;
  readonly name:string;
  readonly description:string;
  readonly icon:string;
  readonly quantity:number;
  readonly gearTemplateId?:string;
  readonly rarity?:string;
  readonly enhancement?:number;
  readonly favorite?:boolean;
  readonly detail?:string;
  readonly status?:string;
  readonly requiredLevel?:number;
  readonly levelLocked?:boolean;
}
interface Props {
  title:string;
  items:readonly InventorySlotItem[];
  capacity:number;
  onSelect?:(id:string)=>void;
  selectable?:(item:InventorySlotItem)=>boolean;
  actionLabel?:(item:InventorySlotItem)=>string;
  emptyLabel?:string;
  compact?:boolean;
  renderIcon?:(item:InventorySlotItem)=>ReactNode;
  onDragItem?:(id:string,event:DragEvent<HTMLButtonElement>)=>void;
  onDragEnd?:()=>void;
}
export function InventoryGrid({title,items,capacity,onSelect,selectable,actionLabel,emptyLabel='Espaço vazio',compact=false,renderIcon,onDragItem,onDragEnd}:Props){
  // Nunca ocultar itens caso um save legado já exceda o limite de exibição.
  const [selected,setSelected]=useState<string|null>(null);
  const total=compact?items.length:Math.max(capacity,items.length);
  const slots=Array.from({length:total},(_,i)=>items[i]??null);
  return <section className={styles.inventory} aria-label={title}>
    {!compact&&<div className={styles.summary}>
      <span className={styles.counter}><i className="fa-solid fa-border-all" aria-hidden="true"/>
        <strong>{items.length} / {capacity}</strong><span>espaços ocupados</span>
      </span>
      <div className={styles.capacityTrack} role="progressbar"
        aria-label={'Ocupação da '+title} aria-valuemin={0}
        aria-valuemax={capacity} aria-valuenow={Math.min(capacity,items.length)}>
        <span style={{width:Math.min(100,items.length/capacity*100)+'%'}}/>
      </div>
    </div>}
    {!compact&&items.length>capacity&&<p className={styles.overCapacity} role="status">
      Há itens acima da capacidade visual padrão. Nenhum item foi ocultado ou descartado.
    </p>}
    <div className={styles.grid}>
      {slots.map((item,index)=>item
        ? <button key={item.id} type="button" data-testid={'inventory-item-'+item.id}
          draggable={!!onDragItem} onDragStart={onDragItem?event=>onDragItem(item.id,event):undefined} onDragEnd={onDragEnd}
          onClick={()=>{if(onSelect&&(!selectable||selectable(item))){setSelected(null);onSelect(item.id);}else setSelected(current=>current===item.id?null:item.id);}}
          className={selected===item.id?styles.slotSelected:styles.slotFilled}
          aria-label={actionLabel? actionLabel(item):item.name+', quantidade '+item.quantity+', '+item.description+(item.levelLocked?', bloqueado por nível':'')}
          title={item.name}>
            <span className={styles.itemIcon}>{renderIcon?renderIcon(item):item.gearTemplateId?<GearArt id={item.gearTemplateId} rarity={item.rarity} fallback={item.icon}/>:isBallArtId(item.id)?<PokeballArt id={item.id}/>:<ItemArt id={item.id} fallback={item.icon} size={44}/>}</span>
            {!item.gearTemplateId&&<span className={styles.quantity}>{item.quantity}</span>}
            {!!item.enhancement&&<span className={styles.reforgeStars}><GearStars rank={item.enhancement}/></span>}
            {item.favorite&&<span className={styles.favoriteMark} aria-label="Favorito" title="Protegido"><i className="fa-solid fa-heart"/></span>}
            {item.requiredLevel!==undefined&&<span className={styles.levelTag} data-locked={!!item.levelLocked} data-testid={'gear-level-'+item.id}>{item.levelLocked&&<i className="fa-solid fa-lock" aria-hidden="true"/>} Nv. {item.requiredLevel}</span>}
            {item.status==='Equipado'&&<span className={styles.equippedMarker} aria-hidden="true"><i className="fa-solid fa-circle-check"/></span>}
            <span className={styles.tooltip} aria-hidden="true">
              <strong>{item.name}</strong><small>Quantidade: {item.quantity}</small>
              <small>{item.description}</small>
              {item.detail&&<em>{item.detail}</em>}
              {item.status&&<small>{item.status}</small>}
            </span>
          </button>
        : <div key={'empty-'+index} className={styles.slotEmpty}
          role="img" aria-label={emptyLabel+' '+(index+1)}>
          <i className="fa-solid fa-plus" aria-hidden="true"/>
        </div>)}
    </div>
  </section>;
}
export function InventoryDialog({title,children,onClose}:{
  title:string;children:ReactNode;onClose:()=>void;
}){
  const closeRef=useRef<HTMLButtonElement>(null);
  const modalRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const previous=document.activeElement;
    closeRef.current?.focus();
    return ()=>{if(previous instanceof HTMLElement)previous.focus();};
  },[]);
  return createPortal(<div className={styles.backdrop} onMouseDown={event=>{
    if(event.target===event.currentTarget)onClose();
  }}>
    <div role="dialog" aria-modal="true" aria-label={title}
      className={styles.modal} ref={modalRef} onKeyDown={event=>{
        if(event.key==='Tab'){
          const nodes=Array.from(modalRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')??[]);
          const first=nodes[0],last=nodes[nodes.length-1];
          if(first&&last){
            if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
            else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
          }
        }
        if(event.key==='Escape'){event.preventDefault();onClose();}
      }}>
      <div className={styles.modalHead}><h3>{title}</h3>
        <button ref={closeRef} type="button" className={styles.close} onClick={onClose}
          aria-label="Fechar detalhes do equipamento"><i className="fa-solid fa-xmark" aria-hidden="true"/></button>
      </div>
      {children}
    </div>
  </div>,document.body);
}
