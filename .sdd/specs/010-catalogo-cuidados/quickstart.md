# Quickstart — 010 Catálogo de cuidados

Comandos em PowerShell, a partir de `J:\NeoNurHome`, com o drive em **maiúscula** (Vitest falha a partir de `j:\`).

## Pré-requisitos

- `.venv` e `frontend/node_modules` instalados (ver CLAUDE.md).
- PostgreSQL local: `docker compose -f docker-compose.dev.yml up -d db`.
- Migração nova: `$env:PYTHONPATH='backend'; $env:DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_dev'; .\.venv\Scripts\python.exe -m app.db.migrate`. A saída deve listar `0003_care`. Sem ela, a partida recusa com `access-schema-outdated`.
- `TEST_DATABASE_URL=postgresql://neonur:neonur@127.0.0.1:55432/neonur_test` para a conformidade PostgreSQL. Sem ela, os testes são pulados, e **pulado não é aprovado**.

## Checagens automatizadas

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_010_catalogo_cuidados.py --basetemp=.test-tmp/<novo>   # 5/5
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 010-catalogo-cuidados
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>
.\.venv\Scripts\python.exe -m ruff check backend; .\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
cd frontend; npm.cmd run test:e2e:access   # inclui care.spec.ts, care-catalog.spec.ts e care-editor.spec.ts (390/768/1440)
# Se a 8767 estiver ocupada: $env:E2E_ACCESS_PORT='8791'. O reporter regrava
# .sdd/specs/004-acesso-equipe/e2e-results.json e as capturas de outras features: restaure com git checkout.
```

Também rode as travas das outras features: `node scripts/check-contract-tests.cjs --slug <slug>` para 001, 002, 003, 004, 006, 007, 008 e 009.

## Cenário ponta a ponta (prévia local)

1. Suba o app com banco, conforme o CLAUDE.md (`--loop app.loop:selector_loop_factory` no Windows, `ACCESS_COOKIE_SECURE=false`, `ACCESS_ALLOWED_ORIGINS=http://127.0.0.1:8000`), com `APP_STAGE=preview`.
2. Entre como cuidador fictício:
   - "Cuidados" está ativo no menu e abre o catálogo com 10 modelos;
   - Rotina e Residente aparecem "Em breve";
   - não há Criar, Editar nem ⋯ de alteração;
   - a Prévia de Sinais vitais aceita valores de teste e marca 38,2 °C como acima da faixa.
3. Entre como enfermeiro:
   - crie "Curativo" com os 8 tipos e confira a prévia ao lado (1440 px);
   - salve; ele aparece como versão 1.
4. Edite "Sinais vitais":
   - mova Temperatura para o fim (arrastando e também com Descer) e salve;
   - o Histórico mostra as versões 2 e 1;
   - "Ver campos desta versão" da versão 1 mostra a ordem antiga.
5. Abra a mesma edição em duas abas e salve nas duas: a segunda recebe o aviso de versão mais recente.
6. Desative e reative "Curativo"; depois exclua-o, confirmando.
7. Entre como gestor: em Configurações › Logs, filtre por "Cuidados". Aparecem os eventos acima e os 10 "Criou o cuidado" do Sistema.
8. Celular (390 px):
   - a lista é de linhas expansíveis (fechada, só o título), com "Por página" 10, 30 ou 50 e paginação; o ＋ flutuante fica acima da barra e não cobre "Próxima";
   - no editor não há barra inferior; tocar num campo abre a tela própria com "Concluir";
   - gire o aparelho no meio da edição e confira que nada se perde;
   - com texto a 200%, a barra de salvar não cobre campos.
9. Desligado: com `CARE_ENABLED=false`, "Cuidados" volta a ficar desativado (`GET /api/access/me` traz `modules.care: false`), `/api/care/templates` responde 503 com sessão e 401 sem ela, e Logs não traz eventos de cuidados.

O E2E deixa o catálogo semeado a cada teste (`scripts/dev/seed-access-e2e.py` grava os 10 modelos): o servidor só semeia uma vez por processo.

## Imagem

```powershell
docker build --build-arg APP_COMMIT=$(git rev-parse HEAD) -t neonurhome:local .
$env:MSYS_NO_PATHCONV='1'
docker run -d --name neonur-smoke -p 127.0.0.1:18881:8080 -e DATABASE_URL=postgresql://neonur:neonur@host.docker.internal:55432/neonur_e2e -e ACCESS_ALLOWED_ORIGINS=http://127.0.0.1:18881 -e ACCESS_COOKIE_SECURE=false neonurhome:local   # com CARE_ENABLED=false para o módulo desligado
.\.venv\Scripts\python.exe scripts/smoke-image.py http://127.0.0.1:18881 com-banco
```

`/api/care/templates` responde 401 sem sessão, com o módulo ligado ou desligado.

## Itens transversais (constitution, verificações antes da publicação)

- **Migração na prévia:** antes do push para `main`, a `0003_care` precisa estar aplicada no banco da prévia. Sem ela, a nova imagem não sobe (`access-schema-outdated`). Isso é mudança na nuvem e exige autorização.
- **Produção:** o módulo fica desligado (`CARE_ENABLED` ausente). Mesmo assim, `0002` e `0003` precisam estar aplicadas antes de qualquer promoção, porque a partida confere a última migração. Isso exige autorização.
- **Custo:** nenhum recurso novo; o mesmo Cloud SQL.
- **Segredos:** nenhum novo. O catálogo não guarda dado de residente.
- **Telefone real:** a passada em aparelho real para arrastar com o dedo é recomendada, não um gate. O E2E cobre o toque emulado.
