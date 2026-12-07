# Tasks: Ajustes de conteúdo da landing e login fiel ao wireframe

## Path Conventions

Repositório único (ver `plan.md` → Project Structure). Frontend em `frontend/src/features/{landing,access}/` e `frontend/src/styles/`; testes em `frontend/tests/{contracts,unit,e2e}/`. Backend em `backend/app/seo.py` e `backend/tests/`. Conteúdo em `content/`. Evidência em `.sdd/specs/005-ajustes-landing-login/`. Comandos em PowerShell a partir da raiz, com **J maiúsculo** no Vitest.

Fonte de verdade dos textos do cliente: `SERVICES`, `ABOUT_BLOCKS` e as expectativas de horário em `frontend/tests/contracts/005-ajustes-landing-login.test.tsx` (travado). Regras em `logic/about-blocks.md` e `logic/login-layout.md`.

## Phase 0 - Gate de maquete

### Goal

Ter a estrutura aprovada pelo usuário antes de qualquer JSX/CSS.

### Contrato da fase

Nenhum (processo).

### Implementation

- [X] T001 Mostrar `mockups.md` (A1–A4 e B, 390 e 1440 px) ao usuário, incluir as duas perguntas do fim e **só seguir após aprovação explícita**. Registrar a decisão e a data em `.sdd/specs/005-ajustes-landing-login/evidence.md` (criar). Se pedirem ajuste, atualizar `mockups.md`/`logic/*.md` e reconfirmar; se o ajuste contrariar o contrato 005, parar e avisar (o contrato é travado).

### Tests

Não se aplica.

### Critério de Conclusão

`evidence.md` tem "Maquete aprovada em AAAA-MM-DD" com os ajustes pedidos, se houver.

### Registro da Fase

Status: concluída (2026-12-07).
Feito: T001. Maquetes A1–A4 e B mostradas e aprovadas pelo usuário "como estão", com as duas escolhas (frase de abertura do "Sobre" como parágrafo em texto maior; painel de marca do login à esquerda). Registro em `evidence.md` §1.
Contrato: sem contrato nesta fase (processo).
Testes executados: não se aplica.
Pendências: nenhuma.

## Phase 1 - US1: conteúdo da landing atualizado (P1)

### Goal

A landing mostra os textos novos, só três serviços, sem Day Use próprio, sem subtítulo no hero e com o horário 7h–19h; a casca do servidor acompanha.

### Contrato da fase

Esta fase deixa verdes os casos 1, 2 e 3 de `frontend/tests/contracts/005-ajustes-landing-login.test.tsx` (`US1/FR-001/007/009/010/011`, `US1/FR-002 a FR-008`, `US1/FR-009`):

```powershell
npm.cmd --prefix frontend test -- tests/contracts/005-ajustes-landing-login.test.tsx -t "US1"
```

Já existem e estão travados: **não** viram task de escrita. Não editar o arquivo.

### Implementation

- [X] T002 [US1] Em `content/belotti.preview.json` **e** `content/belotti.production.json`: remover `site.hero.tagline`; trocar `institution.about` pelos três blocos separados por `\n\n` (texto em `logic/about-blocks.md`); `contact.hours` = "Segunda a sexta, 7:00 às 19:00"; `seo.localBusiness.openingHours[0]` opens `07:00`, closes `19:00`; `seo.description` = "Casa de repouso em Contagem, MG, desde 2016: moradia permanente, moradia temporária e Day Use para pessoas idosas, com cuidado humanizado." **Não tocar em `approval`** (produção) nem em `content/approvals/*` → contrato: US1/FR-001/007/009/010/011
- [X] T003 [US1] Criar `frontend/src/features/landing/aboutBlocks.ts` (função pura, `logic/about-blocks.md`) e usá-la em `frontend/src/features/landing/LandingPage.tsx`: 2+ blocos → primeiro em `p.about-kicker`, demais em `p.lead`; 1 bloco → como hoje. Remover o import e o uso de `DayUseSection` → contrato: US1/FR-009, US1/FR-008
- [X] T004 [US1] Reescrever `frontend/src/features/landing/ServicesSection.tsx`: três serviços no formato `{ id, title, intro, items, closing }`, textos exatos do contrato 005 (títulos "Moradia permanente", "Moradia temporária", "Day Use"), `.service-body` com `p.service-intro`, `p.service-label` ("O que oferecemos:"), `ul` e um `p.service-closing` por fechamento; manter `details name="servicos"` com o primeiro aberto → contrato: US1/FR-002 a FR-006
- [X] T005 [US1] Apagar `frontend/src/features/landing/DayUseSection.tsx` e o bloco `.dayuse-*` (inclui a regra dentro do `@media`) de `frontend/src/styles/landing.css`; acrescentar `.about-kicker`, `.service-intro`, `.service-label` (negrito) e `.service-closing` seguindo a maquete aprovada e as classes vizinhas; garantir 390 px sem rolagem horizontal
- [X] T006 [US1] Em `backend/app/seo.py`: remover `DAYUSE_*` e a seção `id="day-use"` da casca; `SERVICES` no novo formato `(título, intro, itens, fechamentos)` com os mesmos textos do React e `SERVICES_LABEL = "O que oferecemos:"`; `about_blocks()` espelhando `aboutBlocks.ts`; casca do "Sobre" em blocos (`p.about-kicker` + `p.lead`); `hero-tagline` só quando houver (já é assim) → ver `logic/about-blocks.md`
- [X] T007 [US1] Atualizar os testes complementares que citam o conteúdo antigo (não travados): `backend/tests/test_seo.py` (remover o teste do Day Use; `len(SERVICES) == 3`, `<details` e `name="servicos"` = 3; comparar `intro`, `closing` e o rótulo com o fonte React; `opens == "07:00"`; `site.hero.tagline` ausente na lista de textos; `about` em blocos na casca; tirar `DayUseSection.tsx` da lista de `_h2s_from_react`), `frontend/tests/unit/services-section.test.tsx` (3 serviços, ordem das seções, sem `day-use`), `frontend/tests/unit/contact-section.test.tsx`, `frontend/tests/e2e/content-media.spec.ts` (3 serviços, texto do "Sobre", sem `#day-use`, `main > section` finais), `frontend/tests/e2e/conversion.spec.ts` (sem `.hero-tagline` no preview, nas duas ocorrências), `frontend/tests/e2e/landing.spec.ts` (horário 7:00–19:00)
- [X] T008 [P] [US1] Nota em `content/approvals/README.md`: `about`, `hours`, `openingHours`, `seo.description` e a remoção de `hero.tagline` (alterados em 07/12/2026) mudam o `site-sha256`; a produção só é promovida depois de nova conferência e novo registro. **Não** criar nem editar registro de aprovação.

### Tests

- [X] T009 [US1] Teste unitário de `aboutBlocks` (`frontend/tests/unit/about-blocks.test.ts`): `\n\n`, `\r\n\r\n`, 3+ quebras, espaços nas pontas, blocos vazios, uma só linha e string vazia
- [X] T010 [US1] Em `backend/tests/test_seo.py`: `about_blocks` com as mesmas entradas do T009 e a casca real do preview com os três blocos em `<p>` separados; sem `id="day-use"`; sem a palavra "Diária" na casca

### Critério de Conclusão

`npm.cmd --prefix frontend test -- tests/contracts/005-ajustes-landing-login.test.tsx -t "US1"` → 3/3 verdes e `check-contract-tests.ps1 -Slug 005-ajustes-landing-login` íntegro. `pytest backend/tests` e `npm.cmd --prefix frontend test` verdes. Em 390, 768 e 1440 px, cada texto confere linha a linha com `.docs/ajustes-landing-login.md` (exceto a normalização acordada) e não há rolagem horizontal.

### Registro da Fase

Status: concluída (2026-12-07).
Feito: T002–T010. JSONs de preview e produção (about em 3 blocos, horário 7h–19h, `openingHours`, `seo.description`, sem `hero.tagline`; `approval` intocado); `aboutBlocks.ts` + `LandingPage.tsx` (kicker e `lead`); `ServicesSection.tsx` com 3 serviços; `DayUseSection.tsx` e `.dayuse-*` removidos; `seo.py` (SERVICES novo, `SERVICES_LABEL`, `about_blocks`, sem Day Use); testes complementares atualizados (`test_seo.py`, `services-section.test.tsx`, `contact-section.test.tsx`, E2E `content-media`, `conversion`, `landing`) e novos (`about-blocks.test.ts`); nota em `content/approvals/README.md`.
Contrato: `npm.cmd --prefix frontend test -- tests/contracts/005-ajustes-landing-login.test.tsx -t "US1"` → 3/3 verdes (o caso US2 segue vermelho, esperado); trava 005 íntegra (4/5); travas 001, 002, 003 e 004 íntegras.
Testes executados: Vitest completo 137 verdes + 1 vermelho esperado (US2); `tsc --noEmit` e Biome limpos; pytest completo 244 verdes / 33 pulados (reexecutado 2x com `--basetemp` em `%TEMP%`); ruff check e format limpos. E2E ainda não rodado nesta fase (vai no Polish).
Pendências: (1) **falha pré-existente de ambiente, não da feature**: `backend/tests/test_release_script.py` (3 testes: `..._chega_ao_gcloud`, `..._caminho_antigo_continua_igual`, `..._ensaio_descarta_a_configuracao_do_banco_de_producao`) falha quando o pytest é lançado pela ferramenta PowerShell e passa quando lançado pela Bash (19/19, suíte completa 244 verdes). O mesmo ocorre no commit base (`git worktree` de HEAD: PowerShell 3 falhas; Bash 19/19), então não depende dos arquivos alterados. Provável causa: o `bash`/PATH que o teste encontra muda conforme o shell de origem no Windows. Não foi investigado nem corrigido (fora do escopo); fica aberta e **não** é tratada como "ok". (2) Bug de ferramenta (não de código): ao gerar JSON/regex por script, o `
` virou quebra real; corrigido e validado com `json.load`.

## Phase 2 - US2: login fiel ao wireframe (P2)

### Goal

`/entrar` com painel de marca, logo, link "Voltar à página institucional" e ajuda, sem alterar o fluxo da 004.

### Contrato da fase

Esta fase deixa verde o caso 4 (`US2/FR-020 a FR-026`) do mesmo arquivo:

```powershell
npm.cmd --prefix frontend test -- tests/contracts/005-ajustes-landing-login.test.tsx -t "US2"
```

### Implementation

- [X] T011 [US2] Reestruturar `frontend/src/features/access/LoginPage.tsx` conforme `logic/login-layout.md`: `div.login-layout` com `main.login-form-wrap` + `aside.login-story`, logo, `h1`, subtítulo atual, formulário atual, `a.login-return` ("Voltar à página institucional" → `/`) e botão de ajuda com `aria-expanded`/`aria-controls`, texto só quando aberto; remover `PublicTop` e a linha "Esqueceu a senha?"; estado `unavailable` no mesmo layout com o botão "Voltar ao site" → contrato: US2/FR-020 a FR-026
- [X] T012 [US2] Em `frontend/src/styles/access.css`: `.login-layout`, `.login-story`, `.login-form-wrap`, `.login-form`, `.login-brand`, `.login-return`, `.link-button` nos breakpoints 560/800/1200 px; painel `order: -1` e oculto abaixo de 800 px; símbolo branco por filtro; não alterar `.access-card`/`.access-page` das demais telas (troca de senha, área interna)
- [X] T013 [US2] Atualizar testes não travados: `frontend/tests/unit/access-login-page.test.tsx` (link "Voltar à página institucional" em vez de "Voltar ao site" no formulário, ajuda `aria-expanded`, sem a frase "Esqueceu a senha?"; o estado indisponível continua com "Voltar ao site"), `frontend/tests/unit/access-app.test.tsx` se for afetado e `frontend/tests/e2e/access/session.spec.ts` (capturas de `/entrar` em 390/768/1440 e `noHorizontalScroll`)

### Tests

- [X] T014 [US2] Teste unitário adicional: erro de login, "Entrando…" e o foco no `h1`/alerta continuam como antes com o novo layout; ajuda abre e fecha ao clicar de novo (`frontend/tests/unit/access-login-page.test.tsx`)

### Critério de Conclusão

`npm.cmd --prefix frontend test -- tests/contracts/005-ajustes-landing-login.test.tsx` → 4/4 verdes e a trava íntegra. `npm.cmd --prefix frontend test` verde. No navegador, `/entrar` em 390 e 1440 px bate com a maquete B aprovada e com o wireframe `#login`; entrar com conta fictícia (E2E de acesso) continua funcionando.

### Registro da Fase

Status: concluída (2026-12-07).
Feito: T011–T014. `LoginPage.tsx` em `div.login-layout` (formulário em `main.login-form-wrap`, painel `aside.login-story` depois no DOM), logo, subtítulo atual, link "Voltar à página institucional", ajuda `aria-expanded` com texto só quando aberta, sem `PublicTop`; estado indisponível no mesmo layout com "Voltar ao site"; CSS `.login-*` e `.link-button` em `access.css` (breakpoints 560/800/1200, painel `order: -1`, símbolo por filtro); testes unitários do login atualizados (+2 novos) e asserções de `/entrar` no E2E `session.spec.ts`.
Contrato: `npm.cmd --prefix frontend test -- tests/contracts/005-ajustes-landing-login.test.tsx` → 4/4 verdes; trava 005 íntegra (4/5); 001–004 íntegras.
Testes executados: Vitest completo 140/140; `tsc --noEmit` e Biome limpos; `npm.cmd --prefix frontend run build` ok. E2E ainda não rodado (Polish). Duas correções inline: aviso de especificidade do Biome (regra reordenada em `landing.css` e `.login-layout .login-story img` em `access.css`) e `waitFor` no teste de foco (o foco só vai ao `h1` depois da consulta de sessão).
Pendências: conferência visual do símbolo branco por filtro (R-004) e dos 3 tamanhos fica para T016 (E2E e capturas).

## Phase 3 - Polish e evidência

### Goal

Gates limpos, evidência honesta e produção claramente bloqueada.

### Contrato da fase

Todos os 4 casos do 005 verdes e as travas 001, 002, 003 e 004 íntegras:

```powershell
foreach ($s in '001-landing-institucional','002-deploy-landing','003-landing-seo-conversao','004-acesso-equipe','005-ajustes-landing-login') { .\.planning\scripts\powershell\check-contract-tests.ps1 -Slug $s }
```

### Implementation

- [X] T015 Rodar os gates (comandos em `plan.md`): typecheck, lint, Vitest completo, pytest (`--basetemp` novo), ruff check e format, build
- [X] T016 Rodar o E2E de landing (`cd frontend; npm.cmd run test:e2e`) nos 3 projetos e o de acesso (`npm.cmd run test:e2e:access`, precisa PostgreSQL local; sem ele registrar como **não executado**, nunca como aprovado). Copiar capturas de landing e `/entrar` para `.sdd/specs/005-ajustes-landing-login/screenshots/`
- [X] T017 Restaurar a evidência sobrescrita pelo E2E: `git checkout -- .sdd/specs/001-landing-institucional .sdd/specs/003-landing-seo-conversao` (e, se o E2E de acesso rodou, conferir `.sdd/specs/004-acesso-equipe/`)
- [X] T018 Conferir que `git diff` não toca `approval` em `content/belotti.production.json`, nem `content/approvals/conferencia-2026-12-06.md`, e rodar `python -m app.release_gate` (ou o teste do gate) para registrar que a produção **acusa aprovação desatualizada** (FR-012, SC-006); o preview não bloqueia
- [X] T019 Escrever `.sdd/specs/005-ajustes-landing-login/evidence.md`: maquete aprovada (data), comandos e resultados, capturas, comparação linha a linha dos textos, pendência "nova conferência do responsável antes de promover", e o fato de que não há axe no repositório (R-006)
- [X] T020 Atualizar `.planning/backlog.md` (`update-feature-status.ps1 -Status Implementada`, com o progresso das tasks) e registrar a limitação do contrato (1 lock, 1 runner)

### Tests

Cobertos por T015–T018.

### Critério de Conclusão

Todos os itens do Checklist de Release marcados; nenhuma falha pendente. Conclusão técnica, publicação e aceite do cliente ficam registrados separadamente (Constitution): a feature **não** publica nada em nuvem.

### Registro da Fase

Status: concluída (2026-12-07).
Feito: T015–T020. Gates finais; E2E da landing (54/54) e de acesso (39/39, PostgreSQL local fictício); conferência visual de `/entrar`, "Sobre" e serviços em 390 e 1440 px (capturas em `screenshots/`); evidência da 001/003/004 restaurada com `git checkout`; gate de produção rodado; `evidence.md` escrito; backlog atualizado.
Contrato: `npm.cmd --prefix frontend test -- tests/contracts/005-ajustes-landing-login.test.tsx` → 4/4 verdes; travas 001 (3/5), 002 (4/5), 003 (5/5), 004 (5/5) e 005 (4/5) íntegras.
Testes executados: `tsc --noEmit` e Biome limpos; Vitest 140/140; `ruff check` e `ruff format --check` limpos; build ok; pytest 244 verdes / 33 pulados quando lançado pela Bash (3 falhas pré-existentes do `test_release_script` quando lançado pela PowerShell, também no commit base); E2E landing 54/54; E2E acesso 39/39; `python -m app.release_gate --config content/belotti.production.json --static frontend/dist` → `blocked: content-not-approved` (esperado).
Pendências: (1) as 3 falhas pré-existentes do `test_release_script` sob PowerShell; (2) **a produção segue bloqueada até nova aprovação do solicitante e novo registro com o hash atual** (fora desta feature); (3) a SC-004 da spec cita axe, que o repositório não tem: verificada por papéis, rótulos, foco e rolagem, sem auditoria automática.

## Checklist de Release

- [X] Phase 0: maquete aprovada e registrada
- [X] Phase 1: contrato 005 casos 1–3 verdes; textos conferidos em 390/768/1440 px
- [X] Phase 2: contrato 005 caso 4 verde; `/entrar` conferido contra o wireframe em 390 e 1440 px
- [X] Todos os testes de contrato verdes (005: 4/4) e `check-contract-tests.ps1` íntegro para 001–005
- [X] typecheck, lint, Vitest, pytest, ruff (check e format) e build limpos
- [X] E2E landing e acesso executados (ou declarados não executados com o motivo)
- [X] `approval` de produção e `content/approvals/conferencia-2026-12-06.md` intocados; gate de produção acusa aprovação desatualizada
- [X] Evidência da 001/003 restaurada
- [X] `evidence.md` e backlog atualizados; nada commitado sem o usuário pedir

## Phase 4: Convergence

### Goal

Remover o código que deixou de ter uso depois do novo layout do login, sem mudar comportamento.

### Contrato da fase

Os 4 casos do 005 continuam verdes e as travas 001–005 íntegras (nenhum contrato novo):

```powershell
npm.cmd --prefix frontend test -- tests/contracts/005-ajustes-landing-login.test.tsx
```

### Implementation

- [X] T021 [LOW] Remover o código morto que sobrou da troca do `PublicTop` pelo novo layout do login: apagar `frontend/src/features/access/AccessChrome.tsx` (só exporta `PublicTop`, sem nenhum importador) e, em `frontend/src/styles/access.css`, as regras `.access-top`, `.access-top-inner` e `.access-back`. **Manter** `.access-brand` e `.app-header .access-brand img`, que o `AppShell.tsx` ainda usa. Origem: `Constitution III` (escopo explícito: nada fora do pedido) e `plan: Project Structure` (o plano e `logic/login-layout.md` diziam que o `PublicTop` "continua usado nas outras telas", o que não se confirmou: `grep PublicTop` só acha a definição)

### Tests

- [X] T022 Rodar `npm.cmd --prefix frontend run typecheck`, `run lint`, `test` e `run build` depois da remoção; conferir que `/entrar` e `/app/senha` seguem iguais no E2E de acesso (`npm.cmd run test:e2e:access`, com o PostgreSQL local) e restaurar a evidência da 001/003/004 com `git checkout`

### Critério de Conclusão

`grep -rn "PublicTop\|access-top\|access-back" frontend/src frontend/tests` não acha nada; typecheck, lint, Vitest (140/140), build e E2E de acesso (39/39) passam; contrato 005 4/4 e travas íntegras.

### Registro da Fase

Status: concluída (2026-12-07).
Feito: T021–T022. `frontend/src/features/access/AccessChrome.tsx` (só exportava `PublicTop`) removido com `git rm`; regras `.access-top`, `.access-top-inner` e `.access-back` removidas de `access.css`; `.access-brand` mantida (usada pelo `AppShell.tsx`). Nenhuma mudança de comportamento.
Contrato: `npm.cmd --prefix frontend test -- tests/contracts/005-ajustes-landing-login.test.tsx` → 4/4 verdes; trava 005 íntegra (4/5); 001 (3/5), 002 (4/5), 003 (5/5) e 004 (5/5) íntegras.
Testes executados: `grep` por `PublicTop`, `AccessChrome`, `access-top` e `access-back` em `frontend/src` e `frontend/tests` → 0 resultados; `tsc --noEmit` e Biome limpos; Vitest 140/140; build ok; E2E de acesso 39/39 (PostgreSQL local fictício); evidência da 001/003/004 restaurada com `git checkout`. Pytest não reexecutado: nenhum arquivo de backend mudou nesta fase.
Pendências: as 3 falhas pré-existentes do `test_release_script` sob PowerShell (R-008, fora do escopo); aprovação do conteúdo de produção pelo solicitante, fora desta feature.
