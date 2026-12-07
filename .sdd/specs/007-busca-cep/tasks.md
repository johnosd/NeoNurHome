# Tasks: Busca de endereço pelo CEP

## Path Conventions

- Backend: `backend/app/residents/`, testes em `backend/tests/` (contratos em `backend/tests/contracts/`).
- Frontend: `frontend/src/features/residents/`, `frontend/src/styles/`, testes em `frontend/tests/{unit,contracts,e2e/access}/`.
- Apoio local: `scripts/dev/`. CI: `.github/workflows/ci.yml`.

## Phase 0 - Aprovação do desenho dos avisos (gate de D3)

### Goal

O usuário vê e aprova os três avisos junto do campo CEP antes de qualquer JSX/CSS deles.

### Contrato da fase

Sem contrato nesta fase.

### Implementation

- [X] T001 [US1] Protótipo HTML e capturas (390 e 1440) em `.sdd/specs/007-busca-cep/prototipo/` do bloco "Endereço do residente" nos estados: buscando, preenchido, CEP não encontrado e serviço indisponível, já sem o texto "Preenchimento manual". Textos de partida em logic/cep-autofill.md. **Mostrar ao usuário e esperar aprovação** (nunca maquete ASCII); registrar a resposta em `evidence.md`.

### Tests

Não se aplica.

### Critério de Conclusão

Aprovação do usuário registrada. Sem ela, a Phase 1 pode fazer o servidor (T002–T005) e a lógica pura (T007), mas não os avisos.

### Registro da Fase

Status: concluída em 2026-12-07.
Feito: protótipo e capturas em `prototipo/` (390 e 1440, quatro estados), registro em `evidence.md`.
Contrato: sem contrato nesta fase; trava da 007 íntegra.
Testes executados: `npm.cmd --prefix frontend run build` (ok); captura automatizada sem rolagem horizontal em 390 e 1440.
Pendências: nenhuma (desenho aprovado: "aprovado").

## Phase 1 - US1 Preencher o endereço do residente (P1)

### Goal

Digitar o CEP no cadastro do residente preenche o endereço, com permissão conferida no servidor e falhas tratadas.

### Contrato da fase

- `US1/AC1 …`, `US1/AC3 …`, `FR-008 FR-010: …` (`npm.cmd --prefix frontend test -- tests/contracts/007-busca-cep.test.tsx`)
- `test_fr012_fr018_constitution_…` (`pytest backend/tests/contracts/test_007_busca_cep.py -k fr012`)

### Implementation

- [X] T002 [US1] `backend/app/residents/cep.py`: `ViaCepProvider.lookup` (research R2/R3: `urllib` em `asyncio.to_thread`, 16 KB, `erro` booleano ou texto, saneamento, UF do catálogo, `CepProviderError` nas falhas, nada em log) e `CepLookup.lookup` (ordem, `asyncio.wait_for`, `None` encerra, `CepUnavailable`).
- [X] T003 [US1] `backend/app/residents/runtime.py`: provedor padrão com `CEP_BASE_URL` (`http` só local; inválido → `ResidentsConfigError`), respeitando `cep_providers`/`cep_timeout`.
- [X] T004 [US1] `backend/app/residents/service.py`: `lookup_cep(actor, cep, target)` na ordem de contracts/cep-api.md (perfil que edita, `target`, item visível, 8 dígitos). → contrato: fr012
- [X] T005 [US1] `backend/app/residents/routes.py`: `POST /api/residents/cep-lookup` junto das rotas fixas, códigos `cep-not-found` (404) e `cep-unavailable` (503) em `STATUS`. → contrato: fr012, us3
- [X] T006 [US1] `frontend/src/features/residents/api.ts`: `lookupCep(cep, target)`.
- [X] T007 [P] [US1] `frontend/src/features/residents/cep.ts`: `mergeCep` puro (logic/cep-autofill.md). → contrato: US1/AC3, FR-010
- [X] T008 [US1] `frontend/src/features/residents/useCepLookup.ts`: estado por bloco, `applied` de `fill()`, descarte por `seq`/CEP/bloco, prazo de 8 s, corpo sem `address` = indisponível, foco só se ainda no CEP. → contrato: os três da tela
- [X] T009 [US1] `ResidentFormPage.tsx` (bloco `resident`) e `fields.tsx`: ligar o hook, marcar alteração, remover o parágrafo "Preenchimento manual; não depende de consulta de CEP." (D1/FR-016). → contrato: US1/AC1
- [X] T010 [US1] `fields.tsx` + `residents.css`: linha de status sob o CEP conforme o desenho aprovado em T001, região `role="status"` presente desde o início (FR-007/008/017).
- [X] T011 [US1] `frontend/tests/unit/residents-validation.test.tsx`: contar só o POST de `/api/residents` como salvamento (R-003), sem afrouxar as asserções.

### Tests

- [X] `backend/tests/test_residents_cep.py`: adaptador com resposta simulada (encontrado, `erro: true` e `"true"`, 400/500, JSON inválido, texto longo, UF desconhecida, só o CEP na URL, nada em log) e `CEP_BASE_URL` inválida.
- [X] `frontend/tests/unit/residents-cep.test.tsx`: `mergeCep` e os três avisos (buscando, não encontrado, indisponível), troca de aba durante a busca, resposta depois de sair da tela.

### Critério de Conclusão

Os 4 casos de contrato da fase verdes; `node scripts/check-contract-tests.cjs --slug 007-busca-cep` íntegro; suítes de backend e frontend verdes; typecheck, lint e Ruff limpos.

### Registro da Fase

Status: concluída em 2026-12-07.
Feito: rota `POST /api/residents/cep-lookup` com as conferências na ordem do contrato; adaptador ViaCEP (sem seguir redirecionamento; resposta sem nenhum campo de endereço conta como falha); `CEP_BASE_URL`; `mergeCep`, `useCepLookup` e avisos aprovados no endereço do residente; texto "Preenchimento manual" removido.
Contrato: 3/3 da tela e `fr012` verdes (o `us3`, da Phase 3, também); `node scripts/check-contract-tests.cjs --slug 007-busca-cep` íntegro.
Testes executados: pytest completo com `TEST_DATABASE_URL` 413 passaram, nenhum ignorado; Vitest 199/199; typecheck, lint, Ruff e build limpos; travas 001–004, 006 e 007 íntegras. Uma falha prevista (R-003) corrigida em T011; um aviso de lint na ordem do CSS corrigido. Conferência no app real com CEP falso em 390/768/1440 (`screenshots/app/`).
Pendências: texto a 200%, teclado e E2E permanente ficam para T016.

## Phase 2 - US2 Preencher o endereço dos responsáveis (P2)

### Goal

Cada responsável preenche o próprio endereço, sem afetar os outros.

### Contrato da fase

Sem contrato próprio (os da Phase 1 continuam verdes).

### Implementation

- [ ] T012 [US2] `types.ts` e `ResidentFormPage.tsx`: `uid` estável por responsável (em `fill()` e ao adicionar), como chave React; `hasData` ignora `uid` e `payload()` não o envia (R-004).
- [ ] T013 [US2] `ResidentFormPage.tsx` (`ContactsEditor`): ligar o hook a cada bloco com `target: "contact"`; "Copiar endereço do residente" sem busca, com `applied` do CEP copiado. → FR-011, US2/AC1–AC3

### Tests

- [ ] `residents-cep.test.tsx`: dois responsáveis com CEPs diferentes; remover um com a busca pendente; copiar endereço; bloco vazio continua descartado ao salvar; endereço de responsável oculto sem campo.

### Critério de Conclusão

Cenários de US2 cobertos por teste; suíte da tela verde.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 3 - US3 Preparo para reserva paga (P3)

### Goal

Fica comprovado que um segundo provedor assume sem mudar telas, e documentado como acrescentá-lo.

### Contrato da fase

- `test_us3_fr013_fr014_…` (`pytest backend/tests/contracts/test_007_busca_cep.py`) → 2/2 no arquivo.

### Implementation

- [ ] T014 [US3] Nota curta no `README.md` (seção Residentes): o provedor atual, o que sai do sistema e como acrescentar a reserva (classe `CepProvider` + ordem em `runtime.py`; chave por Secret Manager, nunca no repositório).

### Tests

Coberto pelo contrato.

### Critério de Conclusão

Contrato verde e trava íntegra.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 4 - Polish, E2E, segurança e documentação

### Goal

Ponta a ponta no navegador, sem depender do serviço real, com revisão de segurança e documentação.

### Contrato da fase

Todos os contratos das features 001–007 verdes e íntegros (005 sem trava).

### Implementation

- [ ] T015 `scripts/dev/fake-cep.py` (biblioteca padrão; respostas no formato do ViaCEP) e `frontend/playwright.access.config.ts` com ele como `webServer` e `CEP_BASE_URL` no servidor de E2E.
- [ ] T016 `frontend/tests/e2e/access/cep.spec.ts`: preencher, trocar, não encontrado, indisponível, responsável, sem rolagem horizontal em 390/768/1440, teclado e texto a 200% (FR-017).
- [ ] T017 `.github/workflows/ci.yml`: `check-contract-tests.cjs --slug 007-busca-cep`.
- [ ] T018 `/security-review` do diff e correção dos achados.
- [ ] T019 Documentação: `.env.example` (`CEP_BASE_URL`), `README.md`, `CLAUDE.md`, `.sdd/specs/007-busca-cep/evidence.md` (serviço simulado × real), backlog.

### Tests

- [ ] `npm.cmd run test:e2e:access` e `test:e2e` verdes; restaurar capturas de 001/003/004.
- [ ] Cenário manual do quickstart §3 com o serviço real e tempo do SC-002 anotado, ou declarado não executado.

### Critério de Conclusão

Contratos verdes e travas íntegras; suítes, typecheck, lint, Ruff, build e E2E verdes; `/security-review` sem achado aberto; nada publicado sem autorização.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Checklist de Release

- [X] Phase 0: desenho dos avisos aprovado pelo usuário.
- [X] Phase 1: endereço do residente preenchido, permissão no servidor, falhas tratadas.
- [ ] Phase 2: responsáveis, sem interferência entre blocos.
- [ ] Phase 3: reserva comprovada com provedor falso e documentada.
- [ ] Phase 4: E2E, `/security-review`, documentação.
- [ ] Todos os testes de contrato verdes e `check-contract-tests` íntegro.
- [ ] Nenhum teste automatizado chama o serviço real; nenhum CEP em log.
- [ ] Publicação na prévia só com autorização (leva os commits pendentes da 006, R-005).
