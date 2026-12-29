# Implementation Plan: 020 Campos complementares de registro

## Summary

Seis complementos que o relatório 019 precisa e que não cabem no catálogo, cada um dentro do módulo a que pertence e ligado com ele:

1. **Dose variável e dose aplicada** (medicação 017): marca, unidade e regra no medicamento; "Administrado" pede a dose aplicada só no variável.
2. **Motivo da dose não administrada** (017): 7 categorias, com a nota obrigatória em todas (decisão de 2026-12-27).
3. **Registro profissional** (acesso 004): conselho, número e UF, editado pelo gestor, auditado, com histórico que responde o registro de qualquer autor em qualquer instante.
4. **Prontuário** (residentes 006): número sequencial, imutável, visível a todos e buscável.
5. **Avaliação de enfermagem** (residentes 006): datada, repetível, com versões, visibilidade por "Perfis de acesso" e medidas na série de medições.
6. **Plantões** (cuidados 012): 1 a 4 plantões cobrindo 24 h; a Rotina agrupa por eles; função de janela para o filtro do relatório.

Uma migração (`0010_complementos_registro.sql`), tudo aditivo. Protótipo aprovado pelo usuário em 2026-12-27: `.docs/prototipos/complementos-registro/` (52 prints), com uma mudança: a nota continua obrigatória em todo "Não administrado" (o protótipo a tornava opcional fora de "Retida" e "Outro"; R-002).

## Technical Context

- **Stack:** Python 3.14 (FastAPI, psycopg 3 assíncrono) e React 19/TypeScript/Vite, num container. Sem dependência nova.
- **Armazenamento:** PostgreSQL do pool do acesso; migração `0010` (data-model.md). Sem arquivos.
- **Partes reusadas:**
  - medicação: `rules.parse_medication`/`state_json`/`administration_view`, `MedicationService.record/correct/record_prn/_dose_view`, ganchos da Rotina (`medication/hooks.py`), `MEDICATION_CAREGIVER_ROUTES` (inalterado);
  - acesso: `AccessService._manager/_target`, `ManagerPrincipal`, `access_audit`, `account_view`, `public_detail`;
  - residentes: `catalog.py` (+ espelho `catalog.ts`), `visibility.hidden_for/project`, `resident_history`, `ResidentsService.view/list_residents`, `read_body` depois do papel;
  - cuidados: `TaskService` (linhas da Rotina), `routine.house_instant`, `schedule.HOUSE_TZ`, `definitions.name_key`, `care_events`, `care_append_only()`;
  - séries: `care_observation_series` (015) dentro da visão nova `resident_measurement_series`;
  - front: `AccountsPage`, `ConfigTabs`, `ResidentsListPage`/`ResidentTable`, `ResidentProfilePage`, `MedicationEditorPage`, `DoseSheet`, `PrnDialog`, `HistoryDialog`, `GridPage`, `RoutinePage`, `RoutineMobile` (`TaskGroups`), `ActionDialog`, `SheetShell`, `leaveGuard`, `useMobile`, `LogsPage`/`logText`/`values.ts`.
- **Testes:** pytest (contratos sobre fakes; conformidade PostgreSQL com `TEST_DATABASE_URL`), Vitest (jsdom, `isolate: false`, rodar de `J:\NeoNurHome`), Playwright `test:e2e:access` com `at(390, 1440)`, Biome lint, tsc, ruff.
- **Plataforma:** Cloud Run (prévia). Produção sem 006–019 e sem `0002`–`0010`.
- **Escala:** ~60 residentes; avaliações: poucas por residente; plantões: uma configuração. Sem metas de desempenho novas além de manter a Rotina e o perfil como hoje.
- **Restrições:** constitution 1.3.0 e ADR-012 (sem `institution_id`, sem plantões, numeração ou fuso fixos de uma casa); contratos travados 001–018 intocados; LGPD (dados de saúde e um dado profissional novo, só na própria implantação).

## Decisões Invariantes

- **D-001: cada parte no seu módulo.** Dose → `app/medication`; registro profissional → `app/access/registrations.py`; prontuário e avaliação → `app/residents`; plantões → `app/care/shifts.py`. Nenhum módulo novo e nenhuma importação nova de `app/care` para `app/medication` (regra da 017).
- **D-002: tudo aditivo e só de anexar.** Colunas novas anuláveis ou com padrão; tabelas novas com `care_append_only()`; a única reescrita é o preenchimento do prontuário dos existentes na migração.
- **D-003: o `AccessStore`, o `ResidentsStore` (fora `record_number` no registro), o `TaskStore` e o `MedicationStore` não ganham métodos.** As portas novas são `RegistrationStore`, `AssessmentStore` e `ShiftStore` (stubs criados). Os fakes travados antigos continuam válidos; os da 020 os estendem por herança (`complementos_fakes_020.py`).
- **D-004: registro profissional por histórico temporal.** `access_registrations` é só de anexar; a "cópia do momento" (FR-009) dos registros de cuidado, dose e material é a linha vigente no instante do registro (`RegistrationStore.at`), sem coluna nova nessas tabelas. A avaliação copia o rótulo na própria versão. O registro nunca entra em `by` das respostas da 012/017/018 (o contrato 012 compara `by` por igualdade).
- **D-005: prontuário por contador transacional.** Uma linha em `resident_record_counter`, `UPDATE ... RETURNING` na mesma transação do `INSERT`: sem lacuna e sem repetição. Trigger recusa `UPDATE` de `record_number`.
- **D-006: medicamento variável guarda `dose = "Dose variável (<unidade>)"`.** Mantém o `NOT NULL` da 0008 e a cópia da 017 legível; a quantidade real vai em `applied_amount` + `applied_unit`.
- **D-007: motivo obrigatório pela chave `require_reason`.** Ligada com o store da partida (PostgreSQL), desligada com store injetado (contratos da 017, que corrigem para "não" sem motivo). A tela sempre exige. Dose aplicada não depende da chave.
- **D-008: medidas da avaliação na série.** `nursing_assessment_measures` + visão `resident_measurement_series` (rotina + avaliação) é a porta de leitura do 019; `measured_at` = meio-dia local da data, `date_only = true`; sem faixa nem alerta nesta entrega.
- **D-009: cada parte liga com o seu store.** Sem banco e sem injeção do store novo, a parte fica desligada: rotas novas 404 e respostas exatamente as de antes. É assim que os contratos travados das outras features rodam.
- **D-010: eventos da avaliação em `resident_history` sob a chave do item `nursingAssessment`**, sem valores clínicos: a projeção de visibilidade da 006 mascara o evento sem código novo, e os Logs (009) o mostram na origem de residentes.
- **D-011: o servidor decide o plantão de cada linha da Rotina** (`shift: {key, day}`); a tela só agrupa. O espelho TS existe só para a validação ao vivo da tela de Plantões (barra de 24 h).
- **D-012: dose da Rotina mostra o registro.** `doseRecord {applied?, reason?}` nas linhas de dose, por um método opcional dos ganchos (lido com `getattr`, uma consulta por lista).
- **D-013: nomes.** API em inglês (`appliedDose`, `reason`, `registration`, `recordNumber`, `assessments`, `shifts`); tela em português do protótipo ("Dose aplicada", "Registro profissional", "Prontuário", "Avaliações de enfermagem", "Plantões"). Rota de tela dos plantões: `/app/equipe/plantoes` (aba de Configurações entre "Perfis de acesso" e "Logs"); avaliação: `/app/residentes/<id>/avaliacoes/nova`, `/<aid>` e `/<aid>/corrigir`.

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | OK | OK | Papel conferido antes do corpo em registro profissional, avaliação e plantões (contratos us2/us3/us4); avaliação oculta nunca sai do servidor e o evento é mascarado pela projeção da 006 (contrato us3, D-010); registro profissional só para o gestor; fixtures fictícias; `.docs/relatorios/` (dados reais) fora de tudo. |
| II. Modularidade e fronteiras com fornecedores | OK | OK | Sem fornecedor novo; cada parte no seu módulo (D-001); portas novas pequenas (D-003). |
| III. Escopo explícito e decisões rastreáveis | OK | OK | Fora de escopo da spec respeitado (sem passagem de plantão, cálculo de dose, escalas); desvios do protótipo registrados (R-002); 019 só recebe dados. |
| IV. Qualidade verificável e evidência honesta | OK | OK | 5 contratos travados vermelhos pelo motivo certo; conformidade PostgreSQL para concorrência do prontuário, visões e triggers; espelhos com fixture; E2E em 390 e 1440. |
| V. Integridade, autoria e recuperação | OK | OK | Tabelas novas só de anexar; correções por versão (avaliação, dose); `requestId`; prontuário sem lacuna nem repetição (D-005); registro profissional por histórico temporal (D-004). |
| Restrição ADR-012 / white-label | OK | OK | Plantões e numeração por implantação, configurados pela casa; fuso só por `HOUSE_TZ`; nenhum nome de casa. |
| Restrição: não antecipar ERP/estoque/financeiro/IA | OK | OK | "Medicamento em falta" só registra; nada de compra, alerta ou IA. |

Sem violação. Complexity Tracking vazio.

## Project Structure

```text
backend/
  app/
    db/migrations/0010_complementos_registro.sql      # NOVO (data-model.md)
    access/
      __init__.py          # AccessSettings.registrations [stub: campo criado]
      registrations.py     # NOVO [stub: tipos, Protocol, parse_registration]
      registrations_postgres.py  # NOVO
      models.py            # AuditType += registration_changed (com a migração)
      service.py, routes.py, runtime.py   # set_registration, PUT .../registration, account_view
    residents/
      __init__.py          # ResidentsSettings.assessments [stub: campo criado]
      models.py            # ResidentRecord.record_number, HistoryType += assessment_* [stub]
      catalog.py           # item nursingAssessment (seção health)
      assessments.py       # NOVO [stub: tipos, Protocol, parse_assessment]
      assessment_schema.py # NOVO (esquema do protótipo, logic/avaliacao.md)
      assessment_postgres.py, assessment_service.py, assessment_routes.py  # NOVOS
      postgres.py          # record_number na leitura e contador na criação
      service.py, runtime.py
    care/
      __init__.py          # CareSettings.shifts [stub: campo criado]
      models.py            # CareEventType += shifts_changed (com a migração)
      shifts.py            # NOVO [stub: tipos, Protocol, parse_shifts, shift_of, window]
      shift_postgres.py    # NOVO
      task_service.py, task_routes.py, runtime.py   # shifts na Rotina, GET/PUT /shifts
    medication/
      __init__.py          # MedicationSettings.require_reason [stub: campo criado]
      models.py            # REASONS, MedState.dose_*, applied_*/reason [stub: campos criados]
      rules.py, service.py, postgres.py, hooks.py, runtime.py
    logs/postgres.py       # (conferir) eventos novos nas três origens
  tests/
    contracts/test_020_complementos_registro.py   # TRAVADO (5)
    contracts/complementos_fakes_020.py           # TRAVADO
    fixtures/shift_cases_020.json                 # NOVO (espelho da validação)
    test_medication_doses_020.py, test_access_registrations.py, test_residents_record_number.py,
    test_assessments.py, test_assessment_schema_mirror.py, test_care_shifts.py,
    test_complementos_conformance.py, test_db_migrate.py (+0010)
frontend/
  src/features/
    medication/            # MedicationEditorPage, DoseSheet, PrnDialog, HistoryDialog, GridPage,
                           # RowMeds, labels.ts (REASON_LABEL), types.ts, format.ts
    access/                # AccountsPage (+ RegistrationDialog.tsx), ConfigTabs, AccessApp,
                           # types.ts, logText.ts, labels.ts
    residents/             # ResidentsListPage, ResidentTable, ResidentProfilePage, catalog.ts,
                           # types.ts, values.ts
    residents/assessment/  # NOVO: schema.ts, api.ts, AssessmentSection.tsx,
                           # AssessmentEditorPage.tsx, AssessmentViewPage.tsx, compare.ts
    care/shifts/           # NOVO: shifts.ts (espelho), ShiftsPage.tsx, api.ts
    care/routine/          # RoutinePage, RoutineMobile (TaskGroups), types.ts
  src/styles/              # complementos.css (bloco cr-)
  tests/unit/*-020*.test.tsx, tests/unit/shifts-mirror.test.ts
  tests/e2e/access/complementos.spec.ts
scripts/dev/seed-access-e2e.py   # truncar as tabelas novas e zerar o contador
.github/workflows/ci.yml         # + check-contract-tests --slug 020-complementos-registro
```

## Complexity Tracking

Nenhuma violação a justificar.

## Estratégia de Testes

Prioridade: regras puras (unitário) → contrato/integração HTTP com fakes → conformidade PostgreSQL → Vitest → E2E → manual.

### Testes de contrato (travados)

- **Arquivos:** `backend/tests/contracts/test_020_complementos_registro.py` (5) e `backend/tests/contracts/complementos_fakes_020.py` (fakes por herança, também travado).
- **Rodar:** `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_020_complementos_registro.py --basetemp=.test-tmp/<novo>`
- **Integridade:** `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 020-complementos-registro` (CI: `node scripts/check-contract-tests.cjs --slug 020-complementos-registro`).
- **Saída vermelha confirmada em 2026-12-27** (nada implementado):
  - `test_us1…`: `assert 'dose' == 'doseRule'` (o servidor ainda pede a dose fixa);
  - `test_us2_fr010…`: `KeyError: 'recordNumber'`;
  - `test_us2_fr007…`: `KeyError: 'registration'` (conta sem o campo);
  - `test_us3…`: `assert 404 == 200` (PUT do registro profissional ainda não existe);
  - `test_us4…`: `assert 404 == 403` (PUT `/api/care/shifts` não existe).
  Nenhum falha por importação ou tipo. Suíte existente verde: 919 sem PostgreSQL e 1031 com (o `test_0008` que confere `CareEventType` contra a migração obriga a acrescentar `shifts_changed` junto com a `0010`).

| Teste | Origem | Cobre |
| --- | --- | --- |
| `test_us1_fr001_fr002_fr003_fr004_dose_aplicada_e_motivo` | US1/AC1-5; FR-001 a FR-004 | regra obrigatória; dose aplicada obrigatória e validada só no variável (também no prn); motivo da lista e nota no "não"; correção guarda o anterior com a dose dele |
| `test_us2_fr010_fr012_prontuario_sequencial_imutavel_e_visivel` | US2/AC2-3; FR-010, FR-012; SC-003 | 1,2,3,4; arquivar/reativar mantém; PATCH recusado; cuidador vê na lista e no perfil |
| `test_us2_fr007_fr008_registro_profissional_so_gestor_validado_e_auditado` | US2/AC4-6; FR-007, FR-008; Constitution I | 403 antes do corpo; 5 erros de validação; UF normalizada; rótulo; remoção; auditoria com antes e depois |
| `test_us3_fr013_fr014_fr016_fr017_avaliacao_tipo_assinatura_correcao_e_cuidador` | US3/AC1, AC2, AC4, AC5; FR-009, FR-013 a FR-017; SC-005 | 403 antes do corpo; data obrigatória e não futura; reenvio; Admissão = a mais antiga mesmo transcrita depois; assinatura com registro; correção com versões e 409; oculta = 403 sem vazar valores |
| `test_us4_fr021_fr022_fr023_plantoes_validos_e_rotina_agrupada` | US4/AC1-4, AC6; FR-021 a FR-023; SC-006 | 403 antes do corpo; buraco e sobreposição com o horário; vazio; nome repetido sem acento; sem plantões as linhas não mudam; madrugada no plantão de ontem |

**Travas de outras features que esta pode quebrar:** 017 (a correção para "não" sem motivo precisa continuar aceita: D-007; `snapshot` comparada por igualdade: `applied` fica fora dela), 012 (`by == {"name"}` e `permissions` por igualdade: nada de registro em `by`; `shifts`/`shift` só com o store de plantões), 006 (`existing` do `cpf-taken` por igualdade: sem `recordNumber` ali; `invalid-item` para `name` continua), 004 (login sem `modules`; `account_view` não é comparado), 008 (`completion` por igualdade: o item novo não conta), 009/010 (`modules` por igualdade: a 020 não acrescenta módulo). Todas rodam com stores injetados sem as portas novas = partes desligadas (D-009).

### Unitários e integração (escritos pelo executor)

- `test_medication_doses_020.py`: `parse_medication` variável (unidade/regra, `dose` derivado, desmarcar), `appliedDose` (formatos, vírgula recusada, limites), `reason` (`not-allowed`, `invalid`), `require_reason` padrão por tipo de store, PRN e correção, `doseRecord` na Rotina, histórico do medicamento com `doseVariable`.
- `test_access_registrations.py`: `parse_registration` (cada regra, `OUTRO`), `label`, conta nova com registro, sem mudança = sem auditoria, recurso desligado = 404, `public_detail`.
- `test_residents_record_number.py` e `test_complementos_conformance.py` (PostgreSQL): preenchimento da migração por `(created_at, id)`, criações concorrentes (`asyncio.gather` de 20) sem repetição nem lacuna, CPF repetido não consome número, trigger recusa `UPDATE`; avaliações (versões, medidas, visão `resident_measurement_series` com rotina + avaliação), `access_registrations.at`, `care_shift_configs` (PK recusa corrida), `med_administration_series` com as colunas novas, CHECKs novos.
- `test_assessments.py`: esquema (cada tipo, subcampo condicional descartado, chave desconhecida, PA em par, limites), tipo e ordem, `previous`, arquivado, Logs/histórico mascarado para enfermeiro com o item oculto.
- `test_assessment_schema_mirror.py`: Python × `schema.ts`.
- `test_care_shifts.py`: `parse_shifts` e `shift_of`/`window` pela fixture `shift_cases_020.json`, reenvio, 409, evento `shifts_changed`, recurso desligado = 404.
- `test_db_migrate.py`: `0010` sobre `0009`; `CareEventType`, `AuditType` e `HistoryType` batem com os CHECKs.

### Vitest

Um arquivo por tela, com `matchMedia` para o celular onde o DOM muda: editor de medicamento (dose variável), `DoseSheet` (dose aplicada, 7 motivos, nota sempre), Contas (registro profissional e nova conta), lista/perfil com prontuário e busca por número, seção e páginas da avaliação (comparação, "Igual à anterior", "mudou", cuidador só lê), Plantões (barra de 24 h, erros, salvar bloqueado) e `shifts-mirror.test.ts` (fixture), Rotina agrupada (PC e celular; sem plantões = DOM de hoje), Logs (frases novas).

### E2E

`frontend/tests/e2e/access/complementos.spec.ts`, 3 jornadas, `at(390, 1440)` (todas têm DOM próprio no celular):

1. Enfermeira cadastra insulina de dose variável e registra "Administrado · 4 UI" na Rotina; cuidadora registra "Não administrado · Em hospital" noutra dose; texto a 200% na folha da dose.
2. Gestora preenche o COREN da enfermeira e configura Diurno/Noturno (tentando antes um buraco); a Rotina mostra os grupos; residentes mostram o prontuário e a busca "1" acha o residente.
3. Enfermeira registra a avaliação de admissão e uma reavaliação ("Igual à anterior", "mudou"); cuidadora abre o perfil e só lê; gestora oculta o item e a seção some para a cuidadora.

Capturas em `.sdd/specs/020-complementos-registro/screenshots/e2e/`. A semente trunca as tabelas novas e zera `resident_record_counter`. Referência: `test:e2e:access` local com 96 testes levou ~4,5 min (2026-12-21); medir o acréscimo no Polish. Medido em 29/12/2026: 107 testes em 319 s (~5,3 min).

### Comandos-base

```powershell
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
Set-Location J:\NeoNurHome; npm.cmd --prefix frontend test        # J maiúsculo
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>
.\.venv\Scripts\python.exe -m ruff check backend
.\.venv\Scripts\python.exe -m ruff format --check backend
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 020-complementos-registro
npm.cmd --prefix frontend run build
cd frontend; npm.cmd run test:e2e:access
```

Com PostgreSQL: `docker compose -f docker-compose.dev.yml up -d db` e `$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'` (sem isso a conformidade é **pulada**, e pulado não é aprovado). Aplicar a `0010` em `neonur_dev` e `neonur_e2e` antes do servidor local e do E2E (a app recusa esquema desatualizado).

## Estado Atual

Status: Phase 9 (convergência): 54/55; falta a T055 (aparelho real).

| Área | Estado |
| --- | --- |
| Migração `0010` | Aplicada nos 3 bancos locais; prévia e produção não |
| Backend e frontend | US1 a US4 prontos |
| Testes | pytest com PostgreSQL verde; 5 contratos; Vitest 801 |
| Falta | E2E, 200%/390 px, docs, 0010 na prévia (com autorização) |
| Commit | Nada commitado (branch `fix/017-convergencia`) |

## Riscos e Decisões

- **R-001 (trava da 017):** Resolvido: o contrato `test_us2_fr010_fr018_fr020…` corrige uma dose para "não" com nota e sem motivo e espera 200. Por isso o motivo obrigatório no servidor depende de `require_reason` (D-007), desligado com store injetado. Alternativa rejeitada: motivo opcional no servidor e obrigatório só na tela (deixaria a regra sem autoridade no servidor em produção).
- **R-002 (desvio aprovado do protótipo):** Resolvido: o protótipo tornava a nota opcional fora de "Retida" e "Outro"; o usuário decidiu em 2026-12-27 mantê-la obrigatória em todos os motivos (como a 017). A tela mostra "Observação" obrigatória em qualquer motivo; o print de erro "Retida sem nota" continua valendo.
- **R-003 (interpretação do FR-009):** a "cópia do registro profissional do momento" nos registros de cuidado, dose e material é feita pelo histórico temporal (`access_registrations`), não por colunas novas (D-004). O resultado no relatório é o mesmo; evita mexer em quatro tabelas e em três fakes travados. Confirmar com o usuário se preferir a cópia física.
- **R-004 (numeração de migração):** esta feature usa `0010`. A 016 (adiada, branch local `feature/medicacao`) planejou `0008`; quando voltar, usa a próxima livre e regrava a trava dela.
- **R-005 (item sem campo na ficha):** Resolvido: `nursingAssessment` é o primeiro item de "Perfis de acesso" que não é campo nem anexo. Não pode entrar em `KNOWN` (validação), `COUNTED` (percentual da 008) nem `DEFAULT_HIDDEN`; o espelho `catalog.ts` e `test_residents_catalog_mirror.py` precisam aceitá-lo.
- **R-006 (texto da dose variável):** Resolvido: `dose = "Dose variável (UI)"` aparece onde a 017 mostra a dose (aba, grade, cópia). Conferir no E2E que não fica estranho; a dose aplicada aparece ao lado.
- **R-007 (medidas sem alerta):** as medidas da avaliação entram na série sem faixa nem alerta. Se o 019 quiser destacar "fora da faixa" vindas da avaliação, decide lá.
- **R-008 (custo do E2E):** Resolvido: 3 jornadas × 2 larguras. Medir no Polish.
- **R-009 (dose aplicada):** Resolvido: decimal com ponto, até 2 casas, até 9999.99; a tela aceita vírgula e converte antes de enviar (o servidor recusa vírgula).
- **R-010 (nuvem):** a `0010` precisa de autorização para a prévia (antes do push para `main`) e para a produção (antes da promoção, junto com `0002`–`0009`).
- **R-011 (conta nova com registro):** Resolvido: conta e registro são duas escritas; falha na segunda deixa a conta sem registro (o gestor completa). Aceito pela raridade; documentar na mensagem de erro.
- **R-012 (pré-configuração):** `scripts/dev/preconfigure_care_fields.py` (peso, diurese etc.) ainda não foi aplicado na prévia; precisa de autorização e de uma conta de gestor de lá. A 020 não depende dele, mas a série de `peso` da avaliação e a da Rotina só se juntam no relatório quando a variável `peso` existir.
- **R-014 (decisão de execução, 2026-12-27):** Resolvido: o prontuário é atribuído por um trigger `BEFORE INSERT` em `residents` (sobe `resident_record_counter` na mesma transação), em vez de o store mudar o `INSERT`. Mesmo efeito de D-005 (sem lacuna, serializado), e a migração não quebra a criação no PostgreSQL entre as fases. O store só passa a ler `record_number`.
- **R-013 (plantão único):** Resolvido: com 1 plantão, início = fim significa 24 h; com 2+, início = fim é "vazio" (logic/plantoes.md §1).
- **R-015 (execução, 2026-12-29):** Resolvido: em medicamento de dose variável, "Trocar dose" troca a concentração e a **regra** da dose (a `dose` é derivada); o protótipo não mostrava essa tela. A linha "se necessário" da grade leva `doseUnit` só no variável, para a correção pedir a dose aplicada.
| R-016 | O protótipo aprovado tem "Motivo da correção", histórico com antes/depois e a contagem de campos mudados, que o contrato de API do plano não previa. | Resolvido: o motivo fica no `jsonb` da versão (chave `correctionReason`, retirada de `data` nas respostas, sem migração); a lista devolve `data` e `author`; o detalhe devolve `data`, `assessedOn` e `reason` por versão. Aditivo, mesma permissão. |
| R-017 | O protótipo de Plantões só mostra a tela com dois plantões; o estado vazio não foi desenhado. | Resolvido: lista vazia com a frase "Sem plantões: a Rotina agrupa por Manhã, Tarde e Noite."; avisar o usuário. |
| R-018 | Concorrência no registro profissional: o contrato travado envia o `PUT` sem versão nem `requestId`, e o store travado não os aceita. | Resolvido: controle otimista pelo valor (`previous` = rótulo que a tela mostrava; `409 registration-changed` se o vigente é outro e difere do enviado); reenvio do mesmo valor não grava. |
| R-019 | Os eventos de medicação não aceitam `detail` no banco (restrição da `0008`); gravar o texto quebrava o registro da dose. | Resolvido: os Logs montam o detalhe na leitura, pela junção com `med_administrations` em `request_id` (como a 013 com as observações). Vale também para doses já registradas. |

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-27 | Phase 1 | Migração 0010 (prontuário por trigger, R-014), literais de evento, semente E2E, CI; 0010 nos 3 bancos locais; 1032 pytest com PostgreSQL | US1 (dose aplicada e motivo) |
| 2026-12-29 | US1 | Dose variável, dose aplicada e motivo no servidor e nas telas; 1040 pytest, 771 Vitest | Prontuário |
| 2026-12-29 | US2 prontuário | Número nas listas, no perfil e na busca; 1043 pytest, 774 Vitest | Registro profissional |
| 2026-12-29 | US2 registro profissional | Contas, API e Logs; 1052 pytest, 777 Vitest | Avaliação de enfermagem |
| 2026-12-29 | US3 avaliação (servidor) | Esquema, versões, medidas e rotas; 1067 pytest | Telas da avaliação |
| 2026-12-29 | US3 avaliação (telas) | Seção, editor, comparação, leitura e histórico; 783 Vitest | Plantões |
| 2026-12-29 | US4 plantões | Regras, rotas, tela e Rotina agrupada | E2E e docs |

| 2026-12-29 | Phase 8 | E2E, fidelidade ao protótipo, docs e gate completo | Aparelho real; SC-001 e SC-004 |

| 2026-12-29 | Phase 9 | Dose e motivo nos Logs, concorrência do registro, 200% na janela | T055 |

PRÓXIMO: publicar (commit e push, com autorização) e rodar o sdd-converge; T055 com uma pessoa.

## Arquivos Principais

- `frontend/tests/e2e/access/complementos.spec.ts`
- `CLAUDE.md`, `.planning/backlog.md`, `.planning/memory/dados-reuso.md`

## Cuidados para Retomada

- A `0010` já está em `neonur_test`, `neonur_dev` e `neonur_e2e` (os residentes fictícios de `neonur_dev` foram numerados pela migração). Um banco sem a `0010` faz a app recusar a partida.
- O PostgreSQL local depende do Docker Desktop ligado; com ele desligado o pytest com `TEST_DATABASE_URL` não termina. Nunca rodar dois pytest ao mesmo tempo no `neonur_test`.

## Resultado Final

Convergida em 2026-12-29, a pedido do usuário, com a T055 em aberto (54/55).

**Construído:** dose aplicada e motivo da dose não administrada (Rotina, grade, histórico e Logs); número de prontuário automático e imutável; registro profissional nas contas, com histórico temporal; avaliação de enfermagem datada, com versões, comparação e medidas na visão `resident_measurement_series`; plantões configuráveis que agrupam a Rotina. Migração `0010` nos bancos locais e na prévia.

**Diferenças em relação ao plano:** motivo da correção da avaliação no `jsonb` da versão (R-016); concorrência do registro profissional por `previous`, não por versão (R-018); Logs montam dose e motivo por junção com `med_administrations` (R-019); no celular, "Nova avaliação" substitui a bolinha de material no Cadastro; subitens do menu lateral com 36 px em telas largas e baixas, abaixo dos 44 px.

**Continua em aberto:** T055 (cronometrar em aparelho real, SC-001 e SC-004); confirmação do usuário sobre R-003 (registro profissional por histórico, sem cópia física); produção sem a `0010` (R-010); pré-configuração do catálogo não aplicada na prévia (R-012); filtro por plantão do relatório fica para a 019 (FR-024).
