# Ranqueadas — PVP02 (01/12/2026)

## Regras aprovadas pelo proprietário
- Somente Ranqueadas, menu independente da Arena semanal PvE. Sem Arena PvP separada, amistosos ou convites.
- Duelo assíncrono 3×3 entre contas reais, inclusive adversário offline. Mesma IA tática controla ambos os lados integralmente; sem ação manual.
- Coleção terá Equipe de Aventura para PvE e Equipe Competitiva independente para Ranqueadas. Três UIDs distintos em cada equipe, ordem independente, sem equipe defensiva separada. Proposta: permitir instância nas duas equipes.
- Progressão real: níveis, atributos, golpes/ranks/TMs, equipamentos/títulos, afinidade, maestria, Megas e bônus de conjunto da Arena para os três. Sem nivelamento artificial. HP/SP completos ao início e independentes do PvE; sem consumíveis externos, captura, XP/afinidade PvE.
- Sete divisões, Bronze/Prata/Ouro/Platina/Diamante/Mestre/Campeão, temporadas mensais, ranking, histórico de desafios iniciados e recebidos com nome e resultado, replay, notificações inclusive durante ausência, revanche quando derrotado em desafio recebido. Uma revanche por derrota, sem revanche em cadeia; usa equipes atuais e conta pontos, sujeita aos mesmos controles anti-farm.
- Títulos e recompensas exclusivas; economia detalhada pendente. Elo inicial 1000/K32 e cortes 1000/1200/1400/1600/1800/2000 são candidatos a simulação. Definir pareamento por rating/força, limites por par e cotas sem penalizar IP compartilhado automaticamente.

## Contrato técnico
Servidor lê saves autenticados, valida propriedade e composição competitiva e congela os dois trios em snapshot imutável; seed privada por rodada, IA decide ambas as ações antes do resolvedor. Sem aceitar stats, seed ou resultado do navegador. Não alterar o PvE. Persistência transacional de resultado, classificação e histórico dos dois jogadores, locks em ordem estável, idempotência, revanche única, isolamento de contas, recuperação/replay. Sem exigir presença do adversário nem bloquear seu PvE por defesa offline. Validar edições concorrentes e proteção de UIDs removidos/pesquisa. Sem alterar cadastro/gates.

## Etapas
1. PVP01 planejamento aprovado.
2. PVP02 candidata: motor puro de dois trios com adaptador canônico, IA simétrica, trocas/KO/substituição sem consumir rodada, limite 120 e replay. Testes de propriedade, paridade do conjunto, determinismo e força espelhada. CI obrigatório; sem endpoints, persistência, UI ou economia nesta etapa.
3. PVP03 persistência da Equipe Competitiva, validação do save/writer e UI Coleção, proteção contra remoção indevida.
4. PVP04 PostgreSQL desafios assíncronos, histórico/replay, revanche e notificações; proteção de concorrência e idempotência.
5. PVP05 rating, divisões, pareamento, temporadas e recompensas após simulação e definição de economia.
6. PVP06 homologação duas contas descartáveis, desktop/mobile, segurança, CI e publicação controlada. Cadastro fechado.

Critérios: sem duplicação de pontos por retry, alteração de snapshot, acesso indevido a dados privados, revanche repetida, vantagem sistemática de lado, dano a PvE ou resultado controlável pelo cliente. Não abrir cadastro público.
