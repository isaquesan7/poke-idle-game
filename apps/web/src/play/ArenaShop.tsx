import {ItemArt} from './ItemArt';
import {useRef,useState} from 'react';
import type {ArenaCommand,ArenaOffer,ArenaShopView} from './onlinePlay';
import {GearArt} from './GearArt';
import {RegionDialog} from '../regions/RegionDialog';
import styles from './PlayApp.module.css';
import css from './ArenaShop.module.css';
const stats:Record<string,string>={hp:'HP',attack:'Ataque',defense:'Defesa',specialAttack:'Ataque Especial',specialDefense:'Defesa Especial',speed:'Velocidade'};
const statIcons:Record<string,string>={hp:'fa-heart-pulse',attack:'fa-khanda',defense:'fa-shield-halved',specialAttack:'fa-wand-magic-sparkles',specialDefense:'fa-shield-heart',speed:'fa-bolt'};
const rarities:Record<string,string>={common:'Comum',uncommon:'Incomum',rare:'Raro',epic:'Épico',legendary:'Lendário'};
const slots:Record<string,string>={hat:'Cabeça',jacket:'Torso',gloves:'Mãos',pants:'Pernas',shoes:'Pés',necklace:'Colar',ring1:'Anel I',ring2:'Anel II',earrings:'Brincos'};
const reasons:Record<string,string>={busy:'Encerre a atividade atual',level:'Nível de treinador insuficiente','weekly-limit':'Limite semanal atingido','bag-full':'Mochila cheia','stack-full':'Limite de unidades atingido','insufficient-points':'Pontos insuficientes'};
type Category='legendary'|'gear'|'tm'|'stone'|'fragment';
const categories:{id:Category;name:string}[]=[{id:'legendary',name:'Lendários exclusivos'},{id:'gear',name:'Outros equipamentos'},{id:'tm',name:'TMs'},{id:'stone',name:'Pedras evolutivas'},{id:'fragment',name:'Fragmentos de Reforja'}];
function Art({offer}:{offer:ArenaOffer}){
 return offer.kind==='gear'?<GearArt id={offer.itemId} rarity={offer.rarity} fallback="fa-shield-halved"/>:<ItemArt id={offer.itemId} size={48} fallback={offer.kind==='tm'?'fa-compact-disc':'fa-gem'}/>;
}
export function ArenaShop({view,revision,busy,onAction,onBack,onRefresh}:{view:ArenaShopView;revision:number;busy:boolean;onAction:(c:ArenaCommand,r:number)=>Promise<boolean>;onBack:()=>void;onRefresh:()=>void}){
 const [category,setCategory]=useState<Category>('legendary'),[chosen,setChosen]=useState<string|null>(null),[attributes,setAttributes]=useState<string[]>([]),[notice,setNotice]=useState('');
 const [purchasing,setPurchasing]=useState(false);
 const purchaseLock=useRef(false);
 const offer=view.offers.find(o=>o.id===chosen);
 const selection=offer?.attributeSelection;
 const filtered=view.offers.filter(o=>category==='legendary'?o.kind==='gear'&&o.rarity==='legendary':category==='gear'?o.kind==='gear'&&o.rarity!=='legendary':o.kind===category);
 const blocked=busy||view.busy||purchasing;
 function close(){if(purchaseLock.current)return;setChosen(null);setAttributes([]);}
 async function purchase(){
  if(!offer||blocked||!offer.canBuy||purchaseLock.current||(selection&&attributes.length!==selection.count))return;
  purchaseLock.current=true;setPurchasing(true);
  try{const command:ArenaCommand={type:'purchase',offerId:offer.id,...(selection?{attributes:[...attributes]}:{})};if(await onAction(command,revision)){setNotice(offer.name+' adquirido com sucesso!');setChosen(null);setAttributes([]);}}finally{purchaseLock.current=false;setPurchasing(false);}
 }
 return <div className={css.workspace} data-testid="arena-shop">
  <section className={styles.hero}><div><div className={styles.kicker}>RECOMPENSAS · ARENA SEMANAL</div><h2>Loja da Arena</h2><p>Acumule seus Pontos de Arena ao longo das semanas. Escolha o item que deseja conquistar.</p><strong><ItemArt id="arena-coin"/> Saldo: {view.balance} PA</strong><p>Equipamentos disponíveis nesta semana: {view.gearRemaining}/1</p></div><button type="button" className={styles.secondary} onClick={onBack}>Voltar à Arena</button></section>
  <section className={styles.panel}>
   <div className={css.tabs} aria-label="Categorias da loja">{categories.map(c=><button type="button" key={c.id} aria-pressed={category===c.id} className={category===c.id?styles.primary:styles.secondary} onClick={()=>{setCategory(c.id);setNotice('')}}>{c.name}</button>)}</div>
   {category==='fragment'&&<p><ItemArt id="reforge-fragment"/> Pacote semanal de {view.offers.find(o=>o.kind==='fragment')?.quantity??300} fragmentos por {view.offers.find(o=>o.kind==='fragment')?.cost??25} PA. Até quatro compras por semana, sem ocupar espaço na mochila.</p>}
   {category==='legendary'&&<p>Equipamentos exclusivos de atributos selecionáveis. Escolha quatro atributos distintos, +15 em cada um. Sem sorteio.</p>}
   {view.busy&&<p role="status">Encerre a tentativa ou atividade atual antes de comprar.</p>}
   {notice&&<p role="status">{notice}</p>}
   <button type="button" className={styles.secondary} onClick={onRefresh} disabled={busy}>Atualizar saldo</button>
   <div className={css.grid}>{filtered.map(o=><article key={o.id} className={css.offer} data-legendary={o.kind==='gear'&&o.rarity==='legendary'} data-testid={'arena-offer-'+o.id}>
    <div className={css.art}><Art offer={o}/></div>
    {o.rarity&&<small>{rarities[o.rarity]??o.rarity}</small>}
    <h3>{o.name}</h3>
    {o.gear&&<small>{slots[o.gear.slot]??o.gear.slot} · Nv. {o.gear.requiredLevel}</small>}
    {o.attributeSelection?<strong>4 atributos à sua escolha · +{o.attributeSelection.bonus} cada</strong>:o.gear&&<small>{Object.entries(o.gear.stats).map(([k,v])=>'+'+v+' '+(stats[k]??k)).join(' · ')}</small>}
    <strong>{o.cost} PA</strong><small>Possui: {o.owned} · Restam: <b data-testid={'arena-stock-'+o.id}>{o.remaining}/{o.weeklyLimit}</b></small>
    {!o.canBuy&&<small>{reasons[o.reason??'']??'Indisponível'}</small>}
    <button type="button" className={styles.primary} disabled={busy} onClick={()=>{setChosen(o.id);setAttributes([]);setNotice('')}}>{o.attributeSelection?'Personalizar':'Ver oferta'}</button>
   </article>)}</div>
  </section>
  {offer&&<RegionDialog title={offer.name} size="compact" onClose={close}>
   <div className={css.purchaseModal} data-testid="arena-purchase-modal" data-legendary={offer.kind==='gear'&&offer.rarity==='legendary'}>
    <div className={css.purchaseHero}>
     <div className={css.purchaseArt}><Art offer={offer}/></div>
     <div className={css.purchaseIdentity}>
      <small className={css.purchaseRarity}>{offer.rarity?(rarities[offer.rarity]??offer.rarity)+' · ':''}{offer.kind==='gear'?'Equipamento':offer.kind==='tm'?'Máquina Técnica':offer.kind==='stone'?'Pedra evolutiva':'Reforja'}</small>
      <strong>{offer.name}</strong>
      {offer.gear&&<span>{slots[offer.gear.slot]??offer.gear.slot} · Nível exigido: {offer.gear.requiredLevel}</span>}
      {selection?<span>Personalização exclusiva · +{selection.bonus} por atributo</span>:offer.kind==='tm'?<span>Ensine o golpe a um Pokémon compatível na tela Evolução.</span>:offer.kind==='stone'?<span>Usada na evolução de Pokémon compatíveis.</span>:offer.kind==='fragment'?<span>+{offer.quantity} fragmentos para reforjar equipamentos.</span>:<span>Concede bônus ao treinador quando equipado.</span>}
      <span className={css.purchaseStock}>Possui: {offer.owned} · Restam nesta semana: {offer.remaining}/{offer.weeklyLimit}</span>
     </div>
    </div>
    {selection&&<section className={css.purchaseSection} aria-label="Personalizar atributos">
     <div className={css.purchaseSectionHeading}><strong>Escolha seus atributos</strong><span data-testid="arena-attribute-count">{attributes.length}/{selection.count} selecionados</span></div>
     <p>Escolha {selection.count} atributos distintos. Cada um recebe +{selection.bonus}.</p>
     <div className={css.selectionProgress} aria-hidden="true">{Array.from({length:selection.count},(_,i)=><span key={i} data-filled={i<attributes.length}/>)}</div>
     <div className={css.attributeCards}>{selection.options.map(a=>{
      const selected=attributes.includes(a),disabled=blocked||(!selected&&attributes.length>=selection.count);
      return <label key={a} className={css.attributeCard} data-selected={selected} data-disabled={disabled}>
       <input type="checkbox" aria-label={(stats[a]??a)+' +'+selection.bonus} checked={selected} disabled={disabled} onChange={e=>setAttributes(old=>e.target.checked?[...old,a]:old.filter(x=>x!==a))}/>
       <i className={'fa-solid '+(statIcons[a]??'fa-chart-simple')} aria-hidden="true"/><span>{stats[a]??a}</span><strong>+{selection.bonus}</strong>
      </label>;
     })}</div>
     <div className={css.finalStats} data-testid="arena-attribute-preview"><strong>Atributos finais</strong>{attributes.length===0?<small>Selecione os atributos para visualizar o resultado.</small>:<div className={css.finalStatGrid}>{selection.options.filter(a=>attributes.includes(a)).map(a=><span key={a}>{stats[a]??a} <b>+{selection.bonus}</b></span>)}</div>}</div>
    </section>}
    {!selection&&offer.gear&&<section className={css.purchaseSection} aria-label="Atributos do equipamento"><strong>Atributos concedidos ao treinador</strong><div className={css.finalStatGrid}>{Object.entries(offer.gear.stats).map(([k,v])=><span key={k}><i className={'fa-solid '+(statIcons[k]??'fa-chart-simple')} aria-hidden="true"/> {stats[k]??k} <b>+{v}</b></span>)}</div></section>}
    <section className={css.purchaseSummary} aria-label="Resumo da compra">
     <div className={css.summaryRow}><span>Preço</span><strong><ItemArt id="arena-coin" size={22}/> {offer.cost} PA</strong></div>
     <div className={css.summaryRow}><span>Saldo disponível</span><strong>{view.balance} PA</strong></div>
     <div className={css.summaryTotal} data-testid="arena-purchase-balance"><span>{view.balance>=offer.cost?'Saldo após compra':'Pontos que faltam'}</span><strong data-shortfall={view.balance<offer.cost}>{Math.abs(view.balance-offer.cost)} PA</strong></div>
    </section>
    {(!offer.canBuy||view.busy)&&<div className={css.purchaseWarning} role="status"><i className="fa-solid fa-circle-exclamation" aria-hidden="true"/><span>{view.busy?reasons.busy:reasons[offer.reason??'']??'Indisponível'}</span></div>}
    <div className={css.purchaseActions}><button type="button" className={styles.secondary} disabled={purchasing} onClick={close}>Cancelar</button><button type="button" className={styles.primary} disabled={blocked||!offer.canBuy||!!selection&&attributes.length!==selection.count} onClick={()=>void purchase()}>{purchasing?'Confirmando…':'Confirmar compra'}</button></div>
   </div>
  </RegionDialog>}
 </div>;
}
