# Implementation Plan: Ajustes de conteúdo da landing e login fiel ao wireframe

## Summary

Duas entregas independentes sobre a base existente (001/003/004), sem dados novos e sem rota nova.

- **P1 (US1) — conteúdo da landing:** trocar o texto de dois arquivos de conteúdo (`content/belotti.preview.json` e `content/belotti.production.json`), reformatar o miolo de cada serviço em `ServicesSection.tsx` (abertura, "O que oferecemos:", lista, fechamento) com o espelho em `backend/app/seo.py`, remover a seção própria Day Use (React, CSS, espelho e testes), exibir o "Sobre" em blocos e tirar o subtítulo do hero (só dado: `hero.tagline` deixa de existir nos JSONs).
- **P2 (US2) — login:** `LoginPage.tsx` passa a duas colunas (painel de marca + formulário), com logo, "Voltar à página institucional" e "Preciso de ajuda com o acesso". O fluxo de autenticação não muda.
- **Antes de qualquer JSX/CSS:** maquetes em [mockups.md](mockups.md) mostradas e aprovadas (regra "mostrar estrutura antes"; gate T001).
- **Produção:** o conteúdo muda, o `approval` não. O gate acusa a aprovação desatualizada e a promoção fica bloqueada até nova aprovação do solicitante do projeto (FR-012; ADR-007, emenda de 2026-12-07).

## Technical Context

- **Linguagem/stack (descoberta no repositório):** Python 3.14 + FastAPI/Pydantic (`backend/app/`), React 19 + TypeScript + Vite (`frontend/src/`), Vitest/Testing Library, pytest, Playwright, Biome e Ruff. Uma imagem; `index.html` recebe a casca semântica renderizada por `backend/app/seo.py` e o React a substitui ao montar.
- **Conteúdo:** `content/belotti.*.json` (`PublicationCandidate` = `site` + `approval`). O hash do `site` fica no registro `content/approvals/conferencia-2026-12-06.md` e é checado por `release_gate.py`.
- **Espelhos que precisam andar juntos:** `ServicesSection.tsx` ↔ `seo.SERVICES` (comparados por `backend/tests/test_seo.py`); `LandingPage.tsx` ↔ `seo.shell_html` (títulos `h2` comparados pelo mesmo teste); `about` em blocos (função nova nos dois lados).
- **Storage/rede/dependências:** nenhum. Sem dependência nova, sem migração, sem endpoint, sem mudança de CSP (nenhuma origem externa).
- **Performance/escala:** o texto dos serviços cresce de ~4 itens curtos para ~7 itens + 3 parágrafos por serviço; o acordeão `details` nativo continua e mantém um aberto por vez.
- **Plataforma-alvo:** 390 px, 768 px e 1440 px (projetos Playwright `width-390`, `width-768`, `width-1440`).
- **ADRs relevantes lidas:** ADR-007 (preview por link; real exige aprovação), ADR-010 (login próprio por usuário e senha; nada de recuperação por e-mail) — nenhuma é contrariada.
- **Constraints conhecidas:** contratos travados 001–004 (ver Estratégia de Testes); `approvedSiteFixture()` tem `about` de uma só linha e a 003 exige que o `hero.tagline` ainda apareça quando existir (`hero.tagline` continua suportado pelo código; só o **conteúdo** o deixa vazio).
- **NEEDS CLARIFICATION:** nenhum aberto. A única dependência externa é a nova aprovação do solicitante do projeto, tratada fora desta feature.

## Decisões Invariantes

1. **Tagline é conteúdo, não código.** Remove-se a chave `hero.tagline` dos dois JSONs; `LandingPage.tsx`, `seo.py`, `types.ts`, `public_site.py` e `publication.ts` continuam aceitando o campo (o contrato 003 C01 renderiza a tagline sintética).
2. **Três serviços, ordem fixa:** Moradia permanente, Moradia temporária, Day Use. Os textos do cliente são aplicados sem reescrita, só com a normalização acordada (maiúscula e `;` nos itens de medicamentos; sem repetição na temporária). Nome visível: "Moradia temporária" (não "Hospedagem temporária").
3. **Forma de cada serviço:** `{ title, intro, items, closing[] }` com o rótulo fixo "O que oferecemos:" no código (não no dado). `ServicesSection.tsx` e `seo.SERVICES` têm exatamente os mesmos textos.
4. **Acordeão intacto:** `details name="servicos"`, primeiro aberto, `summary` com número, `h3` e Abrir/Fechar. Só o `.service-body` muda.
5. **Day Use some como seção:** apagar `DayUseSection.tsx`, `DAYUSE_*` em `seo.py`, o bloco `.dayuse-*` de `landing.css` e os testes dessa seção. Nada redireciona `#day-use`: um fragmento sem alvo é inofensivo (edge case aceito).
6. **"Sobre" em blocos separados por linha em branco, no mesmo campo `institution.about`** (sem campo novo). Regra única nos dois lados (detalhe em [logic/about-blocks.md](logic/about-blocks.md)): com 2 ou mais blocos, o primeiro é a frase de abertura (`p.about-kicker`) e os demais são `p.lead`; com 1 bloco, nada muda (fixtures e fallback).
7. **O `h2` do "Sobre" ("Desde 2016, cuidado com carinho.") e a ordem das demais seções não mudam.**
8. **Horário:** texto "Segunda a sexta, 7:00 às 19:00" e `openingHours` 07:00–19:00, mesmos dias, nos dois JSONs. `seo.description` troca "hospedagem temporária e diária" por "moradia temporária e Day Use" (≤ 170 caracteres).
9. **`approval` de produção intocado e nenhum arquivo de `content/approvals/` alterado** (exceto a nota no `README.md`). Quem aprova é o solicitante do projeto (ADR-007, emenda de 2026-12-07); o registro só é regravado quando ele aprovar um conteúdo específico, fora desta feature.
10. **Login:** duas colunas ≥ 800 px, uma coluna abaixo disso com o painel de marca oculto, como o wireframe (detalhe em [logic/login-layout.md](logic/login-layout.md)). A ajuda é uma divulgação inline (`button aria-expanded` + texto), sem diálogo, sem rota e sem API; substitui a linha "Esqueceu a senha? Peça ao gestor da casa.". O estado "indisponível" mantém o link "Voltar ao site".
11. **Fluxo de autenticação, mensagens de erro, foco e cookies da 004 não mudam.** Só marcação e CSS de `LoginPage.tsx`/`access.css`.
12. **Sem asset novo:** o símbolo branco do painel vem de `/brand/belotti-simbolo.png` com filtro CSS, a menos que a conferência visual mostre que não funciona (então o executor para e pergunta).

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | Passa: só texto público e marcação; nenhum dado pessoal, segredo ou rota nova. | Passa: o login mantém as mesmas chamadas e mensagens; a ajuda não promete recuperação por e-mail; produção continua bloqueada por aprovação (inv. 9). | Contrato US2; testes `access-login-page`; gate do release. |
| II. Modularidade e fronteiras com fornecedores | Passa: sem fornecedor novo. | Passa: o espelho servidor/React existente é reaproveitado, sem camada nova. | `test_seo.py`. |
| III. Escopo explícito e decisões rastreáveis | Passa: pedido restrito ao `.docs/ajustes-landing-login.md`; decisões da entrevista em spec.md. | Passa: nada fora do pedido (galeria, contato e ordem das seções intactos); mudança de estrutura passa por maquete (T001). | spec.md `## Clarifications`; mockups.md; evidence.md. |
| IV. Qualidade verificável e evidência honesta | Passa: gates definidos. | Passa: 4 contratos travados + testes complementares + E2E nos 3 tamanhos. Não há axe no repositório: SC-004 será verificado por papéis/rótulos nos testes e inspeção, sem declarar auditoria automática. | Estratégia de Testes. |
| V. Integridade, autoria e recuperação | Não se aplica: sem persistência nem dado assistencial. | Não se aplica. | — |

## Project Structure

Árvore real tocada (nenhum diretório novo além da pasta da feature):

```text
content/
├── belotti.preview.json            # tagline, about, hours, seo.description, openingHours
├── belotti.production.json         # idem; approval NÃO muda
└── approvals/README.md             # nota: tagline/horário/about exigem nova conferência
backend/
├── app/seo.py                      # SERVICES novo formato, sem DAYUSE_*, about em blocos, casca
└── tests/test_seo.py               # espelho, 3 serviços, sem day-use, opens 07:00, about em blocos
frontend/
├── src/
│   ├── features/
│   │   ├── landing/
│   │   │   ├── ServicesSection.tsx # 3 serviços, novo miolo
│   │   │   ├── LandingPage.tsx     # sem DayUseSection; about em blocos
│   │   │   ├── DayUseSection.tsx   # REMOVER
│   │   │   └── aboutBlocks.ts      # NOVO: função pura de divisão do "Sobre"
│   │   └── access/LoginPage.tsx    # duas colunas, logo, links, ajuda
│   └── styles/
│       ├── landing.css             # remover .dayuse-*; ajustar .service-body*, .about-kicker
│       └── access.css              # .login-layout, .login-story, .login-form-wrap…
└── tests/
    ├── contracts/005-ajustes-landing-login.test.tsx   # TRAVADO (4 casos)
    ├── unit/{services-section,access-login-page,contact-section}.test.tsx
    └── e2e/{content-media,conversion,landing}.spec.ts + e2e/access/session.spec.ts
.sdd/specs/005-ajustes-landing-login/
├── spec.md plan.md tasks.md mockups.md quickstart.md handoff.md
├── logic/{about-blocks,login-layout}.md
└── contract-tests.lock  evidence.md (criado na execução)  screenshots/
```

Decisão de estrutura: sem camadas novas; uma função pura (`aboutBlocks.ts`) e seu espelho Python dentro de `seo.py`.

## Complexity Tracking

Nenhuma violação. Dois pontos de atenção, sem exceção a justificar: (a) o espelho duplicado de texto servidor/React já existe e é coberto por teste; (b) o contrato 005 lê os JSONs de `content/`, o que o acopla a esses arquivos de propósito (é o requisito).

## Estratégia de Testes

Prioridade: unitário → contrato → E2E → manual.

**Contratos travados (4 de 5):** `frontend/tests/contracts/005-ajustes-landing-login.test.tsx` (Vitest; o adaptador exige um único runner por trava, por isso os checks de conteúdo JSON ficam no mesmo arquivo, lendo `content/*.json` com `node:fs`).

| # | Teste (nome resumido) | Origem |
| --- | --- | --- |
| 1 | preview e produção: sem tagline, `about` em 3 blocos, horário 7h–19h, `openingHours`, sem "diária" | US1/FR-001/007/009/010/011 |
| 2 | três serviços, texto do cliente e ordem; sem `#day-use`; seções finais `equipe, servicos, contato` | US1/FR-002 a FR-008 |
| 3 | "Sobre" em blocos próprios, em ordem, sem o texto antigo | US1/FR-009 |
| 4 | login: painel de marca, logo, link "Voltar à página institucional", sem perfil/demonstração, ajuda `aria-expanded` | US2/FR-020 a FR-026 |

- Comando: `npm.cmd --prefix frontend test -- tests/contracts/005-ajustes-landing-login.test.tsx` (de `J:\NeoNurHome`, **J maiúsculo**).
- Integridade: `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 005-ajustes-landing-login` → "Trava íntegra: 4/5 casos".
- **Saída vermelha confirmada hoje (4/4):** (1) `belotti.preview.json: expected 'Casa de repouso em Contagem e região …' to be null`; (2) `expected [ 'Moradia permanente', …(3) ] to deeply equal [ 'Moradia permanente', …(2) ]`; (3) `Unable to find an element with the text: Cuidado especializado, acolhimento humanizado.`; (4) `Unable to find an element with the text: Por perto, em cada cuidado.`. Nenhuma falha é de import, sintaxe ou tipo; lint e typecheck passam com o arquivo.
- **Sem stubs:** os contratos só importam `LandingPage`, `LoginPage` e a fixture 001, que já existem.
- Suíte da área rodada com o contrato presente: `tests/unit` + contratos 001 e 003 → 132 verdes (o 005 é o único vermelho esperado).

**Testes complementares (o executor escreve/atualiza, não travados):** `backend/tests/test_seo.py` (3 serviços e textos em sincronia com o React; sem `id="day-use"`; `openingHoursSpecification[0].opens == "07:00"`; `about` em blocos na casca; sem tagline quando ausente); `frontend/tests/unit/services-section.test.tsx`, `access-login-page.test.tsx`, `contact-section.test.tsx`; E2E `content-media.spec.ts`, `conversion.spec.ts` (tagline ausente no preview), `landing.spec.ts` (horário), `access/session.spec.ts` (login em 390/768/1440 sem rolagem horizontal).

**Travas de outras features que esta pode quebrar:** 001 (H1 e link "Conversar pelo WhatsApp"), 002 (`test_fr006` lê `content/belotti.preview.json` e exige gate limpo), 003 (C01 usa `hero.tagline` sintético; C02 exige o botão "Acesso da equipe" no rodapé), 004 (backend; sem interação). Rodar as quatro verificações de trava no fim.

**Comandos-base (PowerShell, raiz, com J maiúsculo):**

```powershell
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 005-ajustes-landing-login   # e 001, 002, 003, 004
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<nome-novo>
.\.venv\Scripts\python.exe -m ruff check backend
.\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend run build
# E2E (depois do build): cd frontend; npm.cmd run test:e2e ; npm.cmd run test:e2e:access
```

O E2E sobrescreve `e2e-results.json` e capturas da 001/003: restaurar com `git checkout -- .sdd/specs/001-landing-institucional .sdd/specs/003-landing-seo-conversao`, salvo se a mudança for intencional.

## Estado Atual

Status: Implementada (2026-12-07). Conclusão técnica; produção bloqueada até nova aprovação.

| Área | Estado |
| --- | --- |
| Maquete (T001) | Aprovada em 2026-12-07 (texto maior para a abertura do "Sobre"; painel de marca à esquerda) |
| US1 conteúdo da landing | Feita: JSONs, `ServicesSection`, `aboutBlocks`, `LandingPage`, `seo.py`, CSS; Day Use removido |
| US2 login | Feita: duas colunas, logo, "Voltar à página institucional", ajuda com `aria-expanded` |
| Contrato 005 | 4/4 verdes, trava íntegra; 001–004 íntegras |
| Gates | typecheck, lint, Vitest 140/140, pytest 244, ruff, build; E2E 54/54 e 39/39 (acesso reexecutado após a Phase 4) |
| Convergência | Phase 4 concluída (código morto do `PublicTop` removido); falta rodar `sdd-converge` de novo |
| Produção | Bloqueada (`content-not-approved`); `approval` intocado |

## Riscos e Decisões

| ID | Risco / decisão | Tratamento |
| --- | --- | --- |
| R-001 | O hash do `site` de produção muda e a aprovação de 06/12 deixa de valer. | Inv. 9: não regravar aprovação; registrar em `evidence.md` e no README que a promoção depende de nova conferência. Nada de publicar. |
| R-002 | Divergência servidor/React nos textos novos (já houve risco R-003 na 003). | Resolvido: `test_seo.py` compara títulos, intro, itens e fechamentos com o fonte React; o contrato 2 fixa o texto no React (16/16 verdes no `test_seo.py`). |
| R-003 | Acordeão com 7–8 itens e 3 parágrafos pode ficar longo e quebrar em 390 px. | Resolvido: maquete aprovada (T001); E2E 54/54 nos 3 projetos e capturas sem rolagem horizontal em 390 e 1440 px. |
| R-004 | Símbolo "branco" do painel de login pode não ficar bom só com filtro CSS. | Resolvido: conferido no navegador em 1440 px; ficou bom, sem asset novo. |
| R-005 | O estado "indisponível" do login perde o cabeçalho `PublicTop` (hoje o link "Voltar ao site" vinha dele ou do cartão). | Resolvido: o botão "Voltar ao site" do estado indisponível foi mantido; testes da 004 e `session.spec.ts` passam (39/39). |
| R-006 | SC-004 da spec cita axe, mas o repositório não tem ferramenta de axe. | Resolvido: acessibilidade verificada por papéis, rótulos, foco, teclado, rolagem e zoom de 200% sem declarar auditoria automática. A redação da SC-004 continua citando axe (desvio registrado em "Resultado Final"). |
| R-007 | O E2E de acesso e o de landing escrevem evidência da 001/003/004. | Resolvido: evidência da 001/003/004 restaurada com `git checkout` depois de cada E2E. |
| D-001 | Ajuda do login como divulgação inline, não diálogo. | Menos código, sem armadilha de foco; atende FR-024. |
| R-008 | `test_release_script.py` (3 testes) falha quando o pytest é lançado pela ferramenta PowerShell e passa pela Bash, inclusive no commit base. | Pré-existente e de ambiente (shell/PATH no Windows); não corrigido por estar fora do escopo. Rodar o pytest pela Bash ou registrar a limitação. |
| R-009 | Ao gerar JSON/regex por script embutido no shell, a sequência `\n` virou quebra de linha real e deixou o JSON inválido. | Resolvido: reescrito e validado com `json.load`. Preferir a ferramenta Edit ou `chr(92)` em scripts. |

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-07 | Phase 0 | Maquetes A1–A4 e B aprovadas pelo usuário. | — |
| 2026-12-07 | Phase 1 (US1) | Conteúdo, serviços, "Sobre" em blocos, Day Use removido, `seo.py` e testes; contrato casos 1–3 verdes. | `test_release_script` sob PowerShell (R-008). |
| 2026-12-07 | Phase 2 (US2) | Login em duas colunas; contrato caso 4 verde; testes do login atualizados. | — |
| 2026-12-07 | Phase 3 (Polish) | Gates, E2E 54/54 e 39/39, capturas, gate de produção, evidência restaurada, `evidence.md`. | Nova aprovação do solicitante para promover. |
| 2026-12-07 | Phase 4 (Convergence) | T021–T022: removidos `AccessChrome.tsx` (`PublicTop`) e as regras `.access-top*`/`.access-back`; gates e E2E de acesso 39/39 verdes. | Rodar `sdd-converge` outra vez. |

PRÓXIMO: `sdd-converge` na 005 (segunda passada, para fechar como Convergida); depois, fora desta feature, a nova aprovação do solicitante e o novo registro de aprovação antes de qualquer promoção. Nada commitado.

## Arquivos Principais

- `content/belotti.preview.json`, `content/belotti.production.json` (`approval` intocado), `content/approvals/README.md` (nota)
- `frontend/src/features/landing/{ServicesSection,LandingPage}.tsx`, `aboutBlocks.ts`; `DayUseSection.tsx` removido
- `backend/app/seo.py` e `backend/tests/test_seo.py`
- `frontend/src/features/access/LoginPage.tsx` (`AccessChrome.tsx` removido), `frontend/src/styles/{landing,access}.css`
- `frontend/tests/contracts/005-ajustes-landing-login.test.tsx` (travado), `frontend/tests/unit/{about-blocks,access-login-page,services-section}.test.*`
- `.sdd/specs/005-ajustes-landing-login/{evidence.md,screenshots/}`

## Cuidados para Retomada

- Rodar o pytest pela **Bash**: pela PowerShell, 3 testes de `test_release_script.py` falham (pré-existente, R-008).
- O E2E sobrescreve a evidência da 001/003/004: restaurar com `git checkout -- .sdd/specs/001-landing-institucional .sdd/specs/003-landing-seo-conversao .sdd/specs/004-acesso-equipe` (as capturas da 005 já foram copiadas antes).
- `DayUseSection.tsx` foi removido com `git rm` (a remoção está no índice, não commitada).
- Os JSONs de `content/` usam `\n\n` escapado no valor de `about`; o do preview tem finais de linha CRLF. Validar com `json.load` depois de editar.
- Promover para produção exige nova aprovação do solicitante e novo `site-sha256` no registro de aprovação.

## Resultado Final

Convergida em 2026-12-07, em duas passadas (a primeira gerou a Phase 4, concluída antes da segunda).

**O que foi construído**

- **US1 (conteúdo da landing):** os dois JSONs (`belotti.preview.json` e `belotti.production.json`) com o "Sobre" em três blocos, horário "Segunda a sexta, 7:00 às 19:00" e `openingHours` 07:00–19:00, `seo.description` sem "diária" e sem `hero.tagline`. `ServicesSection.tsx` com os 3 serviços do cliente (abertura, "O que oferecemos:", lista, fechamento) em acordeão, e o espelho em `backend/app/seo.py` (`SERVICES`, `SERVICES_LABEL`, `about_blocks`). `aboutBlocks.ts` e `LandingPage.tsx` mostram a frase de abertura em `p.about-kicker` e os demais blocos em `p.lead`. `DayUseSection.tsx`, `DAYUSE_*` e o CSS `.dayuse-*` foram removidos.
- **US2 (login):** `LoginPage.tsx` com `div.login-layout` (formulário em `main`, painel de marca `aside` depois no DOM e à esquerda por CSS a partir de 800 px), logo, subtítulo da 004, link "Voltar à página institucional" e ajuda com `aria-expanded`. `access.css` com os breakpoints 560, 800 e 1200 px. O fluxo de autenticação não mudou.
- **Verificação:** contrato 005 4/4 e travas 001–005 íntegras; Vitest 140/140; pytest 244 (pela Bash); ruff, tsc, Biome e build limpos; E2E de landing 54/54 e de acesso 39/39; capturas em `screenshots/`; `evidence.md` com os comandos e resultados.

**Desvios em relação ao plano e à spec**

- **Código morto do `PublicTop` (Phase 4):** o plano dizia que `PublicTop` "continua usado nas outras telas"; não era verdade. `AccessChrome.tsx` e as regras `.access-top*` e `.access-back` foram removidos (T021–T022).
- **SC-004 sem axe:** a spec cita axe, que o repositório não tem. Foi verificada por papéis, rótulos, foco, teclado, rolagem e zoom de 200%. A redação da spec não foi alterada.
- **Símbolo branco:** a spec supunha um asset branco existente. Só existe o colorido; o painel usa `filter: brightness(0) invert(1)` sobre `belotti-simbolo.png`, conferido no navegador (R-004).
- **Ajuda do login:** divulgação inline (`D-001`), sem diálogo; o texto só existe no DOM com a ajuda aberta.
- **Escolhas da maquete (2026-12-07):** frase de abertura do "Sobre" como parágrafo em texto maior (não `h3`); painel à esquerda.
- **Aprovador de produção:** a ADR-007 foi emendada em 2026-12-07 (quem aprova o conteúdo para produção é o solicitante do projeto, em nome da casa). `content/approvals/README.md` e os textos da 005 foram ajustados. A constitution não nomeia o aprovador e não mudou.
- **Contratos:** 4 dos 5 casos permitidos, em um único arquivo Vitest, porque o verificador exige um runner por trava. FR-015 (casca do servidor × React) ficou só em testes complementares (`test_seo.py`).

**Pendências que continuam abertas (não são lacunas da feature)**

- **Produção bloqueada:** `content/belotti.production.json` mudou só em conteúdo; `approval` e o registro de 06/12 não foram alterados. O gate responde `content-not-approved` (hash registrado `b48ef108…`, hash atual `86c1cfb4…`). Para promover, o solicitante aprova o novo conteúdo, o registro é regravado com o novo hash e a promoção segue manual, com autorização. Nada foi publicado e nada foi commitado.
- **R-008:** 3 testes de `test_release_script.py` falham quando o pytest é lançado pela ferramenta PowerShell e passam pela Bash, inclusive no commit base. Pré-existente, de ambiente, fora do escopo.

## Atualização pós-convergência (2026-12-07): publicada em produção

Depois do "Resultado Final" acima, o solicitante aprovou o conteúdo e a feature foi promovida para produção (commit `51fe00d`, revisão `neonurhome-00002-new`, tráfego 100%). A pendência "produção bloqueada" deixou de existir: o registro `content/approvals/conferencia-2026-12-07.md` carrega o hash atual e o gate respondeu `ok`. Detalhes, runs do CI e do Release e a conferência de fora estão em `evidence.md` §8. R-001 fica resolvido por este caminho (a aprovação foi regravada pelo solicitante, não por quem implementa). R-008 segue aberta.
