# Liga Pokémon — proposta de design e implementação (Kanto)

**Estado:** planejamento autorizado em 09/12/2026. Não há código da Liga, migração, recompensas ou desbloqueio em produção nesta entrega. Os detalhes abaixo são propostas de design; números e regras econômicas exigem aprovação e simulação antes de implementação.

## Escopo e desbloqueio
- Conteúdo PvE após a obtenção das oito insígnias de Kanto. Não adicionar exigência de nível ou Arena. Navegação no Mapa, card visível bloqueado com 0–8 insígnias, requisito validado no servidor (não somente UI).
- Sequência proposta de cinco confrontos: Lorelei (Gelo/Água), Bruno (Lutador/Pedra), Agatha (Fantasma/Veneno), Lance (Dragão), Campeão (rival, equipe variada). Usar apenas espécies, formas e golpes já disponíveis; nenhuma mecânica arquivada. Nome do campeão, elenco exato e nível de cada adversário serão definidos no balanceamento. Sem novos mapas, Johto ou batalhas em dupla.
- Reutilizar o motor 3×3 de Ginásios e IA dos dois lados; trio definido na Coleção e congelado por tentativa. Uma equipe nova para cada adversário. Regra aprovada para a candidata: após vitória intermediária, restaurar 100% do HP e SP de cada sobrevivente na transição ao próximo duelo; KO permanece, status e voláteis são limpos e cotas de troca/Concentrar reiniciam. Sem cura extra ao pausar/recarregar; nenhuma mudança nas regras dos outros modos.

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


## LIGA01 — primeira candidata de balanceamento (09/12/2026)

Referência real: Giovanni, treinador 84, Dugtrio 78 / Nidoqueen 81 / Nidoking 84, 60.000 moedas e 4.000 XP treinador. Elenco abaixo é adaptação para 3×3, não reprodução integral do FRLG. Blue (rival) é nome proposto para o campeão fixo.

| Adversário | Nv. treinador | Trio em ordem |
| --- | ---: | --- |
| Lorelei | 88 | Dewgong 85, Cloyster 86, Lapras 88 |
| Bruno | 90 | Onix 87, Hitmonlee 89, Machamp 90 |
| Agatha | 93 | Golbat 89, Haunter 91, Gengar 93 |
| Lance | 96 | Gyarados 92, Aerodactyl 94, Dragonite 96 |
| Blue | 100 | Arcanine 96, Exeggutor 98, Blastoise 100 |

Laboratório: treinamento legal pelo nível, equipamentos de referência dos líderes, oito insígnias e afinidade 100; título de referência líder (+6) no adversário e Mestre de Ginásios no jogador. Moves/ranks derivados de gymTrainedMoves(expanded=true) e gymOpponentRanks, exclusivamente naturais executáveis, sem TM nesta candidata. Simular com dois trios de referência (iniciais Kanto e Lapras/Jolteon/Alakazam) em 86, 92 e 100, oito seeds por grupo, comparar Giovanni e distribuição de 0–5 vitórias na Liga. Não representam todos os jogadores, Megas, TMs ou conjuntos lendários. Política A: HP/SP/KO/status e contagem de sono/toxic preservados; política B: somente HP/SP/KO preservados, status limpos. Ambas zeram efeitos voláteis, clima, barreiras, cotas por confronto; abre com primeiro sobrevivente. Não implementar nenhuma até revisar os resultados. O teste registra elenco, stats, moves, ranks e histogramas nos logs do CI; não confundir execução iniciada com simulação concluída.

Proposta econômica para discussão (não implementada): primeiro triunfo por membro paga 30k/2.000, 35k/2.500, 40k/3.000, 45k/3.500, 100k/8.000 moedas/XP treinador respectivamente (total 250.000 moedas e 19.000 XP). Prêmio e título de campeão somente na primeira conclusão; repetir tentativa não duplica pagamentos por membro. Sem drops, XP Pokémon, bônus de título ou prêmio semanal até aprovação explícita. Pode revisar os valores após simulação e análise de economia.


### Primeiros resultados reais — CI 48436352907 / job 148776086428
As duas políticas sem recuperação produziram os mesmos histogramas neste conjunto (índices 0–5 = número de adversários vencidos). Iniciais nv86 [6,2,0,0,0,0], nv92 [0,8,0,0,0,0], nv100 [0,5,3,0,0,0]; Cobertura nv86 [0,4,4,0,0,0], nv92 [0,2,6,0,0,0], nv100 [0,2,2,4,0,0]. 0/48 conclusões por política. Giovanni: 8/8 com iniciais em todos os níveis; cobertura 0/8, 0/8, 3/8. Efeito de matchup importante, não concluir que toda equipe 100 perde. Não reduzir níveis ainda: investigar recuperação de 25%, 50% e 75% do máximo HP/SP exclusivamente nos sobreviventes após cada vitória; status limpo, nunca reviver KO, manter níveis/IA/atributos e cotas. Comparar controle 0% e quatro trios nv100, incluindo Dragonite/Lapras/Jolteon e Articuno/Zapdos/Mewtwo, 16 seeds por combinação (256 tentativas), reportar histogramas. Recuperação é hipótese experimental, não regra aprovada; não adicionar bônus automático, cura ou alteração de economia no runtime. Selecionar menor recuperação adequada após revisar dados e proposta do proprietário.


### Segunda rodada real — CI 48437224216 / job 148779119261
256 tentativas: cada recuperação em 64 tentativas (4 equipes, 16 seeds). Conclusões 0%: 0/64; 25%: 0/64; 50%: 1/64; 75%: 2/64. As três conclusões foram Dragonite/Lapras/Jolteon. Cobertura chegou a Blue em 10/16 tentativas com 75%, mas nenhuma vitória final. Lendários e iniciais sem TMs/Megas não concluíram. As duas CIs SUCCESS 48437224206/216. Não assumir impossibilidade: fixtures anteriores usavam loadout natural genérico, sem TMs, maestria, Megas ou set. A terceira rodada mede preparação de endgame legal (3 equipes × 2 tiers × 4 políticas × 32 seeds = 768 tentativas), com maestria 3%, Megas dos iniciais, TMs compatíveis e executáveis via catálogo, bônus de Arena 0 ou +10, afinidade 100 e os mesmos pontos manuais/equipamentos de referência do treinador. Não concede itens, títulos ou formas. Preferências de golpes são selecionadas exclusivamente do pool legal, preenchimento natural se necessário; log registra os golpes realmente usados. Ainda não representa todos os builds reais; não alterar níveis, recuperação ou economia em produção até escolha.


### Terceira rodada real — CI 48438303331 / job 148782893823
768 tentativas endgame (192 por recuperação): 0/192, 0/192, 2/192, 6/192 respectivamente em 0/25/50/75%. Aos 75%, iniciais Mega sem set 1/32, com set 1/32; Dragão/cobertura 0/32 em ambos; lendários sem set 1/32, com set 3/32. CI 48438303354 e 48438303331 SUCCESS. Decisão técnica candidata: 75% do HP e SP máximos dos sobreviventes após vitória intermediária, limitado ao máximo, KO permanece, status e efeitos voláteis limpos, cotas por duelo reiniciadas e primeiro sobrevivente ativo. Mantém cinco elencos e níveis; comprovou conclusão não lendária sem set, mas taxa amostral baixa e não prova equilíbrio definitivo. Homologação deve permitir ajuste posterior; não exigir lendários, Mega, set ou nível para acesso. Recompensas seguem proposta, writer e efeito de título ainda não aprovados. LIGA02 introduz núcleo puro de tentativa, sem exportar à API nem habilitar jogo, compara catálogo e jornada real de 75% contra laboratório (32 seeds de iniciais Mega sem set), tests de acesso, ordem, KO, cotas, limites, pausa, abandono e determinismo. Próximo LIGA03: persistência/validação de estado e receipts conforme decisão de economia; não aceitar estado ou RNG do cliente.


### Comparação adicional solicitada pelo proprietário — 100% de recuperação
Incluir 100% HP/SP dos sobreviventes (status limpos, KO preservado) na mesma matriz endgame, mesmos três trios, dois tiers de set, 32 seeds, total de 192 novas tentativas. Comparar diretamente com 75%, sem alterar a constante candidata do núcleo LIGA02 até obter evidência e decisão do proprietário. Nenhuma recuperação/recompensa em runtime publicado.


### Quarta rodada real — recuperação de 100% (CI 48440197313 / job 148789546794)
HEAD a43c196084880b8ffca46d6abb48be2b6b74bb40: Foundation 48440197313, PG18 48440197301 e D044 48440197274 SUCCESS. Mesma matriz endgame, 192 novas tentativas de 100% (32 seeds por trio/tier), 960 no total entre cinco políticas. Conclusões 0/192, 0/192, 2/192, 6/192, 11/192 para 0/25/50/75/100%, respectivamente. A taxa de 100% (5,7%) não implica equilíbrio definitivo.

| Equipe | Bônus Arena | Histograma 75% (0–5 vitórias) | Histograma 100% (0–5 vitórias) |
| --- | ---: | --- | --- |
| Iniciais Mega | 0 | 0,0,0,6,25,1 | 0,0,0,1,26,5 |
| Iniciais Mega | +10 | 0,0,0,1,30,1 | 0,0,0,0,32,0 |
| Dragão e cobertura | 0 | 0,28,1,2,1,0 | 0,28,0,3,1,0 |
| Dragão e cobertura | +10 | 0,27,4,0,1,0 | 0,23,4,2,2,1 |
| Lendários | 0 | 0,0,28,0,3,1 | 0,0,28,0,2,2 |
| Lendários | +10 | 0,0,27,0,2,3 | 0,0,27,0,2,3 |

Recomendação técnica: 100% do HP/SP máximo dos sobreviventes entre vitórias, limpar status e voláteis, reiniciar cotas, nunca reviver KO. A diferença de resultados entre builds e tiers não é monotônica, pois o motor e as decisões da IA mudam com o estado; a amostra não prova que o bônus prejudica jogadores. Blue é gargalo para iniciais Mega; Bruno para dragão/cobertura; Agatha para lendários. Não modificar IA/elencos por estes dados isolados. Manter a constante candidata 75% no núcleo até decisão do proprietário sobre 100%; em caso de aprovação, sincronizar constante, testes de paridade e documentação antes da persistência. Valores econômicos ainda aguardam aprovação. PR #381 continua draft, sem merge, deploy ou migração. Não repetir a matriz já concluída apenas para obter os mesmos resultados.

### Decisão de recuperação — continuidade autorizada pelo proprietário
O proprietário respondeu “perfeito, pode seguir” à recomendação de recuperação integral. Interpretado como aprovação de 100% HP/SP dos sobreviventes entre duelos, sem reviver KO, com limpeza de status/voláteis e reset das cotas. Núcleo LIGA02 e testes de recuperação/paridade ajustados à política de 100%; fixture real de 32 seeds de iniciais Mega sem set deve reproduzir 5 conquistas verificadas no CI anterior. Níveis, elencos e IA mantidos. Nenhuma aprovação inferida para valores de moedas/XP ou efeito do título. Regressão do novo HEAD obrigatória antes de merge; LIGA03 deve manter payouts desativados até decisão econômica explícita.

### LIGA03A — persistência privada candidata
SQL031 não registrada; armazenamento próprio com tentativa ativa única, exclusão em cascata, save lock e receipt transacional. Start deriva trio e oito insígnias do save canônico; turn/continue/abandon só aceitam ID e revisão, nunca HP, seed ou resultado do cliente. Guarda último turno e permite releitura; economia inalterada. Writer exclusivamente NODE_ENV=test, não exposto. Guardas recíprocos e testes de continuidade real, histórico, revisão de privacidade/restore e aprovação econômica ainda necessários antes de qualquer ativação.

### LIGA03B — exclusão recíproca e histórico
Guard compartilhado em writers PvE e mutações relevantes da Coleção/treinador, inclusive na fase between; Arena e loja recusam ação, tentativa encerrada libera. Ranqueadas com equipe independente e defesa offline não são bloqueadas por esta regra. Consulta privada retorna revisão, acesso, tentativa ativa, melhor progresso, conclusões e 20 registros recentes da própria conta. Writer e guard limitados ao banco descartável; nenhum endpoint publicado. Testes incluem turno real de vitória a partir de fixture próxima do fim, avanço concorrente e recuperação de sobreviventes. Próxima etapa API CI-only e revisão da privacidade/restore, sem valores de recompensa definidos.

### LIGA03C — API autenticada candidata
GET league/current e POST league/start, turn, continue, abandon. Contrato usa revisão e actionId, comandos estritos e identidade da sessão verificada; rate limit de turno separado (720/15 min cobre cinco duelos de até 120 rodadas), demais ações 60/15 min. Projeção inclui catálogo/insígnias, histórico e tentativa ativa; não inclui RNG nem combatentes privados. Flag exclusiva de CI e banco descartável; proxy e gateway bloqueiam produção mesmo em release reviewed. SQL031 continua não registrada. Revisão constatou FK CASCADE, export e restore ainda precisam cobertura explícita antes da ativação. Próxima entrega visual CI-only, não confundir teste HTTP com jornada visual completa.

### LIGA04A — interface candidata
Mapa e regiões exibem Liga somente se API CI responder. Cinco cards, progressão, história, palco compartilhado com reservas, diário acumulado por confronto, câmera, execução automática/pausa e modal de avanço. Recarregar mantém tentativa ativa; recomeçar reprodução não modifica o resultado. Nenhum pagamento fictício. Corrigidas expectativas antigas de CI para preservar bloqueio de produção. Testes de browser específicos ainda pendentes.

- Jornada browser CI adicionada: bloqueio com menos de oito badges, fixture de desbloqueio, cinco cards, início/pausa, reload mobile, turno e abandono. Último frame permanece visível antes da modal, terminal após retomada pode ser exibido. Não há validação visual humana ou publicação ainda.

### LIGA04B — jornada mobile e portabilidade
CI anterior 5/6 aprovado; navegador falhou em localizar grupo Mapa oculto, corrigido abrindo menu responsivo. Jornada candidata usa turno real com fixture próxima da vitória, pausa, reload, avanço e comparação de HP/SP/KO. Export interno inclui resumo próprio se tabela existe; teste verifica isolamento e exclusão em cascata descartável. Restore e registro de SQL031 ficam para ativação. Economia e título sem efeito definido não foram implementados.

### LIGA05 — economia aprovada pelo proprietário
Primeira vitória: Lorelei 30.000/2.000, Bruno 35.000/2.500, Agatha 40.000/3.000, Lance 45.000/3.500, Blue 100.000/8.000 (moedas/XP treinador). Total 250.000/19.000. Campeão de Kanto: +5 a cada atributo diretamente nos Pokémon da equipe, somente equipado; primeira vitória Blue. Não acumula com outro título. Recompensas atômicas com estado, revisão e actionId; leaguePaid prefixo canônico. Campo rankedTitles histórico reutilizado para títulos diretos; não é conquista PvP e não altera catálogo de achievements ranqueadas. Não conceder XP Pokémon/drops. CI-only até validação e ativação explícita.

### LIGA06A — ativação privada candidata
LIGA05 seis workflows verdes. Migração SQL031 via manutenção explícita --league-homologation no API isolado, nunca default/public release. Startup exige checksum e schema, Web e gateway opt-in separado, apenas contas convidadas. Guards recíprocos e sync afinidade durante tentativa. CI novo e restore real ainda necessários; sem alteração no Railway.

- Prova candidata adicional: teste transacional até Blue (fixtures próximas do fim), prêmio único e equipar título; dump/restore isolado com 31 migrations e tentativa ativa restaurada. Aguardar CI antes de ativar serviços.
