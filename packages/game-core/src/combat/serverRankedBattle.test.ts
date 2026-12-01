import {prepareRewardJournal} from '../legacy/rewardEvents.js';
import {applyOnlineTrainerLoadout} from '../inventory/serverInventory.js';
import {onlineMasteryProjection,applyOnlineResearch} from '../progression/serverMastery.js';
import {describe,it,expect} from 'vitest';
import {prepareRankedBattle,prepareRankedTeam,resolvePreparedRankedBattle} from './serverRankedBattle.js';
import {canonicalOnlineGymPreparation} from './serverGymPreparation.js';
import {zeroStats,STATS} from '../stats/types.js';
import {createOnlineArenaGear} from '../inventory/onlineOwnership.js';
import {ARENA_LEGENDARY_TEMPLATES} from '../shop/arenaGearCatalog.js';
import {GYM_MAX_TURNS} from '../gyms/gymTurn.js';
const fixture=(level=20)=>({
 version:1,mode:'normal',wins:0,seen:[4,7,25],badges:[],
 trainer:{level:1,xp:0,manual:zeroStats(),equipped:{} as Record<string,string>,title:'aprendiz'},
 roster:[{uid:1,pokemonId:4,level,affinity:0,manual:zeroStats(),moveName:'scratch',equippedMoveNames:['scratch','ember','growl'],upgrades:{}},
 {uid:2,pokemonId:7,level,affinity:0,manual:zeroStats(),moveName:'tackle',equippedMoveNames:['tackle','water-gun','tail-whip'],upgrades:{}},
 {uid:3,pokemonId:25,level,affinity:0,manual:zeroStats(),moveName:'thunder-shock',equippedMoveNames:['thunder-shock','quick-attack','growl'],upgrades:{}},
 {uid:4,pokemonId:4,level,affinity:0,manual:zeroStats(),moveName:'scratch',equippedMoveNames:['scratch','ember','growl'],upgrades:{}}],
 team:[1,2,3],competitiveTeam:[4,3,2],nextUid:5,expedition:null,
 inventory:{version:1,gear:[] as unknown[],extraBagSlots:0}
});
const seed=(n:number,round:number)=>(Math.imul(n+round*7919,2654435761)>>>0);
describe('PVP02 private ranked automatic engine',()=>{
 it('requires three distinct owned UIDs, independent of adventure lineup',()=>{
  const a=fixture(),before=JSON.stringify(a);
  expect(prepareRankedTeam(a)?.map(p=>p.uid)).toEqual([4,3,2]);
  expect(canonicalOnlineGymPreparation(a)?.teamUids).toEqual([1,2,3]);
  expect(prepareRankedTeam({...a,competitiveTeam:[1,1,2]})).toBeNull();
  expect(prepareRankedTeam({...a,competitiveTeam:[1,2,99]})).toBeNull();
  expect(prepareRankedTeam({...a,competitiveTeam:[1,2]})).toBeNull();
  expect(prepareRankedTeam({...a,competitiveTeam:undefined})).toBeNull();
  expect(JSON.stringify(a)).toBe(before);
 });
 it('applies arena set to all competitive members, even outside adventure team',()=>{
  const a=fixture();a.trainer.level=100;
  const gear=ARENA_LEGENDARY_TEMPLATES.slice(0,3).map((t,i)=>createOnlineArenaGear('01234567-89ab-4cde-8fab-'+String(i+1).padStart(12,'0'),'arena-legendary-'+t.slot,['hp','attack','defense','speed'])!);
  a.inventory.gear=gear;a.trainer.equipped=Object.fromEntries(gear.map(g=>[g.slot,g.id]));
  const team=prepareRankedTeam(a)!;
  expect(team).toHaveLength(3);
  const adventure=canonicalOnlineGymPreparation(a)!;
  for(const stat of STATS)expect(team[0].combatant.stats[stat]).toBe(adventure.player[0].combatant.stats[stat]);
 });
 it('replays identically, preserves both accounts, and bounds HP, SP and replacement rounds',()=>{
  const a=fixture(),b=fixture();b.competitiveTeam=[2,1,3];
  const before=JSON.stringify([a,b]),start=prepareRankedBattle(a,b)!;
  expect(start.player.fighters.map(f=>f.uid)).toEqual([4,3,2]);
  expect(start.leader.fighters.map(f=>f.uid)).toEqual([2,1,3]);
  const replay=()=>resolvePreparedRankedBattle(start,r=>seed(5,r));
  const result=replay();expect(result.status).toBe('ok');
  if(result.status!=='ok')throw Error(result.status);
  expect(replay()).toEqual(result);
  expect(result.turns).toBeLessThanOrEqual(GYM_MAX_TURNS);
  expect(result.log.length).toBe(result.frames.length);
  expect(result.snapshots.length).toBe(result.frames.length);
  expect(result.actions.length).toBeLessThanOrEqual(GYM_MAX_TURNS+4);
  expect(result.final.outcome).not.toBe('ongoing');
  for(const s of [...result.snapshots,result.final])for(const side of ['player','leader'] as const)
   for(const f of s[side].fighters){expect(f.hp).toBeGreaterThanOrEqual(0);expect(f.hp).toBeLessThanOrEqual(f.combatant.stats.hp);expect(f.sp).toBeGreaterThanOrEqual(0);expect(f.sp).toBeLessThanOrEqual(f.maxSp);}
  expect(JSON.stringify([a,b])).toBe(before);
  expect(resolvePreparedRankedBattle(start,()=>-1).status).toBe('invalid-seed');
 });
 it('stronger real progression wins from either side across mirrored trials',()=>{
  const strong=fixture(100),weak=fixture(20);
  const a=prepareRankedBattle(strong,weak)!,b=prepareRankedBattle(weak,strong)!;
  for(let n=1;n<=8;n++){
   expect(resolvePreparedRankedBattle(a,r=>seed(n,r))).toMatchObject({status:'ok',outcome:'win'});
   expect(resolvePreparedRankedBattle(b,r=>seed(n,r))).toMatchObject({status:'ok',outcome:'loss'});
  }
 });
});

describe('PVP03 competitive team persistence',()=>{
 const raw=()=>{
  const a=fixture();
  return {...a,name:'Test',coins:0,losses:0,roster:a.roster.map(p=>({...p,xp:0})),ballPocket:{version:1,quantities:{}},evolutionStones:{}};
 };
 it('only accepts distinct owned UIDs, preserves adventure and supports incomplete setup',()=>{
  const a=raw(),before=JSON.stringify(a);
  expect(prepareRewardJournal(before)).not.toBeNull();
  for(const uids of [[4,4],[99],[1,2,3,4],['1']])expect(applyOnlineTrainerLoadout(before,{kind:'competitive-team',uids}).status).not.toBe('ok');
  const result=applyOnlineTrainerLoadout(before,{kind:'competitive-team',uids:[2,4]});
  expect(result.status).toBe('ok');
  if(result.status!=='ok')throw Error(result.status);
  expect(JSON.parse(result.raw)).toEqual({...a,competitiveTeam:[2,4]});
  expect(prepareRankedTeam(JSON.parse(result.raw))).toBeNull();
  expect(applyOnlineTrainerLoadout(result.raw,{kind:'competitive-team',uids:[]}).status).toBe('ok');
  expect(prepareRewardJournal(JSON.stringify({...a,competitiveTeam:[99]}))).toBeNull();
 });
 it('protects competitive-only member from research',()=>{
  const a=raw(),before=JSON.stringify(a);
  expect(onlineMasteryProjection(before)?.pokemon.find(p=>p.uid===4)?.blocked).toBe('team');
  expect(applyOnlineResearch(before,{kind:'send',uids:[4]},1000).status).not.toBe('ok');
 });
});
