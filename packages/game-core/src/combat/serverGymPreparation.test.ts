import type {OnlineInventory} from '../inventory/onlineOwnership.js';
import {describe,expect,it} from 'vitest';
import {
  canonicalOnlineGymTrainerBonuses,canonicalOnlineGymEquippedMoves,
  canonicalOnlineGymPreparation,canonicalOnlineGymOpeningState,canonicalOnlineOwnedCombatant
} from './serverGymPreparation.js';
import {executableMachineMove} from './machineLessonCatalog.js';
import {onlineNativeLevelMoves} from './onlineNativeLevelMoves.js';
import {prepareRankedTeam} from './serverRankedBattle.js';
import {regionalNativeMoves} from './serverInheritedMoves.js';
import {createOnlineArenaGear} from '../inventory/onlineOwnership.js';
import {ARENA_LEGENDARY_TEMPLATES} from '../shop/arenaGearCatalog.js';
import {pokemonFinalStats,pokemonMasteryStats} from '../stats/pokemon.js';
import {kantoPokemonFormProfile} from '../catalog/kantoMegaForms.js';
import {STATS} from '../stats/types.js';
import {canonicalFrozenCombatants,frozenValidatedEquippedMoves} from './serverFrozenBattle.js';
import {gymPsychicLevelMoves} from '../gyms/gymPsychicMoves.js';
import {gymApplyStageBoost,gymSpecialStat,gymDisable,gymTickDisable,gymRememberSkill,gymDropAccuracy,gymAccuracyAfterEvasion} from '../gyms/gymEffects.js';
import {kantoStageBoost} from '../catalog/kantoStageBoostMoves.js';
import {kantoMoveSpCost} from '../combat/kantoSkillEnergy.js';
import {kantoExtendedHealingFraction} from '../catalog/kantoExtendedSupport.js';
import {gymEffectiveCombatant,transformGymFighter,createGymBattleState,createGymSubstitute,applyGymDirectDamage,applyGymDamage,gymSubstituteCost,switchGymPokemon,forceGymSwitch} from '../gyms/gymBattleState.js';
import {KANTO_SPECIAL_DAMAGE_MOVES} from '../catalog/kantoSpecialDamageMoves.js';
import {GYM_METRONOME_MOVES,gymMetronomeMove} from '../gyms/gymMetronome.js';
import {gymLegalTurnActions,resolveGymTurn} from '../gyms/gymTurn.js';
import {KANTO_GYMS,KANTO_GYM_MASTER_TITLE_STATS} from '../gyms/kantoGyms.js';

type Stats={hp:number;attack:number;defense:number;specialAttack:number;
  specialDefense:number;speed:number};
interface Fixture {
  version:number;mode:string;wins:number;seen:number[];badges:string[];
  trainer:{level:number;xp:number;manual:Stats;
    equipped:Record<string,string>;title:string};
  roster:Array<{uid:number;pokemonId:number;level:number;affinity:number;
    manual:Stats;moveName:string;equippedMoveNames:string[];
    upgrades:Record<string,number>}>;
  team:number[];nextUid:number;expedition:unknown;
  inventory:OnlineInventory;
  gymSession?:unknown;pendingBattle?:unknown;lastBattle?:unknown;
}
const copy=<T>(value:T):T=>JSON.parse(JSON.stringify(value)) as T;
const blank=():Stats=>({
  hp:0,attack:0,defense:0,specialAttack:0,specialDefense:0,speed:0
});
function fixture():Fixture{
  return {
    version:1,mode:'normal',wins:0,seen:[4,7,25],badges:[],
    trainer:{level:1,xp:0,manual:blank(),equipped:{},title:'aprendiz'},
    roster:[
      {uid:1,pokemonId:4,level:20,affinity:0,manual:blank(),
        moveName:'scratch',
        equippedMoveNames:['scratch','ember','growl'],upgrades:{}},
      {uid:2,pokemonId:7,level:20,affinity:0,manual:blank(),
        moveName:'tackle',
        equippedMoveNames:['tackle','water-gun','tail-whip'],upgrades:{}},
      {uid:3,pokemonId:25,level:20,affinity:0,manual:blank(),
        moveName:'thunder-shock',
        equippedMoveNames:['thunder-shock','quick-attack','growl'],upgrades:{}}
    ],
    team:[1,2,3],nextUid:4,expedition:null,inventory:{version:1,gear:[],extraBagSlots:0}
  };
}
describe('ONLINE-01C-23B2B authoritative Kanto Gym preparation',()=>{
  it('uses exactly the ordered Collection team and canonical Brock 3v3, with HP/SP per UID',()=>{
    const source=fixture();
    const result=canonicalOnlineGymOpeningState(source);
    expect(result).not.toBeNull();
    const {preparation,battle}=result!;
    expect(preparation.version).toBe(1);
    expect(preparation.gymId).toBe('boulder');
    expect(preparation.leader).toBe('Brock');
    expect(preparation.teamUids).toEqual([1,2,3]);
    expect(preparation.player.map(member=>member.uid)).toEqual([1,2,3]);
    expect(preparation.leaderTeam.map(member=>member.speciesId))
      .toEqual([74,27,95]);
    expect(preparation.trainer.totals.hp).toBe(1); // Apprentice title only.
    expect(preparation.player[0].combatant.moves?.map(m=>m.name))
      .toEqual(['scratch','ember','growl']);
    expect(battle.player.fighters.map(f=>f.uid)).toEqual([1,2,3]);
    expect(battle.leader.fighters.map(f=>f.uid)).toEqual([null,null,null]);
    expect(battle.player.fighters.map(f=>f.hp))
      .toEqual(preparation.player.map(p=>p.combatant.stats.hp));
    expect(battle.player.fighters.every(f=>f.sp===f.maxSp)).toBe(true);
    expect(battle.outcome).toBe('ongoing');
    source.team=[3,1,2];
    const reordered=canonicalOnlineGymPreparation(source)!;
    expect(reordered.teamUids).toEqual([3,1,2]);
    expect(reordered.player.map(p=>p.combatant.speciesId))
      .toEqual([25,4,7]);
    expect(source.roster).toHaveLength(3);
    expect(source.badges).toEqual([]);
  });

  it('requires owned items and uses ONLY existing catalog bonuses',()=>{
    const raw=fixture();
    const base=canonicalOnlineGymTrainerBonuses(raw)!;
    expect(base.equipment).toEqual([]);
    expect(base.activeTitle).toBe('aprendiz');
    expect(base.totals).toEqual({...blank(),hp:1});
    raw.trainer.equipped={hat:'gear-cap',gloves:'gear-gloves'};
    expect(canonicalOnlineGymTrainerBonuses(raw)).toBeNull();
    raw.inventory={version:1,extraBagSlots:0,gear:[{"id":"gear-cap","source":"drop","templateId":"cap","slot":"hat","rarity":"common","regionId":1,"requiredLevel":1,"stats":{"hp":2}},{"id":"gear-gloves","source":"drop","templateId":"gloves","slot":"gloves","rarity":"common","regionId":1,"requiredLevel":1,"stats":{"attack":2}}]};
    const owned=canonicalOnlineGymTrainerBonuses(raw)!;
    expect(owned.equipment).toEqual([
      {slot:'hat',itemId:'gear-cap'},{slot:'gloves',itemId:'gear-gloves'}
    ]);
    expect(owned.totals.hp).toBe(3);
    expect(owned.totals.attack).toBe(2);
    const copied=copy(raw);
    copied.inventory={...copied.inventory,gear:[]};
    expect(canonicalOnlineGymTrainerBonuses(copied)).toBeNull();
    copied.inventory={...copied.inventory,gear:[{"id":"gear-visor","source":"drop","templateId":"visor","slot":"hat","rarity":"common","regionId":1,"requiredLevel":1,"stats":{"speed":2}},{"id":"gear-gloves","source":"drop","templateId":"gloves","slot":"gloves","rarity":"common","regionId":1,"requiredLevel":1,"stats":{"attack":2}}]};
    expect(canonicalOnlineGymTrainerBonuses(copied)).toBeNull();
    copied.inventory=copy(raw.inventory);
    copied.trainer.equipped={hat:'coat'};
    expect(canonicalOnlineGymTrainerBonuses(copied)).toBeNull();
    copied.trainer.equipped={hat:'not-a-real-item'};
    expect(canonicalOnlineGymTrainerBonuses(copied)).toBeNull();
    copied.trainer.equipped={other:'cap'};
    expect(canonicalOnlineGymTrainerBonuses(copied)).toBeNull();
  });

  it('validates achievements, canonical gym badges and unlocked titles',()=>{
    const raw=fixture();
    raw.trainer.title='veterano';
    expect(canonicalOnlineGymTrainerBonuses(raw)).toBeNull();
    raw.wins=4;
    expect(canonicalOnlineGymTrainerBonuses(raw)?.totals.attack).toBe(2);
    raw.trainer.title='explorador';
    expect(canonicalOnlineGymTrainerBonuses(raw)).toBeNull();
    raw.seen=Array.from({length:10},(_,i)=>i+1);
    expect(canonicalOnlineGymTrainerBonuses(raw)?.totals.speed).toBe(2);
    raw.trainer.title='aprendiz';
    raw.badges=['boulder'];
    const cascade=canonicalOnlineGymPreparation(raw)!;
    expect(cascade.gymId).toBe('cascade');
    expect(cascade.trainer.badges).toEqual(['boulder']);
    expect(cascade.trainer.totals.hp).toBe(3);
    expect(cascade.trainer.totals.defense).toBe(4);
    raw.badges=['cascade'];
    expect(canonicalOnlineGymTrainerBonuses(raw)).toBeNull();
    raw.badges=['boulder','boulder'];
    expect(canonicalOnlineGymTrainerBonuses(raw)).toBeNull();
    raw.badges=KANTO_GYMS.map(g=>g.id);
    raw.trainer.title='mestre';
    const finished=canonicalOnlineGymTrainerBonuses(raw)!;
    expect(finished.totals.attack).toBeGreaterThanOrEqual(
      KANTO_GYM_MASTER_TITLE_STATS.attack!);
    expect(canonicalOnlineGymPreparation(raw)).toBeNull();
    // A complete trainer has no ninth Kanto Gym.
    raw.badges=[];
    expect(canonicalOnlineGymTrainerBonuses(raw)).toBeNull();
  });

  it('freezes ranks independently for all three members and leaves untrained slots at zero',()=>{
    const raw=fixture();
    raw.roster[0]!.upgrades={scratch:3};
    raw.roster[1]!.upgrades={'water-gun':2};
    const prepared=canonicalOnlineGymOpeningState(raw)!;
    expect(prepared.preparation.player[0].combatant.ranks).toEqual({scratch:3,ember:0,growl:0});
    expect(prepared.preparation.player[1].combatant.ranks).toEqual({tackle:0,'water-gun':2,'tail-whip':0});
    expect(prepared.battle.player.fighters[1].combatant.ranks).toEqual({tackle:0,'water-gun':2,'tail-whip':0});
    expect(prepared.preparation.player[2].combatant.ranks).toEqual({});
    raw.roster[0]!.upgrades={scratch:3,ember:2};
    expect(canonicalOnlineGymPreparation(raw)).toBeNull();
  });
  it('rank affects actual Gym turn damage only for the upgraded slot, with unchanged SP cost',()=>{
    const raw=fixture(),plain=canonicalOnlineGymOpeningState(raw)!;
    raw.roster[0]!.upgrades={ember:3};
    const ranked=canonicalOnlineGymOpeningState(raw)!;
    const basic={kind:'basic'} as const;
    const hit=(battle:typeof plain.battle,action:Parameters<typeof resolveGymTurn>[1],seed:number)=>{
      const result=resolveGymTurn(battle,action,basic,seed);
      if(result.status!=='applied')throw Error('expected applied Gym turn');
      return {damage:battle.leader.fighters[0]!.hp-result.state.leader.fighters[0]!.hp,
        sp:result.state.player.fighters[0]!.sp};
    };
    let improved=0;
    for(let seed=1;seed<=32;seed++){
      const action={kind:'move',moveName:'ember'} as const;
      const a=hit(plain.battle,action,seed),b=hit(ranked.battle,action,seed);
      expect(b.damage).toBeGreaterThanOrEqual(a.damage);
      expect(b.sp).toBe(a.sp);
      if(b.damage>a.damage)improved++;
      for(const other of [basic,{kind:'move',moveName:'scratch'} as const]){
        expect(hit(ranked.battle,other,seed)).toEqual(hit(plain.battle,other,seed));
      }
    }
    expect(improved).toBeGreaterThan(0);
  });
  it('blocks arbitrary stats, future/TM/foreign moves, duplicate UIDs and unearned ranks',()=>{
    const raw=fixture();
    expect(canonicalOnlineGymEquippedMoves(25,20,
      ['thunder-shock','quick-attack'])?.length).toBe(2);
    expect(canonicalOnlineGymEquippedMoves(25,1,
      ['thunder-shock','quick-attack'])).toBeNull();
    expect(canonicalOnlineGymEquippedMoves(25,20,
      ['hydro-pump'])).toBeNull();
    expect(canonicalOnlineGymEquippedMoves(25,20,
      ['thunder-shock','thunder-shock'])).toBeNull();
    const make=(edit:(obj:ReturnType<typeof fixture>)=>void)=>{
      const p=copy(raw);edit(p);
      return canonicalOnlineGymPreparation(p);
    };
    expect(make(p=>{p.team=[1,2]})).toBeNull();
    expect(make(p=>{p.team=[1,1,3]})).toBeNull();
    expect(make(p=>{p.team=[1,2,99]})).toBeNull();
    expect(make(p=>{p.roster[1]!.uid=1})).toBeNull();
    expect(make(p=>{p.roster[1]!.manual.attack=40})).toBeNull();
    expect(make(p=>{p.trainer.manual.attack=40})).toBeNull();
    expect(make(p=>{p.roster[1]!.upgrades={'tackle':4}})).toBeNull();
    expect(make(p=>{p.roster[1]!.equippedMoveNames=['tackle','hydro-pump']}))
      .toBeNull();
    expect(make(p=>{p.roster[1]!.equippedMoveNames=['tackle','tackle']}))
      .toBeNull();
    expect(make(p=>{p.expedition={startedAt:1}})).toBeNull();
    expect(make(p=>{p.gymSession={id:'forged'}})).toBeNull();
    expect(make(p=>{p.pendingBattle={regionId:1}})).toBeNull();
    expect(make(p=>{p.lastBattle={captureStatus:'available'}})).toBeNull();
  });
});


describe('D6B — shared online Collection move legality',()=>{
  it('accepts every valid regional slot with identical move data at every species and level',()=>{
    const mismatches:string[]=[];
    for(let species=1;species<=151;species++)for(let level=1;level<=100;level++){
      const names=[...regionalNativeMoves(species,level).keys()];
      for(let i=0;i<names.length;i+=4){
        const slots=names.slice(i,i+4);
        const regional=frozenValidatedEquippedMoves(species,level,slots);
        if(!regional)continue;
        const gym=canonicalOnlineGymEquippedMoves(species,level,slots);
        if(JSON.stringify(gym)!==JSON.stringify(regional))mismatches.push(
          species+':'+level+':'+slots.join(','));
      }
    }
    expect(mismatches).toEqual([]);
  },60000);
  it('prepares a real trio with the previously rejected fallback slots, ranks and Gym turn',()=>{
    const raw=fixture();
    for(const [index,species,level] of [[0,12,23],[1,64,23],[2,65,71]] as const){
      const native=[...regionalNativeMoves(species,level).values()];
      const attack=native.find(m=>m.category!=='status'&&m.power>0);
      expect(attack).toBeDefined();
      expect(gymPsychicLevelMoves(species,level).some(m=>m.move.category!=='status')).toBe(true);
      raw.roster[index]={uid:index+1,pokemonId:species,level,affinity:0,
        manual:blank(),moveName:attack!.name,equippedMoveNames:[attack!.name],
        upgrades:{[attack!.name]:1}};
    }
    raw.seen=raw.roster.map(p=>p.pokemonId);
    const opening=canonicalOnlineGymOpeningState(raw);
    expect(opening).not.toBeNull();
    for(const [index,p] of raw.roster.entries()){
      expect(opening!.preparation.player[index]!.combatant.moves).toEqual(
        frozenValidatedEquippedMoves(p.pokemonId,p.level,p.equippedMoveNames));
      expect(opening!.preparation.player[index]!.combatant.ranks).toEqual(p.upgrades);
    }
    const action={kind:'move',moveName:raw.roster[0]!.moveName} as const;
    expect(resolveGymTurn(opening!.battle,action,{kind:'basic'},17).status).toBe('applied');
  });
  it('preserves existing Gym psychic level-up permission without granting foreign or NPC TM moves',()=>{
    expect(canonicalOnlineGymEquippedMoves(64,60,['psychic'])?.[0]?.name).toBe('psychic');
    expect(canonicalOnlineGymEquippedMoves(25,20,['hydro-pump'])).toBeNull();
    expect(canonicalOnlineGymEquippedMoves(109,60,['toxic'])).toBeNull();
    expect(canonicalOnlineGymEquippedMoves(64,60,['calm-mind'])).toBeNull();
    expect(canonicalOnlineGymEquippedMoves(64,60,['tackle','tackle'])).toBeNull();
  });
});

it('mastery affects only members of the mastered family, not Gym NPCs',()=>{
 const raw=fixture(),plain=canonicalOnlineGymPreparation(raw)!;
 const boosted=canonicalOnlineGymPreparation({...raw,research:{points:{'4':100}}})!;
 expect(boosted.player[0].combatant.stats).toEqual(Object.fromEntries(Object.entries(plain.player[0].combatant.stats).map(([k,v])=>[k,Math.floor(v*1.03)])));
 expect(boosted.player.slice(1)).toEqual(plain.player.slice(1));
 expect(boosted.leaderTeam).toEqual(plain.leaderTeam);
});

describe('REF02B canonical reinforcement and Arena set combat parity',()=>{
 it('uses effective affixes once, applies a flat tier to every selected team member, and agrees with frozen Region stats',()=>{
  const source=fixture();source.trainer.level=100;
  const gear=ARENA_LEGENDARY_TEMPLATES.map((t,i)=>createOnlineArenaGear('01234567-89ab-4cde-8fab-'+String(i+1).padStart(12,'0'),'arena-legendary-'+t.slot,['hp','attack','defense','speed'])!);
  source.inventory={version:1,extraBagSlots:10,gear:gear.map((g,i)=>i===0?{...g,enhancement:6}:g)};
  for(const count of [3,6,9]){
   source.trainer.equipped=Object.fromEntries(gear.slice(0,count).map(g=>[g.slot,g.id]));
   const b=canonicalOnlineGymTrainerBonuses(source)!;
   const tier=count===3?3:count===6?6:10;
   expect(b.arenaSet).toMatchObject({count,bonus:tier});
   expect(b.totals.hp).toBe(1+15*count+9);
   const gym=canonicalOnlineGymPreparation(source)!;
   for(const [index,p] of source.roster.entries()){
    const base=pokemonMasteryStats(pokemonFinalStats(kantoPokemonFormProfile(p.pokemonId,undefined)!.base,p.level,p.manual,b.totals,p.affinity),0);
    const fighter=canonicalOnlineOwnedCombatant({...source},p,b)!;
    for(const s of STATS)expect(fighter.stats[s]).toBe(base[s]+tier);
    expect(gym.player[index]?.combatant.stats).toEqual(fighter.stats);
   }
   const p=source.roster[0]!;
   const outside=canonicalOnlineOwnedCombatant({...source,team:[2,3]},p,b)!;
   for(const s of STATS)expect(outside.stats[s]).toBe(gym.player[0].combatant.stats[s]-tier);
   const snap={version:2,regionId:1,opponent:{speciesId:10,level:2},trainer:{...source.trainer,wins:source.wins,seen:source.seen,badges:source.badges,inventory:source.inventory},activePokemon:{uid:p.uid,speciesId:p.pokemonId,level:p.level,affinity:p.affinity,manual:p.manual,moveName:p.moveName,moveNames:p.equippedMoveNames,upgrades:p.upgrades}};
   expect(canonicalFrozenCombatants(snap)?.player.stats).toEqual(gym.player[0].combatant.stats);
   source.team=[2,1,3];
   const moved=canonicalOnlineGymPreparation(source)!;
   for(const s of STATS){
    expect(moved.player[0].combatant.stats[s]).toBe(gym.player[1].combatant.stats[s]);
    expect(moved.player[1].combatant.stats[s]).toBe(gym.player[0].combatant.stats[s]);
   }
   source.team=[1,2,3];
  }
  expect(source.inventory.gear[0]?.stats.hp).toBe(15);
 });
});

describe('MOVES01 natural online psychic and support coverage',()=>{
 it('unlocks exact FRLG levels across Kadabra and Alakazam without a TM',()=>{
  for(const id of [64,65]){
   expect(onlineNativeLevelMoves(id,16).map(e=>e.move.name)).toContain('confusion');
   expect(onlineNativeLevelMoves(id,20).map(e=>e.move.name)).not.toContain('psybeam');
   expect(onlineNativeLevelMoves(id,21).map(e=>e.move.name)).toContain('psybeam');
   expect(onlineNativeLevelMoves(id,22).map(e=>e.move.name)).not.toContain('reflect');
   expect(onlineNativeLevelMoves(id,23).map(e=>e.move.name)).toContain('reflect');
   expect(onlineNativeLevelMoves(id,24).map(e=>e.move.name)).not.toContain('recover');
   expect(onlineNativeLevelMoves(id,25).map(e=>e.move.name)).toContain('recover');
   expect(onlineNativeLevelMoves(id,35).map(e=>e.move.name)).not.toContain('psychic');
   expect(onlineNativeLevelMoves(id,36).map(e=>e.move.name)).toContain('psychic');
   expect(onlineNativeLevelMoves(id,100).map(e=>e.move.name)).not.toContain('trick');
  }
  expect(onlineNativeLevelMoves(64,100).map(e=>e.move.name)).not.toContain('calm-mind');
  expect(onlineNativeLevelMoves(65,32).map(e=>e.move.name)).not.toContain('calm-mind');
  expect(onlineNativeLevelMoves(65,33).map(e=>e.move.name)).toContain('calm-mind');
  expect(onlineNativeLevelMoves(63,100).map(e=>e.move.name)).toEqual(['teleport']);
  expect(frozenValidatedEquippedMoves(64,36,['tackle'])).not.toBeNull();
  expect(frozenValidatedEquippedMoves(64,35,['psychic'])).toBeNull();
  expect(frozenValidatedEquippedMoves(25,100,['psychic'])).toBeNull();
 });
 it('prepares ranked and Gym teams with the same native slots and executes a support turn',()=>{
  const raw=fixture();
  raw.roster[0]={uid:1,pokemonId:65,level:60,affinity:0,manual:blank(),moveName:'psychic',equippedMoveNames:['psychic','psybeam','reflect','calm-mind'],upgrades:{psychic:1}};
  raw.seen=[65,7,25];
  const ranked=prepareRankedTeam({...raw,competitiveTeam:[1,2,3]});
  expect(ranked?.[0].combatant.moves?.map(m=>m.name)).toEqual(raw.roster[0].equippedMoveNames);
  const opening=canonicalOnlineGymOpeningState(raw);
  expect(opening).not.toBeNull();
  expect(opening!.preparation.player[0].combatant.moves).toEqual(frozenValidatedEquippedMoves(65,60,raw.roster[0].equippedMoveNames));
  const turn=resolveGymTurn(opening!.battle,{kind:'move',moveName:'calm-mind'},{kind:'basic'},17);
  expect(turn.status).toBe('applied');
 });
});

describe('MOVES01 existing offensive effects are available by authentic level-up',()=>{
 it('unlocks the existing TM combat definitions without requiring a TM lesson',()=>{
  for(const [id,level,name] of [[131,31,'ice-beam'],[124,67,'blizzard'],[130,55,'hyper-beam'],[3,65,'solar-beam'],[25,41,'thunder'],[74,36,'earthquake'],[50,17,'dig'],[95,45,'iron-tail'],[94,45,'shadow-ball'],[106,20,'brick-break']] as const){
   const entry=onlineNativeLevelMoves(id,level).find(e=>e.move.name===name);
   expect(entry?.learnedAt).toBe(level);
   expect(entry?.move).toEqual(executableMachineMove(name));
   expect(frozenValidatedEquippedMoves(id,level,[name])?.[0]).toEqual(entry?.move);
   expect(canonicalOnlineGymEquippedMoves(id,level,[name])?.[0]).toEqual(entry?.move);
   expect(frozenValidatedEquippedMoves(id,level-1,[name])).toBeNull();
  }
  expect(frozenValidatedEquippedMoves(25,100,['earthquake'])).toBeNull();
 });
});

describe('MOVES02 stat-boost supports',()=>{
 it('unlocks eleven new support effects only at legal FRLG levels',()=>{
  for(const [id,level,name] of [[83,31,'swords-dance'],[130,50,'dragon-dance'],[15,40,'agility'],[11,1,'harden'],[7,10,'withdraw'],[72,36,'barrier'],[88,34,'acid-armor'],[143,5,'amnesia'],[106,6,'meditate'],[137,24,'sharpen'],[1,32,'growth']] as const){
   const move=onlineNativeLevelMoves(id,level).find(e=>e.move.name===name);
   expect(move?.learnedAt).toBe(level);
   expect(move?.move.category).toBe('status');
   expect(kantoStageBoost(name)).not.toBeNull();
   expect(kantoMoveSpCost(move!.move)).toBeGreaterThan(0);
   expect(frozenValidatedEquippedMoves(id,level,[name])).not.toBeNull();
   expect(frozenValidatedEquippedMoves(id,level-1,[name])).toBeNull();
  }
  expect(frozenValidatedEquippedMoves(25,100,['swords-dance'])).toBeNull();
  expect(kantoStageBoost('growth')).toEqual({specialAttackBoosts:1});
 });
 it('resolves Dragon Dance with SP, stage caps, and no permanent stat changes',()=>{
  const raw=fixture();
  raw.roster[0]={uid:1,pokemonId:130,level:60,affinity:0,manual:blank(),moveName:'hydro-pump',equippedMoveNames:['hydro-pump','dragon-dance'],upgrades:{}};
  raw.seen=[130,7,25];
  const opening=canonicalOnlineGymOpeningState(raw);
  expect(opening).not.toBeNull();
  const state=opening!.battle,before=state.player.fighters[0];
  const result=resolveGymTurn(state,{kind:'move',moveName:'dragon-dance'},{kind:'basic'},17);
  expect(result.status).toBe('applied');
  if(result.status!=='applied')throw Error('Dragon Dance turn rejected');
  const after=result.state.player.fighters[0];
  expect(after.effects?.attackBoosts).toBe(1);
  expect(after.effects?.speedBoosts).toBe(1);
  expect(after.sp).toBe(before.sp-kantoMoveSpCost(before.combatant.moves!.find(m=>m.name==='dragon-dance')!));
  expect(after.combatant.stats).toEqual(before.combatant.stats);
  expect(gymSpecialStat(100,after.effects!.speedBoosts!,0)).toBe(150);
  let capped=result.state;
  for(let i=0;i<5;i++)capped=gymApplyStageBoost(capped,'player',{attackBoosts:2,speedBoosts:2});
  expect(capped.player.fighters[0].effects?.attackBoosts).toBe(6);
  expect(capped.player.fighters[0].effects?.speedBoosts).toBe(6);
  expect(capped.player.fighters[1].effects?.attackBoosts).toBeUndefined();
  expect(before.effects?.attackBoosts).toBeUndefined();
  expect(JSON.parse(JSON.stringify(capped))).toEqual(capped);
 });
});

describe('MOVES03 Abra — TM-only attack and support before evolution',()=>{
 it('allows Teleport in slots without granting other natural attacks',()=>{
  expect(onlineNativeLevelMoves(63,100).map(e=>e.move.name)).toEqual(['teleport']);
  expect(frozenValidatedEquippedMoves(63,10,['teleport'])?.[0]?.name).toBe('teleport');
  expect(frozenValidatedEquippedMoves(63,10,['tackle'])?.[0]?.name).toBe('tackle');
 });
 it('accepts a verified Psychic and Calm Mind lesson for Abra without granting either by level',()=>{
  const lessons=[{speciesId:63,tmId:'tm29'},{speciesId:63,tmId:'tm04'}];
  const slots=['psychic','calm-mind'];
  expect(frozenValidatedEquippedMoves(63,10,slots)).toBeNull();
  const regional=frozenValidatedEquippedMoves(63,10,slots,undefined,lessons);
  expect(regional?.map(m=>m.name)).toEqual(slots);
  expect(canonicalOnlineGymEquippedMoves(63,10,slots,undefined,lessons)).toEqual(regional);
  expect(frozenValidatedEquippedMoves(63,10,['earthquake'],undefined,[{speciesId:63,tmId:'tm26'}])).toBeNull();
 });
});

describe('MOVES04 natural recovery and control',()=>{
 it('allows each of the six techniques at the authentic level with positive SP',()=>{
  for(const [id,level,name] of [[113,13,'soft-boiled'],[1,39,'synthesis'],[35,37,'moonlight'],[37,21,'confuse-ray'],[12,18,'supersonic'],[23,25,'screech']] as const){
   const move=onlineNativeLevelMoves(id,level).find(e=>e.move.name===name);
   expect(move?.learnedAt).toBe(level);
   expect(move?.move.category).toBe('status');
   expect(kantoMoveSpCost(move!.move)).toBeGreaterThan(0);
   expect(frozenValidatedEquippedMoves(id,level,[name])).not.toBeNull();
   expect(frozenValidatedEquippedMoves(id,level-1,[name])).toBeNull();
  }
  expect(onlineNativeLevelMoves(35,37).find(e=>e.move.name==='moonlight')?.move.type).toBe('normal');
  for(const name of ['moonlight','synthesis']){
   expect(kantoExtendedHealingFraction(name,null)).toBe(.5);
   expect(kantoExtendedHealingFraction(name,'sunny-day')).toBe(2/3);
   expect(kantoExtendedHealingFraction(name,'rain-dance')).toBe(.25);
   expect(kantoExtendedHealingFraction(name,'hail')).toBe(.25);
  }
  expect(kantoExtendedHealingFraction('soft-boiled','sunny-day')).toBe(.5);
 });
 it('recovers HP using the shared turn engine and rejects unnecessary healing',()=>{
  const raw=fixture();
  raw.roster[0]={uid:1,pokemonId:113,level:60,affinity:0,manual:blank(),moveName:'pound',equippedMoveNames:['pound','soft-boiled'],upgrades:{}};
  raw.seen=[113,7,25];
  const opening=canonicalOnlineGymOpeningState(raw)!;
  const state=opening.battle,before=state.player.fighters[0];
  const action={kind:'move' as const,moveName:'soft-boiled'};
  expect(gymLegalTurnActions(state,'player')).not.toContainEqual(action);
  const injured={...state,player:{...state.player,fighters:[{...before,hp:Math.floor(before.hp/2)},state.player.fighters[1],state.player.fighters[2]] as typeof state.player.fighters}};
  expect(gymLegalTurnActions(injured,'player')).toContainEqual(action);
  const turn=resolveGymTurn(injured,action,{kind:'basic'},17);
  expect(turn.status).toBe('applied');
  if(turn.status!=='applied')throw Error('Soft-Boiled rejected');
  expect(turn.state.player.fighters[0].hp).toBeGreaterThan(injured.player.fighters[0].hp);
  expect(turn.state.player.fighters[0].sp).toBe(before.sp-kantoMoveSpCost(before.combatant.moves!.find(m=>m.name==='soft-boiled')!));
 });
 it('applies confusion and defense drops through the same resolver',()=>{
  for(const [id,moveName,attack] of [[37,'confuse-ray','ember'],[23,'screech','poison-sting']] as const){
   const raw=fixture();
   raw.roster[0]={uid:1,pokemonId:id,level:60,affinity:0,manual:blank(),moveName:attack,equippedMoveNames:[attack,moveName],upgrades:{}};
   raw.seen=[id,7,25];
   const state=canonicalOnlineGymOpeningState(raw)!.battle;
   const result=resolveGymTurn(state,{kind:'move',moveName},{kind:'basic'},17);
   expect(result.status).toBe('applied');
   if(result.status!=='applied')throw Error('Control move rejected');
   const target=result.state.leader.fighters[0];
   if(moveName==='confuse-ray')expect(target.confusionTurns).toBeGreaterThan(0);
   else expect(target.effects?.defenseDrops).toBe(2);
  }
 });
});

describe('MOVES05 Disable and accuracy control',()=>{
 it('unlocks Kadabra and Alakazam control skills at FRLG levels',()=>{
  for(const id of [64,65]){
   expect(onlineNativeLevelMoves(id,1).find(e=>e.move.name==='kinesis')?.move.accuracy).toBe(80);
   expect(frozenValidatedEquippedMoves(id,17,['disable'])).toBeNull();
   expect(frozenValidatedEquippedMoves(id,18,['disable'])?.[0]?.accuracy).toBe(55);
  }
  expect(frozenValidatedEquippedMoves(16,100,['sand-attack'])).not.toBeNull();
  expect(frozenValidatedEquippedMoves(4,100,['smokescreen'])).not.toBeNull();
  expect(frozenValidatedEquippedMoves(63,100,['disable'])).toBeNull();
 });
 it('locks a real equipped skill, leaves the free basic action, expires and does not stack',()=>{
  const raw=fixture();
  const state=canonicalOnlineGymOpeningState(raw)!.battle;
  expect(gymDisable(state,'player',3)).toBe(state);
  const used=gymRememberSkill(state,'player','ember');
  const blocked=gymDisable(used,'player',3);
  expect(blocked.player.fighters[0].disabledSkill).toEqual({name:'ember',actions:3});
  expect(gymDisable(blocked,'player',5)).toBe(blocked);
  expect(gymLegalTurnActions(blocked,'player')).not.toContainEqual({kind:'move',moveName:'ember'});
  expect(gymLegalTurnActions(blocked,'player')).toContainEqual({kind:'basic'});
  const expired=gymTickDisable(gymTickDisable(gymTickDisable(blocked,'player'),'player'),'player');
  expect(expired.player.fighters[0].disabledSkill).toBeUndefined();
  expect(gymLegalTurnActions(expired,'player')).toContainEqual({kind:'move',moveName:'ember'});
  expect(JSON.parse(JSON.stringify(blocked))).toEqual(blocked);
 });
 it('caps accuracy drops and retains never-miss moves',()=>{
  let state=canonicalOnlineGymOpeningState(fixture())!.battle;
  for(let i=0;i<8;i++)state=gymDropAccuracy(state,'player');
  expect(state.player.fighters[0].effects?.accuracyDrops).toBe(6);
  expect(state.player.fighters[1].effects?.accuracyDrops).toBeUndefined();
  expect(gymAccuracyAfterEvasion('tackle',100,0,1)).toBe(75);
  expect(gymAccuracyAfterEvasion('tackle',100,3,3)).toBeCloseTo(100/3);
  expect(gymAccuracyAfterEvasion('swift',100,6,6)).toBe(100);
 });
});

describe('MOVES06 sacrifice and reactive damage',()=>{
 it('enforces the authentic levels and canonical costs of four skills',()=>{
  for(const [id,level,name] of [[74,21,'self-destruct'],[74,41,'explosion'],[107,50,'counter'],[100,49,'mirror-coat']] as const){
   expect(onlineNativeLevelMoves(id,level).find(e=>e.move.name===name)?.learnedAt).toBe(level);
   const move=frozenValidatedEquippedMoves(id,level,[name])?.[0];
   expect(move).toEqual(KANTO_SPECIAL_DAMAGE_MOVES[name]);
   expect(kantoMoveSpCost(move!)).toBeGreaterThan(0);
   expect(frozenValidatedEquippedMoves(id,level-1,[name])).toBeNull();
  }
 });
 const battle=(name:string,last=false)=>{
  const base=canonicalOnlineGymOpeningState(fixture())!.battle;
  const pc=base.player.fighters[0].combatant,lc=base.leader.fighters[0].combatant;
  const move=KANTO_SPECIAL_DAMAGE_MOVES[name]!;
  const p={...pc,move,moves:[move],rank:0,ranks:{},stats:{...pc.stats,hp:100,attack:100,speed:100,defense:100,specialDefense:100}};
  const l={...lc,move:{name:'tackle',type:'normal' as const,category:'physical' as const,power:35,accuracy:100,priority:0},rank:0,ranks:{},types:['normal' as const],stats:{...lc.stats,hp:100,attack:30,speed:10,defense:100,specialDefense:100}};
  const enemy={...l,moves:[l.move]};
  const state=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[enemy,enemy,enemy]);
  if(!last)return state;
  return {...state,player:{...state.player,fighters:[state.player.fighters[0],{...state.player.fighters[1],hp:0},{...state.player.fighters[2],hp:0}] as typeof state.player.fighters},leader:{...state.leader,fighters:[{...state.leader.fighters[0],hp:1},{...state.leader.fighters[1],hp:0},{...state.leader.fighters[2],hp:0}] as typeof state.leader.fighters}};
 };
 it('sacrifice with both last fighters knocked out is a draw',()=>{
  const state=battle('explosion',true);
  const result=resolveGymTurn(state,{kind:'move',moveName:'explosion'},{kind:'basic'},17);
  expect(result.status).toBe('applied');
  if(result.status!=='applied')throw Error('Explosion rejected');
  expect(result.state.outcome).toBe('draw');
  expect(result.state.player.fighters[0].hp).toBe(0);
  expect(result.state.leader.fighters[0].hp).toBe(0);
  expect(result.state.player.fighters[0].sp).toBe(state.player.fighters[0].sp-kantoMoveSpCost(KANTO_SPECIAL_DAMAGE_MOVES.explosion!));
 });
 it('Counter returns twice actual physical HP loss; Mirror Coat fails against physical damage',()=>{
  for(const name of ['counter','mirror-coat']){
   const state=battle(name);
   const result=resolveGymTurn(state,{kind:'move',moveName:name},{kind:'basic'},17);
   expect(result.status).toBe('applied');
   if(result.status!=='applied')throw Error('Reactive move rejected');
   const taken=state.player.fighters[0].hp-result.state.player.fighters[0].hp;
   expect(taken).toBeGreaterThan(0);
   expect(result.state.leader.fighters[0].hp).toBe(100-(name==='counter'?Math.min(100,taken*2):0));
  }
 });
});

describe('MOVES07 Substitute',()=>{
 it('learns only at the canonical level and pays a positive SP cost',()=>{
  const move=frozenValidatedEquippedMoves(122,8,['substitute'])?.[0];
  expect(move?.name).toBe('substitute');
  expect(kantoMoveSpCost(move!)).toBeGreaterThan(0);
  expect(frozenValidatedEquippedMoves(122,7,['substitute'])).toBeNull();
  expect(frozenValidatedEquippedMoves(63,100,['substitute'])).toBeNull();
 });
 it('costs a quarter of max HP, absorbs direct hits without overflow, and is removed on switching',()=>{
  const state=canonicalOnlineGymOpeningState(fixture())!.battle;
  const original=state.player.fighters[0],cost=gymSubstituteCost(original);
  const protectedState=createGymSubstitute(state,'player');
  expect(protectedState.player.fighters[0].hp).toBe(original.hp-cost);
  expect(protectedState.player.fighters[0].substituteHp).toBe(cost);
  expect(createGymSubstitute(protectedState,'player')).toBe(protectedState);
  const partial=applyGymDirectDamage(protectedState,'player',1);
  expect(partial.player.fighters[0].substituteHp).toBe(cost-1);
  const broken=applyGymDirectDamage(partial,'player',cost*2);
  expect(broken.player.fighters[0].substituteHp).toBeUndefined();
  expect(broken.player.fighters[0].hp).toBe(original.hp-cost);
  expect(applyGymDirectDamage(broken,'player',1).player.fighters[0].hp).toBe(original.hp-cost-1);
  expect(applyGymDamage(protectedState,'player',1).player.fighters[0].hp).toBe(original.hp-cost-1);
  const switched=switchGymPokemon(protectedState,'player',1);
  expect(switched.status).toBe('applied');
  expect(switched.state.player.fighters[0].substituteHp).toBeUndefined();
  expect(forceGymSwitch(protectedState,'player',1).player.fighters[0].substituteHp).toBeUndefined();
  const low=applyGymDamage(state,'player',original.hp-cost);
  expect(createGymSubstitute(low,'player')).toBe(low);
 });
 it('executes the move in a shared turn and redirects a direct attack to the substitute',()=>{
  const base=canonicalOnlineGymOpeningState(fixture())!.battle;
  const move=frozenValidatedEquippedMoves(122,8,['substitute'])![0]!;
  const pc=base.player.fighters[0].combatant,lc=base.leader.fighters[0].combatant;
  const p={...pc,move,moves:[move],rank:0,ranks:{},stats:{...pc.stats,hp:100,defense:1000,speed:1000}};
  const l={...lc,move:{name:'tackle',type:'normal' as const,category:'physical' as const,power:40,accuracy:100,priority:0},rank:0,ranks:{},stats:{...lc.stats,attack:1,speed:1}};
  const enemy={...l,moves:[l.move]};
  const state=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[enemy,enemy,enemy]);
  const action={kind:'move' as const,moveName:'substitute'};
  const result=resolveGymTurn(state,action,{kind:'basic'},17);
  expect(result.status).toBe('applied');
  if(result.status!=='applied')throw Error('Substitute rejected');
  const after=result.state.player.fighters[0];
  expect(after.hp).toBe(75);
  expect(after.sp).toBe(state.player.fighters[0].sp-kantoMoveSpCost(move));
  expect(after.substituteHp).toBeGreaterThan(0);
  expect(after.substituteHp).toBeLessThan(25);
  expect(gymLegalTurnActions(result.state,'player')).not.toContainEqual(action);
 });
});

describe('MOVES08 Transform',()=>{
 it('unlocks Ditto level 1 and Mew level 10 without teaching Abra',()=>{
  expect(frozenValidatedEquippedMoves(132,1,['transform'])?.[0]?.name).toBe('transform');
  expect(frozenValidatedEquippedMoves(151,9,['transform'])).toBeNull();
  expect(frozenValidatedEquippedMoves(151,10,['transform'])?.[0]?.name).toBe('transform');
  expect(frozenValidatedEquippedMoves(63,100,['transform'])).toBeNull();
 });
 const setup=()=>{
  const base=canonicalOnlineGymOpeningState(fixture())!.battle;
  const source=base.player.fighters[0].combatant,target=base.leader.fighters[0].combatant;
  const move=frozenValidatedEquippedMoves(132,1,['transform'])![0]!;
  const ditto={...source,speciesId:132,name:'Ditto',level:100,types:['normal'],move,moves:[move],rank:0,ranks:{},stats:{...source.stats,hp:100,speed:1000,defense:100}};
  const enemy={...target,stats:{...target.stats,speed:1,attack:1},rank:0,ranks:{}};
  return createGymBattleState([{uid:1,combatant:ditto},{uid:2,combatant:source},{uid:3,combatant:source}],[enemy,enemy,enemy]);
 };
 it('copies types, non-HP stats and slots without copying identity, HP, SP or ranks; clears on switch',()=>{
  const state=setup(),own=state.player.fighters[0],foe=state.leader.fighters[0];
  const next=transformGymFighter(state,'player'),after=next.player.fighters[0];
  expect(after.combatant).toBe(own.combatant);
  expect(after.hp).toBe(own.hp);
  expect(after.sp).toBe(own.sp);
  expect(after.maxSp).toBe(own.maxSp);
  const view=gymEffectiveCombatant(after);
  expect(view.speciesId).toBe(132);
  expect(view.level).toBe(own.combatant.level);
  expect(view.stats).toEqual({...foe.combatant.stats,hp:own.combatant.stats.hp});
  expect(view.types).toEqual(foe.combatant.types);
  expect(view.moves).toEqual(foe.combatant.moves??[foe.combatant.move]);
  expect(view.ranks).toEqual({});
  expect(after.transformation?.copiedSpeciesId).toBe(foe.combatant.speciesId);
  expect(transformGymFighter(next,'player')).toBe(next);
  expect(gymLegalTurnActions(next,'player')).not.toContainEqual({kind:'move',moveName:'transform'});
  expect(switchGymPokemon(next,'player',1).state.player.fighters[0].transformation).toBeUndefined();
  expect(forceGymSwitch(next,'player',1).player.fighters[0].transformation).toBeUndefined();
  expect(transformGymFighter(createGymSubstitute(state,'leader'),'player').player.fighters[0].transformation).toBeUndefined();
 });
 it('executes Transform as a paid turn and offers copied legal skills',()=>{
  const state=setup(),before=state.player.fighters[0];
  const result=resolveGymTurn(state,{kind:'move',moveName:'transform'},{kind:'basic'},17);
  expect(result.status).toBe('applied');
  if(result.status!=='applied')throw Error('Transform rejected');
  const after=result.state.player.fighters[0];
  expect(after.transformation).toBeDefined();
  expect(after.sp).toBe(before.sp-kantoMoveSpCost(before.combatant.move));
  expect(after.combatant).toBe(before.combatant);
  expect(gymLegalTurnActions(result.state,'player').some(a=>a.kind==='move'&&a.moveName!=='transform')).toBe(true);
 });
});

describe('MOVES09 Metronome',()=>{
 it('unlocks only natural FRLG learners at their levels',()=>{
  expect(frozenValidatedEquippedMoves(35,28,['metronome'])).toBeNull();
  expect(frozenValidatedEquippedMoves(35,29,['metronome'])?.[0]?.name).toBe('metronome');
  expect(frozenValidatedEquippedMoves(36,1,['metronome'])?.[0]?.name).toBe('metronome');
  expect(frozenValidatedEquippedMoves(151,29,['metronome'])).toBeNull();
  expect(frozenValidatedEquippedMoves(151,30,['metronome'])?.[0]?.name).toBe('metronome');
  expect(frozenValidatedEquippedMoves(132,100,['metronome'])).toBeNull();
 });
 it('samples a stable uniform pool of immediate executable moves, not recursion or escape',()=>{
  expect(GYM_METRONOME_MOVES).toHaveLength(50);
  expect(new Set(GYM_METRONOME_MOVES.map(m=>m.name)).size).toBe(50);
  const excluded=['metronome','transform','teleport','explosion','self-destruct','dig','solar-beam','hyper-beam','counter','mirror-coat','focus-punch'];
  for(const [i,move] of GYM_METRONOME_MOVES.entries()){
   expect(excluded).not.toContain(move.name);
   expect(move.priority).toBe(0);
   expect(gymMetronomeMove((i+.5)/50)).toEqual(move);
   expect(kantoMoveSpCost(move)).toBeGreaterThan(0);
  }
  expect(()=>gymMetronomeMove(1)).toThrow();
 });
 it('executes one deterministic call, with one SP payment and no permanent move grant',()=>{
  const base=canonicalOnlineGymOpeningState(fixture())!.battle;
  const move=frozenValidatedEquippedMoves(35,29,['metronome'])![0]!;
  const pc=base.player.fighters[0].combatant,lc=base.leader.fighters[0].combatant;
  const p={...pc,speciesId:35,level:100,name:'Clefairy',types:['normal'],move,moves:[move],rank:0,ranks:{},stats:{...pc.stats,hp:1000,attack:100,specialAttack:100,speed:1000,defense:1000,specialDefense:1000}};
  const l={...lc,move:{name:'tackle',type:'normal' as const,category:'physical' as const,power:40,accuracy:100,priority:0},rank:0,ranks:{},types:['normal'],stats:{...lc.stats,hp:1000,attack:1,speed:1,defense:100,specialDefense:100}};
  const enemy={...l,moves:[l.move]};
  const state=createGymBattleState([{uid:1,combatant:p},{uid:2,combatant:p},{uid:3,combatant:p}],[enemy,enemy,enemy]);
  const action={kind:'move' as const,moveName:'metronome'};
  const result=resolveGymTurn(state,action,{kind:'basic'},17);
  expect(result.status).toBe('applied');
  if(result.status!=='applied')throw Error('Metronome rejected');
  expect(result).toEqual(resolveGymTurn(state,action,{kind:'basic'},17));
  expect(result.state.player.fighters[0].sp).toBe(state.player.fighters[0].sp-kantoMoveSpCost(move));
  expect(result.state.player.fighters[0].combatant).toBe(p);
  expect(result.state.player.fighters[0].lastUsedSkill).toBe('metronome');
  expect(result.log.some(line=>line.includes('metronome e sorteou'))).toBe(true);
  expect(gymLegalTurnActions(result.state,'player').filter(a=>a.kind==='move')).toEqual([action]);
 });
});
