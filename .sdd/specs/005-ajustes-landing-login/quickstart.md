# Quickstart: verificação da 005

## Pré-requisitos

- `npm.cmd --prefix frontend ci` e `.venv` criados (ver `CLAUDE.md`). Rodar Vitest de `J:\NeoNurHome` com **J maiúsculo**.
- Maquete aprovada (`evidence.md`).
- PostgreSQL local só para o E2E de acesso (`docker compose -f docker-compose.dev.yml up -d db`); sem ele, o E2E de acesso fica "não executado".

## Checagens automatizadas

```powershell
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
npm.cmd --prefix frontend test -- tests/contracts/005-ajustes-landing-login.test.tsx   # 4/4
foreach ($s in '001-landing-institucional','002-deploy-landing','003-landing-seo-conversao','004-acesso-equipe','005-ajustes-landing-login') { .\.planning\scripts\powershell\check-contract-tests.ps1 -Slug $s }
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/005-a
.\.venv\Scripts\python.exe -m ruff check backend
.\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend run build
```

E2E (depois do build): `cd frontend; npx.cmd playwright install chromium; npm.cmd run test:e2e` e, com banco, `npm.cmd run test:e2e:access`. Depois: `git checkout -- .sdd/specs/001-landing-institucional .sdd/specs/003-landing-seo-conversao`.

## Cenário ponta a ponta (manual, 390 / 768 / 1440 px)

```powershell
npm.cmd --prefix frontend run build
$env:APP_STAGE='preview'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

1. `http://127.0.0.1:8000/`: o hero **não** mostra "Casa de repouso em Contagem e região de BH".
2. "Sobre": frase "Cuidado especializado, acolhimento humanizado." e dois parágrafos; sem "A Belotti nasceu do sonho…".
3. "Como podemos cuidar": três itens; abrir cada um e conferir abertura, "O que oferecemos:", lista (7 / 8 / 6 itens) e fechamento contra `.docs/ajustes-landing-login.md`. Nenhum "Diária".
4. Não existe a seção "Um dia de cuidado, enquanto a família trabalha."; as últimas seções são Cuidados, Serviços, Contato.
5. Contato: "Segunda a sexta, 7:00 às 19:00".
6. Sem JavaScript (desativar no navegador): a casca mostra os mesmos serviços, "Sobre" e horário.
7. `/entrar`: duas colunas em ≥ 800 px (painel à esquerda), uma coluna e sem painel abaixo disso; "Voltar à página institucional" leva a `/`; "Preciso de ajuda com o acesso" abre e fecha o texto; teclado percorre usuário → senha → mostrar/ocultar → Entrar → link → ajuda, com foco visível.
8. Sem banco (`DATABASE_URL` vazio): `/entrar` mostra "O acesso da equipe ainda não está disponível. Tente mais tarde." com "Voltar ao site".

## Itens de pré-aceitação (Constitution)

- Produção: `python -m app.release_gate` com a configuração de produção deve acusar aprovação desatualizada (hash diferente). **Não** corrigir regravando o registro de aprovação.
- Nenhum segredo ou dado real em arquivo; nenhuma ação em nuvem ou GitHub.
- Conclusão técnica ≠ publicação ≠ aceite do cliente: registrar separadamente.
