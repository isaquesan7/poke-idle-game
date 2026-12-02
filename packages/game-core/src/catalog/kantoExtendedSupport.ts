import type {KantoMove} from '../combat/kantoBattle.js';
import {KANTO_FRLG_MOVE_META} from './kantoFrlgLevelupSnapshot.js';
const names=['soft-boiled','synthesis','moonlight','confuse-ray','supersonic','screech'];
export const KANTO_EXTENDED_SUPPORT:Readonly<Record<string,KantoMove>>=Object.freeze(Object.fromEntries(
 Object.values(KANTO_FRLG_MOVE_META).filter(m=>names.includes(m.name)).map(m=>[m.name,{
  name:m.name,type:m.name==='moonlight'?'normal':m.type,category:'status' as const,power:0,accuracy:m.accuracy??100,priority:m.priority
 }])
));
export function kantoExtendedSupport(name:string):'heal'|'confusion'|'defense-drop'|null{
 return ['soft-boiled','synthesis','moonlight'].includes(name)?'heal':['confuse-ray','supersonic'].includes(name)?'confusion':name==='screech'?'defense-drop':null;
}
export function kantoExtendedHealingFraction(name:string,weather:string|null):number{
 if(name==='soft-boiled')return .5;
 if(name==='synthesis'||name==='moonlight')return weather==='sunny-day'?2/3:weather===null?.5:.25;
 return 0;
}
export function kantoExtendedSupportDescription(name:string):string|null{
 return name==='soft-boiled'?'Recupera até 50% do HP':name==='moonlight'||name==='synthesis'?'Recupera HP conforme o clima (50% normal, 2/3 sol, 25% demais)':name==='confuse-ray'||name==='supersonic'?'Confunde o alvo por 2 a 5 ações':name==='screech'?'Reduz Defesa em 2 estágios':null;
}
