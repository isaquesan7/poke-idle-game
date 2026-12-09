import {describe,it,expect} from 'vitest';
import {rankedNarratedLog} from './rankedLogText';
import type {RankedReplay,RankedVisual} from './onlinePlay';
const state=(i:number,round:number):RankedVisual=>({round,player:{activeIndex:i,fighters:[{name:'Charizard'},{name:'Venusaur'}]},leader:{activeIndex:0,fighters:[{name:'Blastoise'}]},outcome:'ongoing'} as RankedVisual);
const replay=(perspective:'player'|'leader')=>({perspective,match:{opponentName:'Treinador Rival'},replay:{initial:state(0,1),snapshots:[state(0,1),state(1,1),state(1,2)],log:['player usou heat-wave (1/1), causando 90 de dano (-37 SP).','player substituiu após KO, sem restaurar HP ou SP.','leader usou basic-attack (1/1), causando 12 de dano (-0 SP).']}} as RankedReplay);
describe('diário ranqueado reutiliza narração de ginásio',()=>{
 it('identifica atacante, alvo, troca e turno nos snapshots',()=>{
  const lines=rankedNarratedLog(replay('player'));
  expect(lines[0]).toContain('T1 Charizard usou Heat Wave');
  expect(lines[0]).toContain('90 de dano em Blastoise');
  expect(lines[1]).toContain('Sua equipe substituiu Charizard por Venusaur');
  expect(lines[2]).toContain('T2 Blastoise usou Ataque Básico');
  expect(lines[2]).toContain('12 de dano em Venusaur');
 });
 it('usa a perspectiva do defensor sem trocar os Pokémon registrados',()=>{
  const lines=rankedNarratedLog(replay('leader'));
  expect(lines[1]).toContain('Treinador Rival substituiu Charizard por Venusaur');
  expect(lines[2]).toContain('Blastoise usou Ataque Básico');
 });
 it('preserva linhas se não houver snapshot correspondente',()=>{
  const value=replay('player');value.replay.snapshots=[];
  expect(rankedNarratedLog(value)[0]).toContain('Sua equipe usou heat-wave');
 });
});
