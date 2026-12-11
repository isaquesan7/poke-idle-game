import type {ServerClockSample} from './expeditionDisplay';
import {parseLegacySave} from '../storage/legacySave';
import type {PlayRead,PlaySnapshot,PlayAction} from './playSave';
import type {GymTurnAction,KantoBattleVisualFrame} from '@kanto/game-core';
export type Actor={speciesId:number;megaForm?:KantoMegaFormId;level?:number;hp:number;maxHp:number;sp:number;maxSp:number;status:string|null;substituteHp?:number;transformedSpeciesId?:number;transformedMegaForm?:KantoMegaFormId;pendingAction?:'solar-beam'|'dig'|'recharge'|null};
export type Party={activeIndex:number;needsReplacement:boolean;fighters:Actor[]};
export type Encounter={id:string;phase:'reserved'|'await-player'|'resolved'|'certified'|'paid';turn:number;outcome:string|null;log:string[];recommendedAction:GymTurnAction|null};
export type RegionEncounter=Encounter&{actions?:GymTurnAction[];regionId:number;level:number;playerLevel:number;player:Actor|null;wild:Actor|null;frames:KantoBattleVisualFrame[];captureChoices:{ballId:string;quantity:number}[]};
export type GymDisplay={player:Party;opponent:Party};
export type GymPresentation={before:GymDisplay;events:{display:GymDisplay;frame:KantoBattleVisualFrame}[];turn:number;logOffset:number};
export type GymEncounter=Encounter&{presentation:GymPresentation|null;narration:({turn:number;side:'player'|'opponent';actor:number;foe:number;entered:number}|null)[];gymId:string;leader:string;actionNumber:number;player:Party|null;opponent:Party|null};
export type RegionView={revision:number;encounter:RegionEncounter|null;pendingLoot:boolean;regions:{id:number;unlocked:boolean}[]};
export type GymReward={gymId:string;outcome:string;badgeId:string|null;coins:number;trainerXp:number};
export type GymView={revision:number;gym:GymEncounter|null;canReserve:boolean;nextGym:{gymId:string;leader:string;leaderLevel:number;teamUids:number[]}|null};
import {pokemonMoveSlots} from '@kanto/game-core';
import type {LegacyPokemon} from '../storage/legacySave';
/** The server's authoritative slots are not the local save's moveNames. */
export function onlineMoveSlots(p:LegacyPokemon,fallback:string):readonly string[]{
 const slots=p.equippedMoveNames;
 return Array.isArray(slots)&&slots.length>=1&&slots.length<=4&&slots.every(n=>typeof n==='string')&&new Set(slots).size===slots.length
  ?slots as string[]:pokemonMoveSlots({moveName:p.moveName},fallback);
}
export type RegionalReward={outcome:string;trainerXp:number;pokemonXp:number;coins:number;loot:{stored:RegionalDrop[];pending:RegionalDrop[]};capture:'captured'|'failed'|'skipped'|null};
type RegionalDrop={kind:'ball'|'stone'|'tm'|'fragment';itemId:string;quantity:number}|{kind:'gear';gear:{templateId:string;rarity:string}};
import type {onlineInventoryProjection,onlineShopProjection,onlineExpeditionProjection} from '@kanto/game-core';
import type {PendingRegionalLoot,PendingExpeditionLoot} from '@kanto/game-core';
export type InventoryView=NonNullable<ReturnType<typeof onlineInventoryProjection>> & {revision:number;pending:PendingRegionalLoot|null;expeditionPending:PendingExpeditionLoot|null;canResolveExpeditionLoot:boolean};
export type ReforgeCommand={kind:'upgrade'|'salvage';itemId:string}|{kind:'favorite';itemId:string;favorite:boolean};
export type ReforgeReceipt={kind:'upgrade';itemId:string;rank:number;previousRank:number;outcome:'success'|'stay'|'regress';cost:number}|{kind:'salvage';itemId:string;gain:number}|{kind:'favorite';itemId:string};
export async function sendReforgeCommand(command:ReforgeCommand,revision:number):Promise<ReforgeReceipt|null>{
 const r=await post('inventory/reforge',{command,actionId:crypto.randomUUID(),expectedRevision:revision});
 const receipt=await r.json();
 if(!r.ok||receipt?.status!=='applied'||receipt.revision!==revision+1||receipt.reforge?.kind!==command.kind||receipt.reforge?.itemId!==command.itemId)return null;
 return receipt.reforge as ReforgeReceipt;
}
export type ShopView=NonNullable<ReturnType<typeof onlineShopProjection>> & {revision:number};
export type ExpeditionView=NonNullable<ReturnType<typeof onlineExpeditionProjection>> & {revision:number;busy:boolean};
import type {onlineMasteryProjection} from '@kanto/game-core';
export type MasteryView=NonNullable<ReturnType<typeof onlineMasteryProjection>> & {revision:number};
import type {onlineMachineProjection} from '@kanto/game-core';
export type MachineView=NonNullable<ReturnType<typeof onlineMachineProjection>> & {revision:number};
import type {onlineMegaProjection,KantoMegaFormId,KantoMegaStoneId} from '@kanto/game-core';
export type MegaFighter={uid:number|null;speciesId:number;megaForm?:KantoMegaFormId;name:string;level:number;hp:number;maxHp:number;sp:number;maxSp:number};
export type MegaTrial={id:string;uid:number;formId:KantoMegaFormId;outcome:'win'|'loss'|'draw';stoneId:KantoMegaStoneId|null;turns:number;player:MegaFighter;boss:MegaFighter;log:string[];frames:KantoBattleVisualFrame[]};
export type MegaView=NonNullable<ReturnType<typeof onlineMegaProjection>>&{revision:number;lastTrial:MegaTrial|null};
export type ArenaMode='normal'|'hard';
export type ArenaCommand={type:'purchase';offerId:string;attributes?:string[]}|{type:'start';mode?:ArenaMode}|{type:'abandon';runId:string;mode?:ArenaMode}|{type:'challenge';mode?:ArenaMode;weekStartMs:number;runId:string;floor:number;uid:number};
export type ArenaDuel={id:string;weekStartMs:number;runId:string;floor:number;uid:number;outcome:'win'|'loss'|'draw';turns:number;player:MegaFighter;opponent:MegaFighter;defeated?:number[];runEnded?:boolean;points?:number;rewardEligible?:boolean;reward?:{coins:number;trainerXp:number;pokemonXp:number};log:string[];frames:KantoBattleVisualFrame[]};
export type ArenaOffer={id:string;kind:'tm'|'stone'|'gear'|'fragment';itemId:string;name:string;rarity?:string;cost:number;weeklyLimit:number;quantity?:number;owned:number;remaining:number;canBuy:boolean;reason:string|null;gear?:{slot:string;requiredLevel:number;stats:Record<string,number>};attributeSelection?:{count:number;options:readonly string[];bonus:number}|null};
export type ArenaShopView={balance:number;busy:boolean;gearRemaining:number;offers:ArenaOffer[]};
export type ArenaModeView={mode?:ArenaMode;activeMode?:ArenaMode|null;totalEarned?:number;startMs:number;endMs:number;balance:number;earned:number;cap:number;paidThrough:number;nextFloor:number|null;complete:boolean;busy:boolean;teamEligible:boolean;run:{id:string;team:number[];cleared:number;defeated?:number[]}|null;team:{uid:number;speciesId:number;level:number;defeated?:boolean;megaForm?:KantoMegaFormId}[];opponents:{floor:number;speciesId:number;name:string;level:number;guardian:boolean;types:string[];tmIds:string[];megaForm?:KantoMegaFormId;effectTmId?:string;points:number;paid:boolean}[];lastDuel:ArenaDuel|null};
export type ArenaView=ArenaModeView & {shop?:ArenaShopView;revision:number;serverNowMs:number;hard?:ArenaModeView};
export type LeagueFighter=Actor&{uid:number|null;name:string;level:number};
export type LeagueParty={activeIndex:number;fighters:LeagueFighter[]};
export type LeagueVisual={round:number;outcome:string;player:LeagueParty;leader:LeagueParty};
export type LeagueDiaryLine={round:number;line:string;side?:'player'|'leader';actor?:string;foe?:string;entered?:string};
export type LeagueAttemptView={id:string;phase:'battle'|'between'|'defeated'|'champion'|'abandoned';index:number;cleared:string[];battle:LeagueVisual;lastTurn:{log:string[];frames:KantoBattleVisualFrame[];before:LeagueVisual;snapshots:LeagueVisual[];diary:LeagueDiaryLine[];reward:{opponentId:string;first:boolean;coins:number;trainerXp:number;titleUnlocked:boolean}|null}|null};
export type LeagueView={revision:number;unlocked:boolean;badges:number;best:number;completions:number;championTitleUnlocked:boolean;opponents:{id:string;name:string;trainerLevel:number;reward:{coins:number;trainerXp:number;paid:boolean};team:{speciesId:number;level:number}[]}[];active:LeagueAttemptView|null;latest:LeagueAttemptView|null;history:{id:string;phase:LeagueAttemptView['phase'];cleared:string[];created_at:string;updated_at:string}[]};
export type LeagueCommand={type:'start'}|{type:'turn'|'continue'|'abandon';attemptId:string};
export interface OnlineViews {league?:LeagueView|null;ranked?:RankedView|null;arena?:ArenaView|null;mega?:MegaView|null;machines?:MachineView|null;mastery?:MasteryView|null;inventory:InventoryView|null;shop:ShopView|null;expedition:ExpeditionView|null;expeditionClock:ServerClockSample|null;region:RegionView|null;gym:GymView|null}
export async function readOnlineViews(revision:number):Promise<OnlineViews>{
 async function load<T>(path:string):Promise<T|null>{try{const r=await get(path);if(!r.ok)return null;const v=await r.json();return v?.status==='ok'&&v.revision===revision?v as T:null;}catch{return null;}}
 const expeditionRequest=load<ExpeditionView>('expedition/current').then(expedition=>({expedition,expeditionClock:expedition?{serverNowMs:expedition.serverNowMs,receivedAt:performance.now()}:null}));
 const [inventory,shop,expeditionResult,region,gym,mastery,machines,mega,arena,ranked,league]=await Promise.all([load<InventoryView>('inventory/current'),load<ShopView>('shop/current'),expeditionRequest,load<RegionView>('region/current'),load<GymView>('gym/current'),load<MasteryView>('mastery/current'),load<MachineView>('tm/current'),load<MegaView>('mega/current'),load<ArenaView>('arena/current'),readRankedView(),load<LeagueView>('league/current')]);
 return {inventory,shop,...expeditionResult,region,gym,mastery,machines,mega,arena,ranked,league};
}
export async function sendOnlineCommand(path:'inventory/loadout'|'shop/purchase'|'mastery/research'|'tm/teach'|'mega/challenge'|'mega/evolve'|'arena/start'|'arena/challenge'|'arena/abandon'|'arena/purchase'|'league/start'|'league/turn'|'league/continue'|'league/abandon',fields:Record<string,unknown>,revision:number){
 const r=await post(path,{...fields,actionId:crypto.randomUUID(),expectedRevision:revision});
 // Consume the complete server receipt before triggering a new refresh.
 const receipt=await r.json();
 if(!r.ok)return false;
 if(path==='mastery/research'||path==='tm/teach'||path==='mega/challenge'||path==='mega/evolve'||path.startsWith('arena/')||path.startsWith('league/'))return receipt?.status==='applied'&&receipt.revision===revision+1;
 if(path==='shop/purchase'&&Array.isArray(fields.items))return receipt?.status==='purchased'&&receipt.revision===revision+1&&Array.isArray(receipt.purchase?.items)&&receipt.purchase.items.length>0;
 return true;
}

type Account={name:string;save:PlayRead};
// The private web proxy already bounds the upstream request. Also bound the
// browser's full response (including body reads) so a lost connection never
// leaves an action pending forever. Do not automatically retry mutations.
const get=(path:string)=>fetch('/api/v1/'+path,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(20000)});
const post=(path:string,body:unknown)=>fetch('/api/v1/'+path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
export function parseOnlineSnapshot(input:unknown):PlayRead{
 if(!input||typeof input!=='object')return {status:'invalid'};
 const row=input as {schema_version?:unknown;revision?:unknown;state?:PlaySnapshot};
 if(typeof row.revision!=='string'&&typeof row.revision!=='number')return {status:'invalid'};
 const rev=Number(row.revision),s=row.state;
 if(row.schema_version!==2||!Number.isSafeInteger(rev)||rev<0||s?.schemaVersion!==2||s.revision!==rev||s.journal?.revision!==rev||typeof s.journal.raw!=='string')return {status:'invalid'};
 const parsed=parseLegacySave(s.journal.raw);
 if(parsed.status!=='valid')return {status:'invalid'};
 const {roster,team}=parsed.save,uids=new Set(roster.map(p=>p.uid));
 if(uids.size!==roster.length||team.length<1||team.length>3||new Set(team).size!==team.length||!team.every(uid=>uids.has(uid))||roster.some(p=>p.uid<1||p.pokemonId<1||p.pokemonId>151))return {status:'invalid'};
 return {status:'ready',snapshot:s};
}
export async function readOnlineAccount():Promise<Account>{
 const me=await get('me');
 if(me.status===401){window.location.replace('/');throw Error('Sessão encerrada.');}
 if(!me.ok)throw Error('Conta indisponível.');
 const user=await me.json();
 if(typeof user.trainerName!=='string')throw Error('Conta inválida.');
 const save=await get('save');
 if(save.status===401){window.location.replace('/');throw Error('Sessão encerrada.');}
 if(save.status===404)return {name:user.trainerName,save:{status:'absent'}};
 if(!save.ok)throw Error('Progresso indisponível.');
 return {name:user.trainerName,save:parseOnlineSnapshot(await save.json())};
}
export async function startOnline(starterId:number){return post('adventure/start',{starterId});}
export async function logoutOnline(){const r=await post('auth/logout',{});if(!r.ok)throw Error('Não foi possível sair.');window.location.replace('/');}
export function onlineCommand(action:PlayAction,snapshot:PlaySnapshot):{path:string;fields:Record<string,unknown>}|null{
 const game=parseLegacySave(snapshot.journal.raw);
 if(game.status!=='valid')return null;
 const data=game.save;
 switch(action.type){
 case 'pokemon-invest-batch':return {path:'pokemon-training/train',fields:{pokemonUid:action.uid,increments:action.increments,reset:false}};
 case 'evolution':return {path:'evolution/evolve',fields:{pokemonUid:action.uid,targetSpeciesId:action.targetSpeciesId}};
 case 'buy-ball':return {path:'shop/purchase',fields:{ballId:action.ballId,quantity:action.quantity}};
 case 'start-expedition':return {path:'expedition/start',fields:{regionId:action.regionId}};
 case 'claim-expedition':return {path:'expedition/claim',fields:{}};
 case 'stop-expedition':return {path:'expedition/stop',fields:{}};
 case 'trainer-invest-batch':return {path:'trainer/invest',fields:{increments:action.increments}};
 case 'trainer':return action.value.type==='title'?{path:'inventory/loadout',fields:{command:{kind:'title',titleId:action.value.titleId}}}:action.value.type==='equip'?{path:'inventory/loadout',fields:{command:{kind:'equipment',slot:action.value.slot,itemId:action.value.itemId||null}}}:null;
 case 'pokemon':{
  const a=action.value;
  if(a.type==='reset-pokemon')return {path:'pokemon-training/train',fields:{pokemonUid:a.uid,increments:{},reset:true}};
  const team=[...data.team];
  if(a.type==='add-team'&&!team.includes(a.uid)&&team.length<3)team.push(a.uid);
  else if(a.type==='remove-team'&&team.includes(a.uid)&&team.length>1)team.splice(team.indexOf(a.uid),1);
  else if(a.type==='set-active'&&team.includes(a.uid)){team.splice(team.indexOf(a.uid),1);team.unshift(a.uid);}
  else return null;
  return {path:'collection/team',fields:{teamUids:team}};
 }
 case 'move':{
  if(action.operation==='upgrade')return {path:'moves/upgrade',fields:{pokemonUid:action.uid,moveName:action.moveName}};
  const p=data.roster.find(p=>p.uid===action.uid);if(!p)return null;
  const current=[...onlineMoveSlots(p,typeof p.moveName==='string'?p.moveName:'tackle')];
  const names=current.includes(action.moveName)?[action.moveName,...current.filter(n=>n!==action.moveName)]:[action.moveName,...current.slice(1)];
  return {path:'moves/equip',fields:{pokemonUid:action.uid,moveNames:names}};
 }
 case 'move-set':{
  const p=data.roster.find(p=>p.uid===action.uid);if(!p)return null;
  let names=[...onlineMoveSlots(p,typeof p.moveName==='string'?p.moveName:'tackle')];
  if(action.operation==='add'&&!names.includes(action.moveName))names.push(action.moveName);
  else if(action.operation==='remove'&&names.includes(action.moveName)&&names.length>1)names=names.filter(n=>n!==action.moveName);
  else if(action.operation==='primary'&&names.includes(action.moveName))names=[action.moveName,...names.filter(n=>n!==action.moveName)];
  else return null;
  return {path:'moves/equip',fields:{pokemonUid:action.uid,moveNames:names}};
 }
 default:return null;
 }
}
export class OnlineEvolutionRejected extends Error {}
export function onlineEvolutionRejection(status:unknown):string{
 switch(status){
  case 'busy-arena':return 'Encerre a tentativa ativa da Arena antes de evoluir.';
  case 'busy':return 'Encerre a batalha ou expedição pendente e resolva qualquer captura antes de evoluir.';
  case 'stale':return 'O progresso mudou. Confirme a evolução novamente.';
  case 'unavailable':return 'Evolução indisponível: confira o nível, a pedra e a espécie de destino.';
  case 'loadout-incompatible':return 'Os golpes equipados não são compatíveis. Confira os golpes na coleção.';
  case 'missing-pokemon':return 'Pokémon não encontrado na coleção atual.';
  case 'invalid-save':return 'O servidor encontrou um estado inválido. Atualize a página; se persistir, procure o suporte.';
  case 'duplicate':return 'A ação já foi recebida. Confira a espécie atual na coleção.';
  default:return 'O servidor recusou a evolução. Atualize o progresso e tente novamente.';
 }
}
export async function sendOnlineAction(action:PlayAction,snapshot:PlaySnapshot){
 const command=onlineCommand(action,snapshot);
 if(!command)return false;
 const response=await post(command.path,{...command.fields,actionId:crypto.randomUUID(),expectedRevision:snapshot.revision});
 // Read the entire reply before refreshing or closing the action. In
 // particular, trainer investment confirms the actual atomic revision.
 const receipt=await response.json();
 if(action.type==='evolution'){
  if(!response.ok)throw new OnlineEvolutionRejected(onlineEvolutionRejection(receipt?.status));
  return receipt?.status==='evolved'&&receipt.revision===snapshot.revision+1&&receipt.pokemonUid===action.uid&&receipt.targetSpeciesId===action.targetSpeciesId;
 }
 if(!response.ok)return false;
 if(action.type==='trainer-invest-batch')return receipt?.status==='ok'&&
   receipt.revision===snapshot.revision+1&&
   !!receipt.allocated&&Object.entries(action.increments).every(([stat,n])=>
     typeof receipt.allocated[stat]==='number'&&receipt.allocated[stat]>=Number(n));
 return true;
}

/** Only server-provided encounter IDs, revisions and legal decisions are sent. */
export async function onlineBattleCommand(mode:'region'|'gym',view:RegionView|GymView,command:'open'|'turn'|'reward'|'finish',regionId:number,choice?:string){
 const send=async(kind:string,fields:Record<string,unknown>)=>{const r=await post(mode+'/'+kind,fields);if(!r.ok)throw Error('Ação de combate recusada');return await r.json();};
 const aid=()=>crypto.randomUUID();let rev=view.revision;
 let e='encounter' in view?view.encounter:view.gym;
 const key=mode==='region'?'encounterId':'gymReservationId';
 if(command==='open'){
  if(!e){const v=await send('reserve',{actionId:aid(),expectedRevision:rev,...(mode==='region'?{regionId}:{})});rev=v.revision;e=mode==='region'?v.encounter:{id:v.gymReservationId,phase:'reserved'};}
  if(e?.phase==='reserved')await send('start',{[key]:e.id,expectedRevision:rev});return;
 }
 if(!e)throw Error('Combate indisponível');
 if(command==='turn'){const action=mode==='region'&&choice==='teleport'&&'actions' in e?e.actions?.find(a=>a.kind==='move'&&a.moveName==='teleport'):choice?null:e.recommendedAction;if(e.phase!=='await-player'||!action)throw Error('Sem ação legal');return await send('turn',{[key]:e.id,actionId:aid(),expectedRevision:rev,action});}
 if(command==='reward'){if(e.phase==='resolved'){const v=await send('certify',{[key]:e.id,actionId:aid(),expectedRevision:rev});rev=v.revision;}else if(e.phase!=='certified')throw Error('Resultado indisponível');return await send('settle',{[key]:e.id,actionId:aid(),expectedRevision:rev});}
 if(mode==='region'&&e.phase==='paid'&&choice)return await send('finish',{[key]:e.id,actionId:aid(),expectedRevision:rev,choice});
 throw Error('Ação indisponível');
}

export type RankedStanding={accountId?:string;name?:string;rating:number;wins:number;losses:number;draws:number;place:number|null;division:string};
export type RankedMatch={id:string;direction:'initiated'|'received';opponentId:string;opponentName:string;outcome:'win'|'loss'|'draw';createdAt:string;season:string;points:number;rating:number;revengeOf:string|null;unread:boolean;canRevenge:boolean};
export type RankedMember={speciesId:number;name:string;level:number;megaForm?:KantoMegaFormId};
export type RankedOpponent={accountId:string;name:string;rating:number;division:string;team:RankedMember[]};
export type RankedReward={season:string;division:string;coins:number;fragments:number;claimed:boolean};
export type RankedView={rewards?:{wins:number;titles:string[];seasons:RankedReward[]};ladder:{season:{id:string;startMs:number;endMs:number};standings:RankedStanding[];self:RankedStanding};history:{matches:RankedMatch[];unread:number};opponents:{teamEligible:boolean;remaining:number;opponents:RankedOpponent[];allowUnequalStrength?:boolean;diagnostics?:{reason:string;examined?:number;incomplete?:number;outsideRating?:number;outsideStrength?:number;pairLimit?:number;other?:number}}};
export type RankedFighter=RankedMember&{uid:number;hp:number;maxHp:number;sp:number;maxSp:number;status:string|null};
export type RankedVisual={round:number;player:{activeIndex:number;fighters:RankedFighter[]};leader:{activeIndex:number;fighters:RankedFighter[]};outcome:string};
export type RankedReplay={match:RankedMatch;perspective:'player'|'leader';replay:{initial:RankedVisual;final:RankedVisual;turns:number;log:string[];frames:KantoBattleVisualFrame[];snapshots:RankedVisual[]}};
export async function readRankedView():Promise<RankedView|null>{
 try{const r=await get('ranked/current');if(!r.ok)return null;const v=await r.json();return v.status==='ok'?v:null;}catch{return null;}
}
export async function rankedChallenge(opponentId:string,revengeOf:string|null,actionId:string){
 const r=await post('ranked/challenge',{opponentId,revengeOf,actionId});return await r.json() as {status:string;match?:RankedMatch};
}
export async function rankedReplay(matchId:string):Promise<RankedReplay|null>{
 const r=await post('ranked/replay',{matchId});const v=await r.json();return r.ok&&v.status==='ok'?v:null;
}
export async function rankedAck(matchId:string){
 const r=await post('ranked/ack',{matchId});return r.ok;
}

export async function rankedClaim(season:string,expectedRevision:number){const r=await post('ranked/claim',{season,expectedRevision});return await r.json() as {status:string};}
