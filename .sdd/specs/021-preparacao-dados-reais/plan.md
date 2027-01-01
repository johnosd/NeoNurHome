# Implementation Plan: 021 Preparação para dados reais em produção

## Summary

A entrega tem duas metades. A primeira é código e scripts, feita e testada localmente:

1. **Cópia dos arquivos (US1):** módulo `backend/app/backup/`, com cópia diária, vigia e restauração, e ensaio conjunto de banco e arquivos.
2. **Senha (US2):** mínimo de 8, recusa de senhas óbvias e troca obrigatória para senha antiga fora da regra.
3. **Capacidade (US3):** teste em estrutura temporária, com veredito automático.
4. **Publicação (US4):** `release.sh` leva os módulos e o local dos arquivos em toda publicação de produção.
5. **Avisos (US1 e US7):** e-mail por falha, por ausência e por indisponibilidade.

A segunda é a operação: prévia, produção, contas, piloto. **Cada passo dela pede autorização do usuário na hora** (FR-024), e alguns dependem do cliente.

Sem migração nova, sem tela nova e sem dependência nova.

## Technical Context

- **Stack:** Python 3.14 (FastAPI, psycopg 3), React 19/TypeScript/Vite, PowerShell 7 (`infra/`, `scripts/deploy/`), Bash (`release.sh`).
- **Dependências reusadas:** `google-cloud-storage` 3.17.3 e `google-auth` 2.63.3, já no lock de execução.
- **Nuvem:** projeto `app-casa-repouso`, `southamerica-east1`. Entram Cloud Run Jobs, Cloud Scheduler e Cloud Monitoring.
- **Partes reusadas:** `AccessService._check_password`, `AccessSettings.from_env`, `bootstrap.py`; `residents/service.py:sniff`; `Invoke-Gcloud`/`Confirm-ServiceAccount`/`-DryRun` de `provision.ps1`; proxy e limpeza de `infra/restore-drill.ps1`; `gcloud` falso de `backend/tests/test_release_script.py`.
- **Testes:** pytest (PostgreSQL com `TEST_DATABASE_URL`), Vitest, Playwright `test:e2e:access`, ruff, Biome lint, tsc.
- **Escala:** até 30 residentes e 10 pessoas simultâneas.
- **Restrições:** constitution 1.3.0; ADR-001, 002, 004, 010, 011 e 012; contratos 001 a 020 intocados; produção no ar o tempo todo.
- **A confirmar na execução:** preço dos alertas (research R4) e comportamento do alerta de ausência em métrica criada a partir de log (T031).

## Decisões Invariantes

- **D-001: a cópia fica fora do servidor web.** Roda em Cloud Run Job, com identidade própria. A identidade do app não recebe papel no cofre (FR-004).
- **D-002: o cofre é só de acrescentar.** Cada cópia tem nome único por execução; nada é sobrescrito; a limpeza só roda depois de uma cópia completa (logic/backup.md §3).
- **D-003: um ponto só é completo depois de reler o cofre.** Nunca pelo retorno da cópia.
- **D-004: a restauração procura cada arquivo em todos os pontos**, porque banco e arquivos são copiados em horas diferentes.
- **D-005: `archive.py` não conhece o fornecedor.** Só `gcs.py` importa `google.cloud`; só `watch.py` recebe datas prontas.
- **D-006: o padrão de `AccessSettings` continua o da 004** (6 caracteres, sem checagem). `from_env` liga a regra nova, sem variável para desligar.
- **D-007: a troca forçada usa um método novo do store**, condicionado ao hash visto. Nunca regrava o hash.
- **D-008: sem migração nova.** O motivo da troca forçada vai no `detail` do `login_success`.
- **D-009: os cinco módulos saem sempre explícitos** em cada publicação de produção, e as recusas acontecem antes de qualquer chamada à nuvem.
- **D-010: os jobs não são atualizados pelo `release.sh`.** Usam uma imagem fixa com a tag `prod-backup`; mudá-la é um passo próprio (`provision.ps1 -Step backup`), seguido de ensaio.
- **D-011: o teste de capacidade usa instância e serviço temporários**, apagados em `finally`. Nunca a instância que atende a produção.
- **D-012: o ensaio usa o último backup automático**, e não um criado na hora: é o automático que precisa funcionar.
- **D-013: nada pessoal em log, evidência ou repositório.** Chaves de arquivo contam como dado pessoal, porque citam o id do residente. O e-mail dos avisos entra só por parâmetro.

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso | OK | OK | Regra de senha nas três portas (contratos us2); cofre privado com identidade separada; logs só com contagens (contrato us1 confere o resultado); D-013. |
| II. Modularidade e fornecedores | OK | OK | `ObjectBox` separa regra e fornecedor (D-005); entrada própria que outro agendador pode chamar (ADR-004). |
| III. Escopo e decisões rastreáveis | **Pendente** | **Pendente até a T001** | O plano muda decisões das ADRs 001, 010 e 011 e o teto da constitution. O usuário já decidiu na entrevista; falta registrar as emendas. |
| IV. Qualidade verificável | OK | OK | 5 contratos travados, vermelhos pelo motivo esperado; ensaio e teste de carga com números; o que não foi medido fica marcado. |
| V. Integridade e recuperação | OK | OK | É o objetivo da feature: ponto conferido, ensaio conjunto, retorno sem desfazer migração, `require_password_change` sem corrida. |
| Restrição: teto de R$ 150/mês | **Violação justificada** | **Violação justificada** | Ver Complexity Tracking. |
| Restrição: ADR-012 (uma implantação por casa) | OK | OK | Nomes derivados de `$Project`; nenhum nome de casa no código da aplicação. |

## Project Structure

```text
backend/app/
├── access/
│   ├── password_rules.py        # NOVO (stub): regra pura
│   ├── common_passwords.txt     # NOVO
│   └── __init__.py · service.py · postgres.py · bootstrap.py
└── backup/                      # NOVO
    ├── archive.py               # (stub) cópia, pontos, limpeza, restauração
    ├── gcs.py                   # ObjectBox sobre Cloud Storage
    ├── watch.py                 # regra do vigia
    └── __main__.py              # run | check | restore
backend/tests/contracts/         # test_021_… e real_data_fakes_021.py (TRAVADOS)
frontend/src/features/access/    # PasswordPage.tsx · AccountsPage.tsx · logText.ts
scripts/deploy/                  # release.sh · provision.ps1
scripts/dev/                     # capacity_seed.py · capacity_test.py (NOVOS)
infra/                           # restore-drill.ps1 · load-test.ps1 (NOVO) · README.md
content/belotti.production.json  # report.logo
.github/workflows/               # ci.yml (trava) · release.yml (MODULES, FILES_BUCKET)
.sdd/specs/021-…/                # liberacao.md · roteiro-contas.md · piloto.md · evidence.md
```

## Complexity Tracking

| Violação | Por que é necessária | Alternativa mais simples rejeitada porque |
| --- | --- | --- |
| Custo acima do teto de R$ 150/mês | A produção de hoje já custa R$ 182 pelo preço de tabela, antes desta feature. O usuário escolheu o teto de R$ 220, sujeito à concordância da casa (FR-018). | Tirar a instância mínima (cerca de R$ 90) contraria a ADR-007 e a ADR-010 para dado real. |
| Segundo job só para vigiar o primeiro | Uma cópia que não rodou não gera erro, e o alerta de ausência vai só até 23h30. | Um alerta direto sobre a rotina diária daria aviso falso todos os dias. |
| Estrutura temporária para o teste de carga | Produção e prévia dividem a instância, e parte das tabelas só aceita inclusão. | Testar na prévia deixaria restos e afetaria a produção. |

## Estratégia de Testes

**Contratos travados (5 de 5)**, em `backend/tests/contracts/test_021_preparacao_dados_reais.py`, com fakes em `real_data_fakes_021.py`:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_021_preparacao_dados_reais.py --basetemp=.test-tmp/<novo>
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 021-preparacao-dados-reais
```

| Contrato | Origem | Vermelho confirmado em 2026-12-30 |
| --- | --- | --- |
| `test_us1_fr001_fr002_fr005_…` | US1/AC1, AC2; Constitution I e V | `NotImplementedError: 021: T004` |
| `test_us1_fr007_…` | US1/AC3; borda "banco e arquivos em horários diferentes" | `NotImplementedError: 021: T004` |
| `test_us2_fr009_fr010_fr011_fr012_…` | US2/AC1, 2, 3, 5 | `('12345678', 201) == ('12345678', 400)` |
| `test_us2_fr013_fr014_…` | US2/AC4 | `200 == 200 and False is True` |
| `test_us4_fr021_fr022_…` | US4/AC2, FR-022 | nenhum `*_ENABLED` no deploy |

Os cinco passaram com uma implementação descartável, já removida: são possíveis de cumprir. **A US3 não tem contrato** porque o resultado depende da nuvem; a função do veredito tem teste unitário (T027).

**Outras camadas:** PostgreSQL para `require_password_change`, inclusive a corrida; CLI com `MemoryBox`; `provision.ps1` em dry-run com um `gcloud` que falha se for chamado. **E2E:** só ajustar os textos e senhas de `session.spec.ts` e `manage.spec.ts`; nenhuma jornada nova, porque a regra já está nos contratos.

**Suíte completa:** os comandos do `CLAUDE.md`, com partes independentes em paralelo. No Windows, um `--basetemp` novo a cada execução.

## Estado Atual

| Área | Estado |
| --- | --- |
| Decisões (Phase 1) | Emendas aprovadas e escritas; constitution 1.4.0. O princípio III, pendente no Constitution Check, está atendido |
| Cópia e restauração (US1, Phase 2) | Rodando na nuvem; ensaios aprovados com a prévia (2026-12-31) e a produção (2027-01-01) |
| Senha (US2, Phase 3) | Pronta e testada localmente; 2 contratos verdes |
| Infraestrutura (Phase 4) | Scripts executados na nuvem |
| Publicação (Phase 5) | Módulos e arquivos na configuração da produção; contrato us4 verde (5/5 na feature) |
| Capacidade (Phase 6) | Aprovada na nuvem em 2026-12-31, com o banco atual |
| Roteiros (Phase 8) | Textos e telas prontos, percorridos localmente; faltam a conferência na prévia e a leitura do usuário |
| Prévia e produção (Phases 7, 9 e 10) | Phases 7 e 9 concluídas em 2027-01-01: quatro avisos confirmados, ensaios com a prévia e a produção aprovados, conferência às 05:00 e 17:00, produção em `93690f8` com 11 migrações e cinco módulos. Phase 10 não começou |

## Riscos e Decisões

| ID | Risco ou decisão | Mitigação |
| --- | --- | --- |
| R-001 | O teto de R$ 220 e o modelo do PDF dependem do cliente | Resolvido: os dois aprovados em 2026-12-30, informado pelo usuário. Antes: o PDF bloqueia a Phase 9; o teto bloqueia os recursos pagos da Phase 7 (ADR-001, 2026-12-30) |
| R-002 | O contrato da 004 usa senha de 7 caracteres com `AccessSettings` direto | D-006 |
| R-003 | Marcar a troca regravando o hash desfaria uma troca simultânea | D-007 e teste com PostgreSQL |
| R-004 | A limpeza de imagens pode apagar a imagem do job | Tag `prod-backup` (research R5) |
| R-005 | `db-f1-micro` pode reprovar no teste | Resolvido: aprovado em 2026-12-31, com pouca folga no PDF (9,18 s de 10 s). Repetir o teste se o uso crescer |
| R-006 | Alerta de ausência em métrica nova pode não disparar sem dado anterior | T031 provoca a falha de verdade. Em 2026-12-31 o primeiro dado da métrica abriu um alarme falso de 2 minutos; ele não prova a ausência |
| R-007 | O aviso de backup do banco ausente sai na conferência das 05:00, até cerca de 29 h depois do último | Aceito: o prazo do FR-006 define a condição; o e-mail sai na conferência seguinte |
| R-008 | O contrato us4 importa `find_bash` de `test_release_script.py`, que não é travado | Não renomear nem mudar essa função |
| R-009 | Arquivos de um residente excluído seguem no cofre por cerca de 31 dias | Informar à casa no `liberacao.md` |
| R-010 | O ensaio de produção manipula dado real a partir do piloto | Só em memória e em recursos temporários sem recuperação de apagados; evidência só com contagens |
| R-011 | Um backup do banco feito à mão esconderia por um dia que a rotina automática parou | O vigia conta só os de tipo `AUTOMATED` |
| R-012 | Os contratos us2 e us4 ficam vermelhos até a Phase 5, e a trava já roda no CI | Resolvido: 5/5 verdes na Phase 5 |
| R-013 | A Rotina faz cerca de 3 consultas por associação e residente (442 em um dia com 480 tarefas) e o PDF de um mês ocupa cerca de 4 s de processador. Com 1 CPU e o banco pequeno, a T033 tende a reprovar no limite de 2 s | Resolvido: corrigido com autorização do usuário (T048, T049) e provado na nuvem em 2026-12-31 (T033) |
| R-014 | O usuário decidiu em 2027-01-01 não testar os 7 dias seguidos de cópia (SC-003) nem as contas individuais do piloto (FR-027), condições 1 e 7 do FR-023 | Aceito pelo usuário. A liberação não foi registrada. A cópia segue diária e vigiada; sem contas individuais não há autoria (SC-008) |

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-30 | Phase 1 | Emendas das ADRs 001, 010 e 011 e da constitution; trava no CI; `liberacao.md` | PDF e teto de R$ 220 com a casa |
| 2026-12-30 | Phase 2 (US1) | Cópia, vigia, restauração e linha de comando; 2 contratos verdes e 24 testes | Prova na nuvem (T030 a T032) |
| 2026-12-30 | Phase 3 (US2) | Regra de senha nas telas, na API, no comando e na entrada | Nenhuma |
| 2026-12-30 | Phase 4 (US1, US7) | Etapas de nuvem em script, ensaio de restauração e `infra/README.md` | Nada rodou na nuvem |
| 2026-12-30 | Phase 5 (US4) | Módulos, arquivos e logo do PDF na publicação da produção | Nenhuma |
| 2026-12-30 | Phase 6 (US3) | Semente de um ano, teste de 10 pessoas e estrutura temporária em script | R-013 |
| 2026-12-30 | Phase 8 (parcial) | `piloto.md` e texto de `roteiro-contas.md` | Telas e conferência na prévia |
| 2026-12-30 | Phase 7 (T028) | Suíte completa local verde, com E2E e travas | T029 em diante com autorização |
| 2026-12-30 | Phase 6 (T048, T049) | Rotina em lote e PDF mais leve; teto e PDF aprovados | Prova na nuvem (T033) |
| 2026-12-30 | Phase 7 (T029, T030) | Publicada na prévia; cópia diária, vigia, 30 cópias do banco e avisos criados e conferidos | Provar a chegada dos avisos (T031) |
| 2026-12-30 | Phase 8 (T034) | Roteiro das contas percorrido localmente, dois erros corrigidos, 14 telas | T036 na prévia; login da casa em pasta separada |
| 2026-12-31 | Phase 7 (T031) | Login da casa em pasta separada, conferido; aviso de ensaio vencido provocado e e-mail confirmado | Ausência do vigia, cerca de 20:50 |
| 2026-12-31 | Phase 7 (T032, T033) | Ensaio de restauração e capacidade aprovados na nuvem; nada temporário sobrou | Fechar a T031 |
| 2026-12-31 | Phase 9 (T037) | Migrações aplicadas por engano antes da autorização; usuário decidiu manter; backup feito depois | T038, com autorização |
| 2026-12-31 | Phase 9 (T038, T039) | Produção em `93690f8`; volta à versão anterior em 77 s e nova publicação, sem falha no site | Conferir o menu com a `admin` (usuário) |
| 2026-12-31 | Phase 9 (T038) | Senha da `admin` redefinida pelo usuário com o novo `-ResetPassword`; menu conferido | T040, depois do backup de 2027-01-01 |
| 2027-01-01 | Phases 7 e 9 (T031, T040) | Quarto aviso confirmado, conferência das 17:00 religada e ensaio da produção aprovado em 20,9 min | Contas reais e roteiro na prévia |

PRÓXIMO: feature convergida com ressalvas. Pendências da casa: T036, T041 a T045.

## Arquivos Principais

- `backend/app/backup/`: `archive.py` (regras), `gcs.py` (fornecedor), `watch.py` (vigia), `__main__.py` (comandos).
- `backend/tests/test_backup.py`.
- `backend/app/access/password_rules.py` e `common_passwords.txt`.
- `backend/app/backup/drill.py`, `infra/restore-drill.ps1`, `scripts/deploy/provision.ps1` e `infra/README.md` (roteiro).
- `scripts/deploy/release.sh` e `.github/workflows/release.yml` (`MODULES`, `FILES_BUCKET`).
- `scripts/dev/capacity_seed.py`, `scripts/dev/capacity_test.py` e `infra/load-test.ps1`.

## Cuidados para Retomada

- **`infra/db.ps1` não tinha dry-run**, e em 2026-12-31 isso migrou a produção sem autorização (registro da Phase 9 em `tasks.md`). Agora só age com `-Execute`; os comandos antigos nas outras specs, sem `-Execute`, só simulam. Ler qualquer script inteiro antes de rodar contra a nuvem.
- Os logs da cópia nunca levam a mensagem do erro do fornecedor, só o tipo: ela traz o endereço do objeto, que cita o residente.
- No PowerShell, `ForEach-Object -Parallel` compartilha as variáveis de ambiente: para rodar testes com bancos diferentes ao mesmo tempo, use `Start-Process -Environment`.
- Nesta máquina o gcloud usa outro projeto como padrão e como cota. Antes de qualquer comando, definir `CLOUDSDK_CORE_PROJECT`, `CLOUDSDK_BILLING_QUOTA_PROJECT` (`app-casa-repouso`) e `CLOUDSDK_CORE_DISABLE_PROMPTS=1` só na sessão; sem isso, os comandos `sql` falham e oferecem ligar a API no projeto errado.
- O nome da conta no `gcloud auth list` pode não ser o do dono do token. Em 2026-12-30 as etapas da T030 saíram por outra conta com acesso ao projeto, e não pela da casa; as travas dos scripts olham só o nome e não perceberam. Conferir o `email` em `https://oauth2.googleapis.com/tokeninfo` antes de mudar a nuvem. No mesmo dia, depois de um novo login confirmado como da casa, o token voltou a ser da outra conta (às 19:00 e às 23:04, no mesmo segundo de um `gcloud config config-helper` que não é nosso; causa provável, não provada: extensão do Google no VS Code). Usar uma pasta de credenciais só da casa, com `CLOUDSDK_CONFIG="$env:APPDATA\gcloud-casa-belotti"` no login e em todo comando, e conferir o dono antes de **cada** mudança.
- Leitura em lote é opcional por `getattr` (`_many` em `task_service.py`): os Protocols e os fakes são travados e continuam lendo um a um.
- Com o PDF em outra thread, cada consulta a mais em uma tela custa espera. Meça sempre com um PDF em andamento e, de preferência, no contêiner com `--cpus=1`.
- Suítes E2E ao mesmo tempo precisam de `--output` próprio: a pasta `test-results` é limpa por cada uma.
- O contrato us4 importa `find_bash` de `test_release_script.py` (R-008).
- `GcsBox.copy_in` lê o objeto de origem antes de copiar para preservar o `content_type`.

## Resultado Final

Convergida em 2027-01-01, **com ressalvas**.

**Construído e provado na nuvem:** cópia diária dos arquivos em cofre separado, vigia e quatro avisos por e-mail; ensaio de restauração com a prévia e com a produção; regra de senha nova; capacidade aprovada com o banco atual; produção em `93690f8` com cinco módulos e 11 migrações; volta de versão em 77 s.

**Desvios:** as migrações foram aplicadas na produção antes da autorização e do backup (T037), e o usuário decidiu mantê-las; `db.ps1` passou a exigir `-Execute` e ganhou `-ResetPassword` (fora da spec); o ensaio compara também as tabelas só de anexar; o roteiro das contas foi percorrido localmente, não na prévia.

**Não cumprido:**
- Dispensado pelo usuário, sem teste: 7 dias seguidos de cópia (SC-003) e contas individuais do piloto (FR-027, SC-007, US5).
- Aberto, depende do usuário ou da casa: roteiro na prévia (T036), senha da `admin` (T042), registro da liberação (T043, FR-023), piloto (T044, FR-029, SC-008, SC-009) e fatura (T045, FR-019, SC-010).

**Limite das provas:** a produção não tinha arquivos no ensaio; a recusa das contas do sistema no cofre foi conferida pela política, não provocada.
