# Evidências: 012-rotina-cuidados

## T001: deltas entre o wireframe V9 (Rotina) e a spec

Referência: `.docs/design-system/wireframes/wireframes-casa-belotti-v9.html`, que inclui:

- a rota `#care`;
- as funções `routineTable`/`taskRow` (lista em linha da V6);
- o popup da V5 (`cv5-popup`);
- a tela de execução da V4.

| # | Wireframe V9 | Spec 012 | Tratamento |
| --- | --- | --- | --- |
| D1 | Rotina é a aba "Rotina" dentro de Cuidados (`cv4-tabs`: Rotina \| Residente \| Cuidados) | Item de menu próprio "Rotina", também na barra inferior; tela de entrada do cuidador (decisão do usuário) | Protótipo mostra o item depois de "Visão geral"; a aprovar (T003) |
| D2 | Situações: pendente, em atendimento, concluído e cancelado; o atraso é um ícone de relógio ao lado | Situação própria "Atrasado" (30 min), mais "Não realizado" com motivo | Protótipo: etiqueta "Atrasado" e "Não realizado" |
| D3 | Filtro "Mostrar": Todos, Pendentes, Em atendimento, Concluídos, Com alerta, Cancelados | Mais "Atrasados" e "Não realizados" (FR-011) | Protótipo com as 8 opções |
| D4 | Colunas Horário, Residente, Rotina, Período, Status, Ação; "Período" = recorrência (`task.recurrence`) | Mesmas colunas; "Cuidado" no lugar de "Rotina", "Situação" no lugar de "Status"; Período = resumo da associação (R-008) | Protótipo com os nomes novos; a aprovar |
| D5 | Ações por linha: Iniciar, Continuar, Ver reserva, Ver registro, Ver detalhes | Iguais | Mantido |
| D6 | Popup: clicar fora fecha e libera mantendo o rascunho; X/Esc mantém a reserva | Igual (FR-017) | Mantido; o texto do popup explica |
| D7 | Sem correção de registro concluído | Corrigir, com histórico (US5) | Botão "Corrigir" no registro concluído; histórico "antes → depois" |
| D8 | Sem previsão de dias futuros; o seletor de data só mostra o que existe | Dias futuros mostram previsão, só leitura (FR-010) | Aviso "Previsão" e linhas "Previsto", sem ação |
| D9 | Sem pausa geral, atividade pontual ou "Rotina não gerada" | US8 e US9, FR-040 | Botões "Pausar a Rotina" (gestor) e "Incluir atividade" (todos); faixa de pausa; aviso de dia não gerado |
| D10 | Sem registros na aba do residente (botão "Histórico do residente" leva a outra tela) | Registros na aba Cuidados do residente (FR-030) | Lista "Registros" na aba Cuidados; o botão leva para lá |
| D11 | Rolagem horizontal da lista em telas estreitas, com dica "Deslize a lista…" | Igual | Mantido (390 e 768) |

## T002: protótipo

- **Arquivo:** `.docs/prototipos/rotina/index.html`, navegável e autocontido. Reusa a moldura e os estilos do protótipo aprovado da 011.
- **Demonstração:** quarta, 09/12/2026, 09:00.
- **Troca de perfil:** pela barra inferior do protótipo (`#rotina?role=cuidador|enfermeiro|gestor`).
- **Capturas** em `.docs/prototipos/rotina/prints/`, em 390, 768 e 1440:

| Arquivo | Tela |
| --- | --- |
| `01-rotina-hoje` | Lista do dia com todas as situações e a marca Pontual |
| `02-reserva-de-outro` | Ver a reserva de outro cuidador |
| `03-registro-com-alerta` | Formulário com a temperatura 38,2 e o alerta ao lado do campo |
| `04-concluido-correcao` | Registro concluído com o histórico de correção (enfermeira) |
| `05-nao-realizado` | Não realizado com "Outro" pedindo a observação |
| `06-incluir-agora`, `07-incluir-mais-tarde` | Incluir atividade: agora e mais tarde, com Atividade livre |
| `08-pausar`, `09-rotina-pausada` | Pausa geral (gestor) e a faixa |
| `10-previsao-amanha` | Previsão de amanhã |
| `11-rotina-nao-gerada` | Aviso "Rotina não gerada" |
| `12-cancelado` | Tarefa cancelada |
| `13-registros-no-residente` | Lista "Registros" na aba Cuidados |

- **Ferramenta de captura:** Playwright (Chromium, `locale: 'pt-BR'`), com um script no scratchpad. Cada captura recarrega a página, porque trocar só o `#hash` não reinicia o protótipo.

## T042: E2E da Rotina (2026-12-09)

`frontend/tests/e2e/access/care-routine.spec.ts` em `test:e2e:access` (porta `E2E_ACCESS_PORT=8777`, porque a 8767 estava ocupada): **15/15 verdes** nas larguras 390, 768 e 1440 (5 casos × 3 larguras).

| Caso | Cobre |
| --- | --- |
| Entrada do cuidador | login sem `retorno` → `/app/rotina`; estado vazio sem "Programar cuidado" |
| Associar → concluir → corrigir | horário 3 min à frente; alerta ao lado do campo; "Com alerta" na linha; correção tira o alerta; previsão de amanhã; registros no residente; Logs |
| Reserva em dois contextos | pontual "Agora" do cuidador; a segunda cuidadora vê "Em atendimento por …" sem "Liberar"; o gestor libera; Não realizado "Outro" sem texto recusado |
| Pausa geral e pontual | pontual "Mais tarde" com Atividade livre; pausar (faixa) sem tocar a pontual; retomar; cancelar a pontual com motivo; Logs com o motivo |
| Acessibilidade | Esc mantém a reserva, Enter reabre, foco volta ao botão da linha; alvos ≥ 44 px; 320 px com texto a 200% sem rolagem horizontal |

Capturas em `screenshots/e2e/` (`rotina-vazia-cuidador`, `rotina-lista`, `popup-registro-alerta`, `registros-residente`, `popup-reserva-outra-pessoa`, `incluir-atividade`, `rotina-pausada`, `rotina-320-texto-200`, cada uma com o sufixo da largura). Conferidas com o protótipo aprovado: lista em linha com as colunas Horário, Residente, Cuidado, Período, Situação e Ação, contadores, botões do cabeçalho, popup em tela cheia no celular com o alerta ao lado do campo e a barra de ações fixa.

Correções feitas pelo E2E: `select`, `input type="date"` e campos de texto sem `type` não tinham os 48 px dos campos da 010 (estilo acrescentado no bloco `rt-` e `type="text"` nos campos).


## T045: migração na prévia (2026-12-10)

- Autorizada pelo usuário. `.\infra\db.ps1 -Environment preview -Migrate` (conta `casaderepousobelotti@gmail.com`, projeto `app-casa-repouso`) → `Migrações aplicadas: 0005_care_tasks` no banco `neonurhome_preview`. A produção segue sem `0002` a `0005`.


## T046: suíte completa e SC-004 (2026-12-10)

- Barra do celular com a Rotina (decisão A do usuário, R-016): Painel · Rotina · Mais, e "Residentes" na folha "Mais". Com texto a 200%, o `shell.spec.ts` passa nas 3 larguras.
- E2E de acesso inteiro (`cd frontend; $env:E2E_ACCESS_PORT='8777'; npm.cmd run test:e2e:access`) → **147 verdes, 21 ignorados (casos de largura que não se aplicam), 0 falhas**. As rodadas anteriores revelaram 3 corridas nos testes, sempre uma por rodada:
  - Rotina: o Esc chegava antes de o foco entrar na janela de registro.
  - `care-assignments.spec.ts` (US3) e `session.spec.ts` (FR-021): o cuidador era conferido em `/app` antes do redirecionamento para a Rotina.
  - Também uma correção na tela: "Incluir atividade" fechada antes da resposta não abre mais o registro sozinha (R-017, T057).
  - O teste de acessibilidade da Rotina passou 24 de 24 vezes (8 por largura).
- pytest com `TEST_DATABASE_URL` → 773 verdes, nenhum ignorado. Os 3 de `test_release_script.py` só passam com `Git\usr\bin` no PATH: o `#!/usr/bin/env bash` dos `gcloud` falsos precisa achar o `bash`. Não é regressão.
- Vitest 574/574; `typecheck`, `biome lint`, `ruff check`, `ruff format --check` e `build` limpos; as 11 travas de contrato íntegras.
- **SC-004 (300 tarefas em até 2 s)**, medido localmente em PostgreSQL 17 (`neonur_e2e`, contas e nomes fictícios), com 30 residentes × 10 horários no dia, ou seja, 300 tarefas:
  - `GET /api/care/routine`: primeira chamada (gera o dia) 184 ms, mediana 189 ms, máximo 243 ms (10 chamadas);
  - tela, da navegação até as 300 linhas na tabela: em 390 px, mediana 277 ms e máximo 313 ms; em 1440 px, mediana 274 ms e máximo 290 ms (5 cargas cada).
  - Em ambiente local; a prévia na nuvem não foi medida.
