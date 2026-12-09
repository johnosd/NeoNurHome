# Quickstart — 011 Associação e agendamento

Comandos em PowerShell, a partir de `J:\NeoNurHome` (drive em **maiúscula**).

## Pré-requisitos

- `.venv` e `frontend/node_modules`; PostgreSQL local (`docker compose -f docker-compose.dev.yml up -d db`).
- Migração nova: `$env:PYTHONPATH='backend'; $env:DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_dev'; .\.venv\Scripts\python.exe -m app.db.migrate` deve listar `0004_care_assignments`.
- `TEST_DATABASE_URL=postgresql://neonur:neonur@127.0.0.1:55432/neonur_test` para a conformidade (pulado não é aprovado).

## Checagens automatizadas

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_011_associacao_cuidados.py --basetemp=.test-tmp/<novo>   # 5/5
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 011-associacao-cuidados
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>
.\.venv\Scripts\python.exe -m ruff check backend scripts/dev; .\.venv\Scripts\python.exe -m ruff format --check backend scripts/dev
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
cd frontend; $env:E2E_ACCESS_PORT='8791'; npx.cmd playwright test -c playwright.access.config.ts
```

Travas das outras features: 001 a 010 (`check-contract-tests.ps1 -Slug <slug>`).

## Cenário ponta a ponta (local, contas fictícias)

1. Enfermeiro abre um residente: a seção "Cuidados" mostra o estado vazio e "Associar cuidado".
2. Associa "Sinais vitais": todos os dias 07:00 e 14:00; segunda e terça 08:00; sexta 20:00. O resumo e os próximos 5 batem com a regra; salvar mostra o cuidado ativo.
3. Tenta associar "Sinais vitais" de novo: o modelo não aparece na escolha (já associado).
4. Pausa com retomada em 3 dias: "Pausada", próximos horários a partir da retomada. Retoma. Encerra e reabre.
5. No catálogo, "Sinais vitais" mostra "usado por 1 residente"; excluir é recusado; editar o modelo cria a versão 2, e o residente mostra "Há uma versão mais nova (2)" até "Atualizar".
6. Como cuidador: vê os cuidados, sem ações. Como gestor: Logs › Cuidados mostra os eventos com residente e cuidado.
7. Celular (390 px): seção no perfil, editor sem barra inferior, dias em chips, adicionar horário com poucos toques; texto a 200% sem corte; girar no meio mantém o rascunho.
8. Arquivar o residente: os cuidados continuam no perfil, sem ações; reativar volta tudo.
9. Menu: Cuidados abre direto o catálogo (sem abas).

## Itens transversais (antes de publicar)

- **Migração na prévia:** `0004` antes do push para `main` (`infra/db.ps1 -Environment preview -Migrate`), com autorização do usuário. Na produção: `0002`, `0003` e `0004` antes de qualquer promoção (autorização).
- **Custo e nuvem:** nenhum recurso novo. **Segredos:** nenhum.
- **Celular real:** SC-001 (3 minutos) medido com uma pessoa; recomendado, registrar em `evidence.md`.
