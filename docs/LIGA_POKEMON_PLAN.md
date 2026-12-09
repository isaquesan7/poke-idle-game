# Liga Pokémon — proposta de design e implementação (Kanto)

**Estado:** planejamento autorizado em 09/12/2026. Não há código da Liga, migração, recompensas ou desbloqueio em produção nesta entrega. Os detalhes abaixo são propostas de design; números e regras econômicas exigem aprovação e simulação antes de implementação.

## Escopo e desbloqueio
- Conteúdo PvE após a obtenção das oito insígnias de Kanto. Não adicionar exigência de nível ou Arena. Navegação no Mapa, card visível bloqueado com 0–8 insígnias, requisito validado no servidor (não somente UI).
- Sequência proposta de cinco confrontos: Lorelei (Gelo/Água), Bruno (Lutador/Pedra), Agatha (Fantasma/Veneno), Lance (Dragão), Campeão (rival, equipe variada). Usar apenas espécies, formas e golpes já disponíveis; nenhuma mecânica arquivada. Nome do campeão, elenco exato e nível de cada adversário serão definidos no balanceamento. Sem novos mapas, Johto ou batalhas em dupla.
- Reutilizar o motor 3×3 de Ginásios e IA dos dois lados; trio definido na Coleção e congelado por tentativa. Uma equipe nova para cada adversário. Proposta: HP, SP e KO dos Pokémon do jogador persistem entre confrontos; nenhuma cura gratuita entre membros. Cotas de troca/Concentrar por confronto seguem política dos Ginásios, a confirmar em simulação para que a Liga seja vencível. Status persistentes entre confrontos a decidir junto à política de HP/SP; não deixar implícito no código.

## Jornada
1. Tela da Liga com 8 insígnias, cinco cards, próximo adversário, melhor progresso, histórico de conclusão e recompensas.
2. Iniciar tentativa com trio válido, sem atividade conflitante; reserva/estado persistidos pelo servidor.
3. Batalha no palco compartilhado, foco automático no mobile, diário e KO sincronizados.
4. Modal ao terminar cada duelo. Vitória intermediária: continuar diretamente ou parar por aqui (pausa persistente, não abandonar; retomar no mesmo ponto). Derrota/empate terminal: encerrar tentativa, voltar à Liga, nova tentativa inicia em Lorelei.
5. Vitória sobre campeão: registrar primeira conclusão, título/conquista permanente propostos e modal final. Sem captura.
6. Abandonar é ação separada com confirmação; não permite trocar escalação nem recomeçar mantendo HP/recompensas da tentativa anterior. Recarregar/navegar não cria duelo novo.

## Balanceamento e recompensa — ainda não aprovados
- A dificuldade deve superar Giovanni e ser calibrada para a equipe pós-oito insígnias, sem nivelamento artificial do jogador. Selecionar trios, nível, moves, ranks, atributos e contribuição de treinador pelo catálogo e simulações de duelos. Avaliar tipos, SP e dano acumulado; publicar tabela de níveis/atributos/estratégias e resultados antes de fixar parâmetros.
- Proposta: recompensas por etapa e prêmio maior de primeira conclusão; ouro e XP de treinador, XP de Pokémon se aprovado. Título Campeão de Kanto e registro de conquista exclusivos da primeira conclusão. Não conceder moeda de Arena, pontos PvP, drops especiais ou equipamentos novos automaticamente.
- Evitar farm infinito: definir se pagamentos parciais são únicos ou possuem cadência e teto; repetições não devem duplicar prêmio de primeira conclusão. Valores, periodicidade, título/efeito e drops a aprovar. Não criar mudanças econômicas antes de decisão.

## Arquitetura planejada
- Catálogo puro de cinco adversários e regras da tentativa, testes de gate das oito insígnias e progressão sequencial; sem efeitos fictícios.
- Persistência e writer transacional com revisão esperada, recibos únicos por ação e etapa, estado congelado, seed servidor e replay verificável. Reutilizar exclusão mútua de atividades existentes. Nenhum cliente fornece HP, resultado, recompensa, RNG ou avanço.
- API de leitura/começar/continuar/abandonar e fluxo de turno/settle (reutilizar padrões Gym). Migração mínima se necessária, não importar saves locais e não tocar contas reais.
- UI reutilizando BattleStage, reservas, diário e BattleResult; modal de resultado e continuidade da Arena. Gate de acesso independente da navegação.
- Testes core, integração PG e navegador: 7/8 vs 8/8, time inválido, atividade concorrente, vitória/derrota/empate, HP/SP/status, pausa/reload, troca de trio recusada, avanço fora de ordem, pagamento único, confirmação de campeão e viewport móvel. Validação CI antes do merge e publicação sincronizada.

## Ordem de entregas
1. UX-BATTLE02 (polimento dos componentes compartilhados), planejamento documentado.
2. LIGA01: proposta concreta de trios, níveis, moves e regras de persistência, simulação e aprovação de recompensas.
3. LIGA02: core e testes de progressão.
4. LIGA03: persistência/API autoritativa, recibos e testes.
5. LIGA04: tela, continuidade e jornada de navegador, CI e homologação.
6. Expansões (rematches difíceis, ranking próprio, recompensas periódicas) ficam fora da primeira versão até autorização.
