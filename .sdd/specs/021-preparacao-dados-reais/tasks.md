# Tasks: 021 Preparação para dados reais em produção

## Path Conventions

- Backend em `backend/app/`, testes em `backend/tests/` (travados em `backend/tests/contracts/`).
- Frontend em `frontend/src/features/access/`, Vitest em `frontend/tests/unit/`, E2E em `frontend/tests/e2e/access/`.
- Nuvem: `scripts/deploy/` e `infra/`. Ferramentas de teste: `scripts/dev/`.
- Contratos: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_021_preparacao_dados_reais.py --basetemp=.test-tmp/<novo>`.
- **[AUT]** = muda a nuvem ou o GitHub: pedir autorização do usuário naquele momento, para aquela ação. **[CLIENTE]** = depende da casa.

## Phase 1 - Fundação e decisões

### Goal

Decisões registradas, trava no CI e lista de liberação criada.

### Contrato da fase

Nenhum.

### Implementation

- [X] T001 Emendar, com `sdd-adr` e aprovação do usuário: ADR-011 §7 (cópia dos arquivos), ADR-010 (senha e retenção do registro de acessos até a revisão de 2027-12-30, FR-030), ADR-001 (30 cópias e teto de R$ 220) e `.planning/memory/constitution.md` (teto, versão 1.4.0). Ajustar o teto citado em `AGENTS.md`. _(FR-018)_
- [X] T002 Acrescentar `node scripts/check-contract-tests.cjs --slug 021-preparacao-dados-reais` em `.github/workflows/ci.yml` e o slug na lista de `CLAUDE.md`.
- [X] T003 Criar `liberacao.md` nesta pasta com as sete condições do FR-023 (situação, evidência, data), a decisão do usuário e o aviso do prazo das cópias (R-009). Pedir ao usuário que leve à casa a aprovação do PDF e do teto. [CLIENTE]

### Tests

Nenhum.

### Critério de Conclusão

Emendas aprovadas e escritas; trava 021 íntegra; `liberacao.md` com todas as condições em "pendente".

### Registro da Fase

Status: concluída em 2026-12-30.
Feito: emendas aprovadas pelo usuário e escritas nas ADRs 001, 010 e 011, na constitution (1.4.0) e em `AGENTS.md`. Também em `.docs/arquitetura/arquitetura-referencia.md`, fora da task original e aprovado junto. Trava 021 no `ci.yml` e na lista do `CLAUDE.md`. `liberacao.md` criado com as sete condições.
Contrato: sem contrato nesta fase; trava íntegra (5/5).
Testes executados: `node scripts/check-contract-tests.cjs --slug 021-preparacao-dados-reais`.
Pendências: [CLIENTE] aprovação do PDF e concordância com R$ 220. Sem a segunda, a Phase 7 não cria recurso pago (ADR-001, 2026-12-30).

## Phase 2 - US1 Cópia e restauração dos arquivos (P1)

### Goal

Copiar, conferir, vigiar e restaurar os arquivos por linha de comando.

### Contrato da fase

`test_us1_fr001_fr002_fr005_copia_guarda_30_dias_e_so_conclui_conferida` e `test_us1_fr007_restaura_o_que_o_banco_cita_mesmo_apagado_antes_da_copia_seguinte`.

### Implementation

- [X] T004 [US1] `backend/app/backup/archive.py`: `run_backup` e `load_points` (logic/backup.md §1 a §3). → contrato: us1 fr001
- [X] T005 [US1] `backend/app/backup/archive.py`: `restore` (logic/backup.md §4). → contrato: us1 fr007
- [X] T006 [US1] `backend/app/backup/gcs.py`: `ObjectBox` com `Blob.rewrite` em laço de `token` e `if_generation_match=0`; `NotFound` vira `ObjectMissing` e `PreconditionFailed` vira `ObjectExists`. Credencial padrão no job; no computador do mantenedor, `BACKUP_ACCESS_TOKEN`, só em memória. _(FR-004)_
- [X] T007 [US1] `backend/app/backup/watch.py`: `problems()` pura (logic/backup.md §5) e leitura do último backup do banco pela API do Cloud SQL, atrás de um Protocol pequeno. _(FR-006)_
- [X] T008 [US1] `backend/app/backup/__main__.py`: `run`, `check` e `restore` conforme contracts/interfaces.md, com logs JSON só de contagens.

### Tests

- [X] T009 [P] [US1] `backend/tests/test_backup.py`: retomada do `rewrite` com cliente falso; limites de 25 h e 90 dias do vigia; saídas 0, 1 e 2; nenhum log com `residents/`; destino igual à origem recusado; recusa ao apagar não derruba a execução; `archive.py` não importa `google`.

### Critério de Conclusão

Os dois contratos us1 verdes e trava íntegra; T009 verde; ruff limpo.

### Registro da Fase

Status: concluída em 2026-12-30 (só código local).
Feito: `archive.py`, `gcs.py`, `watch.py` e `__main__.py`. Além do plano: `BackupResult.refused` (limpezas recusadas), `RestoreReport.point_at` (o ensaio precisa registrá-lo) e o vigia conta só o backup **automático** do banco (R-011).
Contrato: `pytest backend/tests/contracts/test_021_preparacao_dados_reais.py -k us1` → 2/2 verdes; trava íntegra. Os outros três seguem vermelhos pelo motivo esperado (Phases 3 e 5).
Testes executados: `pytest backend/tests/test_backup.py` → 24 passaram; residentes, agenda e acesso → 383 passaram e 38 foram pulados por falta de `TEST_DATABASE_URL` (esta fase não toca no banco); `ruff check` e `ruff format --check` limpos; `python -m app.backup run` sem variáveis → saída 2.
Pendências: nenhuma chamada real ao Cloud Storage ou ao Cloud SQL foi feita; a prova é das T030 a T032.

## Phase 3 - US2 Senhas difíceis de adivinhar (P1)

### Goal

A regra nova vale nas telas, no comando e para senhas antigas.

### Contrato da fase

`test_us2_fr009_fr010_fr011_fr012_senha_obvia_recusada_em_toda_porta` e `test_us2_fr013_fr014_senha_antiga_fora_da_regra_exige_troca_ao_entrar`.

### Implementation

- [X] T010 [US2] `backend/app/access/password_rules.py` e `common_passwords.txt` (logic/passwords.md §1, research R6), com a origem e a licença da lista em comentário do módulo. → contrato: us2 fr009
- [X] T011 [US2] Aplicar em `service.py`, `postgres.py` (`require_password_change`), `__init__.py` (`from_env`: mínimo 8 e regra ligada) e `bootstrap.py`. Conferir que `infra/db.ps1 -GeneratePassword` gera senha aceita. → contrato: us2 fr009 e fr013
- [X] T012 [US2] `PasswordPage.tsx`, `AccountsPage.tsx` e `logText.ts` com os textos de logic/passwords.md §5. Atualizar `ACCESS_MIN_PASSWORD_LENGTH` em `.env.example`, se existir lá.

### Tests

- [X] T013 [P] [US2] `backend/tests/test_password_rules.py` (SC-005: lista de recusadas e aceitas); conformidade com PostgreSQL de `require_password_change`, inclusive com hash trocado no meio; ajustar os testes não travados que fixam "6" (`test_access_settings.py`, `test_access_bootstrap.py`, `access-accounts-page.test.tsx`, `access-password-page.test.tsx`, `session.spec.ts`); erro do servidor não apaga os campos.

### Critério de Conclusão

Os dois contratos us2 verdes, **trava e contratos da 004 verdes sem edição**, Vitest e tsc limpos.

### Registro da Fase

Status: concluída em 2026-12-30.
Feito: regra em `password_rules.py`, com lista local de 4.383 senhas comuns; aplicada nas telas, na API, no comando e na entrada; textos das telas e do Logs.
Contrato: us2 2/2 verdes; 004 5/5 verdes sem edição; travas 004 e 021 íntegras.
Testes executados: `pytest backend/tests -k "access or password or bootstrap or migrate"` com PostgreSQL (263 passaram); Vitest `access` (163); tsc, Biome e ruff limpos; `session.spec.ts` e `manage.spec.ts` (15, em 390 e 1440). 300 senhas no formato de `db.ps1 -GeneratePassword` geradas, nenhuma recusada.
Pendências: nenhuma. A suíte completa é da T028.

## Phase 4 - US1, US3 e US7 Infraestrutura em script (P1)

### Goal

Tudo o que a nuvem precisa sai de scripts com dry-run por padrão.

### Contrato da fase

Nenhum.

### Implementation

- [X] T014 [US1] `scripts/deploy/provision.ps1`: etapas `sql-retention`, `backup` e `monitoring -AlertEmail` (data-model.md, contracts/interfaces.md). Antes, conferir na calculadora o preço dos alertas (research R4). O job precisa de `PYTHONPATH=/app/backend`. Agendamentos em `America/Sao_Paulo`: cópia às 03:00, vigia às 05:00 e 17:00. Soft delete `0` e retenção de 30 dias, sem travar, no cofre. _(FR-001, FR-003, FR-004, FR-006, FR-031, FR-032)_
- [X] T015 [US3] `provision.ps1 -Step budget`: atualizar o orçamento existente, achando pelo nome atual `NeoNurHome landing 15-75-150`, com avisos em 50%, 80% e 100% de R$ 220.
- [X] T016 [US1] `infra/restore-drill.ps1`: `-Environment preview|production` (produção exige `-AllowProduction`), último backup automático (D-012), restauração dos arquivos em bucket temporário sem soft delete, conferência de `crc32c` e tipo, contagem de residentes e registros, tempo total, `drills/<data>.json` e limpeza em `finally`. _(FR-007, FR-008, SC-001, SC-002)_
- [X] T017 [US7] `infra/README.md`: novas etapas, como restaurar de verdade, calendário do ensaio, custos medidos e correção da linha que diz que a restauração nunca foi ensaiada.

### Tests

- [X] T018 [P] [US1] `backend/tests/test_infra_scripts.py`: `backup`, `monitoring`, `sql-retention`, o ensaio e o teste de carga sem `-Execute` não chamam o `gcloud` (falso que falha); `run-prod` não aparece em nenhum papel do cofre; nenhum e-mail no repositório.

### Critério de Conclusão

T018 verde e o dry-run de cada etapa lido por inteiro. Nada foi criado na nuvem.

### Registro da Fase

Status: concluída em 2026-12-30.
Feito: etapas `sql-retention`, `backup` e `monitoring`; `budget` atualiza o orçamento existente; ensaio novo, com a conferência em `backend/app/backup/drill.py`; roteiro em `infra/README.md`, incluindo como restaurar de verdade. O ensaio também compara as tabelas só de anexar com as da origem.
Contrato: sem contrato nesta fase; trava 021 íntegra.
Testes executados: `test_infra_scripts.py` (14) e `test_backup_drill.py` com `test_backup.py` (34, com PostgreSQL). Dry-run das quatro etapas e do ensaio lido por inteiro. Preço dos alertas conferido (research R4).
Pendências: nada rodou na nuvem. As chamadas à API de avisos só são provadas na T030 e na T031.

## Phase 5 - US4 Publicação com os módulos (P1)

### Goal

Toda publicação de produção leva os módulos e o local dos arquivos.

### Contrato da fase

`test_us4_fr021_fr022_publicacao_leva_os_modulos_e_recusa_configuracao_perigosa`.

### Implementation

- [X] T019 [US4] `scripts/deploy/release.sh`: `MODULES` e `FILES_BUCKET` conforme contracts/interfaces.md; descartados no ensaio (`rehearsal`). → contrato: us4
- [X] T020 [US4] `.github/workflows/release.yml`: `MODULES: residents,care,medication,supplies,reports` e `FILES_BUCKET: app-casa-repouso-arquivos`.
- [X] T021 [US4] `content/belotti.production.json`: `report.logo` igual ao da prévia. Provar que o hash de aprovação de `site` não muda.

### Tests

- [X] T022 [P] [US4] `backend/tests/test_release_script.py`: ensaio não leva módulos; `modules-without-database`; `rollback` não muda variáveis. `python -m app.release_gate` limpo com o conteúdo de produção; PDF gerado com o logo.

### Critério de Conclusão

Contrato us4 verde; testes antigos do `release.sh` verdes; hash de `site` idêntico.

### Registro da Fase

Status: concluída em 2026-12-30.
Feito: `MODULES` e `FILES_BUCKET` em `release.sh` e `release.yml`; `report.logo` na produção.
Contrato: 021 5/5 verdes; travas 004 e 021 íntegras.
Testes executados: `test_release_script.py` (29); contratos 021 e 004 (10); `python -m app.release_gate` com o conteúdo de produção: ok. O hash de `site` é o mesmo de antes e segue no registro de aprovação.
Pendências: nenhuma. A partir daqui a próxima promoção liga os cinco módulos: só depois das condições da Phase 9.

## Phase 6 - US3 Teste de capacidade (P1)

### Goal

Uma resposta "aprovado" ou "reprovado", com números.

### Contrato da fase

Nenhum (plan.md, Estratégia de Testes).

### Implementation

- [X] T023 [US3] `scripts/dev/capacity_seed.py`: 30 residentes, 10 contas e um ano de registros fictícios. Só grava se `current_database()` for `neonur_capacity`. _(FR-015)_
- [X] T024 [US3] `scripts/dev/capacity_test.py`: 10 pessoas virtuais com pausas realistas nas ações do FR-016, aquecimento e 10 minutos medidos. `verdict()` pura com os limites do SC-004: 95% em até 2 s, PDF em até 10 s, nenhum 5xx, conexão recusada ou tempo esgotado. Mostrar também os tempos por ação.
- [X] T025 [US3] `infra/load-test.ps1`: dry-run por padrão; cria instância `db-f1-micro` e serviço temporários iguais aos da produção, migra, semeia, mede, lê memória e conexões no Monitoring e apaga tudo em `finally`. _(FR-015, SC-004)_
- [X] T026 [US3] Rodar a semente e um teste curto no PostgreSQL local, para validar o roteiro. O resultado local **não** vale como aprovação.
- [X] T048 [US3] (ad hoc, R-013) Rotina: ler residentes, fotos e associações em lote no PostgreSQL (`task_service.py`, `assignment_postgres.py`, `residents/postgres.py`), com `test_routine_batch.py`. Autorizada pelo usuário em 2026-12-30.
- [X] T049 [US3] (ad hoc, R-013) PDF: medição de texto sem repetição, com saída idêntica (`reports/pdf.py`, `test_reports_pdf_speed.py`), e troca de tarefa mais curta (`reports/runtime.py`). Autorizada pelo usuário em 2026-12-30.

### Tests

- [X] T027 [P] [US3] `backend/tests/test_capacity.py`: `verdict()` nos limites exatos, sem amostras (reprova), só com falhas; semente recusa outro banco.

### Critério de Conclusão

T027 verde e ensaio local completo, com as seis ações do FR-016 cobertas.

### Registro da Fase

Status: concluída em 2026-12-30; o alerta do primeiro ensaio (R-013) foi corrigido no mesmo dia.
Feito: semente (um ano: 174.720 tarefas, 65.520 doses, 862.680 medidas, 609 MB, em 175 s), teste de 10 pessoas com veredito e `infra/load-test.ps1`. O teste só aceita o próprio computador ou o serviço temporário, porque grava registros.
Contrato: sem contrato nesta fase; trava 021 íntegra.
Testes executados: `test_capacity.py` (17) e `test_infra_scripts.py` (15, agora com o dry-run do teste de carga). Ensaio local de 45 s com as seis ações e nenhuma falha: 95% em 2,93 s (limite 2 s), PDF em 3,95 s (limite 10 s). Amostra pequena (54 ações), não vale como veredito.
Correção (T048 e T049): abrir a Rotina caiu de 442 para 30 consultas e de 0,62 s para 0,08 s; o PDF de um mês, de 3,7 s para 2,7 s, com as mesmas 29 páginas byte a byte no conteúdo. Ensaio com a imagem real em contêiner de 1 processador e 512 MB, 2,5 minutos: 196 ações, 95% em 0,30 s, PDF em 3,05 s, nenhuma falha, 130 MB de memória. O simulador reaproveitava conexões que o servidor fecha aos 5 s e acusava falha falsa; corrigido.
Testes da correção: suíte do servidor completa, com e sem banco; E2E de Rotina, medicação e relatório 22/22; travas 012 e 019 íntegras.
Pendências: o banco pequeno da nuvem só é provado na T033; o banco do ensaio usou o processador do computador.

## Phase 7 - Conferência geral e prévia

### Goal

Código publicado na prévia, com cópia diária funcionando e provada.

### Contrato da fase

Os cinco contratos verdes.

### Implementation

- [X] T028 Rodar a suíte completa do `CLAUDE.md`, incluindo E2E de acesso, build e todas as travas de contrato, com as partes independentes em paralelo.
- [X] T029 [AUT] Commit e publicação na `main`; conferir CI e versão na prévia. Percorrer a US2 na prévia. _(FR-024)_
- [X] T030 [AUT] [US1] Criar a cópia da prévia e a da produção, o vigia e os avisos (`sql-retention`, `backup`, `monitoring`), rodar as duas uma vez (a da produção conclui com zero arquivos) e conferir que `run-prod` e `run-preview` recebem recusa no cofre (US1/AC5). Começa a contagem dos 7 dias nos dois ambientes (SC-003). _(FR-004)_
- [X] T031 [AUT] [US1] Provocar uma cópia incompleta, uma ausência do vigia, uma indisponibilidade de teste e um ensaio vencido (`check --now`). Confirmar com o usuário a chegada dos quatro e-mails, sem dado pessoal (R-006, US7). _(FR-006, FR-031, FR-032)_
- [X] T032 [AUT] [US1] Primeiro ensaio de restauração com a prévia, que tem arquivos fictícios. Registrar em `evidence.md`. _(FR-008, SC-001, SC-002)_
- [X] T033 [AUT] [US3] Rodar `infra/load-test.ps1 -Execute`, registrar o relatório e conferir que nada temporário sobrou. **Reprovou: parar** e levar as opções com custo ao usuário (FR-017).

### Tests

Os da T028.

### Critério de Conclusão

Contratos 5/5 e travas íntegras; prévia na versão nova; quatro e-mails recebidos; ensaio com 100% dos arquivos citados; capacidade com veredito.

### Registro da Fase

Status: concluída em 2027-01-01.
Feito: suíte completa do `CLAUDE.md`.
Contrato: 021 5/5 verdes; travas 001 a 021 íntegras.
Testes executados: Vitest 822; pytest sem banco 1.032 e com banco 320 (três arquivos entram nas duas contagens); ruff, tsc, Biome e build limpos. E2E: landing 54/54, produção sintética 21/21, acesso 111 testes (107 na primeira passada; os 4 restantes falharam porque as suítes paralelas dividiam a pasta `test-results` e passaram ao repetir com pasta própria).
T029 (2026-12-30, autorizada pelo usuário): commits `d6c757c` e `93690f8` na `main`, CI run `52804114016` verde nos quatro jobs, prévia respondendo com o commit `93690f8` e recusando acesso sem sessão. US2 percorrida na prévia pelo usuário, que informou sucesso em 2026-12-30.
T030 (2026-12-30, autorizada pelo usuário): banco com 30 cópias e 7 dias de volta a um horário, conferido; cofres `app-casa-repouso-arquivos-copia` e `app-casa-repouso-arquivos-teste-copia` com retenção de 30 dias, sem lixeira e sem acesso público; três jobs e três agendamentos ativos (03:00; vigia às 05:00 e 17:00). Primeira execução: produção com 0 arquivos, prévia com 5 de 5, somas iguais às da origem. Acesso ao cofre: conferido pela política, `run-prod` e `run-preview` não têm papel nos cofres nem papel de armazenamento no projeto; a recusa não foi provocada na prática, porque exigiria personificar as contas. Etapa `monitoring` executada com o e-mail informado pelo usuário (fora do repositório): canal, métrica, verificação do site e três políticas ligadas ao canal certo. A chegada dos e-mails só se prova na T031.
T031 (em andamento, autorizada pelo usuário em 2026-12-30, pela conta da casa): cópia da prévia com origem inexistente (`backup-failed`, alerta em menos de 1 minuto) e verificação temporária de endereço inexistente (alerta em cerca de 5 minutos). O usuário confirmou os dois e-mails; a verificação e o aviso temporários foram apagados. O ensaio vencido (`check --now`) foi tentado às 19:25 e **não rodou**: o token do gcloud voltou a ser de outra conta e a conferência do dono parou o comando antes de tocar a nuvem. Repetido em 2026-12-31, às 06:51, com o dono do token conferido (conta da casa): a execução falhou como esperado, com `files-backup-late`, `database-backup-late` e `restore-drill-due`, e o job manteve os argumentos originais. O aviso de ontem ainda estava aberto, então o Google não cria outro: manda mais um e-mail, e o usuário confirmou a chegada em 2026-12-31. Ausência do vigia: **ainda não provada**. O aviso das 05:02 de 2026-12-31 foi alarme falso, aberto e fechado em 2 minutos quando a métrica recebeu o primeiro dado. A última conferência passou a ser a das 06:51, então o e-mail é esperado por volta das 20:50 de 2026-12-31. O agendamento `neonurhome-backup-check` está só às 05:00 e **deve voltar a `0 5,17 * * *`** depois desse e-mail. Conferido em 2027-01-01, só com leitura, no Monitoring: o aviso "conferência das cópias não rodou" abriu em 2026-12-31 às 20:54 (houve outro às 21:55) e os dois fecharam em 2027-01-01 às 05:03, quando a conferência rodou. O usuário confirmou a chegada em 2027-01-01 e autorizou religar a conferência: `neonurhome-backup-check` voltou a `0 5,17 * * *` (America/Sao_Paulo). T031 concluída, com os quatro e-mails.
T032 (2026-12-31, autorizada pelo usuário, pela conta da casa): ensaio aprovado, 5 de 5 arquivos, nenhuma tabela divergente, 21 minutos, temporários apagados e conferidos na nuvem; números em `evidence.md`. O script saía com código 1 mesmo aprovado; corrigido.
T033 (2026-12-31, autorizada pelo usuário, pela conta da casa): aprovada, 701 ações sem falha, p95 1,31 s, PDF mais lento 9,18 s; temporários apagados e conferidos na nuvem; números em `evidence.md`.
Pendências: nenhuma. O teto de R$ 220 foi aprovado em 2026-12-30.

## Phase 8 - US5 e US6 Roteiros (P2)

### Goal

A casa consegue criar contas e conduzir o piloto sozinha.

### Contrato da fase

Nenhum.

### Implementation

- [X] T034 [US5] `roteiro-contas.md`: criar conta, escolher perfil, registro profissional do enfermeiro, entregar a senha temporária, desativar quem saiu e uso da `admin` só em emergência. Telas da prévia, com contas fictícias. _(FR-026, FR-027)_
- [X] T035 [US6] `piloto.md`: papel em paralelo, o que comparar por dia, graus de gravidade, anotação sem dado pessoal e decisão final. _(FR-029)_

### Tests

- [ ] T036 [US5] Seguir o roteiro na prévia, do início ao fim, conferindo cada texto e botão citado.

### Critério de Conclusão

Os dois roteiros conferidos na prévia e lidos pelo usuário.

### Registro da Fase

Status: em andamento (textos e telas em 2026-12-30).
Feito: `piloto.md` completo; `roteiro-contas.md` com texto conferido e 14 telas (`screenshots/roteiro-contas/`, celular e computador). Desvio: as telas são de um servidor local com o mesmo código da prévia (`93690f8`) e contas fictícias, porque a prévia exigiria uma senha de gestor. A conferência achou e corrigiu dois erros no texto: o caminho no celular (**Mais → Contas**) e o que aparece em Logs (entradas e alterações, não todo uso).
Contrato: sem contrato nesta fase.
Testes executados: percurso automático do roteiro inteiro, local, em 390 e 1440 px, 2/2 (teste temporário, apagado depois).
Pendências: T036, o mesmo percurso na prévia por uma pessoa; leitura dos dois roteiros pelo usuário.

## Phase 9 - US4 Produção (P1)

### Goal

A produção na versão da prévia, com todos os módulos e proteção ativa.

### Contrato da fase

Nenhum. **Só começa com:** capacidade aprovada (T033), ensaio aprovado (T032) e PDF aprovado pelo cliente. [CLIENTE]

### Implementation

- [X] T037 [AUT] [US4] Backup sob demanda concluído; `infra/db.ps1 -Environment production -Migrate -AllowProduction`; conferir 11 migrações, a conta existente e a landing no ar durante todo o processo (SC-006). _(FR-020)_
- [X] T038 [AUT] [US4] Publicar pelo workflow `Release` a mesma imagem validada na prévia. Conferir versão, landing, entrada e os cinco módulos **sem criar residente, cuidado ou conta** (FR-025). O que o cuidador vê (US4/AC5) é provado na prévia, com a mesma imagem, e conferido na T041 com a primeira conta real. _(FR-021)_
- [X] T039 [AUT] [US4] Voltar à versão anterior, medir o tempo (até 5 minutos), conferir a landing e a entrada e promover de novo. _(FR-022)_
- [X] T040 [AUT] [US1] Rodar o ensaio com `-Environment production` e conferir a cópia diária da produção. Atualizar o orçamento para R$ 220 depois da concordância da casa. [CLIENTE] _(FR-008, FR-018)_

### Tests

Conferências de `quickstart.md` §4.

### Critério de Conclusão

US4/AC1 a AC3 com evidência; cópia da produção concluída, mesmo com zero arquivos.

### Registro da Fase

Status: concluída em 2027-01-01; a T037 rodou em 2026-12-31 fora da ordem prevista (ver Incidente).
Incidente (2026-12-31, por volta das 07:46): ao preparar a T037, o agente rodou `infra/db.ps1 -Environment production -Migrate -AllowProduction` achando que era simulação. O script não tem dry-run e aplicou as migrações `0002` a `0011` na produção, **sem autorização do usuário e sem o backup sob demanda** exigidos pela T037 (FR-020, FR-024). Conferido em seguida, só com leitura: landing, `/entrar` e versão respondem 200, `/api/access/me` responde 401 sem sessão, nenhum erro de servidor na última hora. A versão no ar (`51fe00d`) exige só a `0001` e as novas não apagam dado nem coluna das contas. Volta possível: backup automático de 2026-12-31, 02:22, e recuperação por horário ligada, com 7 dias. Decisão do usuário, no mesmo dia: manter as migrações e fazer o backup sob demanda. Backup concluído às 07:50, com 30 respostas certas do site e nenhuma falha durante ele. **Desvios que ficam:** o backup é posterior às migrações, e o site não foi monitorado durante elas, só logo depois. `db.ps1` passou a exigir `-Execute`.
T038 (2026-12-31, autorizada pelo usuário): publicada pelo workflow `Release` (execução `52952024722`) a imagem da prévia, `93690f8`; cinco módulos ligados e bucket da produção na configuração. O usuário redefiniu a senha esquecida da `admin` com `infra/db.ps1 -ResetPassword`, entrou e confirmou o teste do menu (Residentes, Cuidados, Rotina, Materiais e Relatórios) no mesmo dia.
T039 (2026-12-31, autorizada pelo usuário): volta em 41 s no processo e 77 s do disparo ao fim (execução `52952310649`; limite de 5 minutos); promovida de novo (`52952550419`). Site com 260 respostas certas e nenhuma falha nas três trocas; zero erro de servidor.
T040 (em andamento): orçamento em R$ 220 por mês, com avisos em 50%, 80% e 100%, em 2026-12-31, autorizado pelo usuário (antes: R$ 150). Falta o ensaio com `-Environment production`: esperar o backup automático de 2027-01-01, porque o de 2026-12-31 é anterior às migrações `0002` a `0011` e a comparação reprovaria. Em 2027-01-01, só leitura: backup automático concluído às 00:32, já com as migrações; cópias de produção e prévia às 03:00 e conferência das 05:00 com sucesso. Ensaio autorizado e aprovado no mesmo dia (`evidence.md`, T040); temporários apagados e conferidos na nuvem.
Feito: produção na imagem da prévia, com os cinco módulos, 11 migrações, cópia diária, ensaio e orçamento.
Contrato: sem contrato nesta fase; trava 021 íntegra.
Testes executados: conferências na nuvem descritas acima e em `evidence.md`.
Pendências: nenhuma. Os 7 dias seguidos de cópia são da T043.

## Phase 10 - US5, US6 e US7 Início do uso

### Goal

Equipe com contas próprias, liberação registrada e piloto concluído.

### Contrato da fase

Nenhum.

### Implementation

- [ ] T041 [AUT] [CLIENTE] [US5] Criar a conta do primeiro gestor com o nome dele. Ele cria as demais pelo roteiro; medir uma criação (SC-007) e conferir o menu do primeiro cuidador (US4/AC5). Nomes e senhas não passam pela conversa nem pelo repositório. _(FR-027, FR-028)_
- [ ] T042 [AUT] [CLIENTE] [US5] Com dois gestores ativos, trocar a senha da `admin` e guardá-la com a direção da casa. _(FR-027)_
- [ ] T043 [US4] Conferir em `liberacao.md` as sete condições do FR-023 e os 7 dias seguidos de cópia (SC-003). O usuário registra a liberação. Sem ela, nenhum dado real entra. _(FR-023)_
- [ ] T044 [CLIENTE] [US6] Piloto com 2 ou 3 residentes por cerca de uma semana: divergências em `piloto.md`; conferir a autoria dos registros (SC-008) e registrar a decisão (SC-009). _(FR-029)_
- [ ] T045 [CLIENTE] [US3] Comparar a fatura do primeiro mês completo com R$ 220 (FR-019, SC-010).
- [X] T046 [US7] Anotar no backlog o próximo ensaio e a revisão do registro de acessos (2027-12-30).

### Tests

Conferências de `quickstart.md` §5.

### Critério de Conclusão

Liberação e decisão do piloto registradas pelo usuário; fatura comparada.

### Registro da Fase

Status:
Feito:
Contrato:
Testes executados:
Pendências:

## Phase 11 - Polish

Registro (2027-01-01): T046 e T047 feitas. Por decisão do usuário, os 7 dias seguidos de cópia (SC-003, parte da T043) e as contas individuais do piloto (FR-027, T041) **não serão testados**. As tarefas ficam sem marcação, porque não foram cumpridas. Ver `plan.md`, R-014 e Resultado Final.

### Implementation

- [X] T047 Atualizar `CLAUDE.md` (item da 021, estado da produção e das migrações), `README.md`, `infra/README.md` e o backlog.

## Checklist de Release

- [X] Phases 1 a 6: código e scripts prontos
- [X] Phase 7: prévia com cópia, avisos, ensaio e capacidade
- [ ] Phase 8: roteiros
- [X] Phase 9: produção
- [ ] Phase 10: início do uso
- [ ] Todos os testes de contrato verdes e `check-contract-tests.ps1` íntegro (001 a 021)
- [ ] Nenhum dado pessoal, e-mail ou senha no repositório e nas evidências
- [ ] Nenhum recurso temporário do ensaio ou do teste de carga na nuvem
