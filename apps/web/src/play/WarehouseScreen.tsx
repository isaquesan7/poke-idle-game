import {useRef,useState} from 'react';
import type {DragEvent} from 'react';
import {InventoryGrid} from './InventoryGrid';
import type {InventorySlotItem} from './InventoryGrid';
import type {InventoryView,MachineView} from './onlinePlay';
import styles from './TrainerScreen.module.css';
type Transfer={kind:'warehouse-deposit'|'warehouse-withdraw';itemId:string;quantity?:number};
interface Props{inventory:InventoryView;machines:MachineView|null;busy:boolean;onTransfer:(command:Transfer,revision:number)=>Promise<boolean>}
export function WarehouseScreen({inventory,machines,busy,onTransfer}:Props){
 const [selection,setSelection]=useState<{id:string;side:'bag'|'warehouse'}|null>(null);
 const [quantity,setQuantity]=useState('1');
 const [submitting,setSubmitting]=useState(false);
 const [dragSide,setDragSide]=useState<'bag'|'warehouse'|null>(null);
 const drag=useRef<{id:string;side:'bag'|'warehouse';revision:number}|null>(null);
 const transferLock=useRef(false);
 const [dragMessage,setDragMessage]=useState('');
 const gearTile=(item:InventoryView['warehouse']['gear'][number]):InventorySlotItem=>({id:item.id,name:item.name,quantity:1,description:item.rarity+' · Nv. '+item.requiredLevel,icon:'fa-shield-halved',gearTemplateId:item.templateId,rarity:item.rarity,enhancement:item.enhancement??0,favorite:item.favorite??false});
 const stackTile=(item:{id:string;name:string;quantity:number;kind:string}):InventorySlotItem=>({id:item.id,name:item.name,quantity:item.quantity,description:item.kind==='ball'?'Pokébola':item.kind==='tm'?'TM':'Pedra de evolução',icon:item.kind==='ball'?'fa-circle':item.kind==='tm'?'fa-compact-disc':'fa-gem'});
 const carried=[...inventory.bag.stacks.map(stackTile),...inventory.equipment.filter(i=>!i.equipped).map(gearTile)];
 const stored=[...inventory.warehouse.stacks.map(stackTile),...inventory.warehouse.gear.map(gearTile)];
 const tm=(machines?.machines??[]).filter(i=>i.quantity>0).map(i=>stackTile({id:i.id,name:i.id.toUpperCase()+' — '+i.moveName,quantity:i.quantity,kind:'tm'}));
 const current=selection?(selection.side==='bag'?[...carried,...tm]:stored).find(x=>x.id===selection.id):undefined;
 const count=current?.gearTemplateId?1:Number(quantity);
 const valid=!!current&&Number.isSafeInteger(count)&&count>0&&count<=current.quantity;
 const fromBag=selection?.side==='bag';
 const destination=fromBag?stored:[...carried,...tm];
 const destinationItem=destination.find(i=>i.id===current?.id);
 const destinationHas=!!destinationItem;
 const stackFull=!current?.gearTemplateId&&(destinationItem?.quantity??0)+count>100000;
 const full=fromBag?inventory.warehouse.available===0:inventory.bag.available===0&&current?.description!=='TM';
 const blocked=busy||submitting||!valid||stackFull||(!destinationHas&&full);
 async function transfer(side:'bag'|'warehouse',item:InventorySlotItem,amount:number){
  if(busy||transferLock.current)return;
  transferLock.current=true;setSubmitting(true);
  try{const ok=await onTransfer({kind:side==='bag'?'warehouse-deposit':'warehouse-withdraw',itemId:item.id,...(item.gearTemplateId?{}:{quantity:amount})},inventory.revision);if(ok){setSelection(null);setQuantity('1');setDragMessage('Item transferido.')}}finally{transferLock.current=false;setSubmitting(false)}
 }
 async function move(){if(!current||!selection||blocked)return;await transfer(selection.side,current,count)}
 const endDrag=()=>{drag.current=null;setDragSide(null)};
 const startDrag=(side:'bag'|'warehouse',id:string,event:DragEvent<HTMLButtonElement>)=>{if(busy||submitting){event.preventDefault();return;}drag.current={side,id,revision:inventory.revision};setDragSide(side);setDragMessage('');event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',id)};
 const drop=(side:'bag'|'warehouse',event:DragEvent<HTMLElement>)=>{event.preventDefault();const source=drag.current;endDrag();if(!source||source.side===side||source.revision!==inventory.revision||busy||submitting)return;
  const item=(source.side==='bag'?[...carried,...tm]:stored).find(i=>i.id===source.id);if(!item)return;
  const dest=side==='bag'?[...carried,...tm]:stored,existing=dest.find(i=>i.id===item.id),available=side==='bag'?inventory.bag.available:inventory.warehouse.available;
  if((!existing&&available===0&&!(side==='bag'&&item.description==='TM'))||(!item.gearTemplateId&&(existing?.quantity??0)+item.quantity>100000)){setDragMessage('Destino sem espaço ou capacidade para a pilha. Use a seleção por clique para transferir uma quantidade menor.');return;}
  void transfer(source.side,item,item.quantity);
 };
 const zone=(side:'bag'|'warehouse')=>({className:styles.panel+' '+styles.warehouseDropZone,'data-drop-active':dragSide!==null&&dragSide!==side,onDragOver:(event:DragEvent<HTMLElement>)=>{if(drag.current&&drag.current.side!==side&&!busy&&!submitting){event.preventDefault();event.dataTransfer.dropEffect='move'}},onDrop:(event:DragEvent<HTMLElement>)=>drop(side,event)});
 const select=(side:'bag'|'warehouse',id:string)=>{setSelection({side,id});setQuantity('1')};
 return <section className={styles.screen} aria-label="Armazém" data-testid="warehouse-screen">
 <div className={styles.heading}><div><span className={styles.eyebrow}>CENTRO POKÉMON</span><h2><i className="fa-solid fa-warehouse" aria-hidden="true"/> Armazém de itens</h2><p>Guarde seus itens com segurança e retire quando precisar. Itens guardados não podem ser usados ou reforjados. Arraste um item para o outro painel para transferir a pilha inteira; clique para escolher a quantidade.</p></div></div>
 <div className={styles.forgeLayout}><section {...zone('bag')} data-testid="warehouse-drop-bag"><h3>Mochila</h3><InventoryGrid title="Itens disponíveis para guardar" items={carried} capacity={inventory.bag.capacity} onSelect={id=>select('bag',id)} onDragItem={busy||submitting?undefined:(id,e)=>startDrag('bag',id,e)} onDragEnd={endDrag}/>{tm.length>0&&<><h3>TMs na mochila</h3><InventoryGrid title="TMs disponíveis para guardar" compact items={tm} capacity={tm.length} onSelect={id=>select('bag',id)} onDragItem={busy||submitting?undefined:(id,e)=>startDrag('bag',id,e)} onDragEnd={endDrag}/></>}</section><section {...zone('warehouse')} data-testid="warehouse-drop-storage"><h3>Armazém · {inventory.warehouse.used}/{inventory.warehouse.capacity}</h3><InventoryGrid title="Itens guardados" items={stored} capacity={inventory.warehouse.capacity} onSelect={id=>select('warehouse',id)} onDragItem={busy||submitting?undefined:(id,e)=>startDrag('warehouse',id,e)} onDragEnd={endDrag}/></section></div>{dragMessage&&<p role="status">{dragMessage}</p>}
 <section className={styles.panel} aria-label="Transferência de itens">{current&&selection?<><h3>{current.name}</h3><p>{fromBag?'Guardar no armazém':'Retirar para a mochila'} · Disponível: {current.quantity}</p>{!current.gearTemplateId&&<label className={styles.forgeSearch}>Quantidade<input type="number" min="1" max={current.quantity} step="1" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>}<div className={styles.detailActions}><button type="button" className={styles.cancel} onClick={()=>setSelection(null)}>Cancelar</button><button type="button" className={styles.confirmButton} disabled={blocked} onClick={()=>void move()}>{fromBag?'Guardar':'Retirar'}</button></div>{full&&!destinationHas&&<p role="status">Destino sem espaço disponível.</p>}{stackFull&&<p role="status">A pilha de destino atingiria o limite.</p>}</>:<p>Selecione um item de um dos inventários.</p>}{busy&&<p role="status">Encerre a atividade atual antes de transferir itens.</p>}</section>
 </section>;
}
