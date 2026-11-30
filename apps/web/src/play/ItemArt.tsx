import {useState} from 'react';
const IDS=new Set(['fire-stone','water-stone','thunder-stone','leaf-stone','moon-stone','venusaurite','charizardite-x','charizardite-y','blastoisinite','reforge-fragment','gold-coin','arena-coin','tm-disc','mega-pass','bag-expander']);
export function itemArtId(id:string):string|null{
 if(/^tm(?:0[1-9]|[1-4][0-9]|50)$/.test(id))return 'tm-disc';
 return IDS.has(id)?id:null;
}
/** Decorative, server-independent art. The adjacent label identifies the item. */
export function ItemArt({id,size=22,fallback='fa-gem'}:{id:string;size?:number;fallback?:string}){
 const asset=itemArtId(id);
 const [failed,setFailed]=useState<string|null>(null);
 if(!asset||failed===asset)return <i className={'fa-solid '+fallback} aria-hidden="true"/>;
 return <span aria-hidden="true" data-item-art={asset} style={{display:'inline-flex',width:size,height:size,maxWidth:'100%',flexShrink:0,verticalAlign:'middle',alignItems:'center',justifyContent:'center'}}>
  <img src={'/assets/'+asset+'.webp'} alt="" decoding="async" onError={()=>setFailed(asset)} style={{width:'100%',height:'100%',maxWidth:'100%',objectFit:'contain',display:'block'}}/>
 </span>;
}
