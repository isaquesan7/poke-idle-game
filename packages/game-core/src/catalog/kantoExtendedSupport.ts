import type {KantoMove} from '../combat/kantoBattle.js';
import {KANTO_FRLG_MOVE_META} from './kantoFrlgLevelupSnapshot.js';
const names=['soft-boiled','synthesis','moonlight','confuse-ray','supersonic','screech','disable','kinesis','sand-attack','smokescreen','substitute','transform','metronome','string-shot','scary-face','feather-dance','fake-tears','metal-sound','tickle','refresh','aromatherapy','sing','lovely-kiss','poison-gas','will-o-wisp','haze','minimize','detect','whirlwind','swagger','flatter','psych-up','splash','mean-look','block','mist','leech-seed','yawn','sweet-scent','focus-energy','mind-reader','lock-on','mud-sport','water-sport','defense-curl','stockpile','swallow','belly-drum','endure','foresight','odor-sleuth','spite','nightmare','ingrain','charge','spikes','memento','grudge','perish-song','mirror-move','encore','imprison','mimic','curse','destiny-bond','camouflage','conversion','conversion-2','sleep-talk','baton-pass'];
export const KANTO_EXTENDED_SUPPORT:Readonly<Record<string,KantoMove>>=Object.freeze(Object.fromEntries(
 Object.values(KANTO_FRLG_MOVE_META).filter(m=>names.includes(m.name)).map(m=>[m.name,{
  name:m.name,type:m.name==='moonlight'?'normal':m.type,category:'status' as const,power:0,accuracy:m.name==='disable'?55:m.accuracy??100,priority:m.priority
 }])
));
export function kantoExtendedSupport(name:string):'heal'|'confusion'|'defense-drop'|'disable'|'accuracy-drop'|'substitute'|'transform'|'metronome'|'stat-drop'|'cleanse'|'inflict-status'|'haze'|'confuse-boost'|'copy-stages'|'no-effect'|'switch-lock'|'mist'|'leech-seed'|'yawn'|'evasion-drop'|'focus-energy'|'aim-lock'|'sport'|'defense-curl'|'stockpile'|'swallow'|'belly-drum'|'endure'|'identify'|'spite'|'nightmare'|'ingrain'|'charge'|'spikes'|'memento'|'grudge'|'perish-song'|'mirror-move'|'encore'|'imprison'|'mimic'|'curse'|'destiny-bond'|'camouflage'|'conversion'|'conversion-2'|'sleep-talk'|'baton-pass'|null{
 if(name==='sleep-talk'||name==='baton-pass')return name;
 if(name==='mirror-move'||name==='encore'||name==='imprison'||name==='mimic'||name==='curse'||name==='destiny-bond'||name==='camouflage'||name==='conversion'||name==='conversion-2')return name;
 if(name==='foresight'||name==='odor-sleuth')return 'identify';
 if(name==='spite'||name==='nightmare'||name==='ingrain'||name==='charge'||name==='spikes'||name==='memento'||name==='grudge'||name==='perish-song')return name;
 if(name==='defense-curl'||name==='stockpile'||name==='swallow'||name==='belly-drum'||name==='endure')return name;
 if(name==='sweet-scent')return 'evasion-drop';
 if(name==='focus-energy')return name;
 if(name==='mind-reader'||name==='lock-on')return 'aim-lock';
 if(name==='mud-sport'||name==='water-sport')return 'sport';
 if(name==='leech-seed'||name==='yawn')return name;
 if(name==='mist')return 'mist';
 if(name==='haze')return 'haze';
 if(name==='swagger'||name==='flatter')return 'confuse-boost';
 if(name==='psych-up')return 'copy-stages';
 if(name==='splash')return 'no-effect';
 if(name==='mean-look'||name==='block')return 'switch-lock';
 if(name==='refresh'||name==='aromatherapy')return 'cleanse';
 if(kantoNaturalInflictedStatus(name))return 'inflict-status';
 if(kantoNaturalStatDrop(name))return 'stat-drop';
 return ['soft-boiled','synthesis','moonlight'].includes(name)?'heal':['confuse-ray','supersonic'].includes(name)?'confusion':name==='screech'?'defense-drop':name==='disable'?'disable':['kinesis','sand-attack','smokescreen'].includes(name)?'accuracy-drop':name==='substitute'?'substitute':name==='transform'?'transform':name==='metronome'?'metronome':null;
}
export function kantoExtendedHealingFraction(name:string,weather:string|null):number{
 if(name==='soft-boiled')return .5;
 if(name==='synthesis'||name==='moonlight')return weather==='sunny-day'?2/3:weather===null?.5:.25;
 return 0;
}
export function kantoExtendedSupportDescription(name:string):string|null{
 if(name==='baton-pass')return 'Troca para a primeira reserva consciente, transferindo estágios de atributos e substituto (limitado ao tamanho do receptor). Consome uma troca voluntária e respeita bloqueios; não duplica estágios, HP ou SP.';
 if(name==='sleep-talk')return 'Enquanto dorme, sorteia uma habilidade imediata compatível equipada, sem segundo custo de SP e com rank zero. Não chama a si mesma, sacrifícios ou sequências; falha se acordado.';
 if(name==='mirror-move')return 'Executa a última habilidade imediata compatível usada pelo adversário, com rank zero e sem segundo custo de SP. Não copia sequências, sacrifícios ou chamadas recursivas.';
 if(name==='mimic')return 'Substitui temporariamente Mimic pela última habilidade imediata compatível do adversário, rank zero, até recolher. Não aprende permanentemente.';
 if(name==='encore')return 'Restringe o alvo à última habilidade por 2 a 5 ações próprias enquanto houver SP e estiver legal. Pode trocar; se indisponível, libera outras ações.';
 if(name==='imprison')return 'Bloqueia as habilidades em comum com o adversário enquanto o usuário estiver ativo; não bloqueia o ataque básico.';
 if(name==='curse')return 'Fantasma: sacrifica metade do HP máximo e amaldiçoa o alvo com 1/4 do HP máximo por rodada. Outros tipos: +1 Ataque e Defesa, -1 Velocidade.';
 if(name==='destiny-bond')return 'Se o usuário sofrer KO direto antes de sua próxima ação, o atacante também desmaia. Não ativa por resíduos, recuo ou sacrifício próprio.';
 if(name==='camouflage')return 'Altera o tipo do usuário até recolher, conforme o terreno regional: Planta, Pedra, Água ou Normal.';
 if(name==='conversion')return 'Muda temporariamente para o tipo de uma habilidade equipada diferente dos tipos atuais, escolhido pelo RNG do servidor.';
 if(name==='conversion-2')return 'Muda temporariamente para um tipo resistente ou imune ao último ataque direto recebido, escolhido pelo RNG do servidor.';
 if(name==='foresight'||name==='odor-sleuth')return 'Identifica o alvo: ignora bônus de evasão e permite golpes Normal e Lutador contra Fantasma. Termina na troca do alvo.';
 if(name==='spite')return 'Reduz 8, 12, 16 ou 20 SP do alvo se ele já usou uma habilidade (adaptação de PP individual para SP compartilhado).';
 if(name==='nightmare')return 'Causa 1/4 do HP máximo por rodada enquanto o alvo dorme. Acordar ou trocar encerra.';
 if(name==='ingrain')return 'Recupera 1/16 do HP máximo por rodada; impede troca voluntária, fuga e expulsão enquanto ativo.';
 if(name==='charge')return 'Dobra o dano do próximo ataque Elétrico se usado na ação seguinte; não acumula.';
 if(name==='spikes')return 'Espalha até três camadas no lado adversário: Pokémon terrestres recebem 1/8, 1/6 ou 1/4 do HP máximo ao entrar. Rapid Spin remove.';
 if(name==='memento')return 'Sacrifica o usuário após acertar e reduz Ataque e Ataque Especial do alvo em dois estágios; Mist protege as reduções.';
 if(name==='grudge')return 'Se for nocauteado por uma habilidade ofensiva antes da próxima ação, esgota o SP do atacante (adaptação de PP); não afeta básico ou dano residual.';
 if(name==='perish-song')return 'Marca os dois ativos para desmaiarem no fim da terceira rodada após cantar; trocar cancela. Ignora Protect e substituto.';
 if(name==='defense-curl')return 'Aumenta Defesa em um estágio e dobra o poder de Rollout até recolher o Pokémon.';
 if(name==='stockpile')return 'Armazena uma carga, até três, para Spit Up ou Swallow. Não altera Defesa nesta regra Gen III.';
 if(name==='swallow')return 'Consome todas as cargas de Stockpile e cura 25%, 50% ou 100% do HP máximo conforme 1, 2 ou 3 cargas.';
 if(name==='belly-drum')return 'Consome metade do HP máximo para elevar o Ataque ao estágio +6; falha se o HP não for suficiente ou o Ataque já estiver no máximo.';
 if(name==='endure')return 'Sobrevive com pelo menos 1 HP a ataques diretos nesta rodada. Compartilha a chance decrescente de Protect; não impede resíduos nem recuo próprio.';
 if(name==='sweet-scent')return 'Reduz a evasão do alvo em 1 estágio; Mist impede a redução.';
 if(name==='focus-energy')return 'Aumenta a chance de crítico para 25% (ou 33,3% em golpes de crítico elevado) até recolher o Pokémon.';
 if(name==='mind-reader'||name==='lock-on')return 'Garante a precisão do próximo golpe direcionado ao mesmo alvo; não remove imunidades, Protect ou restrição de nível. Trocas cancelam.';
 if(name==='mud-sport'||name==='water-sport')return 'Reduz pela metade o dano de golpes '+(name==='mud-sport'?'Elétricos':'de Fogo')+' dos dois lados enquanto o usuário estiver ativo.';
 if(name==='leech-seed')return 'Drena 1/8 do HP máximo do alvo por rodada e cura o Pokémon ativo aliado pelo dano real. Não afeta tipo Planta; acaba ao recolher o alvo.';
 if(name==='yawn')return 'Deixa o alvo sonolento; ao fim da rodada seguinte, adormece por 1 a 3 ações se ainda estiver ativo e sem status principal. Trocar cancela a sonolência.';
 if(name==='mist')return 'Protege a equipe contra reduções de atributos causadas pelo adversário durante cinco turnos, inclusive após trocas. Não impede reduções próprias nem Haze.';
 if(name==='swagger')return 'Aumenta o Ataque do alvo em 2 estágios e o confunde por 2 a 5 ações.';
 if(name==='flatter')return 'Aumenta o Ataque Especial do alvo em 1 estágio e o confunde por 2 a 5 ações.';
 if(name==='psych-up')return 'Copia os estágios de atributos, precisão e evasão do alvo, substituindo os próprios estágios.';
 if(name==='mean-look'||name==='block')return 'Impede trocas voluntárias e fuga por Teleport enquanto o usuário permanecer ativo e consciente; não causa dano periódico.';
 if(name==='splash')return 'Não causa dano nem outro efeito.';
 if(name==='haze')return 'Zera os estágios de atributos, precisão e evasão dos dois Pokémon ativos, sem remover status principais.';
 if(name==='minimize')return 'Aumenta a evasão em 2 estágios (máximo 6).';
 if(name==='detect')return 'Protege contra golpes direcionados nesta rodada; compartilha a chance decrescente de Protect.';
 if(name==='whirlwind')return 'Força o adversário a trocar para uma reserva consciente sem recuperar HP ou SP.';
 if(name==='refresh')return 'Remove queimadura, paralisia ou veneno do usuário.';
 if(name==='aromatherapy')return 'Remove condições principais de status dos Pokémon conscientes da equipe; não restaura HP ou SP.';
 const status=kantoNaturalInflictedStatus(name);if(status)return status==='sleep'?'Adormece o alvo por 1 a 3 ações.':status==='burn'?'Aplica queimadura ao alvo.':'Aplica veneno ao alvo.';
 const drop=kantoNaturalStatDrop(name);if(drop)return describeNaturalStatDrop(drop);
 return name==='soft-boiled'?'Recupera até 50% do HP':name==='moonlight'||name==='synthesis'?'Recupera HP conforme o clima (50% normal, 2/3 sol, 25% demais)':name==='confuse-ray'||name==='supersonic'?'Confunde o alvo por 2 a 5 ações':name==='screech'?'Reduz Defesa em 2 estágios':name==='disable'?'Bloqueia a última habilidade usada por 2 a 5 ações (55% de precisão)':['kinesis','sand-attack','smokescreen'].includes(name)?'Reduz Precisão em 1 estágio':name==='substitute'?'Consome 25% do HP máximo para criar um substituto que absorve dano direto':name==='transform'?'Copia temporariamente tipos, atributos não-HP e golpes do alvo; preserva HP, nível e identidade':name==='metronome'?'Executa aleatoriamente um golpe compatível, sem custo adicional de SP':null;
}

export type NaturalStatDrop=Readonly<Partial<Record<'attackDrops'|'defenseDrops'|'speedDrops'|'specialDefenseDrops',number>>>;
const DROPS:Readonly<Record<string,NaturalStatDrop>>=Object.freeze({'string-shot':{speedDrops:1},'scary-face':{speedDrops:2},'feather-dance':{attackDrops:2},'fake-tears':{specialDefenseDrops:2},'metal-sound':{specialDefenseDrops:2},tickle:{attackDrops:1,defenseDrops:1}});
export function kantoNaturalStatDrop(name:string):NaturalStatDrop|null{return Object.hasOwn(DROPS,name)?DROPS[name]!:null;}
export function describeNaturalStatDrop(drop:NaturalStatDrop):string{
 const labels={attackDrops:'Ataque',defenseDrops:'Defesa',speedDrops:'Velocidade',specialDefenseDrops:'Defesa Especial'};
 return Object.entries(drop).map(([key,n])=>'Reduz '+labels[key as keyof typeof labels]+' em '+n+' estágio(s)').join(' · ');
}

export function kantoNaturalInflictedStatus(name:string):'sleep'|'burn'|'poison'|null{return name==='sing'||name==='lovely-kiss'?'sleep':name==='will-o-wisp'?'burn':name==='poison-gas'?'poison':null;}
