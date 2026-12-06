# Quickstart: verificação do acesso da equipe

PowerShell, a partir de `J:\NeoNurHome` (letra de unidade **maiúscula** para o Vitest). Use um `--basetemp` novo a cada execução do pytest.

## 1. Pré-requisitos

```powershell
npm.cmd --prefix frontend ci
uv venv --python 3.14 .venv
uv pip sync --require-hashes --python .venv/Scripts/python.exe backend/requirements-dev.lock
docker compose -f docker-compose.dev.yml up -d db     # PostgreSQL local fictício (T005)
$env:DATABASE_URL      = 'postgresql://neonur:neonur@127.0.0.1:55432/neonur_dev'
$env:TEST_DATABASE_URL = 'postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'
$env:PYTHONPATH      = 'backend'
.\.venv\Scripts\python.exe -m app.db.migrate                      # aplica as migrações em DATABASE_URL
.\.venv\Scripts\python.exe -m app.db.migrate --env TEST_DATABASE_URL
```

Dados de teste são **sempre fictícios**; contas reais de funcionários nunca são massa de teste (ADR-002).

## 2. Verificações automáticas

```powershell
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 004-acesso-equipe   # trava íntegra (5/5)
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/q-004-a   # contratos + unitários (sem Postgres)
.\.venv\Scripts\python.exe -m pytest backend/tests/test_access_store_conformance.py --basetemp=.test-tmp/q-004-b  # com TEST_DATABASE_URL
.\.venv\Scripts\python.exe -m ruff check backend
.\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
foreach ($s in '001-landing-institucional','002-deploy-landing','003-landing-seo-conversao') { .\.planning\scripts\powershell\check-contract-tests.ps1 -Slug $s }
npm.cmd --prefix frontend run build
cd frontend; npx.cmd playwright install chromium; npm.cmd run test:e2e; npm.cmd run test:e2e:access; cd ..
```

O E2E de acesso (porta 8767) grava `e2e-results.json` em `.sdd/specs/004-acesso-equipe/`. Sem `TEST_DATABASE_URL`, a suíte de conformidade fica **ignorada com motivo explícito**; isso não conta como aprovada nas evidências.

## 3. Cenário ponta a ponta local (manual, 390 e 1440 px)

1. `python -m app.access.bootstrap create-manager --username dr.gestor --name "Gestor de Teste"` (pede a senha sem eco).
2. Subir: `$env:APP_STAGE='preview'; .\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --port 8000` com `ACCESS_COOKIE_SECURE=false` e `ACCESS_ALLOWED_ORIGINS=http://127.0.0.1:8000`.
3. Abrir `/`, ativar "Acesso da equipe" no rodapé, cair em `/entrar`.
4. Entrar como gestor, trocar a senha, abrir Gestão da equipe, criar uma enfermeira, abrir outro navegador e entrar como ela, trocar a senha.
5. Como gestor: desativar a enfermeira e confirmar que a sessão dela cai na próxima ação; reativar; redefinir senha.
6. Errar a senha 5 vezes, ver o bloqueio, desbloquear como gestor.
7. Registro de acessos: conferir os eventos e que nenhuma senha aparece.
8. Sair e usar "voltar" do navegador: nenhuma tela interna reaparece.
9. Sem `DATABASE_URL`: `/entrar` mostra "acesso ainda não disponível" e a landing segue normal.

## 4. Imagem

```powershell
docker build --build-arg APP_COMMIT=$(git rev-parse HEAD) -t neonurhome:local .
docker run -d --name belotti-004 -p 127.0.0.1:18881:8080 neonurhome:local
python scripts/smoke-image.py http://127.0.0.1:18881      # inclui /entrar (200, noindex) e /api/access/me (503 sem banco)
```

(18880 é do contêiner `belotti-001-validation`.) Repetir com `-e DATABASE_URL=… ` apontando para o Postgres local por `host.docker.internal` e conferir `/api/access/me` = 401.

## 5. Passo operacional posterior — NÃO faz parte da feature, exige autorização do usuário

Em ordem, cada item com `-DryRun` antes e custo apresentado:

1. Verificar preço e disponibilidade (edição **Enterprise**, versão, `southamerica-east1`) e propor a configuração ao usuário; teto de R$ 150/mês.
   - **Preço NÃO verificado em fonte oficial** (consulta de 06/12/2026): a página da Google não expôs a tarifa de São Paulo; uma fonte de terceiros (Bytebase) lista `db-g1-small` PostgreSQL Enterprise em São Paulo a cerca de US$ 38/mês sob demanda, **sem** armazenamento, backup e tráfego, que são cobrados à parte. Some a isso a instância mínima 1 do Cloud Run. Antes de qualquer criação: conferir a calculadora oficial, converter para reais e levar o total ao usuário.
   - O script `scripts/deploy/provision.ps1 -Step sql` mostra os comandos em dry-run por padrão (edição Enterprise explícita, versão `POSTGRES_12` a `POSTGRES_18` e região por parâmetro); só executa com `-Execute`.
   - A publicação passa a ler `CLOUDSQL_INSTANCE`, `DATABASE_URL_SECRET`, `ACCESS_ALLOWED_ORIGINS` e `MIN_INSTANCES` no `release.sh` (recusa mínimo 0 com banco). O `release.yml` ainda **não** repassa essas variáveis: acrescentá-las faz parte do passo operacional, com autorização.
2. Criar a instância Cloud SQL, o banco e o usuário; guardar `DATABASE_URL` como segredo; conceder acesso ao serviço.
3. Aplicar as migrações; criar o primeiro gestor (passo manual com Cloud SQL Auth Proxy).
4. Publicar a imagem com `--min-instances=1`, `--add-cloudsql-instances`, `ACCESS_ALLOWED_ORIGINS` com o domínio e o `run.app`, e o segredo.
5. Testar login real pelo domínio do Hosting (confirma o cookie `__session` atravessando o proxy) e pelo endereço `run.app`.
6. Backup diário, retenção de 14 dias e **ensaio de restauração** antes de qualquer dado real (ADR-001).
7. Só então cadastrar contas reais.
