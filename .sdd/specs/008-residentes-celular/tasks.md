# Tasks: Residentes no celular

## Path Conventions

- Servidor: `backend/app/residents/` (casos de uso em `service.py`, regra pura em `completion.py`); testes em `backend/tests/` (contratos em `backend/tests/contracts/`, fixtures em `backend/tests/fixtures/`).
- Tela: `frontend/src/features/residents/` (páginas, regras puras `.ts`), rotas em `frontend/src/features/access/AccessApp.tsx`, estilos em `frontend/src/styles/residents.css`.
- Testes de tela: `frontend/tests/unit/`, contratos em `frontend/tests/contracts/`, E2E em `frontend/tests/e2e/access/` (projetos `width-390`, `width-768`, `width-1440`).
- Protótipos: `.docs/prototipos/residentes-celular/`; wireframe: `.docs/design-system/wireframes/wireframes-casa-belotti.html`.
- Evidências: `.sdd/specs/008-residentes-celular/evidence.md` e `screenshots/`.

## Phase 0 - Setup e gates

### Goal

Deixar aprovado o desenho que falta (D5), a linha de base medida e o CI conferindo a trava.

### Contrato da fase

Sem contrato nesta fase (os 5 contratos devem estar vermelhos pelo motivo registrado no plano).

### Implementation

- [X] T001 Atualizar os protótipos com o percentual (D5): etiqueta "Cadastro incompleto · n%" em `1-lista.html` (lista e cards), bloco "percentual + o que falta" (com "e outros N itens que seu perfil não vê") em `3-perfil.html` e na tela final da proposta A em `2-cadastro-novo.html`; capturas PNG em 390 e 1440 px; **mostrar ao usuário e só seguir para as tarefas de tela com percentual (T016, T022, T030) depois da aprovação**.
- [X] T002 Criar `.sdd/specs/008-residentes-celular/evidence.md` com as aprovações de 2026-12-08 (protótipos 1, 2-A/2-C, 3; lista dos 25 itens; essenciais) e, depois, a aprovação do D5 com data.
- [X] T003 Linha de base: contratos vermelhos pelo motivo do plano; `npm.cmd --prefix frontend test`, `typecheck`, `lint`; `pytest backend/tests` (anotar as 3 falhas de `test_release_script.py` no Windows, R-007); travas 001–007 íntegras.
- [X] T004 [P] `.github/workflows/ci.yml`: acrescentar `node scripts/check-contract-tests.cjs --slug 008-residentes-celular`.

### Tests

- [X] T005 Conferir `node scripts/check-contract-tests.cjs --slug 008-residentes-celular` → "Trava íntegra: 3/5 casos; 2 arquivos".

### Critério de Conclusão

D5 aprovado e registrado; linha de base anotada; CI conferindo a trava.

### Registro da Fase

Status: concluída
Feito: protótipo do D5 feito num arquivo só, `4-percentual.html` + `prints/4-percentual.png` (lista, cards, perfil, fim do passo a passo, PC), em vez de alterar os protótipos 1–3; aprovado em 2026-12-08 (T001); `evidence.md` com as aprovações e a linha de base (T002, T003); linha da trava 008 no CI (T004); trava conferida (T005).
Contrato: `node scripts/check-contract-tests.cjs --slug 008-residentes-celular` → trava íntegra 3/5 casos; contratos vermelhos pelo motivo do plano (sem contrato nesta fase).
Testes executados: travas 001, 002, 003, 004, 006, 007, 008 íntegras; baseline de Vitest, typecheck, lint, pytest e ruff do planejamento (evidence.md).
Pendências: R-007 (3 falhas de `test_release_script.py` no Windows, anteriores à 008). A1 resolvida (passo a passo continua ao girar; spec ajustada).

## Phase 1 - Fundação: percentual e essencial no servidor (base da US5)

### Goal

O servidor devolve `completion` no residente e na lista, igual para todos os perfis e sem revelar valor oculto.

### Contrato da fase

- `test_fr025_fr026_fr027_fr028_percentual_conta_25_itens_e_o_essencial_decide_o_incompleto`
- `test_fr030_constitution_i_percentual_igual_para_todos_sem_revelar_item_oculto`

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_008_residentes_celular.py --basetemp=.test-tmp/<nome-novo>
```

### Implementation

- [X] T006 `backend/app/residents/completion.py`: `is_filled`, `completion`, `summary` conforme `logic/completion.md` (arredondamento metade para cima). → contrato: os dois
- [X] T007 `backend/app/residents/service.py` `view()`: acrescentar `completion` (foto pela lista de arquivos já carregada; `hidden` do ator). → contrato: os dois
- [X] T008 `service.py` `list_residents()`: acrescentar `completion` (`summary`), `room` e `birthDate` quando há valor e o perfil vê o item (calcular `hidden` antes do laço). → contrato: os dois
- [X] T009 `frontend/src/features/residents/completion.ts`: `isFilled` e `visibleFilled` espelhando a regra (logic/completion.md).

### Tests

- [X] T010 [P] `backend/tests/fixtures/completion_cases_008.json` (≥ 10 casos: vazio, só nome, "Não informado", endereço sem número, alergias por status, antecedentes só com observação, dois responsáveis com nome e telefone separados, foto, ocultos) + `backend/tests/test_residents_completion.py` rodando a fixture contra `completion()`.
- [X] T011 [P] `frontend/tests/unit/residents-completion.test.ts`: a mesma fixture contra `visibleFilled` (+ `hiddenFilled` do caso) e `isFilled`.

### Critério de Conclusão

`pytest backend/tests/contracts/test_008_residentes_celular.py` → 2/2 verdes; trava íntegra; fixture verde nos dois lados; `pytest backend/tests` sem regressão (exceto R-007).

### Registro da Fase

Status: concluída
Feito: `completion.py` (regra dos 25 itens, essenciais, arredondamento inteiro metade para cima); `view()` com `completion`; `list_residents()` com `completion`, `room` e `birthDate` visíveis (o `hidden` passou a ser calculado antes do laço); espelho `completion.ts`; fixture com 11 casos rodada nos dois lados.
Contrato: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_008_residentes_celular.py` → 2/2 verdes na primeira tentativa; `check-contract-tests.ps1 -Slug 008-residentes-celular` → trava íntegra 3/5.
Testes executados: `pytest backend/tests/test_residents_completion.py backend/tests/contracts` → 31 verdes; `pytest backend/tests` → 384 verdes, 43 ignorados (PostgreSQL sem `TEST_DATABASE_URL`), 3 falhas R-007; `npm.cmd --prefix frontend test` → 228 verdes + 3 contratos das Phases 2–3 vermelhos (esperado); `typecheck`, `lint`, `ruff check`, `ruff format --check` limpos.
Pendências: rodar os testes de PostgreSQL no gate final (a mudança não toca o store); R-007.

## Phase 2 - US1 Cadastro passo a passo no celular (P1)

### Goal

No celular, ＋ abre o passo a passo de 14 perguntas que cria o residente no nome e salva cada resposta ao avançar.

### Contrato da fase

- `US1/AC1 AC2 AC3 AC4 FR-006 FR-007 FR-008: cria pelo nome e salva cada resposta, só ela, com a versão atual`
- `US1/AC8 SC-002 FR-008 Constitution V: falha ao salvar não avança nem perde a resposta; repetir usa o mesmo requestId`

```powershell
npm.cmd --prefix frontend test -- tests/contracts/008-residentes-celular.test.tsx
```

### Implementation

- [X] T012 [P] `frontend/src/features/residents/mobile.ts`: `MOBILE_QUERY = '(max-width: 767.98px)'` e `useMobile()` sobre `useMediaQuery` (R-004).
- [X] T013 [P] `frontend/src/features/residents/wizard.ts`: lista de passos (logic/wizard.md), filtro por itens ocultos (incluindo 12–14 juntos), rótulo do botão (Continuar / Pular esta pergunta / Concluir), valor salvo de cada passo, `{nome}`/`{responsável}`.
- [X] T014 `frontend/src/features/residents/ResidentWizardPage.tsx`: carregar `GET /api/residents` (permissão e ocultos), passo do nome (`POST`), demais (`PATCH` de uma chave com `version`), `requestId` por ação mantido na nova tentativa, alertas de rede/validação/`cpf-taken`/`resident-changed`, topo ("‹", "✓ Salvo", Cancelar/Sair), "Pergunta n de N" e barra, rádios que avançam sozinhos, alergias e "Outro" com campo extra, foco ao trocar de passo, Enter = botão principal, `useUnsavedChanges`. → contrato: os dois casos US1
- [X] T015 Passo do endereço: `useCepLookup` (chave `'resident'`), resumo + "Corrigir endereço" + Número/Complemento após preencher; campos manuais se não encontrado ou fora; grava `{address}`.
- [X] T016 Passo da foto (`shrinkPhoto` + `upload`, andamento, falha com nova tentativa ou pular) e tela final (FR-014) com `CompletionSummary` (desenho D5 aprovado em T001), seções `filled de total`, "Abrir perfil de {nome}", "Cadastrar outro residente", seção → `/app/residentes/{id}/editar?secao=<chave>`.
- [X] T017 [P] `frontend/src/features/residents/CompletionSummary.tsx`: percentual, "Cadastro incompleto", lista de faltantes com rótulos (`contact` → "Responsável com telefone", `address` → "Endereço") e "e outros N itens que seu perfil não vê" (singular: "e mais 1 item que seu perfil não vê"); nunca nomeia oculto.
- [X] T018 `frontend/src/features/access/AccessApp.tsx`: `/app/residentes/novo` → `ResidentWizardPage` quando `useMobile()`, senão `ResidentFormPage` (decidido ao abrir, R-006).
- [X] T019 `frontend/src/styles/residents.css`: passo a passo (pergunta grande, campo 56 px, rodapé fixo com botão largo, alvos ≥ 48 px, 200%).

### Tests

- [X] T020 `frontend/tests/unit/residents-wizard.test.tsx`: passos ocultos somem e N muda; CPF oculto; contato com nome oculto some 12–14; CEP encontrado/não encontrado/fora; foto enviada/falha/pular; alergias informadas pedem "Quais?"; "Outro" no vínculo; `cpf-taken`; `resident-changed`; voltar e alterar grava, voltar sem alterar não grava; apagar valor salvo grava remoção; aviso de saída; tela final com `missingHidden`.

### Critério de Conclusão

`npm.cmd --prefix frontend test -- tests/contracts/008-residentes-celular.test.tsx` → os 2 casos US1 verdes; trava íntegra; `residents-wizard.test.tsx` verde; typecheck e lint limpos; contratos da 007 verdes.

### Registro da Fase

Status: Concluída (2026-12-08)
Feito: `mobile.ts` (`MOBILE_QUERY`, `useMobile`); `wizard.ts` (14 passos, ocultos, vínculo/telefone só com o nome do responsável salvo, valor salvo, o que gravar, validação, rótulo do botão); `ResidentWizardPage.tsx` (POST do nome, PATCH de uma chave com a versão, `requestId` mantido na nova tentativa da mesma resposta — R-009 —, alertas de rede/`invalid-field`/`cpf-taken`/`resident-changed`, topo com ‹ / ✓ Salvo / Cancelar-Sair, "Pergunta n de N" e barra, escolhas que avançam sozinhas, "Quais?" e "Qual?", foco ao trocar de passo, Enter = botão principal, aviso de saída; CEP da 007 com resumo, "Corrigir endereço", Número/Complemento e campos à mão; foto com envio, nova tentativa e pular; tela final com o bloco D5, seções e links `?secao=`); `CompletionSummary.tsx` (bloco D5, `missingText`, `sectionProgress`); rota no `AccessApp` decidida ao abrir e `go` sem a query (R-010); CSS do passo a passo e do bloco. `cleanAddress`/`dateLimits` movidos para `format.ts`.
Contrato: `npm.cmd --prefix frontend test -- tests/contracts/008-residentes-celular.test.tsx` → 2/2 casos US1 verdes (o de US2 segue vermelho, Phase 3); `node scripts/check-contract-tests.cjs --slug 008-residentes-celular` → trava íntegra (3/5 casos; 2 arquivos).
Testes executados: `npm.cmd --prefix frontend test -- tests/unit/residents-wizard.test.tsx` → 16/16 (2 iterações: o teste do responsável esperava pouco; os campos à mão do CEP fora do ar apareciam um quadro depois do aviso e passaram a derivar do estado). `npm.cmd --prefix frontend test` → 246 verdes + 1 contrato da Phase 3 vermelho. `run typecheck`, `run lint` (Biome, sem avisos) e `run build` limpos. Travas 001–008 íntegras (contratos da 007 verdes). Servidor não mudou nesta fase.
Pendências: conferir num celular real o rodapé com o teclado aberto e a câmera do passo da foto (quickstart, Phase 6); E2E do passo a passo na Phase 6 (T035).

## Phase 3 - US2 Lista no celular (P1)

### Goal

No celular, a lista tem busca de uma linha, abas com contagem, lista/cards lembrados e ＋ flutuante; em todas as larguras, a etiqueta de cadastro incompleto.

### Contrato da fase

- `US2/AC4 AC5 FR-003 FR-005: no celular, ＋ flutuante só para quem cadastra e na aba Ativos; modo lista/cards lembrado`

```powershell
npm.cmd --prefix frontend test -- tests/contracts/008-residentes-celular.test.tsx
```

### Implementation

- [X] T021 `frontend/src/features/residents/ResidentsListPage.tsx` no celular (`useMobile()`): busca com lupa e ✕ (rótulo acessível "Buscar pelo nome"), abas como botões `aria-pressed` "Ativos (n)"/"Arquivados (n)" (contagem das duas listas), botões "Lista"/"Cards" com `aria-pressed` e preferência no `localStorage`, residente inteiro como link para o perfil (foto/iniciais, nome, "Acomodação n · n anos"), link flutuante "Cadastrar residente" (texto "＋" visível) só com `canCreate` e aba Ativos; sem o botão do título no celular. PC igual ao de hoje. → contrato: US2
- [X] T022 Etiqueta "Cadastro incompleto · n%" (FR-029) na lista e nos cards do celular e nos cartões do PC, ativos e arquivados (desenho D5).
- [X] T023 `residents.css`: lista compacta, cards em duas colunas, abas, botão flutuante 56 px sem cobrir conteúdo (espaço no fim da lista), foco visível.

### Tests

- [X] T024 `frontend/tests/unit/residents-mobile.test.tsx` (parte lista): busca e ✕, contagem das abas, vazio, etiqueta no PC e no celular, idade e acomodação ausentes quando ocultas; `residents-pages.test.tsx` continua verde no PC.

### Critério de Conclusão

Contrato US2 verde (3/3 Vitest no arquivo); trava íntegra; testes da lista verdes no PC e no celular.

### Registro da Fase

Status: Concluída (2026-12-08)
Feito: `ResidentsListPage.tsx` no celular (`useMobile()`): título sem o botão de cadastrar, busca de uma linha com lupa e ✕ ("Buscar pelo nome"), abas "Ativos (n)"/"Arquivados (n)" como botões `aria-pressed` (as duas listas carregadas para a contagem), "Lista"/"Cards" com `aria-pressed` e preferência no `localStorage` (`neonur.residentes.exibicao`), residente inteiro como link (foto ou iniciais, nome, "Acomodação n · n anos" ou "Arquivado"), ＋ flutuante "Cadastrar residente" só com `canCreate` e na aba Ativos. PC igual ao da 006, só com a etiqueta. `IncompleteBadge` ("Cadastro incompleto · n%"; "Incompleto · n%" nos cards). CSS da lista, dos cards (2 colunas, 1 a 200%), das abas e do ＋ (56 px, espaço no fim da lista).
Contrato: `npm.cmd --prefix frontend test -- tests/contracts/008-residentes-celular.test.tsx` → 3/3 verdes; `node scripts/check-contract-tests.cjs --slug 008-residentes-celular` → trava íntegra (3/5 casos; 2 arquivos).
Testes executados: `npm.cmd --prefix frontend test -- tests/unit/residents-mobile.test.tsx` → 6/6; `tests/unit/residents-pages.test.tsx` verde no PC; `npm.cmd --prefix frontend test` → 253/253; typecheck, lint (2 iterações: `fieldset` no lugar de `div role="group"` e seletor próprio da busca) e build limpos; travas 001–008 íntegras.
Pendências: conferir no celular real a posição do ＋ sobre a barra do navegador (Phase 6, E2E/quickstart).

## Phase 4 - US3 Edição em sanfona no celular (P2)

### Goal

No celular, editar abre o cadastro inteiro em seções sanfona, uma aberta por vez, com um "Salvar".

### Contrato da fase

Sem contrato nesta fase.

### Implementation

- [X] T025 `frontend/src/features/residents/ResidentFormPage.tsx` no celular: as mesmas seções viram sanfona (um botão de cabeçalho `aria-expanded` por seção, uma aberta por vez, rola para o topo ao abrir), título com `x de y preenchidos` ao vivo (`visibleFilled(payload()) + completion.sections[s].hiddenFilled`; Pertences e anexos mostra o que tem), "Próxima seção: {título} ›", rodapé com um único "Salvar"; erro de validação abre a seção e foca o campo; PC continua em abas. Extrair o conteúdo de cada seção para uma função usada pelos dois layouts (sem duplicar campos).
- [X] T026 `?secao=<chave>` (FR-017, FR-019): abre a seção no celular e a aba no PC; o "Editar" do topo do perfil no celular aponta para a primeira seção com essencial faltando (mapa essencial → seção).
- [X] T027 `residents.css`: sanfona e rodapé.

### Tests

- [X] T028 `residents-mobile.test.tsx` (parte edição): uma seção aberta por vez; próxima seção; contagem muda ao digitar e inclui `hiddenFilled`; erro abre a seção; `?secao=` no celular e no PC; salvar envia como hoje; aviso de saída. Contratos da 007 continuam verdes (formulário no PC por padrão).

### Critério de Conclusão

Testes da edição verdes; contratos 007 e 008 verdes e travas íntegras; PC sem mudança visível além de `?secao=`.

### Registro da Fase

Status: Concluída (2026-12-08)
Feito: `ResidentFormPage.tsx`: o conteúdo de cada seção virou `sectionContent(key)` e os avisos `notices`, usados pelos dois desenhos (sem duplicar campos). No celular (`useMobile()`, ao vivo): seções em sanfona (cabeçalho `aria-expanded`, uma aberta por vez, dá para fechar, rola para o topo ao abrir), "x de y preenchidos" ao vivo (`visibleFilled(payload())` + `hiddenFilled` do servidor; Pertences e anexos mostra o que tem, com os arquivos ainda não enviados), "Próxima seção: {título} ›", rodapé com um único "Salvar"; erro de validação abre a seção do campo. `?secao=<chave>` abre a seção no celular e a aba no PC. `editPath()` em `CompletionSummary.tsx`: o "Editar cadastro" do topo do perfil abre na seção do primeiro essencial faltando que o perfil vê (FR-017, em todas as larguras); `filesProgress()` compartilhado. CSS da sanfona.
Contrato: sem contrato nesta fase; contratos 007 e 008 verdes (`npm.cmd --prefix frontend test`), travas 001–008 íntegras.
Testes executados: `npm.cmd --prefix frontend test -- tests/unit/residents-mobile.test.tsx` → 12/12 (6 da lista, 5 da sanfona, 1 do `editPath`); `npm.cmd --prefix frontend test` → 259/259; typecheck, lint (1 iteração: classe própria `rs-acc-head` no lugar de `.rs-acc > h2 > button`) e build limpos.
Pendências: nenhuma da fase. O perfil novo (Phase 5) deve manter `editPath()` no "Editar" do topo e usar `?secao=` no "Editar" de cada seção.

## Phase 5 - US4 Tela do residente e US5 "o que falta" (P2/P3)

### Goal

Em todas as larguras, a tela do residente começa pelo cartão com foto, nome e QR, com as ações no topo enxuto e o percentual com o que falta.

### Contrato da fase

Sem contrato nesta fase (regra coberta pelos contratos de servidor da Phase 1).

### Implementation

- [X] T029 `frontend/src/features/residents/ResidentProfilePage.tsx`: faixa de arquivado; topo com link "‹ Residentes", "Editar" (só `canEdit`) e menu ⋯ (`aria-haspopup`, Esc fecha, foco volta) com "Histórico de alterações" e "Arquivar residente"/"Reativar residente" (só `canArchive`; arquivar pede confirmação); cartão com foto/iniciais, nome como `h1`, nome de preferência, idade, acomodação, grau de dependência (ocultos ficam fora) e QR que leva a `/qr`; saem título, texto de apoio, "Trocar residente", "Acesso rápido" e o segundo "Editar cadastro". `ResidentHeader` continua para a tela do QR.
- [X] T030 Seções do cadastro recolhíveis, cada uma com "Editar" (`?secao=`); `CompletionSummary` perto do cartão (D5) com atalho para editar; histórico continua acessível pelo menu.
- [X] T031 Atualizar `frontend/tests/unit/residents-pages.test.tsx` e `residents-files.test.tsx` para o perfil novo (sem afrouxar o que verificam).
- [X] T032 Atualizar `frontend/tests/e2e/access/residents.spec.ts` para o perfil novo (título = nome do residente, "Editar", menu ⋯).
- [X] T033 `residents.css`: cartão (foto 76 px no celular, 140 px no PC; QR ao lado), menu, seções.

### Tests

- [X] T034 `residents-mobile.test.tsx` (parte perfil): ocultos fora do cartão; cuidador sem "Editar" e sem "Arquivar"; arquivar pede confirmação; "o que falta" com `missingHidden`; QR leva à tela do QR; seções abrem e fecham.

### Critério de Conclusão

Testes do perfil verdes no PC e no celular; testes da 006 atualizados e verdes; nenhum contrato quebrado.

### Registro da Fase

Status: Concluída (2026-12-08)
Feito: `ResidentProfilePage.tsx` (todas as larguras): topo com "‹ Residentes", "Editar" (só `canEdit`, `editPath()`) e menu ⋯ (`aria-haspopup`, foco no primeiro item, setas, Esc/fora fecha e devolve o foco) com "Histórico de alterações" (abre o bloco no fim da tela) e "Arquivar residente"/"Reativar residente" (só `canArchive`; arquivar pede confirmação); faixa de arquivado; cartão "Identificação" com foto ou iniciais, nome como `h1`, nome de preferência, idade, acomodação, grau de dependência (ocultos ficam fora) e QR que leva a `/qr`; bloco do percentual (D5) ao lado do cartão no PC e abaixo no celular, com "Completar cadastro" só para quem edita; seções recolhíveis (Dados pessoais aberta) com "Editar" de cada uma (`?secao=`); contratos de admissão na seção Admissão; inventário, fotos da entrada e documentos em Pertences e anexos. Saíram "Perfil do residente", o texto de apoio, "Trocar residente" (continua na tela do QR), "Acesso rápido" e o segundo "Editar cadastro". CSS do cartão (140 px no PC, 76 px no celular), menu e seções.
Contrato: sem contrato nesta fase; `npm.cmd --prefix frontend test` com os 3 contratos de tela da 008 e os da 007 verdes; travas 001–008 íntegras.
Testes executados: `npm.cmd --prefix frontend test -- tests/unit/residents-mobile.test.tsx` → 19/19 (7 novos do perfil; 1 iteração: o espaço antes do texto escondido do "Editar {seção}" e do "Ver QR de {nome}" passou para fora do `visually-hidden`); `residents-pages`, `residents-files` e `residents-qr` → 21/21 depois de atualizados (título = nome, "Editar", menu ⋯, confirmação de arquivar, seção "Pertences e anexos" aberta antes de olhar os anexos; nada afrouxado); `npm.cmd --prefix frontend test` → 266/266; typecheck, lint e build limpos.
Pendências: o E2E da 006 foi atualizado para a tela nova (T032), mas não rodou nesta fase (precisa do PostgreSQL); em 390 px os fluxos de lista, cadastro novo e edição da 006/007 mudaram de desenho e serão tratados na Phase 6 (R-011).

## Phase 6 - Polish

### Goal

Provar no navegador, atualizar o wireframe e a documentação, e fechar os gates.

### Contrato da fase

Todos os 5 casos verdes na suíte completa.

### Implementation

- [ ] T035 `frontend/tests/e2e/access/residents-mobile.spec.ts`: em 390, cadastro completo pelo passo a passo e cadastro interrompido (aparece "Cadastro incompleto"), lista/cards e ＋, edição em sanfona por `?secao=`, perfil novo; em 768/1440, lista e cadastro iguais aos de hoje e perfil novo; teclado e texto a 200%; capturas em `.sdd/specs/008-residentes-celular/screenshots/e2e/`. Restaurar as evidências de 001/003/004/006 depois de rodar.
- [X] T036 Atualizar o wireframe de referência (FR-034) com as telas aprovadas (lista no celular, passo a passo, sanfona, tela do residente, percentual), seguindo a forma como o arquivo monta as telas; mostrar ao usuário as capturas do wireframe atualizado.
- [X] T037 Documentação: `README.md` (residentes no celular), `CLAUDE.md` (item da 008 e estado), `.planning/backlog.md`.
- [X] T038 Revisão de segurança do diff com foco em valores ocultos (respostas de lista, perfil, `completion`) e no `localStorage` (só a preferência de modo).
- [ ] T039 Quickstart no celular real (prévia, só com autorização de publicação): rodapé visível com teclado, SC-001 (≤ 4 min), SC-003, SC-004; registrar em `evidence.md`.

### Tests

- [X] T040 Gate final: os 5 contratos; `npm.cmd --prefix frontend test`, `typecheck`, `lint`, `build`; `pytest backend/tests` com `TEST_DATABASE_URL`; `ruff check`/`format --check`; `test:e2e:access` e `test:e2e`; travas 001–008 íntegras.

### Critério de Conclusão

Gate final verde (exceto R-007 documentado), wireframe atualizado e aprovado, docs coerentes, evidências registradas.

### Registro da Fase

Status: Em andamento (2026-12-08): falta T039 (celular real, o usuário está testando na prévia) e fechar T035 (restaurar as evidências de outras features)
Feito:
- **T035:** `residents-mobile.spec.ts` (4 casos em 390 px) e testes de desenho do PC fora de 390 px (R-011). Correções de CSS achadas a 200%.
- **Correção da instabilidade do Vitest:** o "‹" do passo a passo passou a decidir pelo estado da tela (commit `abcb39c`).
- **Publicação na prévia:** autorizada; CI `48099763595` verde.
- **T036:** wireframe V7 (bloco novo no fim do arquivo, rótulo "V7 · residentes no celular", capturas em `.docs/design-system/wireframes/capturas-v7/`).
- **T037:** `README.md` (seção 008) e `CLAUDE.md` (item 9, trava 008, estado).
- **T038:** revisão de segurança sem achados (`evidence.md`).
Contrato: 5/5 verdes (3 Vitest e 2 pytest), na suíte local e no CI `48099763595`. `check-contract-tests` 008 íntegro, e as travas 001–007 também.
Testes executados (gate T040, no commit `abcb39c`; depois disso só documentação e wireframe):
- Vitest: 266/266, 12 rodadas seguidas sem falha.
- typecheck, lint e build: limpos.
- `test:e2e:access`: 64 verdes, 17 pulados por largura.
- `test:e2e`: 54 verdes.
- `pytest backend/tests` com `TEST_DATABASE_URL`: 427 verdes mais as 3 falhas de R-007.
- Ruff `check` e `format --check`: limpos.
- CI no Linux: verde.
Pendências:
- **T039:** SC-001, SC-003 e SC-004, e o rodapé com o teclado no celular real, com o resultado do teste do usuário.
- **Aprovação do wireframe V7** pelo usuário.
- **Evidências de outras features:** as capturas de 001/003/004/006/007 foram sobrescritas pelo E2E local. O `git checkout` que as restauraria foi bloqueado pela permissão; elas estão fora dos commits.

## Checklist de Release

- [X] Phase 0 concluída (D5 aprovado)
- [X] Phase 1 concluída
- [X] Phase 2 concluída
- [X] Phase 3 concluída
- [X] Phase 4 concluída
- [X] Phase 5 concluída
- [ ] Phase 6 concluída
- [X] Todos os testes de contrato verdes e `check-contract-tests.ps1 -Slug 008-residentes-celular` íntegro
- [X] Travas 001, 002, 003, 004, 006 e 007 íntegras
- [X] PC e tablet da lista e do cadastro sem mudança além da etiqueta e de `?secao=` (SC-007, capturas)
- [X] Wireframe de referência atualizado (FR-034)
- [X] Nenhum dado real; só contas e residentes fictícios

## Phase 7: Convergence

### Goal

Fechar as lacunas achadas pelo `sdd-converge` (2026-12-08).

### Implementation

- [ ] T041 Alvos de toque de 48 px nas abas "Ativos/Arquivados", nos botões "Lista/Cards" e no "Corrigir endereço" do passo a passo (`frontend/src/styles/residents.css`, `.rs-m-tabs button`, `.rs-m-view button`, `.rs-wz-link`); conferir 390 px e 200% com `residents-mobile.spec.ts`. Origem: FR-032 (achado C1, MEDIUM).
- [ ] T042 Medir SC-003 (busca, abas e 6 residentes na primeira tela em 390 × 844, modo lista) e SC-004 (foto, nome e QR sem rolar em 390 × 844 e 1440 × 900) com captura de tela inteira no tamanho exato; registrar em `evidence.md`. Junto com T039 (celular real: SC-001 e rodapé com o teclado aberto, FR-009). Origem: SC-001, SC-003, SC-004, FR-009 (achado C2, MEDIUM).
- [ ] T043 Datas do passo a passo: registrar em `plan.md` → `## Riscos e Decisões` (R-012) o uso de `type="date"` (seletor de data do aparelho) no lugar do teclado numérico pedido na FR-010, com o motivo, e pedir a confirmação do usuário; se ele preferir o teclado numérico, trocar por campo com máscara `dd/mm/aaaa` e validação da 006. Origem: FR-010 (achado C3, LOW).
- [ ] T044 Restaurar as capturas de evidência de 001/003/004/006/007 sobrescritas pelo E2E local (`git checkout` dessas pastas, com autorização do usuário) e confirmar que só as da 008 mudaram. Origem: T035 (achado C4, LOW).

### Critério de Conclusão

T041–T044 feitos; `npm.cmd --prefix frontend test`, `run lint` e o E2E `residents-mobile.spec.ts` (390 px) verdes; travas 001–008 íntegras; novo `sdd-converge` sem achados.

### Registro da Fase

Status: Adiada por decisão do usuário (2026-12-08: "pode convergir o resto; se tiver ajustes faremos posteriormente"); feature convergida com pendências (plan R-012, R-013)
Feito: T043 decidido (manter o seletor de data; abrir 50 anos antes vira ajuste posterior)
Contrato: 5/5 verdes; travas 001–008 íntegras
Testes executados: os do gate da Phase 6 (CI `48099763595`)
Pendências: T041, T042 (com T039), T044 e o ajuste do seletor de nascimento, todos em `.planning/backlog.md` → Ideias Futuras
