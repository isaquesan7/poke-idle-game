import type {KantoMove} from '../combat/kantoBattle.js';
export const KANTO_SPECIAL_DAMAGE_MOVES:Readonly<Record<string,KantoMove>>=Object.freeze({
 'self-destruct':{name:'self-destruct',type:'normal',category:'physical',power:200,accuracy:100,priority:0},
 explosion:{name:'explosion',type:'normal',category:'physical',power:250,accuracy:100,priority:0},
 counter:{name:'counter',type:'fighting',category:'physical',power:0,accuracy:100,priority:-5},
 'mirror-coat':{name:'mirror-coat',type:'psychic',category:'special',power:0,accuracy:100,priority:-5}
});
export function kantoSacrificeMove(name:string):boolean{return name==='self-destruct'||name==='explosion';}
export function kantoReactiveDamageCategory(name:string):'physical'|'special'|null{return name==='counter'?'physical':name==='mirror-coat'?'special':null;}
export function kantoSpecialDamageDescription(name:string):string|null{
 return kantoSacrificeMove(name)?'Dano elevado; o usuário desmaia mesmo se errar ou o alvo se proteger.':kantoReactiveDamageCategory(name)?'Devolve o dobro do dano direto '+(name==='counter'?'físico':'especial')+' recebido nesta rodada.':null;
}
