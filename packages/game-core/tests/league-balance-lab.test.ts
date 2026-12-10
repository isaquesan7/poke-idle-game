/**
 * LIGA01 — laboratory only. No exports to the runtime, writers or economy.
 * Compare the actual 3x3 motor and two candidate boundary policies, not
 * an invented damage formula. The diagnostic is not a proof of win rate.
 */
import {describe,it,expect} from 'vitest';
// Node test runner supplies console; keep the portable core free of DOM/Node ambient types.
declare const console: {info(message:string):void};
import type {Combatant} from '../src/combat/kantoBattle.js';
import {kantoSpecies} from '../src/catalog/kantoSpecies.js';
import {KANTO_GYMS,KANTO_GYM_MASTER_TITLE_STATS} from '../src/gyms/kantoGyms.js';
import {prepareGymLeader,prepareGymOpponent,gymTrainedMoves,gymPokemonTraining,gymOpponentRanks,GYM_LEADER_TITLE} from '../src/gyms/gymTactics.js';
import {trainerTotals} from '../src/stats/trainer.js';
import {pokemonFinalStats,pokemonMasteryStats} from '../src/stats/pokemon.js';
import {applyArenaSetStats} from '../src/stats/arenaSet.js';
import {kantoPokemonFormProfile} from '../src/catalog/kantoMegaForms.js';
import type {KantoMegaFormId} from '../src/catalog/kantoMegaForms.js';
import {compatibleSpeciesMachines} from '../src/catalog/kantoMachineCompatibility.js';
import {executableMachineMove} from '../src/combat/machineLessonCatalog.js';
import {onlineNativeLevelMoves} from '../src/combat/onlineNativeLevelMoves.js';
import type {KantoMove} from '../src/combat/kantoBattle.js';
import {createGymBattleState} from '../src/gyms/gymBattleState.js';
import type {GymBattleState,GymFighterState} from '../src/gyms/gymBattleState.js';
import {gymChooseAiAction} from '../src/gyms/gymAiTurn.js';
import {resolveGymTurn} from '../src/gyms/gymTurn.js';
import {KANTO_LEAGUE,prepareLeagueOpponent,startLeagueAttempt,stepLeagueAttempt,advanceLeagueAttempt} from '../src/league/kantoLeague.js';

type Trio<T>=readonly [T,T,T];
const candidates=[
 {name:'Lorelei',trainer:88,profile:2,team:[[87,85],[91,86],[131,88]]},
 {name:'Bruno',trainer:90,profile:8,team:[[95,87],[106,89],[68,90]]},
 {name:'Agatha',trainer:93,profile:5,team:[[42,89],[93,91],[94,93]]},
 {name:'Lance',trainer:96,profile:8,team:[[130,92],[142,94],[149,96]]},
 {name:'Blue',trainer:100,profile:8,team:[[59,96],[103,98],[9,100]]}
] as const;
const badges=KANTO_GYMS.map(g=>({id:g.id,stats:g.badgeStats}));
function trainer(level:number,profile:number,isPlayer:boolean){
 const npc=prepareGymLeader({...KANTO_GYMS[profile-1]!,trainerLevel:level});
 return trainerTotals({manual:npc.manual,equipment:npc.equipment,badges,activeTitle:isPlayer?KANTO_GYM_MASTER_TITLE_STATS:GYM_LEADER_TITLE.stats});
}
function combatant(id:number,level:number,totals:ReturnType<typeof trainer>):Combatant{
 const s=kantoSpecies(id)!;
 const moves=gymTrainedMoves(id,level,undefined,true);
 const ranks=gymOpponentRanks(id,level,moves);
 const manual=gymPokemonTraining(id,level,moves);
 expect(moves.length).toBeGreaterThan(0);
 expect(moves.length).toBeLessThanOrEqual(4);
 return {speciesId:id,name:s.name,level,types:s.types,stats:pokemonFinalStats(s.base,level,manual,totals,100),move:moves[0]!,moves,rank:ranks[moves[0]!.name]??0,ranks,affinity:100};
}
const foes=candidates.map(c=>{
 const totals=trainer(c.trainer,c.profile,false);
 return c.team.map(([id,level])=>combatant(id,level,totals)) as unknown as Trio<Combatant>;
});
const giovanni=prepareGymOpponent(KANTO_GYMS[7]!,true).team;
function resolve(initial:GymBattleState,seed:number){
 let state=initial;
 for(let i=0;i<512&&state.outcome==='ongoing';i++){
  const result=resolveGymTurn(state,gymChooseAiAction(state,'player'),gymChooseAiAction(state,'leader'),seed);
  if(result.status!=='applied')throw Error('Ação ilegal da IA: '+result.reason);
  state=result.state;seed=result.seedAfter;
 }
 if(state.outcome==='ongoing')throw Error('Limite de iterações do laboratório excedido');
 return {state,seed};
}
type Policy='persistent-status'|'clear-status'|'recover-25'|'recover-50'|'recover-75'|'recover-100';
const recovery=(policy:Policy)=>policy==='recover-25'?25:policy==='recover-50'?50:policy==='recover-75'?75:policy==='recover-100'?100:0;
const restored=(remaining:number,max:number,percent:number)=>Math.min(max,remaining+Math.floor(max*percent/100));
function carry(initial:GymBattleState,previous:GymBattleState,policy:Policy):GymBattleState{
 if(previous.outcome!=='player-win')throw Error('Avanço inválido');
 const fighters=initial.player.fighters.map((f,i)=>{
  const old=previous.player.fighters[i]!;
  if(old.uid!==f.uid||old.combatant.speciesId!==f.combatant.speciesId)throw Error('Equipe modificada');
  const percent=recovery(policy);
  return {...f,hp:old.hp===0?0:restored(old.hp,f.combatant.stats.hp,percent),sp:old.hp===0?old.sp:restored(old.sp,f.maxSp,percent),
   ...(policy==='persistent-status'?{status:old.status,sleepActions:old.sleepActions??0,...(old.toxicStage!==undefined?{toxicStage:old.toxicStage}:{})}:{})};
 }) as unknown as Trio<GymFighterState>;
 const activeIndex=fighters.findIndex(f=>f.hp>0);
 if(activeIndex<0)throw Error('Nenhum sobrevivente');
 for(let i=0;i<3;i++){
  const old=previous.player.fighters[i]!;
  expect(fighters[i]!.hp).toBe(old.hp===0?0:restored(old.hp,old.combatant.stats.hp,recovery(policy)));
  expect(fighters[i]!.sp).toBe(old.hp===0?old.sp:restored(old.sp,old.maxSp,recovery(policy)));
 }
 return {...initial,player:{...initial.player,fighters,activeIndex}};
}
function run(team:Trio<Combatant>,seed:number,policy:Policy){
 const slots=team.map((combatant,i)=>({uid:i+1,combatant})) as unknown as Trio<{uid:number;combatant:Combatant}>;
 let previous:GymBattleState|undefined;
 let cleared=0;
 for(const opponent of foes){
  const opening=createGymBattleState(slots,opponent);
  const next=resolve(previous?carry(opening,previous,policy):opening,seed);
  seed=next.seed;previous=next.state;
  if(previous.outcome!=='player-win')break;
  cleared++;
 }
 return cleared;
}
type Build={id:number;form?:KantoMegaFormId;preferred:readonly string[]};
function endgameCombatant(build:Build,totals:ReturnType<typeof trainer>,bonus:0|10):Combatant{
 const level=100,p=kantoPokemonFormProfile(build.id,build.form);
 if(!p)throw Error('Forma incompatível');
 const available=new Map<string,KantoMove>(onlineNativeLevelMoves(build.id,level).map(e=>[e.move.name,e.move]));
 for(const tm of compatibleSpeciesMachines(build.id)){
  const move=executableMachineMove(tm.moveName);
  if(move)available.set(move.name,move);
 }
 const selected:KantoMove[]=[];
 for(const name of build.preferred){
  const move=available.get(name);
  if(move&&!selected.some(m=>m.name===name))selected.push(move);
  if(selected.length===4)break;
 }
 for(const move of gymTrainedMoves(build.id,level,undefined,true)){
  if(selected.length===4)break;
  if(!selected.some(m=>m.name===move.name))selected.push(move);
 }
 expect(selected.length).toBe(4);
 expect(selected.every(m=>available.has(m.name))).toBe(true);
 const manual=gymPokemonTraining(build.id,level,selected),ranks=gymOpponentRanks(build.id,level,selected);
 const stats=applyArenaSetStats(pokemonMasteryStats(pokemonFinalStats(p.base,level,manual,totals,100),3),bonus,true);
 return {speciesId:build.id,...(build.form?{megaForm:build.form}:{}),name:p.name,level,types:p.types,stats,move:selected[0]!,moves:selected,rank:ranks[selected[0]!.name]??0,ranks,affinity:100};
}
const endgame:readonly {name:string;builds:Trio<Build>}[]=[
 {name:'Iniciais Mega',builds:[
  {id:6,form:'charizard-mega-y',preferred:['flamethrower','dragon-claw','brick-break','rest']},
  {id:3,form:'venusaur-mega',preferred:['giga-drain','sludge-bomb','synthesis','rest']},
  {id:9,form:'blastoise-mega',preferred:['hydro-pump','ice-beam','brick-break','rest']}]},
 {name:'Dragão e cobertura',builds:[
  {id:149,preferred:['dragon-claw','earthquake','thunderbolt','ice-beam']},
  {id:131,preferred:['ice-beam','thunderbolt','psychic','rest']},
  {id:135,preferred:['thunderbolt','shadow-ball','double-kick','rest']}]},
 {name:'Lendários',builds:[
  {id:144,preferred:['ice-beam','aerial-ace','reflect','rest']},
  {id:145,preferred:['thunderbolt','drill-peck','light-screen','rest']},
  {id:150,preferred:['psychic','thunderbolt','ice-beam','recover']}]}
];
describe('LIGA01 — proposta de balanceamento, sem alteração no jogo',()=>{
 it('usa elenco, atributos e golpes executáveis do motor atual',()=>{
  expect(foes).toHaveLength(5);
  expect(candidates.every((c,i)=>c.trainer>84&&(i===0||c.trainer>candidates[i-1]!.trainer))).toBe(true);
  console.info('LIGA01_ELENCO '+JSON.stringify(candidates.map((c,i)=>({name:c.name,trainer:c.trainer,team:foes[i]!.map(p=>({name:p.name,level:p.level,stats:p.stats,moves:p.moves?.map(m=>({name:m.name,rank:p.ranks?.[m.name]??0}))}))}))));
 });
 it('compara Giovanni e a sequência de cinco confrontos sem cura de HP/SP',()=>{
  const rows=[];
  for(const [name,ids] of [['Iniciais',[6,3,9]],['Cobertura',[131,135,65]]] as const){
   for(const level of [86,92,100]){
    const totals=trainer(level,8,true);
    const team=ids.map(id=>combatant(id,level,totals)) as unknown as Trio<Combatant>;
    const slots=team.map((combatant,i)=>({uid:i+1,combatant})) as unknown as Trio<{uid:number;combatant:Combatant}>;
    let baseline=0;
    const persistent=Array<number>(6).fill(0),clear=Array<number>(6).fill(0);
    for(let i=0;i<8;i++){
     const seed=(Math.imul(i+1,2654435761)>>>0);
     if(resolve(createGymBattleState(slots,giovanni),seed).state.outcome==='player-win')baseline++;
     const a=run(team,seed,'persistent-status'),b=run(team,seed,'clear-status');
     persistent[a]=(persistent[a]??0)+1;clear[b]=(clear[b]??0)+1;
    }
    expect(persistent.reduce((a,b)=>a+b,0)).toBe(8);
    expect(clear.reduce((a,b)=>a+b,0)).toBe(8);
    rows.push({team:name,level,giovanniWins:baseline,persistent,clear});
   }
  }
  // Histograms: index = number of consecutive members defeated (0..5).
  // A low win rate is a finding, not a failing invariant or a fabricated success.
  console.info('LIGA01_RESULTADO '+JSON.stringify(rows));
 },120_000);
 it('compara recuperação limitada e equipes de endgame sem reviver KO',()=>{
  const rows=[];
  for(const [name,ids] of [['Iniciais',[6,3,9]],['Cobertura',[131,135,65]],['Dragão e cobertura',[149,131,135]],['Lendários',[144,145,150]]] as const){
   const level=100,totals=trainer(level,8,true);
   const team=ids.map(id=>combatant(id,level,totals)) as unknown as Trio<Combatant>;
   for(const policy of ['clear-status','recover-25','recover-50','recover-75'] as const){
    const histogram=Array<number>(6).fill(0);
    for(let i=0;i<16;i++){
     const seed=(Math.imul(i+1,2654435761)>>>0);
     const n=run(team,seed,policy);histogram[n]=(histogram[n]??0)+1;
    }
    expect(histogram.reduce((a,b)=>a+b,0)).toBe(16);
    rows.push({team:name,level,policy,histogram});
   }
  }
  console.info('LIGA01_RECUPERACAO '+JSON.stringify(rows));
 },120_000);
 it('LIGA02 reproduz exatamente o catálogo e a política de 75% testados',()=>{
  expect(KANTO_LEAGUE.map(e=>prepareLeagueOpponent(e.id))).toEqual(foes);
  const {builds}=endgame[0]!;
  const team=builds.map(b=>endgameCombatant(b,trainer(100,8,true),0)) as unknown as Trio<Combatant>;
  const slots=team.map((combatant,i)=>({uid:i+1,combatant})) as unknown as Trio<{uid:number;combatant:Combatant}>;
  let champions=0;
  for(let i=0;i<32;i++){
   const seed=(Math.imul(i+1,2654435761)>>>0);
   let a=startLeagueAttempt(KANTO_GYMS.map(g=>g.id),slots,seed);
   for(let j=0;j<2560;j++){
    if(a.phase==='battle')a=stepLeagueAttempt(a).attempt;
    else if(a.phase==='between')a=advanceLeagueAttempt(a);
    else break;
   }
   expect(['defeated','champion']).toContain(a.phase);
   expect(a.cleared.length).toBe(run(team,seed,'recover-75'));
   if(a.phase==='champion'){champions++;expect(a.cleared.length).toBe(5);}
  }
  expect(champions).toBeGreaterThan(0);
 },120_000);
 it('mede preparação endgame legal: TMs, Mega, maestria e conjunto Arena',()=>{
  const totals=trainer(100,8,true),rows=[];
  for(const {name,builds} of endgame){
   for(const bonus of [0,10] as const){
    const team=builds.map(b=>endgameCombatant(b,totals,bonus)) as unknown as Trio<Combatant>;
    for(const policy of ['clear-status','recover-25','recover-50','recover-75','recover-100'] as const){
     const histogram=Array<number>(6).fill(0);
     for(let i=0;i<32;i++){
      const seed=(Math.imul(i+1,2654435761)>>>0);
      const n=run(team,seed,policy);histogram[n]=(histogram[n]??0)+1;
     }
     expect(histogram.reduce((a,b)=>a+b,0)).toBe(32);
     rows.push({team:name,bonus,policy,histogram,moves:team.map(p=>({name:p.name,moves:p.moves?.map(m=>m.name)}))});
    }
   }
  }
  console.info('LIGA01_ENDGAME '+JSON.stringify(rows));
 },120_000);
});
