# Quickstart: 020 Complementos de registro

## Pré-requisitos

- `.venv` e `frontend/node_modules` instalados (CLAUDE.md › Setup); Docker com o banco local: `docker compose -f docker-compose.dev.yml up -d db`.
- Migrações até a `0010` em `neonur_test`, `neonur_dev` e `neonur_e2e`: `$env:PYTHONPATH='backend'; $env:DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/<banco>'; python -m app.db.migrate`.
- Só contas e residentes fictícios. Nunca usar `.docs/relatorios/` (dados reais).

## Checagens automatizadas

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_020_complementos_registro.py --basetemp=.test-tmp/<novo>
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 020-complementos-registro
$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>
.\.venv\Scripts\python.exe -m ruff check backend; .\.venv\Scripts\python.exe -m ruff format --check backend
Set-Location J:\NeoNurHome; npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
cd frontend; npm.cmd run test:e2e:access
```

## Cenário ponta a ponta (servidor local com `APP_STAGE=preview`, Windows com `--loop app.loop:selector_loop_factory`)

1. **Gestora:** Configurações › Contas › Ações ▾ › Registro profissional da enfermeira: COREN 123456 MG. Conferir a linha em Contas e o evento em Logs.
2. **Gestora:** Configurações › Plantões: tentar Diurno 07:00–18:00 + Noturno 19:00–07:00 (buraco às 18:00, salvar bloqueado); corrigir para 07:00–19:00 e salvar. Abrir a Rotina: grupos "Noturno de <ontem> · até 07:00", "Diurno · 07:00–19:00", "Noturno · 19:00–07:00". "Remover todos" volta a Manhã/Tarde/Noite.
3. **Residentes:** cards com "Prontuário N", lista com a coluna "Nº", busca pelo número exato.
4. **Enfermeira:** cadastrar "Insulina regular 100 UI/mL", subcutânea, dose variável, unidade "UI", regra; registrar a dose das próximas horas com "Sim · 4 UI". Outra dose (oral, pela cuidadora): "Não · Em hospital" com observação. Ver "4 UI" e "Em hospital" na Rotina e no histórico de doses.
5. **Enfermeira:** perfil › Cadastro › Avaliações de enfermagem › Nova: admissão com PA, peso e algumas seções; depois uma reavaliação com "Igual à anterior" em duas seções e um peso diferente ("mudou"). Corrigir a admissão e ver as versões.
6. **Cuidadora:** o perfil mostra as avaliações só em leitura. Gestora oculta "Avaliações de enfermagem" para o cuidador em Perfis de acesso: a seção some para a cuidadora.
7. **Série:** no `psql`, `SELECT source, variable_code, value_number FROM resident_measurement_series WHERE resident_id = '<id>'` mostra as medidas da avaliação (`assessment`) junto com as da Rotina (`routine`).

## Verificações manuais (SC-001, SC-004, SC-008)

- Texto a 200% e 390 px: folha da dose, janela do registro profissional, avaliação (formulário e leitura), Plantões, Rotina agrupada; alvos de 44 px.
- Cronometrar com uma pessoa (recomendação, não gate): admissão completa ≤ 15 min em PC/tablet, reavaliação sem mudanças ≤ 3 min; registro de dose variável com um passo a mais que hoje em celular real.

## Conferido em 29/12/2026 (T047, E2E `complementos.spec.ts`)

- Texto a 200% em 390 e 1440 px, sem rolagem lateral nem elemento passando da largura: folha da dose ("Sim" e "Não"), avaliação (admissão e reavaliação), Plantões e Rotina agrupada. Três ajustes de CSS saíram dessa conferência.
- Alvos de 44 px em 390 px: folha da dose, Plantões e avaliação.
- A janela "Registro profissional" foi conferida a 200% na convergência (T054), com correção de largura. Falta a passada em aparelho real e a cronometragem (SC-001, SC-004; T055).
- Menu lateral em tela baixa (1366×657): os subitens de Configurações caíram de 40 para 36 px e o rodapé de 44 para 40 px (só a partir de 1200 px), para caber "Plantões".

## Antes da publicação

- `0010` na prévia só com autorização do usuário, antes do push para `main` (a app recusa esquema desatualizado). Produção: junto com `0002`–`0009`, só com autorização.
- Pré-configuração do catálogo (`scripts/dev/preconfigure_care_fields.py`) na prévia: só com autorização e uma conta de gestor de lá (R-012).
