import {ItemArt} from './ItemArt';
import {GearArt} from './GearArt';
import {PokeballArt,PokeballSymbol} from './PokeballArt';
import {useRef,useState} from 'react';
import {KANTO_BALL_SHOP_CATALOG,KANTO_BALL_SHOP_PRICE_POLICY,KANTO_SHOP_BALL_POCKET_CAP,KANTO_BALLS,STATS} from '@kanto/game-core';
import type {KantoBallId,KantoShopBallId} from '@kanto/game-core';
import {STAT_LABELS} from '../features/trainer/legacyProjection';
import styles from './PlayApp.module.css';
import type {ShopView} from './onlinePlay';
import {RegionDialog} from '../regions/RegionDialog';

interface BallShopPreviewProps {
 readonly coins:number;readonly trainerLevel:number;
 readonly quantities:Readonly<Partial<Record<KantoBallId,number>>>;
 readonly busy:boolean;readonly onBuy:(ballId:KantoShopBallId,quantity:number)=>void;
 readonly onlineShop?:ShopView;
 readonly onCheckout?:(items:readonly {itemId:string;quantity:number}[])=>Promise<boolean>;
}
const BATCHES=[1,5,10,25,50] as const;
const categories=[{id:'balls',name:'Pokébolas',icon:'fa-circle-dot'},{id:'gear',name:'Equipamentos',icon:'fa-shield-halved'},{id:'expanders',name:'Expansores',icon:'fa-bag-shopping'}] as const;
const slotIcons:Record<string,string>={hat:'fa-hat-cowboy',jacket:'fa-shirt',gloves:'fa-hand',pants:'fa-shirt',shoes:'fa-shoe-prints',necklace:'fa-gem',ring1:'fa-ring',ring2:'fa-ring',earrings:'fa-gem'};
type Offer={id:string;name:string;price:number;icon:string;description:string;max:number;category:typeof categories[number]['id']};
export function BallShopPreview({coins,trainerLevel,quantities,busy,onBuy,onlineShop,onCheckout}:BallShopPreviewProps){
 const [category,setCategory]=useState<Offer['category']>('balls');
 const [batches,setBatches]=useState<Record<KantoShopBallId,number>>({'poke-ball':1,'great-ball':1,'ultra-ball':1});
 const [cart,setCart]=useState<Record<string,number>>({});
 const [checking,setChecking]=useState(false);
 const [cartOpen,setCartOpen]=useState(false);
 const [detailId,setDetailId]=useState<string|null>(null);
 const purchaseLock=useRef(false);
 const expander=onlineShop?.bagExpander;
 const offers:Offer[]=[...Object.values(KANTO_BALL_SHOP_CATALOG).map(item=>{
   const remote=onlineShop?.items.find(x=>x.id===item.id);
   const price=remote?.unitPrice??KANTO_BALL_SHOP_PRICE_POLICY.unitPrices[item.id];
   const owned=remote?.owned??quantities[item.id]??0;
   const unlocked=remote?.unlocked??trainerLevel>=item.trainerUnlockLevel;
   return {id:item.id,name:item.name,price,icon:'fa-circle-dot',description:unlocked?'Na mochila: '+owned:'Desbloqueia no nível '+item.trainerUnlockLevel,
    max:remote?.maxAffordable??(unlocked?Math.min(item.maxPerPurchase,KANTO_SHOP_BALL_POCKET_CAP-owned,Math.floor(coins/price)):0),category:'balls' as const};
 }),...(onlineShop?.gearItems??[]).map(item=>({id:item.id,name:item.name,price:item.unitPrice,icon:slotIcons[item.slot]??'fa-shield-halved',description:'Comum · Nv. '+item.requiredLevel+' · Possui '+item.owned,max:item.canBuy?Math.min(10,Math.floor(coins/item.unitPrice)):0,category:'gear' as const})),...(expander?[{id:expander.id,name:expander.name,price:expander.price,icon:'fa-bag-shopping',description:'+'+expander.slots+' espaços permanentes · '+expander.capacity+' → '+(expander.withinLimit?expander.capacity+expander.slots:expander.capacity)+(expander.withinLimit?' espaços':' · limite atingido'),max:expander.available?1:0,category:'expanders' as const}]:[])];
 const lines=Object.entries(cart).flatMap(([id,quantity])=>{const offer=offers.find(o=>o.id===id);return offer?[{offer,quantity}]:[]});
 const total=lines.reduce((sum,{offer,quantity})=>sum+offer.price*quantity,0);
 const locked=busy||checking;
 const valid=lines.length>0&&total<=coins&&lines.every(({offer,quantity})=>quantity<=offer.max);
 const add=(offer:Offer,quantity:number)=>setCart(old=>({...old,[offer.id]:Math.min(offer.max,(old[offer.id]??0)+quantity)}));
 async function purchase(items:readonly {itemId:string;quantity:number}[],clearCart:boolean){
  if(!onCheckout||locked||purchaseLock.current)return;
  purchaseLock.current=true;setChecking(true);
  try{if(await onCheckout(items)){
   if(clearCart)setCart({});
   else if(items.some(i=>i.itemId==='bag-expander'))setCart(old=>{const next={...old};delete next['bag-expander'];return next;});
  }}finally{purchaseLock.current=false;setChecking(false);}
 }
 async function checkout(){if(valid)await purchase(lines.map(({offer,quantity})=>({itemId:offer.id,quantity})),true)}
 const art=(item:Offer)=>item.category==='balls'?<PokeballArt id={item.id}/>:item.category==='gear'?<GearArt id={item.id} rarity="common" fallback={item.icon}/>:<ItemArt id="bag-expander" size={60}/>;
 const detail=offers.find(item=>item.id===detailId);
 const detailGear=onlineShop?.gearItems.find(item=>item.id===detailId);
 const detailBall=detail?.category==='balls'?KANTO_BALLS[detail.id as KantoShopBallId]:null;
 const detailQuantity=detail?(cartOpen?(cart[detail.id]??1):detail.category==='balls'?batches[detail.id as KantoShopBallId]:1):1;
 return <section className={styles.panel+' '+styles.shopPreview} aria-label="Loja Pokémon" data-testid="shop-preview">
  <div className={styles.kicker}>LOJA POKÉMON · PREÇOS BETA</div><h2>Pokébolas e suprimentos</h2>
  <div className={styles.shopSummary}><div><small>Saldo disponível</small><strong data-testid="shop-coins"><ItemArt id="gold-coin"/> {coins.toLocaleString('pt-BR')} moedas</strong></div>{onCheckout&&<div className={styles.shopCartSummary}><small>Carrinho de compras</small><button type="button" className={styles.primary} aria-haspopup="dialog" onClick={()=>setCartOpen(true)}><i className="fa-solid fa-cart-shopping" aria-hidden="true"/> Abrir carrinho <span className={styles.cartCount}>{lines.reduce((n,x)=>n+x.quantity,0)}</span></button><strong>{total.toLocaleString('pt-BR')} moedas</strong></div>}</div>
  <div className={styles.shopCategories} role="group" aria-label="Categorias da loja">{categories.map(c=><button type="button" key={c.id} className={category===c.id?styles.primary:styles.secondary} aria-pressed={category===c.id} onClick={()=>setCategory(c.id)}>{c.id==='balls'?<PokeballSymbol/>:<i className={'fa-solid '+c.icon} aria-hidden="true"/>} {c.name}</button>)}</div>
  <div className={styles.shopItems}>{offers.filter(o=>o.category===category).map(item=>{
   const ball=item.category==='balls'?item.id as KantoShopBallId:null;
   const quantity=ball?batches[ball]:1;
   const canBuy=!locked&&item.max>=quantity&&item.price*quantity<=coins;
   const canAdd=canBuy&&item.max>=(cart[item.id]??0)+quantity&&total+item.price*quantity<=coins;
   return <article key={item.id} className={styles.shopItem} data-testid={'shop-item-'+item.id}><button type="button" className={styles.shopInspect} aria-label={'Detalhes de '+item.name} onClick={()=>setDetailId(item.id)}><span className={styles.shopIcon}>{art(item)}</span><span className={styles.shopInspectHint}><i className="fa-solid fa-circle-info" aria-hidden="true"/> Detalhes</span></button><div><h3>{item.name}</h3><small>{item.description}</small></div><div className={styles.shopPriceGroup}><strong><ItemArt id="gold-coin"/> {item.price.toLocaleString('pt-BR')} moedas</strong><small>cada · Total: {(item.price*quantity).toLocaleString('pt-BR')}</small></div>
   <div className={styles.shopPurchaseControls}>{ball&&<><label htmlFor={'shop-batch-'+ball}>Quantidade</label><select id={'shop-batch-'+ball} aria-label={'Quantidade de '+item.name} value={quantity} disabled={locked||item.max===0} onChange={event=>setBatches(old=>({...old,[ball]:Number(event.target.value)}))}>{BATCHES.filter(n=>n<=KANTO_BALL_SHOP_CATALOG[ball].maxPerPurchase).map(n=><option key={n} value={n}>{n}</option>)}</select></>}
   <div className={styles.shopButtons}>{onCheckout?<><button type="button" className={styles.primary} data-testid={'shop-direct-'+item.id} disabled={!canBuy} onClick={()=>void purchase([{itemId:item.id,quantity}],false)}>Comprar agora</button><button type="button" className={styles.secondary} data-testid={'shop-buy-'+item.id} disabled={!canAdd} onClick={()=>add(item,quantity)}><i className="fa-solid fa-cart-plus" aria-hidden="true"/> Adicionar ao carrinho</button></>:<button type="button" className={styles.primary} data-testid={'shop-buy-'+item.id} disabled={!canBuy} onClick={()=>ball&&onBuy(ball,quantity)}>Comprar {item.name}</button>}</div></div></article>;
  })}{category==='expanders'&&!expander&&<article className={styles.shopItem}><div className={styles.shopIcon}><ItemArt id="bag-expander" size={48}/></div><h3>Expansor de mochila</h3><p>+{onlineShop?.bagExpander.slots??5} espaços</p><button type="button" className={styles.secondary} disabled>Em preparação</button></article>}</div>
  {onCheckout&&cartOpen&&<RegionDialog title="Carrinho de compras" onClose={()=>{if(!checking)setCartOpen(false);}}><section className={styles.shopCart} aria-label="Itens do carrinho">
   {!lines.length?<p>Adicione itens para comprar de uma vez.</p>:<div className={styles.shopCartGrid}>{lines.map(({offer,quantity})=><article key={offer.id} className={styles.shopCartTile}>
    <button type="button" className={styles.shopCartRemove} disabled={locked} aria-label={'Remover '+offer.name+' do carrinho'} onClick={()=>setCart(old=>{const next={...old};delete next[offer.id];return next;})}><i className="fa-solid fa-xmark" aria-hidden="true"/></button>
    <button type="button" className={styles.shopCartInspect} aria-label={'Detalhes de '+offer.name} onClick={()=>setDetailId(offer.id)}><span className={styles.shopCartArt}>{art(offer)}</span><strong>{offer.name} × {quantity}</strong><small>Ver detalhes</small></button>
    <strong className={styles.shopCartPrice}><ItemArt id="gold-coin" size={17}/> {(offer.price*quantity).toLocaleString('pt-BR')} moedas</strong>
   </article>)}</div>}
   <div className={styles.shopCartTotals}><span>{lines.reduce((n,x)=>n+x.quantity,0)} item(ns)</span><strong>Total: {total.toLocaleString('pt-BR')} moedas</strong><small>Saldo após a compra: {Math.max(0,coins-total).toLocaleString('pt-BR')} moedas</small></div>
   {!valid&&lines.length>0&&<p role="status">Confira o saldo e a disponibilidade dos itens antes de finalizar.</p>}
   <div className={styles.shopCartActions}><button type="button" className={styles.secondary} disabled={checking} onClick={()=>setCartOpen(false)}>Continuar comprando</button><button type="button" className={styles.primary} disabled={locked||!valid} onClick={()=>void checkout()}>{checking?'Confirmando…':'Finalizar compra'}</button></div>
   <small>Compra única: se faltar saldo, espaço ou nível, nenhum item será comprado. O expansor é aplicado imediatamente à mochila, sem ocupar um espaço.</small>
  </section></RegionDialog>}
  {detail&&<RegionDialog title={detail.name} size="compact" onClose={()=>setDetailId(null)}><div className={styles.shopDetail}>
   <div className={styles.shopDetailHero}><span className={styles.shopCartArt}>{art(detail)}</span><div><small>{detail.category==='balls'?'Captura':detail.category==='gear'?'Equipamento comum':'Melhoria permanente'}</small><strong>{detail.description}</strong></div></div>
   {detailBall&&<><p>Utilizada em tentativas de captura de Pokémon selvagens. Uma unidade é consumida por tentativa.</p><div className={styles.shopDetailFact}><span>Multiplicador de captura</span><strong>{detailBall.catchModifier?.toLocaleString('pt-BR')}×</strong></div><div className={styles.shopDetailFact}><span>Lendários e míticos</span><strong>{detailBall.legendaryCapture?'Compatível':'Não compatível'}</strong></div><div className={styles.shopDetailFact}><span>Nível de desbloqueio</span><strong>{KANTO_BALL_SHOP_CATALOG[detail.id as KantoShopBallId].trainerUnlockLevel}</strong></div></>}
   {detailGear&&<><p>Equipe no treinador para receber bônus de atributos. Equipamentos comprados são comuns, sem aprimoramento.</p><div className={styles.shopDetailFact}><span>Nível exigido</span><strong>{detailGear.requiredLevel}</strong></div>{STATS.filter(stat=>detailGear.stats[stat]).map(stat=><div key={stat} className={styles.shopDetailFact}><span>{STAT_LABELS[stat]}</span><strong>+{detailGear.stats[stat]}</strong></div>)}</>}
   {detail.category==='expanders'&&expander&&<><p>Aumenta permanentemente a capacidade da mochila. Aplicação imediata, sem ocupar cubo. O preço sobe a cada expansão.</p><div className={styles.shopDetailFact}><span>Espaços adicionais</span><strong>+{expander.slots}</strong></div><div className={styles.shopDetailFact}><span>Capacidade atual</span><strong>{expander.capacity}</strong></div><div className={styles.shopDetailFact}><span>Capacidade máxima</span><strong>{expander.capacity+expander.maxExtra-(expander.capacity-15)}</strong></div></>}
   <div className={styles.shopDetailFact}><span>Preço unitário</span><strong><ItemArt id="gold-coin" size={18}/> {detail.price.toLocaleString('pt-BR')}</strong></div><div className={styles.shopDetailFact}><span>Quantidade: {detailQuantity}</span><strong>{(detail.price*detailQuantity).toLocaleString('pt-BR')} moedas</strong></div>
  </div></RegionDialog>}
 </section>;
}
