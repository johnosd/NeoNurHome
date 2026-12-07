# Evidência — 005-ajustes-landing-login

## 1. Aprovação da maquete (T001)

- **2026-12-07:** o usuário aprovou as maquetes A1–A4 (landing) e B (login) de `mockups.md` **como estão**.
- Escolhas registradas: frase de abertura do "Sobre" como **parágrafo em texto maior** (não `h3`); painel de marca do login **à esquerda** (como o wireframe `#login`).
- Forma da aprovação: resposta explícita à pergunta de aprovação feita no início do `sdd-execute`.

## 2. Conferência dos textos (US1)

Conferido contra `.docs/ajustes-landing-login.md`, pelo contrato 005 (casos 1–3, textos exatos) e pelas capturas de 2026-12-07:

| Pedido | Resultado |
| --- | --- |
| Hero sem "Casa de repouso em Contagem e região de BH" | `hero.tagline` removido dos dois JSONs; `.hero-tagline` não existe no preview (E2E `conversion.spec.ts`) |
| Moradia permanente | abertura, "O que oferecemos:", 7 itens, fechamento |
| Moradia temporária | abertura, 8 itens (sem repetição de medicamentos), 2 parágrafos finais |
| Day Use | abertura, 6 itens ("Administração de medicamentos;" normalizado), 2 parágrafos finais |
| Remover "Diária" e a seção própria Day Use | 3 serviços; `#day-use` inexistente no React e na casca do servidor |
| "Sobre" | frase de abertura + 2 parágrafos; texto antigo ausente |
| Horário | "Segunda a sexta, 7:00 às 19:00" e `openingHours` 07:00–19:00 |

Normalização aplicada (aprovada na entrevista): maiúscula e `;` nos itens de medicamentos e remoção da repetição na moradia temporária. `seo.description` agora cita "moradia temporária e Day Use".

## 3. Verificações executadas (2026-12-07)

| Gate | Comando | Resultado |
| --- | --- | --- |
| Tipos | `npm.cmd --prefix frontend run typecheck` | limpo |
| Lint | `npm.cmd --prefix frontend run lint` | limpo |
| Vitest | `npm.cmd --prefix frontend test` | 20 arquivos, 140/140 |
| Contrato 005 | `npm.cmd --prefix frontend test -- tests/contracts/005-ajustes-landing-login.test.tsx` | 4/4 |
| Travas | `check-contract-tests.ps1 -Slug 001…005` | 001 3/5, 002 4/5, 003 5/5, 004 5/5, 005 4/5, todas íntegras |
| Pytest | `.venv/Scripts/python.exe -m pytest backend/tests --basetemp=<TEMP>` (pela Bash) | 244 verdes, 33 pulados |
| Ruff | `ruff check backend` e `ruff format --check backend` | limpos |
| Build | `npm.cmd --prefix frontend run build` | ok |
| E2E landing | `cd frontend; npm.cmd run test:e2e` | 54/54 (390, 768 e 1440 px) |
| E2E acesso | `npm.cmd run test:e2e:access` (PostgreSQL local fictício `neonur-dev-db`) | 39/39 (390, 768 e 1440 px) |
| Gate de produção | `PYTHONPATH=backend python -m app.release_gate --config content/belotti.production.json --static frontend/dist` | `blocked: content-not-approved` (esperado) |

Limites e ressalvas, sem maquiagem:

- **Falha pré-existente de ambiente:** 3 testes de `backend/tests/test_release_script.py` falham quando o pytest é lançado pela ferramenta PowerShell e passam pela Bash. O mesmo acontece no commit base (verificado com `git worktree` de HEAD). Não relacionada à 005; não corrigida.
- **Sem axe:** o repositório não tem ferramenta de auditoria automática; a acessibilidade foi verificada por papéis, rótulos, foco, teclado, rolagem horizontal e zoom de 200% (E2E de acesso e de landing).
- **Evidência restaurada:** o E2E sobrescreve `e2e-results.json` e capturas da 001, 003 e 004; foram restaurados com `git checkout -- .sdd/specs/001-landing-institucional .sdd/specs/003-landing-seo-conversao .sdd/specs/004-acesso-equipe`.
- **Teste de contrato instável:** nenhum.

## 4. Login (US2) — conferência visual

Capturas em `screenshots/entrar-width-{390,768,1440}.png`, `entrar-erro-*` e `entrar-indisponivel-*`:

- 1440 px: duas colunas (painel escuro à esquerda, formulário à direita), símbolo branco por filtro CSS (risco R-004 não se confirmou: ficou bom, sem asset novo), logo, `h1`, subtítulo atual, Usuário, Senha com mostrar/ocultar, Entrar, "Voltar à página institucional" e "Preciso de ajuda com o acesso".
- 390 px: só o formulário, sem rolagem horizontal; o painel de marca fica oculto abaixo de 800 px (como o wireframe).
- Estado indisponível: mesmo layout, com "Voltar ao site".
- Capturas da landing para a maquete A2/A4: `sobre-width-*`, `servicos-{permanente,temporaria,dayuse}-width-*` e `hero-width-*`.

## 5. Produção: continua bloqueada

- `content/belotti.production.json` mudou só em conteúdo; o bloco `approval` (`confirmed: true`, `approvals/conferencia-2026-12-06.md`) e o registro `content/approvals/conferencia-2026-12-06.md` **não foram alterados**.
- Hash registrado: `b48ef108…16f4`; hash do `site` hoje: `86c1cfb4…c9f4`. O gate bloqueia com `content-not-approved`.
- **Para promover:** o solicitante do projeto precisa aprovar o novo conteúdo (autoridade definida na emenda de 2026-12-07 da ADR-007), e o registro de aprovação deve ser regravado com o novo `site-sha256`. Nada disso foi feito aqui. Nada foi publicado, nenhuma ação de nuvem ou GitHub, nenhum commit.

## 6. Estado

Conclusão técnica registrada. Publicação em produção e aceite do cliente seguem pendentes e separados (Constitution).

## 7. Validação do solicitante

- **2026-12-07:** o usuário testou a tela de login localmente (`.tools/start.sh`, banco de desenvolvimento) e declarou "perfeito, validado".
- Alcance: validação local da tela de entrada pelo solicitante. Não é aceite do cliente final nem aprovação do conteúdo de produção; a nova aprovação do solicitante e o novo registro de aprovação continuam pendentes (seção 5).
