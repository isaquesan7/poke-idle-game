# PVP01 — Planejamento da Arena PvP (30/11/2026)

Autorizado pelo proprietário: iniciar planejamento, não implementação. Propostas abaixo não são regras aprovadas. Não é gate de lançamento; cadastro permanece fechado. Demais itens ROADMAP01 continuam em espera.

## Produto
- Menu Arena PvP separado da Arena semanal Normal/Hard (PvE). Reutilizar linguagem visual dos ginásios, com treinador adversário, Pokémon ativo, dois reservas, HP/SP, golpes, troca, diário e resultado.
- Primeira modalidade proposta: duelo automático 3×3 entre duas contas reais, trio escolhido na Coleção e congelado ao aceitar; amistoso por convite primeiro, fila ranqueada depois. Ambas as equipes pertencem a jogadores reais e são controladas pela mesma IA tática, sem intervenção humana durante o combate.
- HP/SP completos ao início; sem cura externa entre nocautes, sem consumíveis de mochila, captura ou XP/afinidade PvE. Golpes de cura e concentração seguem regras legais do motor; validar limites e empate. Troca e nocaute conforme motor Gym, adaptado a dois participantes.
- Decisão do proprietário (30/11): IA controla os dois lados, incluindo golpes, concentração e trocas. O jogador gerencia equipe, atributos, equipamentos e golpes antes do duelo; sem escolha manual, relógio de ação ou derrota por timeout de jogador. Servidor simula com seed privada, ordem canônica e desempate justo; validar simetria da IA.
- Reconexão permite acompanhar ou rever a partida; fechar a página não interrompe o combate automático nem altera seu resultado. Histórico/replay sem expor seed durante partida nem dados privados.
- Balanceamento: comparar modo progressão real (nível, treino, maestria, equipamentos, títulos, afinidade, ranks e Megas) com modo nivelado. Recomenda-se testar progressão real com faixas de força e modo nivelado separado antes de decidir. Não alterar stats PvE. Avaliar limite de lendários/Megas e diversidade de equipes. Nenhuma restrição definitiva agora.
- Ranqueada: proposta de rating Elo inicial 1000, K=32 para simulação, temporada mensal, pareamento por rating e força com janela crescente limitada. Não misturar amistosos e ranqueada; poucas contas podem impedir fila saudável. Não iniciar ranking global separado.
- Recompensas: primeiro amistoso sem pagamento; ranqueada candidata com títulos cosméticos e placar, sem moedas/PA/XP/itens até economia aprovada. Evitar farm por contas combinadas; limitar recompensas repetidas por par, investigar padrões, sem penalizar IP compartilhado automaticamente.

## Contrato técnico candidato
Reutilizar motor de combate canônico, catálogo e preparador de combatentes online; avaliar lacuna concreta de duas IAs antes de criar engine. Backend autoritativo: snapshot imutável de ambos os trios, regras, seed privada, turnos, relógio PostgreSQL, revisão monotônica. Identidade por sessão verificada, nunca accountId/atributos/resultado do navegador. IA server-only escolhe ações de ambos os participantes; nenhum endpoint de escolha manual. Transação com lock de partida e contas em ordem estável, idempotência por ação, recibo de resultado único. Bloqueio de atividades incompatíveis, liberação atômica no término e reconexão. Resolução recuperável após reinício; nenhuma vitória duplicada. Convite expira e exige aceitação; quotas de fila/convite e cancelamento sem lock órfão. Transporte inicial HTTP autenticado com polling adaptativo e backoff; WebSocket somente se latência/carga medida justificar. Sem alteração de gateway/cadastro antes de revisão.

## Etapas propostas
1. PVP01 planejamento e aprovação de formato, stats, regras de IA e recompensas.
2. PVP02 prova de motor puro com duas equipes controladas por IA e testes espelhados de vantagem, troca, KO, status, SP, empate e replay.
3. PVP03 partida privada PostgreSQL com transações, snapshot, simulação automática e recuperação; testes concorrentes e isolamento.
4. PVP04 convite e UI homologação com duas contas descartáveis, desktop/mobile, refresh, desconexão, abuso e latência; CI completo.
5. PVP05 fila, rating e temporada somente após aprovação e população suficiente; simular pareamento, colusão e inflação.
6. PVP06 lançamento controlado após gates existentes e aprovação explícita. Nenhuma etapa implementada neste documento.

Critérios: determinismo e paridade com regras aprovadas; sem manipulação de ação, double payout, alteração de roster congelado, duplicação por retry, partida órfã ou vantagem sistemática não avaliada; testes de dois clientes, corrida de finalização/retry, restart e empate; CI no HEAD e deploy exato antes de declarar publicação.
