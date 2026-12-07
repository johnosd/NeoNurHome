# Implementation Plan: Residentes — cadastro completo, foto privada, lista e busca, tela do residente e QR

## Summary

Primeiro módulo de domínio depois do acesso da equipe. No backend, um novo pacote `backend/app/residents/` no mesmo padrão da 004: catálogo, modelos puros, `ResidentsStore` (Protocol congelado pelo fake travado) com implementação PostgreSQL no mesmo pool do acesso, `FileStorage` (Cloud Storage em nuvem, pasta local em desenvolvimento), serviço sem FastAPI e rotas em `/api/residents`. A regra de visibilidade por perfil e campo é aplicada no servidor em todas as saídas. No frontend, um pacote `frontend/src/features/residents/` com as telas do wireframe (lista, cadastro em 5 seções, perfil, QR) e a configuração de visibilidade na gestão da equipe. O módulo nasce **desligado em produção** (gate de dados reais) e ligado na prévia, só com dados fictícios.

## Technical Context

- **Linguagem/versão:** Python 3.14 (sintaxe PEP 758 aceita), TypeScript 7 / React 19.3, Vite 8.
- **Dependências atuais:** FastAPI 0.165.1, uvicorn, psycopg 3.3.9 + pool, pydantic 2.14. Frontend sem dependências além de React.
- **Dependências novas (backend):** `google-cloud-storage` (R1) e `segno` (R3), fixadas com hash em `backend/requirements.lock` e `requirements-dev.lock` via uv 0.11.29 (versões conferidas no PyPI na execução, nunca inventadas). Frontend: **nenhuma**.
- **Armazenamento:** PostgreSQL (Cloud SQL `db-f1-micro`, mesmo banco/pool do acesso), migração `0002_residents.sql`; arquivos no Cloud Storage privado (buckets `app-casa-repouso-arquivos-teste` na prévia e `app-casa-repouso-arquivos` na produção, ADR-011), pasta local em desenvolvimento/E2E.
- **Testes:** pytest (contratos travados + unitários + conformidade com `TEST_DATABASE_URL`), Vitest + Testing Library (`frontend/tests/unit`), Playwright (`frontend/tests/e2e/access`, projetos 390/768/1440, banco `neonur_e2e`).
- **Plataforma:** imagem única no Cloud Run (`southamerica-east1`); prévia mínimo 0, produção mínimo 1.
- **Performance/escala:** uma casa, dezenas de residentes. A lista devolve todos os residentes do status pedido e a busca filtra no navegador, como o wireframe (sem paginação). Foto de identificação reduzida no navegador (R7).
- **Restrições:** CSP estrita sem `unsafe-inline`; cookie `__session`; `Host` reescrito pelo Hosting (QR usa a primeira origem permitida, R4); repositório público (nada real em fixtures); custo próximo de zero (Storage cobrado por uso, volume fictício mínimo).

## Decisões Invariantes

1. **Visibilidade no servidor:** valor oculto para o perfil nunca é serializado (visão, lista, histórico, erro, arquivo, QR). Módulo puro `visibility.py`, usado por todas as saídas (logic/visibility-and-history.md). A tela só desenha `***********`.
2. **Gestor vê tudo; `name` e `photo` nunca são configuráveis.** Itens configuráveis = `catalog.CONFIGURABLE`; regras por perfil só para `enfermeiro` e `cuidador`; padrão FR-027 semeado na migração.
3. **Campo oculto é bloqueado na edição** (`403 field-hidden`) e preservado na mescla, inclusive dentro de responsáveis (mescla por `id`).
4. **Cuidador é somente leitura** (lista, perfil, QR e etiqueta); gestor e enfermeiro editam, anexam, arquivam e leem histórico. Conferido a cada requisição pela conta atual.
5. **Sem exclusão de residente:** só arquivar/reativar. Anexo removido = metadado e objeto apagados de vez, com evento no histórico.
6. **Histórico só de anexar** (gatilho no banco), com valores anteriores completos; máscara aplicada na leitura.
7. **Versão otimista + `requestId` em todo pedido que muda estado.** Conflito → `409 resident-changed` com a visão atual; replay → resposta do estado já aplicado, sem novo efeito.
8. **CPF:** 11 dígitos guardados sem máscara, único entre residentes ativos e arquivados (índice único parcial); com conferência dos dígitos verificadores (D14, autorizada em 2026-12-07). CPF de responsável não é único.
9. **Arquivos privados:** chave lógica `residents/<resident_id>/<file_id>`; nunca URL pública, URL assinada ou bucket na API; tipo pelos bytes; objeto gravado antes do metadado e apagado depois do commit (logic/store-semantics.md).
10. **QR** = `<primeira origem de ACCESS_ALLOWED_ORIGINS>/app/residentes/<uuid>`, gerado no servidor em PNG; nunca dado pessoal no conteúdo, no nome do arquivo ou na etiqueta além do nome do residente e da casa.
11. **Produção desligada por padrão** (`RESIDENTS_ENABLED` ausente → `503 residents-unavailable`, menu escondido). Esta feature não liga a produção.
12. **Fidelidade ao wireframe** (FR-039, memória do usuário): telas, rótulos, opções e textos do wireframe V6; divergências só as autorizadas (D1, D2, D3, D7) ou aprovadas na maquete (D4, D5, D6, D8, D9), pedidas pelo usuário (D10, D11, D12, D13) ou autorizadas depois (D14). Qualquer outra → parar e pedir permissão.
13. **Mesmo pool e mesma sessão da 004:** nenhum segundo pool; dependências de autenticação reaproveitadas; `access_guard` estendido a `/api/residents/`. O Protocol `AccessStore` (congelado) não muda.
14. **Migração só por `python -m app.db.migrate`**; a partida exige `0002_residents` (aplicar antes do deploy, R-001).

## Constitution Check

| Princípio | Pré-Design | Pós-Design | Evidência |
| --- | --- | --- | --- |
| I. Segurança, privacidade e acesso autorizado | OK | OK | Invariantes 1–4, 9–11; contrato C3 (nada oculto sai do servidor) e C5 (arquivos só com sessão e permissão); `422` sem eco; CSP só ganha `blob:` em `/app/**` |
| II. Modularidade e fronteiras com fornecedores | OK | OK | `FileStorage` pequeno (put/get/delete), chave lógica (ADR-004/011); serviço sem FastAPI e sem psycopg; Cloud Storage só em `GcsFileStorage` |
| III. Escopo explícito e decisões rastreáveis | OK com ressalva | OK | Cadastro amplo por decisão expressa do usuário (spec Clarifications); divergências do wireframe com ID; produção desligada (FR-041); nenhuma ADR contrariada (ADR-010/011 seguidas) |
| IV. Qualidade verificável e evidência honesta | OK | OK | 5 contratos travados, conformidade memória × PostgreSQL, E2E 390/768/1440, maquete aprovada antes da UI, distinção local × prévia × produção no `evidence.md` |
| V. Integridade, autoria e recuperação | OK com ressalva | OK com ressalva | Histórico só de anexar na mesma transação, versão otimista, `requestId`, CPF único no banco. **Ressalva:** backup de arquivos ainda indefinido (ADR-011 §7) → só dados fictícios e produção desligada (Complexity Tracking) |

## Project Structure

```text
backend/
  app/
    main.py                      # composição: create_app(..., residents=ResidentsSettings)  [alterar]
    csp.py                       # csp_header(..., internal=True) acrescenta blob: em img-src [alterar]
    access/
      routes.py                  # access_guard e 422 passam a cobrir /api/residents/      [alterar]
      runtime.py                 # AccessRuntime.pool (somente leitura)                     [alterar]
    db/migrations/
      0001_access.sql
      0002_residents.sql         # data-model.md                                           [novo]
    residents/                   # [novo]
      __init__.py                # ResidentsSettings                                       [stub]
      catalog.py                 # itens, rótulos, opções, padrão de visibilidade         [pronto]
      models.py                  # ResidentRecord, FileRecord, HistoryEvent…               [pronto]
      store.py                   # Protocol ResidentsStore + exceções (CONGELADO)          [pronto]
      files.py                   # FileStorage, LocalFileStorage, GcsFileStorage           [stub]
      visibility.py              # hidden_for, project, item_of, mask_history              [novo]
      validation.py              # normalização e validação de data (data-model.md)        [novo]
      service.py                 # casos de uso (sem FastAPI/psycopg)                      [novo]
      postgres.py                # PostgresResidentsStore                                  [novo]
      qr.py                      # url do QR e PNG com segno                               [novo]
      runtime.py                 # ResidentsRuntime: habilitação, store e arquivos         [novo]
      routes.py                  # /api/residents/*                                        [novo]
  tests/
    contracts/
      test_006_residentes.py     # 5 contratos TRAVADOS
      residents_fakes_006.py     # fakes TRAVADOS (store e arquivos)
    test_residents_*.py          # unitários, conformidade, catálogo espelhado              [novos]
frontend/
  src/features/
    access/                      # AccessApp, AppShell, routes.ts, HomePage                [alterar]
    residents/                   # [novo] api.ts, types.ts, catalog.ts, ResidentsListPage, ResidentFormPage,
                                 #        ResidentProfilePage, ResidentQrPage, VisibilityPage, HistorySection, photo.ts
  src/styles/residents.css       # [novo] tokens do design system
  tests/unit/residents-*.test.tsx
  tests/e2e/access/residents.spec.ts
  playwright.access.config.ts    # FILES_STORAGE=local para o servidor de E2E             [alterar]
scripts/
  dev/seed-access-e2e.py         # semear residentes fictícios se preciso                  [alterar]
  deploy/provision.ps1           # etapa preview-files (FILES_* na prévia), dry-run padrão [alterar]
```

## Complexity Tracking

| Violação | Por que é necessária | Alternativa mais simples rejeitada porque |
| --- | --- | --- |
| Constitution V: anexos e fotos sem backup de arquivos definido | O usuário quer o cadastro completo agora, com anexos; o backup de arquivos depende de decisão separada (ADR-011 §7) | Adiar anexos contraria a decisão do usuário. Mitigação: só dados fictícios, produção desligada por padrão (invariante 11), gate documentado (FR-041) |
| Duas dependências Python novas (`google-cloud-storage`, `segno`) | Credenciais padrão do Cloud Run e QR em PNG sem código próprio de criptografia/codificação | Escrever autenticação por metadados ou um codificador de QR à mão é mais arriscado (research R1, R3) |
| Visibilidade configurável por campo | Pedido expresso do usuário (CPF, dados financeiros e documentos) | Perfil fixo sem configuração não atende "o gestor decide por perfil" |

## Estratégia de Testes

Prioridade: unitário → contrato/integração HTTP → conformidade com PostgreSQL → E2E → manual.

**Contratos (travados, runner pytest, 5/5):** `backend/tests/contracts/test_006_residentes.py` + helper `backend/tests/contracts/residents_fakes_006.py`. Lock em `.sdd/specs/006-residentes-cadastro-qr/contract-tests.lock`.

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_006_residentes.py --basetemp=.test-tmp/<novo> -q
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 006-residentes-cadastro-qr
```

Saída vermelha confirmada em 2026-12-07 (stubs, rotas inexistentes):

| Teste | Falha esperada hoje | Origem |
| --- | --- | --- |
| `test_us1_fr001_fr016_fr032_fr037_cadastro_so_com_nome_lista_e_perfis` | `assert 404 == 401` | US1, FR-001/016/032/037 |
| `test_us2_fr020_fr022_fr023_fr024_qr_sem_dado_pessoal_e_retorno_apos_login` | `assert 404 == 201` | US2, FR-018/020/022/023/024 |
| `test_us3_fr027_fr028_fr029_fr030_constitution_campos_ocultos_nunca_saem_do_servidor` | `assert 404 == 201` | US3, FR-027–031, Constitution I |
| `test_fr035_fr036_us1_cpf_unico_e_edicao_simultanea_sem_sobrescrever` | `KeyError: 'resident'` (resposta 404) | FR-035, FR-036 |
| `test_fr012_fr013_fr014_us4_constitution_anexos_privados_validados_e_removidos` | `KeyError: 'resident'` (resposta 404) | US4, FR-012–014, FR-037, Constitution I |

Fora dos contratos (o executor escreve): conformidade memória × PostgreSQL do store (`test_residents_store_conformance.py`, incluindo concorrência de CPF e versão com duas conexões), unitários de `visibility.py`, `validation.py`, `qr.py`, `files.py` (`LocalFileStorage`; `GcsFileStorage` com cliente falso), espelho do catálogo (`test_residents_catalog_mirror.py`), CSP interna, habilitação por estágio; Vitest das páginas (estados vazio, erro, conflito, oculto, cuidador somente leitura, prévia da foto); E2E de ponta a ponta com PostgreSQL local e `FILES_STORAGE=local` em 390/768/1440. Manual (quickstart): leitura do QR com câmera de celular real, impressão da etiqueta, cronometragem SC-001.

Comandos-base (de `J:\NeoNurHome`, unidade maiúscula):

```powershell
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<novo>
$env:TEST_DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_test'   # conformidade
.\.venv\Scripts\python.exe -m ruff check backend scripts/deploy scripts/dev
.\.venv\Scripts\python.exe -m ruff format --check backend scripts/deploy scripts/dev
cd frontend; npm.cmd run test:e2e; npm.cmd run test:e2e:access
foreach ($s in '001-landing-institucional','002-deploy-landing','003-landing-seo-conversao','004-acesso-equipe','005-ajustes-landing-login','006-residentes-cadastro-qr') { .\.planning\scripts\powershell\check-contract-tests.ps1 -Slug $s }
```

## Estado Atual

Status: Phases 0–6 concluídas. Prévia na revisão `00016-v74` (commit `fb276dc`), sem as correções da Phase 6; produção sem a 006.

| Área | Estado |
| --- | --- |
| Backend (`app/residents/*`, rotas, partida, CSP) | Completo; contratos 5/5; 380 testes com PostgreSQL |
| Frontend (lista, cadastro, perfil, QR, visibilidade) | Completo e conferido no navegador; Vitest 181/181 |
| E2E Playwright da 006 | Acesso 60/60 (inclui aviso de não salvo, texto a 200% e teclado), landing 54/54 |
| Nuvem (migração 0002 na prévia, `FILES_*`) | Feito em 07/12/2026: prévia na revisão `00016-v74` (commit `fb276dc`); produção sem a `0002` (aplicar antes da próxima promoção) |
| Imagem | 285 MB (+37 MB), smoke aprovado |
| Segurança | `/security-review` sem achado ≥ 8 |
| Produção | Desligada por padrão (`RESIDENTS_ENABLED` ausente) |

## Riscos e Decisões

- **R-001 (alto, operação):** a partida exige a migração mais recente. Publicar a imagem da 006 na prévia sem `0002_residents` no `neonurhome_preview` faz o serviço recusar a partida (`access-schema-outdated`) e o deploy da prévia falhar. Toda promoção futura para produção exige `0002` no `neonurhome` antes. Mitigação: passo explícito no quickstart (`infra/db.ps1 -Environment preview -Migrate`, com autorização) **antes** do push para `main`; nota no `infra/README.md`.
- **R-002 (médio):** a ordem de `ACCESS_ALLOWED_ORIGINS` define o QR (R4). Mitigação: documentar; teste unitário com várias origens. **Resolvido:** ordem documentada (README, `.env.example`) e testada (`test_residents_qr.py`).
- **R-003 (médio, privacidade):** vazamento de valor oculto por um caminho esquecido (erro, histórico, nome de arquivo). Mitigação: invariante 1, contrato C3/C5, revisão `/security-review` no Polish. **Resolvido:** contratos 5/5, testes de visibilidade/arquivos e `/security-review` sem achado ≥ 8.
- **R-004 (baixo):** objeto órfão quando a remoção do objeto falha depois do commit. Aceito nesta fase; limpeza junto com o backup de arquivos.
- **R-005 (médio, custo):** Cloud Storage em São Paulo não tem franquia gratuita (ADR-011). Volume fictício mínimo; medir no relatório de custos antes de dados reais.
- **R-006 (baixo):** foto de identificação reduzida no navegador vira JPEG (R7); o original não é guardado.
- **R-007 (médio, fidelidade):** o app interno da 004 usa cabeçalho com menu, não a barra lateral do wireframe (D9). Manter o shell aprovado na 004 e só acrescentar "Residentes" exige permissão na maquete (T001). **Resolvido:** moldura da 004 com "Residentes" aprovada no protótipo (D9).
- **R-008 (médio):** imagem da produção maior com `google-cloud-storage`; conferir tamanho e tempo de partida no smoke da imagem. **Resolvido:** 248 → 285 MB (+37 MB), smoke aprovado e `/healthz` em menos de 10 s (2026-12-07).
- **R-009 (baixo, registrado):** o cuidador que abre `/app/residentes/{id}/editar` é levado ao perfil (somente leitura), como no protótipo aprovado; a spec falava em "mesma tela do formulário sem salvar". O protótipo aprovado prevalece. **Resolvido:** comportamento do protótipo aprovado, mantido.
- **R-010 (baixo):** sair do formulário pelo menu interno não pede confirmação; só fechar ou recarregar a aba (`beforeunload`). Avaliar no Polish. **Resolvido:** `leaveGuard.ts` pergunta também nas saídas internas (T034).
- **R-011 (médio):** validações novas pedidas pelo usuário (D13) valem também no servidor; cadastros antigos com valores fora da regra (por exemplo UF por extenso, nome sem sobrenome) são recusados só quando aquele campo é reenviado. Como o formulário reenvia tudo, a pessoa precisará corrigir o valor ao salvar de novo. Só dados fictícios até aqui, então nenhum dado real é afetado. A conferência do CPF por dígitos verificadores (D14) foi autorizada pelo usuário. **Resolvido:** regras D13/D14 autorizadas e documentadas; só há dados fictícios.
- **Decisão D-001:** `name` e `photo` sempre visíveis (identificação do residente; a lista, o QR e a etiqueta dependem deles). Confirmar com o usuário junto da maquete (Analyze A-1). **Resolvido:** confirmada pelo usuário em 2026-12-07.

## Execution Notes

| Data | Fase/Story | Resumo | Pendência Principal |
| --- | --- | --- | --- |
| 2026-12-07 | Phase 0 | Maquetes (M0–M5) e backend base: migração 0002, visibility, validation, files (local/GCS), store PostgreSQL; deps `google-cloud-storage` 3.17.3 e `segno` 1.6.6 com hash; 321 testes verdes com PostgreSQL | Aprovação da maquete (T001) |

| 2026-12-07 | Phase 0 (fecho) | T001 aprovada (protótipo HTML); ficha de admissão do cliente (D12) no catálogo/validação | — |
| 2026-12-07 | Phase 1 | Serviço, rotas, partida, CSP e todo o frontend; contratos 5/5 na 1ª execução; 345 pytest, 149 Vitest; QA no navegador | E2E (T025), testes das fases 2–3 |
| 2026-12-07 | Phase 2 | Commit `590e7ab` (fases 0–1); testes do QR (PNG decodificado, origem, nada pessoal, retorno nas duas regras) e Vitest da tela; emojis do QR → ícones; 352 pytest, 156 Vitest | Celular real não executado; testes das fases 3–4 |
| 2026-12-07 | Phase 3 | Testes da visibilidade (vale sem novo login, histórico, idempotência, erros, só gestor) e Vitest da tela; erro de salvamento some no próximo acerto; 355 pytest, 160 Vitest | Testes da fase 4 |
| 2026-12-07 | Phase 4 | Testes de anexos (limite 20, tipos, troca de foto, órfãos, cabeçalhos, remoção) e Vitest do alerta, "N de 20", histórico mascarado e arquivar; sem mudança de produção; 361 pytest, 165 Vitest | Phase 5 |
| 2026-12-07 | Phase 5 | Commit `626a1f8`; ícones de traço no lugar dos emojis; E2E da 006 (12/12) com arquivos locais e porta configurável; `preview-files` (dry-run); `/security-review` limpo; docs; imagem 285 MB com smoke aprovado | Migração 0002 e `preview-files` na nuvem (autorização) |
| 2026-12-07 | Phase 5 (ajustes) | Teste local do usuário: `start.sh` (arquivos locais, senha pelo Bash, gestor de teste reativado); validações D13 (nome, datas, telefone, UF, máscaras) na tela e no servidor; CPF com dígitos verificadores (D14, autorizada); 380 pytest, 174 Vitest, E2E 12/12 | Validação do usuário; nuvem |
| 2026-12-07 | Phase 6 (convergência) | Aviso de alterações não salvas nas saídas internas; 200% e teclado com 4 correções de CSS (inclui foco atrás da barra de salvar); textos alinhados a D13/D14; 380 pytest, 181 Vitest, E2E 60/60 e 54/54 | Commit/publicação; QR no celular e SC-001 |

PRÓXIMO: `sdd-converge`; commit e push para a prévia só a pedido do usuário; manual: QR pelo celular, impressão, SC-001. Antes de promover à produção: `infra/db.ps1 -Environment production -Migrate -AllowProduction` com autorização.

## Arquivos Principais

- `backend/app/residents/{service,routes,runtime,postgres,visibility,validation,files,catalog}.py`
- `backend/app/{main,csp}.py`, `backend/app/access/{routes,runtime}.py`
- `frontend/src/features/residents/*` e `frontend/src/styles/residents.css`
- `frontend/src/features/access/{AccessApp,AppShell,HomePage,routes,AccountsPage}.tsx|ts`
- Testes: `backend/tests/test_residents_*.py` (QR em `test_residents_qr.py`), `frontend/tests/unit/residents-{pages,qr,visibility,files}.test.tsx`

## Cuidados para Retomada

- O wireframe é desenhado por JavaScript: para capturar, Playwright com `node` a partir de `frontend/node_modules/@playwright/test`, clicar em "Entrar na demonstração" e trocar `location.hash` (`#residents`, `#resident/r1`, `#resident-new`, `#qr/r1`); o perfil de demonstração é um `<select>`.
- Os testes de migração da 004 (`test_db_migrate.py`) fixam a lista de versões: cada migração nova exige atualizá-los.
- Rodar o pytest completo pela Bash (3 testes de `test_release_script.py` falham pela ferramenta PowerShell, problema pré-existente).
- E2E de acesso: se a porta 8767 estiver ocupada, `$env:E2E_ACCESS_PORT='8777'`. Depois de rodar E2E, restaurar `.sdd/specs/001…`, `003…` e `004…` com `git checkout` (as suítes sobrescrevem as capturas).

## Resultado Final

Convergida em 2026-12-07 (contratos 5/5, trava íntegra, 37/37 tarefas, nenhum achado acionável).

**Construído:** cadastro em 5 seções com os campos do wireframe e da ficha de admissão, foto privada, lista e busca, perfil, QR com etiqueta e retorno após o login, anexos (disco local ou Cloud Storage), arquivar/reativar, histórico só de anexar, visibilidade por perfil aplicada no servidor; migração `0002_residents`; produção desligada por padrão.

**Desvios acumulados em relação ao plano:**
- O QR ficou em `ResidentsService` (sem `qr.py`) e o histórico dentro de `ResidentProfilePage` (sem `HistorySection.tsx`).
- A lista passou a devolver `hidden`, para o cadastro novo travar os campos ocultos.
- Depois do teste do usuário: validações e máscaras (D13), dígitos verificadores do CPF (D14, contraria a regra inicial do wireframe, autorizada) e conferência ao sair de cada campo.
- Na convergência: `leaveGuard.ts` (área de acesso, da 004) pergunta antes de descartar alterações; 4 correções de CSS para teclado e texto a 200%.
- `E2E_ACCESS_PORT` no Playwright de acesso, `.tools/start.sh` ajustado e trava da 006 incluída no CI.

**Estado de publicação:** prévia na revisão `neonurhome-preview-00016-v74` (commit `fb276dc`), **sem** as correções da convergência (commit local `4797a92`, não enviado por decisão do usuário). Produção sem a 006 e sem a migração `0002`.

**Continua aberto (não é lacuna de código):** R-001 para a produção (aplicar `0002` antes da próxima promoção), R-004, R-005 e R-006; SC-001 não medido; leitura do QR com celular real e impressão física não confirmadas; gate de dados reais (FR-041).
