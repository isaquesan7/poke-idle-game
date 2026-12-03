/** PokéAPI pokemon.csv, commit ac2f1acb055026e3dff1e0aca743bb46256a810a, blob a425fe0fda9d4682cc016225a642518d789d1ab3. Weights in hectograms. */
import {kantoMegaForm} from './kantoMegaForms.js';
const weights=Object.freeze([69,130,1000,85,190,905,90,225,855,29,99,320,32,100,295,18,300,395,35,185,20,380,69,650,60,300,120,295,70,200,600,90,195,620,75,400,99,199,55,120,75,550,54,86,186,54,295,300,125,8,333,42,320,196,766,280,320,190,1550,124,200,540,195,565,480,195,705,1300,40,64,155,455,550,200,1050,3000,300,950,360,785,60,600,150,392,852,900,1200,300,300,40,1325,1,1,405,2100,324,756,65,600,104,666,25,1200,65,450,498,502,655,10,95,1150,1200,346,350,800,80,250,150,390,345,800,545,560,406,300,445,550,884,100,2350,2200,40,65,290,245,250,365,75,350,115,405,590,4600,554,526,600,33,165,2100,1220,40]);
const megaWeights:Readonly<Record<number,number>>=Object.freeze({10033:1555,10034:1105,10035:1005,10036:1011});
export function kantoWeightHg(speciesId:number,form?:unknown):number{
 if(!Number.isSafeInteger(speciesId)||speciesId<1||speciesId>151)throw new RangeError('Espécie inválida para peso.');
 if(form===undefined)return weights[speciesId-1]!;
 const mega=kantoMegaForm(form);if(!mega||mega.speciesId!==speciesId)throw new RangeError('Forma inválida para peso.');
 return megaWeights[mega.pokemonApiId]!;
}
export function lowKickPower(weightHg:number):number{
 if(!Number.isSafeInteger(weightHg)||weightHg<1)throw new RangeError('Peso inválido.');
 return weightHg<100?20:weightHg<250?40:weightHg<500?60:weightHg<1000?80:weightHg<2000?100:120;
}
