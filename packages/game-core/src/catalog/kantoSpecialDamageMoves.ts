import type {StageBoost} from './kantoStageBoostMoves.js';
import type {KantoMove} from '../combat/kantoBattle.js';
export const KANTO_SPECIAL_DAMAGE_MOVES:Readonly<Record<string,KantoMove>>=Object.freeze({
 'ice-punch':{name:'ice-punch',type:'ice',category:'physical',power:75,accuracy:100,priority:0},
 'rolling-kick':{name:'rolling-kick',type:'fighting',category:'physical',power:60,accuracy:85,priority:0},
 'headbutt':{name:'headbutt',type:'normal',category:'physical',power:70,accuracy:100,priority:0},
 'bite':{name:'bite',type:'dark',category:'physical',power:60,accuracy:100,priority:0},
 'bone-club':{name:'bone-club',type:'ground',category:'physical',power:65,accuracy:85,priority:0},
 'waterfall':{name:'waterfall',type:'water',category:'physical',power:80,accuracy:100,priority:0},
 'hyper-fang':{name:'hyper-fang',type:'normal',category:'physical',power:80,accuracy:90,priority:0},
 'powder-snow':{name:'powder-snow',type:'ice',category:'special',power:40,accuracy:100,priority:0},
 'astonish':{name:'astonish',type:'ghost',category:'physical',power:30,accuracy:100,priority:0},
 'acid':{name:'acid',type:'poison',category:'special',power:40,accuracy:100,priority:0},
 'aurora-beam':{name:'aurora-beam',type:'ice',category:'special',power:65,accuracy:100,priority:0},
 'dizzy-punch':{name:'dizzy-punch',type:'normal',category:'physical',power:70,accuracy:100,priority:0},
 'mud-slap':{name:'mud-slap',type:'ground',category:'special',power:20,accuracy:100,priority:0},
 'dynamic-punch':{name:'dynamic-punch',type:'fighting',category:'physical',power:100,accuracy:50,priority:0},
 'crunch':{name:'crunch',type:'dark',category:'physical',power:80,accuracy:100,priority:0},
 'signal-beam':{name:'signal-beam',type:'bug',category:'special',power:75,accuracy:100,priority:0},
 'metal-claw':{name:'metal-claw',type:'steel',category:'physical',power:50,accuracy:95,priority:0},
 'ancient-power':{name:'ancient-power',type:'rock',category:'special',power:60,accuracy:100,priority:0},
 'superpower':{name:'superpower',type:'fighting',category:'physical',power:120,accuracy:100,priority:0},
 'meteor-mash':{name:'meteor-mash',type:'steel',category:'physical',power:90,accuracy:90,priority:0},
 'silver-wind':{name:'silver-wind',type:'bug',category:'special',power:60,accuracy:100,priority:0},
 'take-down':{name:'take-down',type:'normal',category:'physical',power:90,accuracy:85,priority:0},
 'double-edge':{name:'double-edge',type:'normal',category:'physical',power:120,accuracy:100,priority:0},
 submission:{name:'submission',type:'fighting',category:'physical',power:80,accuracy:80,priority:0},
 'jump-kick':{name:'jump-kick',type:'fighting',category:'physical',power:100,accuracy:95,priority:0},
 'high-jump-kick':{name:'high-jump-kick',type:'fighting',category:'physical',power:130,accuracy:90,priority:0},
 bind:{name:'bind',type:'normal',category:'physical',power:15,accuracy:85,priority:0},
 wrap:{name:'wrap',type:'normal',category:'physical',power:15,accuracy:90,priority:0},
 'fire-spin':{name:'fire-spin',type:'fire',category:'special',power:35,accuracy:85,priority:0},
 clamp:{name:'clamp',type:'water',category:'physical',power:35,accuracy:85,priority:0},
 'sand-tomb':{name:'sand-tomb',type:'ground',category:'physical',power:35,accuracy:85,priority:0},
 'false-swipe':{name:'false-swipe',type:'normal',category:'physical',power:40,accuracy:100,priority:0},
 endeavor:{name:'endeavor',type:'normal',category:'physical',power:0,accuracy:100,priority:0},
 flail:{name:'flail',type:'normal',category:'physical',power:80,accuracy:100,priority:0},
 reversal:{name:'reversal',type:'fighting',category:'physical',power:80,accuracy:100,priority:0},
 revenge:{name:'revenge',type:'fighting',category:'physical',power:60,accuracy:100,priority:-4},
 'vital-throw':{name:'vital-throw',type:'fighting',category:'physical',power:70,accuracy:100,priority:-1},
 'tri-attack':{name:'tri-attack',type:'normal',category:'special',power:80,accuracy:100,priority:0},
 'poison-fang':{name:'poison-fang',type:'poison',category:'physical',power:50,accuracy:100,priority:0},
 'flame-wheel':{name:'flame-wheel',type:'fire',category:'physical',power:60,accuracy:100,priority:0},
 twister:{name:'twister',type:'dragon',category:'special',power:40,accuracy:100,priority:0},
 'skull-bash':{name:'skull-bash',type:'normal',category:'physical',power:130,accuracy:100,priority:0},
 'sky-attack':{name:'sky-attack',type:'flying',category:'physical',power:140,accuracy:90,priority:0},
 bounce:{name:'bounce',type:'flying',category:'physical',power:85,accuracy:85,priority:0},
 gust:{name:'gust',type:'flying',category:'special',power:40,accuracy:100,priority:0},
 'sky-uppercut':{name:'sky-uppercut',type:'fighting',category:'physical',power:85,accuracy:90,priority:0},
 'pay-day':{name:'pay-day',type:'normal',category:'physical',power:40,accuracy:100,priority:0},
 'knock-off':{name:'knock-off',type:'dark',category:'physical',power:65,accuracy:100,priority:0},
 covet:{name:'covet',type:'normal',category:'physical',power:60,accuracy:100,priority:0},
 pursuit:{name:'pursuit',type:'dark',category:'physical',power:40,accuracy:100,priority:0},
 'future-sight':{name:'future-sight',type:'psychic',category:'special',power:120,accuracy:100,priority:0},
 uproar:{name:'uproar',type:'normal',category:'special',power:90,accuracy:100,priority:0},
 'rapid-spin':{name:'rapid-spin',type:'normal',category:'physical',power:50,accuracy:100,priority:0},
 magnitude:{name:'magnitude',type:'ground',category:'physical',power:70,accuracy:100,priority:0},
 rollout:{name:'rollout',type:'rock',category:'physical',power:30,accuracy:90,priority:0},
 'fury-cutter':{name:'fury-cutter',type:'bug',category:'physical',power:40,accuracy:95,priority:0},
 thrash:{name:'thrash',type:'normal',category:'physical',power:120,accuracy:100,priority:0},
 'petal-dance':{name:'petal-dance',type:'grass',category:'special',power:120,accuracy:100,priority:0},
 outrage:{name:'outrage',type:'dragon',category:'physical',power:120,accuracy:100,priority:0},
 'spit-up':{name:'spit-up',type:'normal',category:'special',power:100,accuracy:100,priority:0},
 rage:{name:'rage',type:'normal',category:'physical',power:20,accuracy:100,priority:0},
 'horn-drill':{name:'horn-drill',type:'normal',category:'physical',power:0,accuracy:30,priority:0},
 guillotine:{name:'guillotine',type:'normal',category:'physical',power:0,accuracy:30,priority:0},
 fissure:{name:'fissure',type:'ground',category:'physical',power:0,accuracy:30,priority:0},
 'sheer-cold':{name:'sheer-cold',type:'ice',category:'special',power:0,accuracy:30,priority:0},
 'fake-out':{name:'fake-out',type:'normal',category:'physical',power:40,accuracy:100,priority:3},
 stomp:{name:'stomp',type:'normal',category:'physical',power:65,accuracy:100,priority:0},
 snore:{name:'snore',type:'normal',category:'special',power:50,accuracy:100,priority:0},
 'dream-eater':{name:'dream-eater',type:'psychic',category:'special',power:100,accuracy:100,priority:0},
 'low-kick':{name:'low-kick',type:'fighting',category:'physical',power:60,accuracy:100,priority:0},
 'super-fang':{name:'super-fang',type:'normal',category:'physical',power:0,accuracy:90,priority:0},
 'seismic-toss':{name:'seismic-toss',type:'fighting',category:'physical',power:0,accuracy:100,priority:0},
 'sonic-boom':{name:'sonic-boom',type:'normal',category:'special',power:0,accuracy:90,priority:0},
 'dragon-rage':{name:'dragon-rage',type:'dragon',category:'special',power:0,accuracy:100,priority:0},
 'self-destruct':{name:'self-destruct',type:'normal',category:'physical',power:200,accuracy:100,priority:0},
 explosion:{name:'explosion',type:'normal',category:'physical',power:250,accuracy:100,priority:0},
 counter:{name:'counter',type:'fighting',category:'physical',power:0,accuracy:100,priority:-5},
 'mirror-coat':{name:'mirror-coat',type:'psychic',category:'special',power:0,accuracy:100,priority:-5}
});
export function kantoSacrificeMove(name:string):boolean{return name==='self-destruct'||name==='explosion';}
export function kantoReactiveDamageCategory(name:string):'physical'|'special'|null{return name==='counter'?'physical':name==='mirror-coat'?'special':null;}
export function kantoFixedDamage(name:string,level:number,targetHp?:number):number|null{
 if(name==='super-fang')return targetHp===undefined?null:Math.max(1,Math.floor(targetHp/2));
 return name==='night-shade'||name==='seismic-toss'?level:name==='sonic-boom'?20:name==='dragon-rage'?40:null;
}
export function kantoRampageMove(name:string):name is 'thrash'|'petal-dance'|'outrage'{return ['thrash','petal-dance','outrage'].includes(name);}
export function kantoMagnitudePower(roll:number):number{
 if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Roll de magnitude inválido.');
 return roll<.05?10:roll<.15?30:roll<.35?50:roll<.65?70:roll<.85?90:roll<.95?110:150;
}
export function kantoSequencePower(name:string,base:number,chain=0,stock=0,curled=false):number{
 if(name==='rollout')return base*2**Math.max(0,Math.min(4,chain))*(curled?2:1);
 if(name==='fury-cutter')return base*2**Math.max(0,Math.min(2,chain));
 if(name==='spit-up')return 100*Math.max(0,Math.min(3,stock));
 return base;
}
export function kantoOhkoMove(name:string):boolean{return ['horn-drill','guillotine','fissure','sheer-cold'].includes(name);}
export function kantoOhkoAccuracy(actorLevel:number,targetLevel:number):number{return actorLevel<targetLevel?0:Math.min(100,30+actorLevel-targetLevel);}
export function kantoNonScalingDamage(name:string):boolean{return kantoOhkoMove(name)||name==='endeavor'||name==='super-fang'||kantoFixedDamage(name,1)!==null;}
/** Exact FRLG level-up snapshot effect 44 (high critical rate). */
export function kantoHighCriticalMove(name:string):boolean{
 return ['karate-chop','razor-leaf','crabhammer','slash','cross-chop','air-cutter','sky-attack'].includes(name);
}
export function kantoSpecialDamageDescription(name:string):string|null{
 if(name==='thief')return 'Ataque especial Sombrio de poder 40 (ficha Gen III). Não rouba itens, pois itens segurados pelos Pokémon estão arquivados nesta fase.';
 if(name==='pay-day')return 'Ataque físico de poder 40. Não gera moedas extras nesta versão; economia permanece inalterada.';
 if(name==='knock-off')return 'Ataque físico de poder 65. Sem remoção ou bônus de item, pois não há itens segurados por Pokémon no combate atual.';
 if(name==='covet')return 'Ataque físico de poder 60. Sem roubo de itens, pois não há itens segurados por Pokémon no combate atual.';
 if(name==='pursuit')return 'Intercepta a troca voluntária adversária antes de acontecer, com dano dobrado contra o Pokémon que sairia.';
 if(name==='future-sight')return 'Agenda dano neutro, sem STAB ou crítico, ao lado adversário no fim da segunda rodada seguinte. Uma previsão por lado; atinge o ativo mesmo após troca.';
 if(name==='uproar')return 'Ataca por 2 a 5 rodadas consecutivas, paga SP apenas no início, acorda os ativos e impede sono durante a sequência.';
 if(name==='rapid-spin')return 'Após causar dano, remove Spikes do lado aliado, Leech Seed e aprisionamento do usuário; não aumenta Velocidade.';
 if(name==='magnitude')return 'Poder aleatório de 10 a 150; dano dobrado contra alvo no subsolo.';
 if(name==='rollout')return 'Sequência de até cinco ataques: dobra o poder após cada acerto e com Defense Curl; falha/interrupção encerra. Cobra SP no início.';
 if(name==='fury-cutter')return 'Poder 40, 80, 160 em acertos consecutivos; reinicia ao falhar, usar outra ação ou trocar.';
 if(kantoRampageMove(name))return 'Ataca por 2 a 3 rodadas consecutivas, sem novo custo de SP; ao terminar, o usuário fica confuso.';
 if(name==='spit-up')return 'Consome as cargas de Stockpile para atacar com poder 100, 200 ou 300. Falha sem cargas.';
 if(name==='rage')return 'Enquanto mantiver Rage, aumenta o Ataque em um estágio a cada golpe direto recebido.';
 if(kantoOhkoMove(name))return 'Nocaute instantâneo se acertar; falha contra nível superior ou imunidade de tipo. Precisão 30% + diferença de nível, ignora estágios de precisão/evasão.';
 if(name==='fake-out')return 'Só funciona na primeira rodada em campo; prioridade +3 e 100% de recuo se o alvo ainda não agiu.';
 if(name==='stomp')return '30% de chance de recuo; dobra o dano e ignora evasão de alvos que usaram Minimize.';
 if(name==='skull-bash')return 'Prepara por uma rodada e aumenta Defesa em 1 estágio; ataca na próxima, sem novo custo de SP.';
 if(name==='sky-attack')return 'Prepara por uma rodada; na próxima ataca com chance de crítico dobrada e 30% de chance de recuo do alvo.';
 if(name==='bounce')return 'Salta na primeira rodada, evitando a maioria dos ataques; na próxima ataca com 30% de chance de paralisar.';
 if(name==='gust')return 'Causa dano dobrado contra um alvo em estado aéreo.';
 if(name==='twister')return '20% de chance de recuo; dano dobrado contra um alvo em estado aéreo.';
 if(name==='sky-uppercut')return 'Pode atingir adversários em estado aéreo.';
 if(name==='tri-attack')return '20% de chance de aplicar aleatoriamente queimadura, paralisia ou congelamento, respeitando imunidades e clima.';
 if(name==='poison-fang')return '50% de chance de aplicar veneno crescente (Toxic).';
 if(name==='flame-wheel')return 'Descongela o usuário ao agir; 10% de chance de queimar o alvo.';
 if(name==='false-swipe')return 'Não reduz o HP do adversário abaixo de 1.';
 if(name==='endeavor')return 'Reduz o HP atual do alvo ao HP atual do usuário se o alvo tiver mais HP; respeita imunidades.';
 if(name==='flail'||name==='reversal')return 'Poder de 20 a 200 conforme o HP restante do usuário; custo SP fixo.';
 if(name==='revenge')return 'Poder dobra se o usuário recebeu dano direto nesta rodada.';
 if(name==='vital-throw')return 'Ignora alterações de precisão e evasão; prioridade -1.';
 if(kantoBindingMove(name))return 'Aprisiona o alvo por 4 a 5 rodadas, impedindo trocas voluntárias e causando 1/8 do HP máximo por rodada. Termina se o usuário sair do campo.';
 const recoil=kantoRecoilFraction(name);if(recoil)return 'Recebe '+(recoil===1/3?'1/3':'25%')+' do dano efetivamente causado como recuo (mínimo 1 HP).';
 if(kantoCrashMove(name))return 'Se errar, atingir imunidade ou for bloqueado, perde 50% do HP máximo (mínimo 1 HP).';
 if(name==='snore')return 'Só funciona enquanto o usuário está dormindo; 30% de chance de fazer o alvo perder a ação se ainda não agiu.';
 if(name==='dream-eater')return 'Só acerta alvos adormecidos; recupera 50% do HP efetivamente retirado do alvo (sem cura por dano ao substituto).';
 const self=kantoOnlineSelfBoost(name);if(self)return self.chance+'% de chance de aumentar '+(self.boost.defenseBoosts?'Ataque, Defesa, Ataque Especial, Defesa Especial e Velocidade':'Ataque')+' em 1 estágio.';
 if(name==='superpower')return 'Reduz o próprio Ataque e Defesa em 1 estágio após acertar.';
 const drop=kantoOnlineDamageDrop(name);if(drop)return drop.chance+'% de chance de reduzir '+({attackDrops:'Ataque',defenseDrops:'Defesa',specialDefenseDrops:'Defesa Especial',accuracyDrops:'Precisão'}[drop.stat])+' em 1 estágio.';
 const confusion=kantoOnlineConfusionChance(name);if(confusion)return confusion+'% de chance de confundir o alvo por 2 a 5 ações.';
 const flinch=kantoOnlineFlinchChance(name),freeze=kantoOnlineFreezeChance(name);
 if(flinch)return flinch+'% de chance de fazer o alvo perder a ação se ainda não agiu.';
 if(freeze)return freeze+'% de chance de congelar o alvo (exceto sob sol intenso).';
 return name==='low-kick'?'Poder variável de 20 a 120 conforme o peso do alvo; custo de SP fixo.':name==='super-fang'?'Retira metade do HP atual do alvo (mínimo 1), respeitando imunidades. Sem crítico ou aprimoramento de poder.':kantoHighCriticalMove(name)?'Chance de crítico dobrada (12,5% em vez de 6,25%).':name==='seismic-toss'?'Dano fixo igual ao nível do usuário, respeitando imunidades.':name==='sonic-boom'?'Dano fixo de 20 HP, respeitando imunidades.':name==='dragon-rage'?'Dano fixo de 40 HP, respeitando imunidades.':kantoSacrificeMove(name)?'Dano elevado; o usuário desmaia mesmo se errar ou o alvo se proteger.':kantoReactiveDamageCategory(name)?'Devolve o dobro do dano direto '+(name==='counter'?'físico':'especial')+' recebido nesta rodada.':null;
}

/** Immediate secondary effects for the expanded online natural catalogue. */
const ONLINE_SECONDARY_CHANCES:Readonly<Record<string,number>>=Object.freeze({'ice-punch':10,'rolling-kick':30,'headbutt':30,'bite':30,'bone-club':10,'waterfall':20,'hyper-fang':10,'powder-snow':10,'astonish':30,twister:20,'sky-attack':30,snore:30,'fake-out':100,stomp:30});
export function kantoOnlineFlinchChance(name:string):number{return name==='ice-punch'||name==='powder-snow'?0:ONLINE_SECONDARY_CHANCES[name]??0;}
export function kantoOnlineFreezeChance(name:string):number{return name==='ice-punch'||name==='powder-snow'?ONLINE_SECONDARY_CHANCES[name]??0:0;}

const DAMAGE_DROPS:Readonly<Record<string,{readonly stat:'attackDrops'|'defenseDrops'|'specialDefenseDrops'|'accuracyDrops';readonly chance:number}>>=Object.freeze({acid:{stat:'specialDefenseDrops',chance:10},'aurora-beam':{stat:'attackDrops',chance:10},crunch:{stat:'defenseDrops',chance:20},'mud-slap':{stat:'accuracyDrops',chance:100}});
export function kantoOnlineDamageDrop(name:string){return Object.hasOwn(DAMAGE_DROPS,name)?DAMAGE_DROPS[name]!:null;}
export function kantoOnlineConfusionChance(name:string):number{return name==='dizzy-punch'?20:name==='dynamic-punch'?100:name==='signal-beam'?10:0;}

const ALL_BOOSTS:StageBoost=Object.freeze({attackBoosts:1,defenseBoosts:1,specialAttackBoosts:1,specialDefenseBoosts:1,speedBoosts:1});
export function kantoOnlineSelfBoost(name:string):Readonly<{chance:number;boost:StageBoost}>|null{
 return name==='metal-claw'?{chance:10,boost:{attackBoosts:1}}:name==='meteor-mash'?{chance:20,boost:{attackBoosts:1}}:name==='ancient-power'||name==='silver-wind'?{chance:10,boost:ALL_BOOSTS}:null;
}

/** Recoil/crash follow current move metadata rather than historical Gen III crash damage. */
export function kantoRecoilFraction(name:string):number{return name==='double-edge'?1/3:name==='take-down'||name==='submission'?1/4:0;}
export function kantoCrashMove(name:string):boolean{return name==='jump-kick'||name==='high-jump-kick';}

export function kantoBindingMove(name:string):boolean{return ['bind','wrap','fire-spin','clamp','sand-tomb'].includes(name);}

export function kantoLowHpPower(hp:number,maxHp:number):number{
 if(!Number.isSafeInteger(hp)||!Number.isSafeInteger(maxHp)||hp<1||hp>maxHp)throw new RangeError('HP atual inválido.');
 const ratio=Math.floor(48*hp/maxHp);
 return ratio<2?200:ratio<5?150:ratio<10?100:ratio<17?80:ratio<33?40:20;
}
export function kantoConditionalDamageMove(name:string):boolean{return ['false-swipe','endeavor','flail','reversal','revenge','vital-throw'].includes(name);}

export function kantoChargedNaturalMove(name:string):name is 'skull-bash'|'sky-attack'|'bounce'{return name==='skull-bash'||name==='sky-attack'||name==='bounce';}
export function kantoCanHitAirborne(name:string):boolean{return ['gust','twister','thunder','sky-uppercut'].includes(name);}
