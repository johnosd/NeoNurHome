# Quickstart — 018 Materiais

## 1. Pré-requisitos

```powershell
docker compose -f docker-compose.dev.yml up -d db
$env:PYTHONPATH='backend'
$env:DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_dev'
.\.venv\Scripts\python.exe -m app.db.migrate                     # aplica a 0009
$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'
```

## 2. Checagens automatizadas

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_018_insumos_fechamento_mensal.py --basetemp=.test-tmp/<novo>
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 018-insumos-fechamento-mensal
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>
.\.venv\Scripts\python.exe -m ruff check backend; .\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint
Set-Location J:\NeoNurHome\frontend; npx.cmd vitest run; Set-Location J:\NeoNurHome
npm.cmd --prefix frontend run build
cd frontend; npm.cmd run test:e2e:access -- supplies.spec.ts
```

## 3. Cenário ponta a ponta (dados fictícios, prévia local)

1. Como enfermeira: Materiais › Cadastro → cadastrar "Fralda geriátrica M" (Fraldas, unidade, 2,40) e "Fralda geriátrica G" (2,60).
2. Como cuidadora, no celular (390 px): abrir o perfil de um residente → "Registrar material" → escolher "Fralda geriátrica G" → Salvar. Cronometrar (SC-001: até 2 toques e 10 s na segunda vez, com a sugestão).
3. Na Rotina, "Registrar material" para outro residente. A lista e o painel não mudam.
4. Conferir que a cuidadora não vê preço nem valor em lugar nenhum e não abre Materiais.
5. Como enfermeira: mudar o preço da Fralda G para 2,80; o uso anterior continua 2,60.
6. Lançar usos às 06:59, 07:00, 11:59, 12:00, 18:59, 19:00 e às 02:00 do dia 1º; conferir o fechamento por período e por mês (SC-002).
7. Corrigir a quantidade de um uso e anular outro; conferir a aba, o fechamento e Logs.
8. Texto a 200% e teclado: aba, janela de registro, fechamento (tabela no PC, cartões no celular), cadastro.

## 3.1 Desempenho (SC-006)

Semear 60 residentes × 5 usos/dia × 31 dias (≈ 9.300 usos) no banco local e medir `GET /api/supplies/closing?month=…` (mediana de 5). Meta: até 2 s no servidor local. Anotar em `plan.md` → Execution Notes.

## 4. Antes de publicar

- Migração `0009` no banco da prévia **com autorização do usuário**, antes do push para `main` (a app recusa esquema desatualizado, mesmo com o módulo desligado).
- Produção: sem a feature, sem `SUPPLIES_ENABLED`; promover exige autorização e as migrações `0002` a `0009`.
- Confirmar com o cliente, pela cláusula 6, que o **valor** (custo interno) entra no fechamento.
