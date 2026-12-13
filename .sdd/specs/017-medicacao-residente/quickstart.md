# Quickstart: 017 Medicação

## 1. Pré-requisitos

- Dependências instaladas (CLAUDE.md, "Setup"). PostgreSQL local:
  - `docker compose -f docker-compose.dev.yml up -d db`;
  - `$env:PYTHONPATH='backend'; $env:DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_dev'; python -m app.db.migrate` (aplica a `0008`).
- Arquivos locais: `$env:FILES_STORAGE='local'; $env:FILES_LOCAL_DIR='<pasta fora de frontend/dist>'`.
- Variáveis opcionais:
  - `MEDICATION_ENABLED=true` (já é o padrão na prévia);
  - `MEDICATION_CAREGIVER_ROUTES=oral,topica` (padrão).

## 2. Checagens automatizadas

```powershell
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 017-medicacao-residente
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_017_medicacao_residente.py --basetemp=.test-tmp/q017-c
$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/q017-all
.\.venv\Scripts\python.exe -m ruff check backend; .\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend run typecheck; npm.cmd --prefix frontend run lint; npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
cd frontend; npm.cmd run test:e2e:access
```

Rode as travas de todas as features (001–004 e 006–017). Restaure as evidências sobrescritas pelo E2E: `git checkout -- .sdd/specs/004-acesso-equipe/e2e-results.json`.

## 3. Cenário ponta a ponta (prévia local, contas fictícias)

1. **Enfermeira, no celular (390 px).**
   - Abra Residentes › Maria › aba "Medicamentos". O estado vazio oferece "Cadastrar medicamento" e "Adicionar receita".
   - Adicione uma receita com foto, médico, data e "válida até" daqui a 3 dias. Ela mostra "Vence em 3 dias", e nenhuma notificação aparece.
   - Cadastre:
     - "Losartana potássica 50 mg", comprimido, oral, 1 comprimido, todos os dias 08:00 e 20:00, ligada à receita;
     - um medicamento sem receita: aparece "Sem receita anexada";
     - "Dipirona 500 mg", se necessário;
     - "Carbonato de cálcio" às 12:00 com o "Agendamento na Rotina" desligado: aparece "Fora da Rotina".
   - Na Losartana, use "Trocar dose" para 100 mg a partir de amanhã. Confira "Substitui" e "Substituído em".
2. **Cuidadora, no celular.**
   - Na Rotina, as doses do dia aparecem com a etiqueta "Medicamento". O filtro "Tipo: Medicamentos" deixa só as doses.
   - Abra uma dose, confira a foto e a dose e marque "Sim". Leva até 3 toques e 15 s (SC-001, cronometrar).
   - Marque "Não" sem observação e veja o pedido de observação. Marque com observação.
   - Uma dose subcutânea mostra "Só enfermagem ou gestor registram esta dose".
   - Na aba, registre a dipirona "se necessário".
3. **Enfermeira, no desktop (1440 px).**
   - Abra a grade do mês e confira as marcas.
   - Toque numa célula ✗ e use "Corrigir".
   - Na Visão geral, o "Em atraso" conta doses e cuidados.
4. **Gestor:** em Configurações › Logs, filtre pelo residente e veja os eventos de medicação.
5. **Texto a 200% e teclado:** abas, diálogos e grade sem corte e com foco visível, em 390 e 1440 px (SC-007).
6. **Desempenho (R-007):**
   - Com `scripts/dev/` crie uma semente fictícia com 60 residentes e 7 medicamentos cada.
   - Meça `GET /api/care/routine` (cerca de 1.500 linhas): o alvo é até 2 s na tela local.
   - Registre o número em `plan.md` → Execution Notes.
7. **Ensaio do SC-006:** a enfermeira cadastra 1 receita e 7 medicamentos em até 10 minutos, com dados fictícios. Cronometre e registre.

## 4. Itens transversais (constitution, "Verificações antes da publicação")

- **Migração `0008` no banco da prévia:** exige **autorização do usuário** e deve ser aplicada antes do push para `main`, porque a app recusa partir com o esquema desatualizado.
- **Produção:** continua sem a feature e sem `0002` a `0008`. Promover exige autorização, e dados reais exigem o backup de arquivos (ADR-011).
- **Configuração:** nenhum segredo novo. `MEDICATION_CAREGIVER_ROUTES` fica no serviço de cada casa (ADR-012).
- **Logs técnicos:** conferir que não saem nome de medicamento, observação nem nome do médico (FR-026, Constitution I).
- **CI:** acrescentar `node scripts/check-contract-tests.cjs --slug 017-medicacao-residente` em `.github/workflows/ci.yml`.
- **Celular real** (recomendado, não bloqueia): a Rotina e o `DoseSheet` num aparelho de 390 px.
