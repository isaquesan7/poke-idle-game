/**
 * Dados de laboratório da v0.1, transcritos de index.html em 2026-11-16.
 * Este catálogo é de COMPATIBILIDADE: não cria novas raridades ou bônus.
 * Nenhum item ou título aqui altera o save do jogador.
 */
import type { StatBonus, StatValues } from '../stats/types.js';
import type { EquipmentSlot } from '../stats/trainer.js';
import {KANTO_GYM_MASTER_TITLE_STATS} from '../gyms/kantoGyms.js';

export interface LegacyItem {
  readonly id: string;
  readonly name: string;
  readonly slot: EquipmentSlot;
  readonly stats: StatBonus;
}

export interface LegacyBadge {
  readonly id: string;
  readonly name: string;
  readonly wins: number;
  readonly stats: StatBonus;
}

export interface LegacyTitle {
  readonly id: string;
  readonly name: string;
  readonly stats: StatBonus;
}

export const LEGACY_ITEMS: readonly LegacyItem[] = [
  { id: 'cap', slot: 'hat', name: 'Boné de Kanto', stats: { hp: 2 } },
  { id: 'visor', slot: 'hat', name: 'Viseira Tática', stats: { speed: 2 } },
  { id: 'coat', slot: 'jacket', name: 'Jaqueta de Viagem', stats: { defense: 3 } },
  { id: 'battle-jacket', slot: 'jacket', name: 'Jaqueta Reforçada', stats: { hp: 2, specialDefense: 1 } },
  { id: 'gloves', slot: 'gloves', name: 'Luvas de Treino', stats: { attack: 3 } },
  { id: 'gloves-tech', slot: 'gloves', name: 'Luvas Táticas', stats: { specialAttack: 3 } },
  { id: 'pants', slot: 'pants', name: 'Calça Resistente', stats: { specialDefense: 3 } },
  { id: 'shoes', slot: 'shoes', name: 'Tênis de Corrida', stats: { speed: 3 } },
  { id: 'necklace', slot: 'necklace', name: 'Colar Brilhante', stats: { specialAttack: 2 } },
  { id: 'ring-a', slot: 'ring1', name: 'Anel da Força', stats: { attack: 2 } },
  { id: 'ring-b', slot: 'ring1', name: 'Anel da Vida', stats: { hp: 2 } },
  { id: 'ring-c', slot: 'ring2', name: 'Anel da Defesa', stats: { defense: 2 } },
  { id: 'ring-d', slot: 'ring2', name: 'Anel da Agilidade', stats: { speed: 2 } },
  { id: 'earrings', slot: 'earrings', name: 'Brincos de Técnica', stats: { specialAttack: 2 } }
];

export const LEGACY_BADGES: readonly LegacyBadge[] = [
  { id: 'boulder', name: 'Rocha', wins: 1, stats: { defense: 1 } },
  { id: 'cascade', name: 'Cascata', wins: 3, stats: { hp: 1 } },
  { id: 'thunder', name: 'Trovão', wins: 5, stats: { speed: 1 } },
  { id: 'rainbow', name: 'Arco-íris', wins: 8, stats: { specialAttack: 1 } },
  { id: 'soul', name: 'Alma', wins: 11, stats: { specialDefense: 1 } },
  { id: 'marsh', name: 'Pântano', wins: 15, stats: { specialAttack: 1 } },
  { id: 'volcano', name: 'Vulcão', wins: 19, stats: { attack: 1 } },
  { id: 'earth', name: 'Terra', wins: 24, stats: { defense: 1 } }
];

export const LEGACY_TITLES: readonly LegacyTitle[] = [
  { id: 'aprendiz', name: 'Aprendiz de Kanto', stats: { hp: 1 } },
  { id: 'veterano', name: 'Combatente Iniciante', stats: { attack: 2 } },
  { id: 'explorador', name: 'Explorador de Kanto', stats: { speed: 2 } },
  { id: 'mestre', name: 'Mestre de Ginásios', stats: KANTO_GYM_MASTER_TITLE_STATS },
  { id: 'lutador-kanto', name: 'Lutador de Kanto', stats: { attack: 4 } },
  { id: 'combatente-elite', name: 'Combatente de Elite', stats: { attack: 6, hp: 3 } },
  { id: 'mestre-batalhas', name: 'Mestre das Batalhas', stats: { attack: 10, hp: 6 } },
  { id: 'desbravador', name: 'Desbravador de Kanto', stats: { speed: 4 } },
  { id: 'cartografo', name: 'Cartógrafo Pokémon', stats: { speed: 6, specialDefense: 3 } },
  { id: 'enciclopedia-kanto', name: 'Enciclopédia de Kanto', stats: { speed: 10, specialDefense: 6 } },
  { id: 'desafiante-ginasios', name: 'Desafiante de Ginásios', stats: { defense: 4, hp: 4 } },
  { id: 'especialista-ginasios', name: 'Especialista de Ginásios', stats: { defense: 6, specialDefense: 6 } },
  { id: 'elite-kanto', name: 'Elite de Kanto', stats: { defense: 9, specialDefense: 9 } }
];

/** Permanent milestones of existing server-owned counters, no new achievement state. */
const TITLE_REQUIREMENTS:Readonly<Record<string,{metric:'wins'|'seen'|'badges';target:number}>>={
 veterano:{metric:'wins',target:4},explorador:{metric:'seen',target:10},mestre:{metric:'badges',target:8},
 'lutador-kanto':{metric:'wins',target:50},'combatente-elite':{metric:'wins',target:250},'mestre-batalhas':{metric:'wins',target:1000},
 desbravador:{metric:'seen',target:30},cartografo:{metric:'seen',target:75},'enciclopedia-kanto':{metric:'seen',target:151},
 'desafiante-ginasios':{metric:'badges',target:2},'especialista-ginasios':{metric:'badges',target:4},'elite-kanto':{metric:'badges',target:6}
};
export function legacyTitleProgress(id:string,wins:number,seenCount:number,badgeCount:number){
 if(id==='aprendiz')return {unlocked:true,requirement:'Inicial',current:1,target:1};
 const rule=Object.hasOwn(TITLE_REQUIREMENTS,id)?TITLE_REQUIREMENTS[id]:undefined;
 if(!rule)return {unlocked:false,requirement:'Indisponível',current:0,target:1};
 const n=rule.metric==='wins'?wins:rule.metric==='seen'?seenCount:badgeCount;
 const current=Math.min(rule.target,Math.max(0,Number.isSafeInteger(n)?n:0));
 const unit=rule.metric==='wins'?'vitórias':rule.metric==='seen'?'espécies vistas':'insígnias';
 return {unlocked:id==='mestre'?n===8:current===rule.target,requirement:rule.target+' '+unit,current,target:rule.target};
}
export function legacyTitleIsUnlocked(id:string,wins:number,seenCount:number,badgeCount:number):boolean {
 return legacyTitleProgress(id,wins,seenCount,badgeCount).unlocked;
}

/** Repete o guard de título que a v0.1 aplica ao renderizar (sem escrever save). */
export function effectiveLegacyTitle(
  selectedId: unknown, wins: number, seenCount: number, badgeCount: number
): LegacyTitle {
  const selected = LEGACY_TITLES.find(x => x.id === selectedId);
  const valid = selected && legacyTitleIsUnlocked(selected.id,wins,seenCount,badgeCount);
  return valid && selected ? selected : LEGACY_TITLES[0]!;
}

export interface LegacySpecies {
  readonly id: number;
  readonly name: string;
  readonly base: Readonly<StatValues>;
}

/** Apenas as três espécies com snapshot estático na v0.1; demais vêm do cache. */
export const LEGACY_STARTERS: Readonly<Record<number, LegacySpecies>> = {
  1: {
    id: 1, name: 'Bulbasaur',
    base: { hp: 45, attack: 49, defense: 49, specialAttack: 65, specialDefense: 65, speed: 45 }
  },
  4: {
    id: 4, name: 'Charmander',
    base: { hp: 39, attack: 52, defense: 43, specialAttack: 60, specialDefense: 50, speed: 65 }
  },
  7: {
    id: 7, name: 'Squirtle',
    base: { hp: 44, attack: 48, defense: 65, specialAttack: 50, specialDefense: 64, speed: 43 }
  }
};
