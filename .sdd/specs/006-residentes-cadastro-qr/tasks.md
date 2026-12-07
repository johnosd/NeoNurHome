# Tasks: Residentes — cadastro completo, foto privada, lista e busca, tela do residente e QR

## Path Conventions

- Backend: `backend/app/residents/` (novo pacote), `backend/app/access/{routes,runtime}.py`, `backend/app/{main,csp}.py`, migração `backend/app/db/migrations/0002_residents.sql`; testes em `backend/tests/` (contratos travados em `backend/tests/contracts/`).
- Frontend: `frontend/src/features/residents/` (novo), `frontend/src/features/access/` (roteamento, menu, início), estilos em `frontend/src/styles/`; testes em `frontend/tests/unit/` e `frontend/tests/e2e/access/`.
- Documentação: `.sdd/specs/006-residentes-cadastro-qr/`, `README.md`, `CLAUDE.md`, `infra/README.md`, `.planning/backlog.md`.
- Comandos a partir de `J:\NeoNurHome` (unidade maiúscula). Pytest sempre com `--basetemp` novo.

## Phase 0 - Gates e fundação

### Goal

Aprovar as telas antes de qualquer JSX/CSS e preparar dependências, banco e o esqueleto do backend.

### Contrato da fase

Nenhum (os 5 contratos seguem vermelhos).

### Implementation

- [X] T001 [GATE] Proposta visual = protótipo HTML `prototipo/index.html` + prints (o usuário não usa maquete em texto); originalmente: maquetes em `.sdd/specs/006-residentes-cadastro-qr/mockups.md`, 390 e 1440 px, a partir das capturas do wireframe V6 (abrir no navegador, entrar na demonstração, rotas `#residents`, `#resident-new`, `#resident`, `#qr`; o wireframe é desenhado por JavaScript): lista, cadastro (5 seções), perfil, QR com etiqueta impressa, visibilidade na gestão da equipe, histórico, arquivar, alerta de remoção, avisos de CPF e de conflito, estado oculto `***********`, cuidador somente leitura, e o shell (D9: manter o cabeçalho da 004 e só acrescentar "Residentes"). Mostrar ao usuário e registrar a aprovação em `evidence.md`. **Nada de JSX/CSS antes do "ok".** Perguntar também a decisão D-001 (`name` e `photo` sempre visíveis). → FR-039, D4–D9
- [X] T002 [P] `backend/app/db/migrations/0002_residents.sql` exatamente como `data-model.md`; aplicar no banco local e no de teste. → FR-033/035, data-model
- [X] T003 [P] `backend/app/residents/visibility.py`: `hidden_for`, `item_of`, `project`, `mask_history_changes`, `check_writable` conforme `logic/visibility-and-history.md`. → FR-025–029
- [X] T004 [P] `backend/app/residents/validation.py`: normalização e validação de `data` (tabela de `data-model.md`), CPF para dígitos, `monthlyFee` decimal, datas, opções do `catalog.py`, limites; erros como `InvalidField(field)` sem valor. → FR-003–009, FR-035
- [X] T005 Dependências: `google-cloud-storage` e `segno` em `backend/pyproject.toml`; regenerar `backend/requirements.lock` e `backend/requirements-dev.lock` com uv 0.11.29 e hashes (`uv pip compile … --generate-hashes`, conferir versões no PyPI); `uv pip sync --require-hashes` local. Conferir com Context7 antes de usar a API. → research R1/R3
- [X] T006 `backend/app/residents/files.py`: `LocalFileStorage` (recusa chave fora da raiz, `put` não sobrescreve) e `GcsFileStorage` (`if_generation_match=0`, `to_thread`, `NotFound` → `StoredFileMissing`/ignorado no delete). → FR-012, research R1/R2
- [X] T007 `backend/app/residents/postgres.py`: `PostgresResidentsStore` implementando o Protocol congelado (`logic/store-semantics.md`), mesmo estilo de `app/access/postgres.py`. → FR-033/035/036/037

### Tests

- [X] `backend/tests/test_residents_visibility.py` → feito em `test_residents_units.py` (projeção, contatos, histórico mascarado, escrita bloqueada).
- [X] `backend/tests/test_residents_validation.py` → feito em `test_residents_units.py` (cada regra de `data-model.md`; nenhum erro contém o valor).
- [X] `backend/tests/test_residents_files.py` → feito em `test_residents_units.py` (`LocalFileStorage` e `GcsFileStorage` com cliente falso).
- [X] `backend/tests/test_residents_store_conformance.py`: os mesmos casos contra `InMemoryResidentsStore` (travado) e `PostgresResidentsStore`, incluindo duas conexões simultâneas para CPF e versão (padrão de `test_access_store_conformance.py`; com `TEST_DATABASE_URL`).
- [X] `backend/tests/test_db_migrate.py`: `0002` aplica e é idempotente; histórico rejeita `UPDATE`/`DELETE`.

### Critério de Conclusão

Maquete aprovada e registrada (T001); `0002` aplicada localmente; conformidade do store verde em memória **e** PostgreSQL (não ignorada); dependências travadas com hash; Ruff limpo.

### Registro da Fase

Status: Concluída (2026-12-07). T001 aprovada pelo usuário (protótipo HTML), backend base pronto.
Feito:
- T001: capturas do wireframe V6 em `screenshots/wireframe-*-{390,1440}.png` e `mockups.md` (M0–M5) com as divergências D1–D9 e 4 perguntas; apresentado ao usuário em 2026-12-07, sem aprovação ainda.
- T002: `0002_residents.sql` (residents, resident_files, resident_visibility com o padrão FR-027, resident_history só de anexar); aplicada em `neonur_dev` e `neonur_test`. `residents.id` sem `DEFAULT` (gerado pela aplicação; `data-model.md` alinhado).
- T003/T004: `visibility.py` (projeção, escrita bloqueada, mescla de responsáveis por `id`, histórico mascarado) e `validation.py` (regras de `data-model.md`; erros só com o nome do campo).
- T005: `google-cloud-storage==3.17.3` e `segno==1.6.6` (últimas no PyPI em 07/12) em `backend/pyproject.toml`; locks regenerados com hash pelo uv 0.11.29; `opentelemetry-api==1.45.3` preservado; `.venv` sincronizado.
- T006: `LocalFileStorage` (`open("xb")`, chave validada por regex e `is_relative_to`) e `GcsFileStorage` (`if_generation_match=0`, `to_thread`, cliente criado na primeira chamada, fábrica injetável).
- T007: `PostgresResidentsStore` (mesmo pool; `FOR UPDATE`; `UniqueViolation` por nome de restrição → `CpfTaken`/`RequestReplayed`).
Contrato: sem contrato nesta fase (os 5 de 006 seguem vermelhos por 404, como esperado); `check-contract-tests.ps1 -Slug 006-residentes-cadastro-qr` → trava íntegra 5/5.
Testes executados:
- `TEST_DATABASE_URL=…/neonur_test .venv/Scripts/python.exe -m pytest backend/tests/test_residents_store_conformance.py --basetemp=.test-tmp/e006-conf1 -q` → 18 passed (9 memória + 9 PostgreSQL, nenhum ignorado), na 1ª execução.
- `… pytest backend/tests/test_db_migrate.py backend/tests/test_residents_units.py --basetemp=.test-tmp/e006-p0a -q` → 35 passed (testes de migração da 004 ajustados para `0002_residents`; caso novo de padrão de visibilidade e histórico só de anexar).
- `… pytest backend/tests --basetemp=.test-tmp/e006-p0b -q` (pela Bash, com `TEST_DATABASE_URL`) → 321 passed, 5 failed (só os contratos 006, esperado), 0 skipped.
- `.venv/Scripts/python.exe -m ruff check backend` e `ruff format` → limpos.
Pendências: nenhuma de bloqueio. Ficha de admissão do cliente incorporada (D12: catálogo, validação, visibilidade e +6 testes; suíte 327 passed). Os testes unitários de visibilidade, validação e arquivos foram reunidos em `backend/tests/test_residents_units.py` (não em 3 arquivos separados).

## Phase 1 - US1 Cadastrar e consultar residentes (P1)

### Goal

Gestor e enfermeiro cadastram e editam; todos listam, buscam e abrem o perfil; cuidador só lê.

### Contrato da fase

- `test_us1_fr001_fr016_fr032_fr037_cadastro_so_com_nome_lista_e_perfis`
- `test_fr035_fr036_us1_cpf_unico_e_edicao_simultanea_sem_sobrescrever`

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_006_residentes.py -k "us1" --basetemp=.test-tmp/<novo> -q
```

### Implementation

- [X] T008 `backend/app/residents/service.py`: `ResidentsService` (listar, obter, criar, editar com mescla e versão, arquivar/reativar, histórico), permissões por perfil, `requestId`, visão projetada; sem FastAPI/psycopg. → contrato: us1, fr035_fr036; `logic/visibility-and-history.md`
- [X] T009 `backend/app/residents/runtime.py` + `__init__.py`: `ResidentsRuntime` (habilitação por estágio e `RESIDENTS_ENABLED`, store do pool do acesso, `FILES_*`); `AccessRuntime.pool` em `backend/app/access/runtime.py`; `create_app` usa `residents` (remover o `del residents` do stub). → `logic/runtime.md`, FR-041
- [X] T010 `backend/app/residents/routes.py` (`/api/residents`, `/{id}`, `PATCH`, `archive`, `reactivate`, `history`) com erros por `JSONResponse`; `access_guard` e o tratador de `422` em `backend/app/access/routes.py` passam a cobrir `/api/residents/`; instalar em `backend/app/main.py` antes do middleware de cabeçalhos. → contrato: us1, fr035_fr036; `contracts/residents-api.md`
- [X] T011 [P] `frontend/src/features/residents/{types.ts,api.ts,catalog.ts}` (espelho de `catalog.py`) e `frontend/src/styles/residents.css` com os tokens do design system.
- [X] T012 `frontend/src/features/residents/ResidentsListPage.tsx`: cartões como o wireframe (foto ou marcador, "Residente", nome, "Abrir perfil", "QR"), busca por nome sem acento com contagem anunciada e "Limpar busca", estados vazio e sem resultado, "Cadastrar residente" só para quem pode. → FR-016, FR-017
- [X] T013 `frontend/src/features/residents/ResidentFormPage.tsx`: 5 seções em abas com a contagem de itens preenchidos em cada aba ("Ainda não preenchido" / "N informações"), "Próxima seção"/anterior, rodapé com nome e estado ("Somente o nome é obrigatório" / rascunho não salvo), um "Salvar cadastro", validações do wireframe, aviso ao sair sem salvar, `requestId` por envio, conflito `409 resident-changed` (recarregar/reaplicar), `cpf-taken` com link para o existente, campos ocultos `***********` bloqueados; foto por toque (câmera/galeria), prévia por `blob:`, redução no navegador (`photo.ts`, research R7). Textos e opções do wireframe; textos de demonstração fora (D3); campos da ficha de admissão do cliente (D12: Naturalidade, Histórico de saúde, Antecedentes, Hábitos, Como foi a chegada) como no protótipo. → FR-002–011, FR-029, FR-036
- [X] T014 `frontend/src/features/residents/ResidentProfilePage.tsx`: cabeçalho (foto/iniciais, nome, "Trocar residente"), "Perfil do residente" + "Editar cadastro" (oculto ao cuidador, D4), "Acesso rápido" só com o QR (D1), "Cadastro do residente" em seções recolhíveis, anexos por categoria, `***********` nos ocultos, idade calculada e os dados da ficha de admissão (D12). → FR-019, FR-008
- [X] T015 `frontend/src/features/access/{routes.ts,AccessApp.tsx,HomePage.tsx,AppShell.tsx}`: rotas `/app/residentes`, `/novo`, `/{id}`, `/{id}/editar`; item "Residentes" no menu para todos (D9); início sem a frase "módulos ainda não disponíveis" e com o atalho; esconder "Residentes" quando a API responder `503 residents-unavailable`. Ajustar `frontend/tests/unit/access-app.test.tsx` e `frontend/tests/e2e/access/session.spec.ts` (não travados). → FR-040
- [X] T016 `backend/app/csp.py` + middleware em `backend/app/main.py`: `img-src` com `blob:` só em `/app/**`. → research R6

### Tests

- [X] `backend/tests/test_residents_routes.py`: `422` sem eco de CPF, `Origin` exigido em `PATCH`, `503 residents-unavailable` em produção sem `RESIDENTS_ENABLED`, salvar sem mudança não cria versão.
- [X] `backend/tests/test_residents_catalog_mirror.py`: chaves, rótulos e opções de `catalog.ts` iguais aos de `catalog.py`.
- [X] `backend/tests/test_public_site.py` continua verde (CSP da landing intacta) + caso novo de CSP interna.
- [X] `frontend/tests/unit/residents-list.test.tsx`, `residents-form.test.tsx`, `residents-profile.test.tsx` → reunidos em `frontend/tests/unit/residents-pages.test.tsx`: busca sem acento, oculto bloqueado, cuidador sem ações, conflito, CPF repetido, validações, foco e mensagens anunciadas.

### Critério de Conclusão

Os 2 contratos da fase verdes e `check-contract-tests.ps1 -Slug 006-residentes-cadastro-qr` íntegro; telas conferidas contra a maquete aprovada em 390/768/1440.

### Registro da Fase

Status: Concluída (2026-12-07).
Feito:
- T008 `service.py` (casos de uso, visão projetada, `requestId`, versão, CPF, histórico mascarado; também QR, anexos e visibilidade, adiantados das fases 2–4), T009 `runtime.py` (produção desligada sem `RESIDENTS_ENABLED`, `FILES_*`) + `AccessRuntime.pool/settings`, T010 `routes.py` + `access_guard`/422 estendidos a `/api/residents`, T016 CSP interna (`blob:` só em `/app/**`).
- Frontend: `catalog.ts` (espelho), `types.ts`, `api.ts`, `format.ts`, `photo.ts` (redução 1024 px), `fields.tsx`, `attachments.tsx` (D8/D10/D11), `ResidentsListPage`, `ResidentFormPage` (5 abas, ocultos travados, conflito, CPF repetido, anexos enviados após salvar), `ResidentProfilePage` (D1/D4/D6/D7), `ResidentQrPage` (D2), `VisibilityPage` (D5), `residents.css`; rotas, menu "Residentes", início e atalho "Visibilidade dos campos" na equipe.
- Ajuste descoberto: a lista passou a devolver `hidden` (itens ocultos do perfil) para o formulário de cadastro novo travar os ocultos sem consultar outro residente (contrato: o teste só fixa `permissions`).
- Seed do E2E (`scripts/dev/seed-access-e2e.py`) passou a limpar residentes e restaurar a visibilidade padrão (antecipa parte da T025).
Contrato: `.venv/Scripts/python.exe -m pytest backend/tests/contracts/test_006_residentes.py` → 5/5 verdes na 1ª execução (as 5, não só as 2 da fase); `node scripts/check-contract-tests.cjs --slug 001…006` → todas íntegras.
Testes executados:
- `TEST_DATABASE_URL=…/neonur_test pytest backend/tests --basetemp=.test-tmp/e006-p1z -q` → 345 passed, 0 skipped.
- `npm.cmd --prefix frontend test` (de `J:\NeoNurHome`) → 21 arquivos, 149/149 (1 iteração: o teste do CPF oculto procurava por rótulo e achou a caixa travada, que é acessível; trocado por `queryByRole('textbox')`).
- `npm.cmd --prefix frontend run typecheck` e `run lint` → limpos (3 avisos de especificidade de CSS resolvidos com classes).
- `ruff check`/`format --check` em `backend scripts/deploy scripts/dev` → limpos.
- QA no navegador (Chromium, servidor local porta 8790, banco `neonur_e2e`, `FILES_STORAGE=local`): gestor cadastra com foto, CPF, saúde, mensalidade, contrato PDF, foto de entrada e documento; perfil, QR e visibilidade; cuidador em 390 px vê `***********` e nenhum botão de edição. Capturas em `screenshots/app/`. Ajustes visuais feitos após a 1ª passada (tamanho de títulos, emojis coloridos em botões, espaçamento do texto oculto).
Pendências: E2E automatizado (T025) e testes Vitest das telas de QR/visibilidade (fases 2–3). Sair do formulário pelo menu interno não pede confirmação (só ao fechar/recarregar a aba, R-010).

## Phase 2 - US2 Abrir o residente pelo QR (P1)

### Goal

QR estável por residente, etiqueta imprimível, download e retorno ao residente após o login.

### Contrato da fase

- `test_us2_fr020_fr022_fr023_fr024_qr_sem_dado_pessoal_e_retorno_apos_login`

### Implementation

- [X] T017 `backend/app/residents/qr.py` (URL com a primeira origem permitida, PNG com `segno`) e rota `GET /api/residents/{id}/qr.png` (`attachment; filename="qr-residente.png"`). → contrato: us2; research R3/R4
- [X] T018 `frontend/src/features/residents/ResidentQrPage.tsx` (`/app/residentes/{id}/qr`): layout do wireframe sem o bloco de simulação (D2), botões "Imprimir etiqueta" (`window.print()` com CSS de impressão que mostra só QR + nome do residente + nome da casa) e "Baixar QR". → FR-021, D2
- [X] T019 Residente inexistente/inválido em `/app/residentes/{x}`: mensagem e caminho para a lista e a busca, sem dados (FR-024); arquivado com indicação de arquivamento.

### Tests

- [X] `backend/tests/test_residents_qr.py`: PNG decodificável pelo próprio `segno` com o conteúdo da URL; ordem de origens; nada pessoal no conteúdo e no nome do arquivo.
- [X] `frontend/tests/unit/access-return-path.test.ts` (ou novo → `residents-qr.test.tsx`): `/app/residentes/<uuid>` é retorno aceito nas duas implementações (`returnpath.py` e `returnPath.ts`).
- [X] Vitest da página de QR (botões, etiqueta sem dados sensíveis).

### Critério de Conclusão

Contrato da fase verde e trava íntegra; leitura do QR com celular real no quickstart §3.7 (registrar em `evidence.md`; se não houver celular, declarar "não executado").

### Registro da Fase

Status: Concluída (2026-12-07).
Feito:
- T017: o QR ficou em `ResidentsService.qr_url`/`qr_png` (`service.py`) em vez de um `qr.py` à parte (é uma linha de `segno`); origem = primeira de `ACCESS_ALLOWED_ORIGINS` sem barra final (`runtime.py`); rota `GET /api/residents/{id}/qr.png` com `attachment; filename="qr-residente.png"`.
- T018: `ResidentQrPage.tsx` (D2) — os emojis 🖨/⬇ dos botões trocados por ícones de traço, como nas outras telas.
- T019: inexistente/inválido → "Residente não encontrado" + "Buscar na lista de residentes" (perfil e QR); arquivado → "Este residente está arquivado." no perfil.
Contrato: `.venv/Scripts/python.exe -m pytest backend/tests/contracts/test_006_residentes.py` → 5/5 verdes (inclui `test_us2_…`); `node scripts/check-contract-tests.cjs --slug 001…004, 006` → todas íntegras (005 não tem trava).
Testes executados:
- `pytest backend/tests/test_residents_qr.py` → 7/7 na 1ª execução (PNG decodificado com a biblioteca padrão e comparado módulo a módulo com a matriz do `segno`; sem leitor de QR no ambiente).
- `TEST_DATABASE_URL=…/neonur_test pytest backend/tests --basetemp=.test-tmp/e006-p2z -q` → 352 passed, 0 skipped.
- `npm.cmd --prefix frontend test` → 22 arquivos, 156/156 (novo `residents-qr.test.tsx`, 7 casos); `typecheck` e `lint` limpos; `ruff check`/`format --check` limpos.
Pendências: leitura do QR com celular real **não executada** (registrado em `evidence.md` §2; recomendada na passada manual da Phase 5).

## Phase 3 - US3 Gestor controla o que cada perfil enxerga (P2)

### Goal

Configuração de visibilidade por perfil e campo, com efeito na próxima ação e registro.

### Contrato da fase

- `test_us3_fr027_fr028_fr029_fr030_constitution_campos_ocultos_nunca_saem_do_servidor`

### Implementation

- [X] T020 Rotas `GET`/`PUT /api/residents/visibility` (gestor), com `invalid-role`, `invalid-item` e as 50 mudanças mais recentes. → contrato: us3; FR-030/031
- [X] T021 `frontend/src/features/residents/VisibilityPage.tsx` em `/app/equipe/visibilidade` (gestor), ligada a partir da gestão da equipe: itens por seção, um controle por perfil (enfermeiro, cuidador), últimas mudanças. Desenho aprovado na maquete (D5). → FR-025, FR-031

### Tests

- [X] Vitest da página (gestor apenas, mudança aplicada, erro de rede sem estado falso).
- [X] Teste de serviço: mudança vale na próxima requisição sem novo login; histórico de visibilidade.

### Critério de Conclusão

Contrato da fase verde e trava íntegra; cenário do quickstart §3.5 conferido.

### Registro da Fase

Status: Concluída (2026-12-07).
Feito:
- T020 (`service.visibility`/`set_visibility` + rotas `GET`/`PUT /api/residents/visibility`) e T021 (`VisibilityPage.tsx`, rota `/app/equipe/visibilidade` só para gestor, atalho na gestão da equipe) já estavam implementadas desde a Phase 1.
- Ajuste: um erro de salvamento anterior agora some quando o próximo salvamento dá certo (`setError(null)` em `toggle`).
- `test_residents_routes.build()` passou a semear também uma conta `enfermeira` (fictícia) para os testes de perfil.
Contrato: `.venv/Scripts/python.exe -m pytest backend/tests/contracts/test_006_residentes.py` → 5/5 verdes (inclui `test_us3_…`); `node scripts/check-contract-tests.cjs --slug 001…004, 006` → todas íntegras.
Testes executados:
- `pytest backend/tests/test_residents_visibility.py` → 3/3 (1 iteração: o teste procurava "12" na resposta e achava as datas; trocado por um valor único). Cobre: padrão dos dois perfis, mudança valendo na próxima requisição **sem novo login** (perfil e lista), enfermeiro não afetado pela regra do cuidador, reexibir CPF, histórico de visibilidade, `requestId` repetido sem duplicar, mudança sem efeito sem evento, `invalid-role`/`invalid-item` (nome e foto não configuráveis), 403 para enfermeiro/cuidador e 401 sem sessão.
- `frontend/tests/unit/residents-visibility.test.tsx` → 4/4: ocultar envia `PUT` com perfil/item/`requestId` e atualiza caixa, aviso e "Últimas alterações"; erro de rede mantém a caixa no estado real; falha ao carregar sem tabela; enfermeiro na rota vê "Página não encontrada" sem consultar a API.
- `TEST_DATABASE_URL=…/neonur_test pytest backend/tests --basetemp=.test-tmp/e006-p3z -q` → 355 passed, 0 skipped; `npm.cmd --prefix frontend test` → 23 arquivos, 160/160; `typecheck`, `lint`, `ruff check`/`format --check` limpos.
- Quickstart §3.5: coberto pelos testes acima e pela passada no navegador da Phase 1 (cuidador em 390 px com `***********`); sem nova passada manual nesta fase.
Pendências: nenhuma da fase.

## Phase 4 - US4 Anexos, pertences, arquivamento e histórico (P2)

### Goal

Anexos privados com limite, remoção definitiva com alerta, inventário, arquivar/reativar e histórico.

### Contrato da fase

- `test_fr012_fr013_fr014_us4_constitution_anexos_privados_validados_e_removidos`

### Implementation

- [X] T022 Rotas de arquivos (`POST/GET/DELETE /api/residents/{id}/files…`), foto de identificação (`category=photo`, troca), tipos pelos bytes, limites, ordem objeto × metadado e órfãos (`logic/store-semantics.md`), `Content-Disposition` e `nosniff`. → contrato: fr012_fr013_fr014_us4
- [X] T023 Formulário/perfil: seção "Pertences e anexos" (inventário repetível com os estados do wireframe, fotos da entrada, documentos, "N de 20 arquivos", câmera), contratos em "Admissão e contrato", documentos e contratos como **cartões** em grade (D10, 2 colunas no celular), fotos da entrada em **lista compacta** que abre a foto inteira com "Baixar"/"Fechar" (D11), alerta de remoção definitiva (D8), envio depois de salvar o cadastro e reenvio em caso de falha. → FR-007, FR-013–015
- [X] T024 Arquivar/reativar no perfil e filtro "Arquivados" na lista (D6); `HistorySection.tsx` recolhível ao fim de "Cadastro do residente" (D7), paginada, com autor, data, item, antes/depois e `***********` para o oculto. → FR-018, FR-033/034

### Tests

- [X] `backend/tests/test_residents_files_routes.py`: limite de 20 por categoria (`409 file-limit`), troca de foto apaga o objeto antigo, falha do store apaga o objeto recém-gravado, PDF baixado como `attachment`, WebP e JPEG aceitos.
- [X] Vitest: alerta de remoção (cancelar não muda nada), contagem "N de 20", histórico com oculto.

### Critério de Conclusão

Contrato da fase verde (5/5 no total) e trava íntegra.

### Registro da Fase

Status: Concluída (2026-12-07).
Feito:
- T022–T024 já estavam implementadas desde a Phase 1 (rotas de arquivos com tipo pelos bytes, limites, troca de foto, ordem objeto × metadado; cartões D10, lista compacta D11, alerta D8, "N de 20"; arquivar/reativar D6; histórico recolhível D7 com `***********`). O histórico ficou dentro de `ResidentProfilePage.tsx` (função `describe`), sem um `HistorySection.tsx` separado.
- Nenhuma mudança de código de produção nesta fase.
Contrato: `.venv/Scripts/python.exe -m pytest backend/tests/contracts/test_006_residentes.py` → 5/5 verdes (inclui `test_fr012_…_us4_…`); `node scripts/check-contract-tests.cjs --slug 001…004, 006` → todas íntegras.
Testes executados:
- `pytest backend/tests/test_residents_files_routes.py` → 6/6 na 1ª execução: limite real de 20 por categoria (`409 file-limit`, objeto recusado apagado, outras categorias livres); tipo pelos bytes (HTML com nome `.pdf` recusado, PDF em foto recusado), 8 MB/10 MB; troca de foto apaga o objeto antigo e reenvio com o mesmo `requestId` devolve 200 com o mesmo arquivo; falha do store apaga o objeto recém-gravado; download com `attachment`/`filename*` UTF-8, `nosniff`, `no-store`, imagem `inline`; documentos ocultos ao cuidador (`field-hidden`), cuidador sem enviar/remover, 401 sem sessão; remoção apaga metadado e objeto, registra `file_removed`, 2ª remoção 404, e falha do armazenamento na remoção não impede tirar o metadado.
- `frontend/tests/unit/residents-files.test.tsx` → 5/5 (1 iteração: nome da seção é "Fotos do residente na entrada"): cancelar o alerta não chama `DELETE`; confirmar remove com `requestId`, avisa e some da tela; sem edição não há "Remover"; "19 de 20" → "20 de 20" e o excedente recusado com o aviso do limite; histórico carregado só ao abrir, com antes → depois e `***********` para CPF e documentos; arquivar envia a versão, mostra a faixa e reativar desfaz.
- `TEST_DATABASE_URL=…/neonur_test pytest backend/tests --basetemp=.test-tmp/e006-p4z -q` → 361 passed, 0 skipped; `npm.cmd --prefix frontend test` → 24 arquivos, 165/165; `typecheck`, `lint`, `ruff check`/`format --check` limpos.
Pendências: nenhuma da fase. Observação para a Phase 5: ainda há emojis decorativos no formulário (📷 no botão "Câmera" e na foto, 👤, 🔒 no campo oculto); como já estavam na tela conferida, ficaram como estão.

## Phase 5 - Polish, E2E, segurança e documentação

### Goal

Ponta a ponta no navegador, revisão de segurança, documentação e preparação operacional sem publicar.

### Contrato da fase

Todos os contratos 001–006 verdes e íntegros.

### Implementation

- [X] T025 `frontend/playwright.access.config.ts`: `FILES_STORAGE=local` e `FILES_LOCAL_DIR` (pasta temporária fora de `dist`) no servidor da porta 8767; `frontend/tests/e2e/access/residents.spec.ts` cobrindo quickstart §3 (exceto câmera real e impressão física) em 390/768/1440, com contas fictícias do seed.
- [X] T026 `scripts/deploy/provision.ps1 -Step preview-files` (dry-run padrão): `FILES_STORAGE=gcs`, `FILES_BUCKET=app-casa-repouso-arquivos-teste` no `neonurhome-preview`. **Não executar** sem autorização.
- [X] T027 `/security-review` do diff (vazamento de oculto, arquivos, `Origin`, CSP, logs) e correção dos achados.
- [X] T028 Documentação: `README.md` (residentes, variáveis `FILES_*`/`RESIDENTS_ENABLED`, ordem de `ACCESS_ALLOWED_ORIGINS`), `CLAUDE.md` (pacote `residents`, migração 0002 antes do deploy, contratos 006), `infra/README.md` (etapa `preview-files`, R-001), `.env.example`, `evidence.md` (classes: local, E2E, prévia não publicada, produção desligada; gate FR-041), backlog.

### Tests

- [X] E2E landing (`npm.cmd run test:e2e`) e acesso (`npm.cmd run test:e2e:access`) verdes; restaurar evidências de 001/003.
- [X] Imagem Docker construída e `scripts/smoke-image.py` aprovado; conferir tamanho e partida com as novas dependências (R-008).

### Critério de Conclusão

Contratos 001–006 verdes e íntegros; typecheck, lint, Vitest, build, pytest (conformidade com PostgreSQL executada, não ignorada), Ruff, E2E nos três tamanhos; quickstart §3 manual registrado; `/security-review` sem achado aberto; nada publicado nem configurado em nuvem sem autorização.

### Registro da Fase

Status: Concluída localmente (2026-12-07); o item operacional da nuvem (migração `0002` na prévia) segue pendente de autorização.
Feito:
- Pedido do usuário: emojis do formulário e do QR (📷, 👤, 🔒, 🖨, ⬇) trocados por ícones de traço (`icons.tsx`, `PersonIcon`), espaço de 8 px entre ícone e texto nos botões.
- T025: `playwright.access.config.ts` com `FILES_STORAGE=local` e `FILES_LOCAL_DIR` no tmp do sistema; porta configurável por `E2E_ACCESS_PORT` (padrão 8767; a 8767 estava ocupada por outro programa da máquina, que não foi encerrado); `residents.spec.ts` com 4 cenários × 3 larguras.
- T026: etapa `preview-files` no `provision.ps1` (dry-run sem `-Execute`); só o dry-run foi rodado.
- T027: `/security-review` sem achado ≥ 8 (detalhe em `evidence.md` §3).
- T028: `README.md`, `CLAUDE.md`, `infra/README.md`, `.env.example`, `evidence.md` §3 e backlog.
Contrato: `pytest backend/tests/contracts` → 14/14 (006: 5/5); `node scripts/check-contract-tests.cjs --slug 001…004, 006` → todas íntegras (005 sem trava).
Testes executados:
- `E2E_ACCESS_PORT=8777 npx playwright test -c playwright.access.config.ts residents.spec.ts` → 12/12 (3 iterações, só no teste: botão duplicado na lista vazia, caixa que só muda após o servidor, aviso de CPF em dois lugares, seção recolhida do perfil).
- `npm.cmd run test:e2e:access` → 51/51; `npm.cmd run test:e2e` → 54/54; evidências de 001/003/004 restauradas com `git checkout`.
- `TEST_DATABASE_URL=…/neonur_test pytest backend/tests --basetemp=.test-tmp/e006-p5z -q` → 361 passed, 0 skipped; Vitest 165/165; `typecheck`, `lint`, `build`, `ruff check`/`format --check` (backend, scripts/deploy, scripts/dev) limpos.
- `docker build` → `neonurhome:006` 285 MB (+37 MB, R-008); `scripts/smoke-image.py` aprovado.
Pendências:
- Migração `0002_residents` na prévia (antes do push para `main`) e na produção (antes da próxima promoção), com autorização (R-001).
- `provision.ps1 -Step preview-files -Execute` com autorização, depois da migração.
- Manual não executado: celular real, impressão física, câmera, SC-001, teclado e 200% (quickstart §3).

### Ajustes após o teste do usuário (2026-12-07, descobertos na Phase 5)

- [X] T029 Validações no servidor (`validation.py`, `service.py`, `catalog.py`): nome e sobrenome (residente e responsável), datas coerentes (`_date` com hoje; `check_dates` só quando o perfil vê as duas datas), telefone com DDD guardado em dígitos, UF entre as 27 siglas; dígitos verificadores do CPF (D14, autorizada). Testes: `test_residents_units.py` (regras novas), `test_residents_routes.py` (entrada antes do nascimento e o caso com data oculta), espelho `UFS`/`MAX_AGE_YEARS`.
- [X] T030 Tela (`format.ts`, `fields.tsx`, `ResidentFormPage.tsx`, `ResidentProfilePage.tsx`, `catalog.ts`): máscaras de CPF, CEP, telefone e mensalidade; UF em lista; limites `min`/`max` nas datas; mensagens novas; telefone formatado no perfil. Testes: `frontend/tests/unit/residents-validation.test.tsx` (9).
- [X] T031 `.tools/start.sh`: `FILES_STORAGE=local` por padrão, senha do gestor de teste lida pelo Bash (o `getpass` não recebe o teclado no Git Bash) e o gestor de teste volta ativo com `--manager` (só banco local).
- [X] T032 CPF conferido ao sair do campo (residente e responsáveis), pedido do usuário: o erro aparece no `blur` e some quando corrigido; o "Salvar cadastro" continua conferindo tudo. `Field.onBlur` em `fields.tsx`, `checkField` em `ResidentFormPage.tsx`; teste em `residents-validation.test.tsx`.
- [X] T033 Conferência ao sair do campo em todos os campos com regra (pedido do usuário): nome, datas (a entrada é reconferida quando o nascimento muda), mensalidade, dia de pagamento, CEP, UF, nome/CPF/telefone/e-mail dos responsáveis e descrição/quantidade dos pertences. `checkField` roda a mesma `validate()` do "Salvar cadastro" e atualiza só a mensagem do campo. Teste em `residents-validation.test.tsx`. No E2E, a leitura da largura das imagens passou a esperar o carregamento (falhou 1 vez em 12 e passou sozinha; depois 24/24 com `--repeat-each=2`).

## Checklist de Release

- [X] Phase 0: maquete aprovada (T001), migração 0002, store conforme em memória e PostgreSQL.
- [X] Phase 1: cadastro, lista, busca, perfil; cuidador somente leitura; conflito e CPF único.
- [X] Phase 2: QR, etiqueta e retorno após login (celular real ou "não executado" declarado).
- [X] Phase 3: visibilidade por perfil e campo, nada oculto sai do servidor.
- [X] Phase 4: anexos, pertences, arquivar/reativar, histórico.
- [X] Phase 5: E2E 390/768/1440, `/security-review`, documentação.
- [X] Todos os testes de contrato verdes e `check-contract-tests.ps1` íntegro para 001–006.
- [X] Produção **desligada** (`RESIDENTS_ENABLED` ausente) e gate de dados reais documentado (FR-041).
- [X] `0002_residents` aplicada na prévia **antes** de qualquer push para `main` (R-001), com autorização (2026-12-07).
- [X] Nenhum dado real, segredo ou chave no repositório, em fixtures ou logs.

## Phase 6: Convergence

Achados do `sdd-converge` de 2026-12-07 (contratos 5/5 e trava íntegra; nenhum CRITICAL/HIGH).

- [X] T034 [MEDIUM] Aviso antes de descartar alterações não salvas também ao sair pelos links internos (menu, "Ver residentes", "Trocar residente"), não só ao fechar/recarregar a aba (`ResidentFormPage.tsx:252`). Origem: edge case "Saída da tela com alterações não salvas"; plan R-010.
- [X] T035 [MEDIUM] Conferir lista, formulário, perfil e etiqueta com texto ampliado a 200% e uso só pelo teclado (E2E ou passada manual) e registrar em `evidence.md`. Origem: FR-038, SC-007.
- [X] T036 [LOW] Emendar o texto de FR-009, FR-035 e do edge case "CPF repetido" em `spec.md` e as Decisões Invariantes 8 e 12 de `plan.md` para refletir D13 (nome, telefone, UF, datas, máscaras) e D14 (dígitos verificadores do CPF), já autorizadas. Origem: FR-009, FR-035; plan: Decisões Invariantes 8 e 12.
- [X] T037 [LOW] Registrar em `evidence.md` o teste do usuário na prévia (cadastro e QR) e cronometrar o SC-001 com alguém que não desenvolveu, ou declará-lo não medido. Origem: SC-001; quickstart §3.2 e §3.7.

### Registro da Fase

Status: Concluída localmente (2026-12-07); não commitada nem publicada.
Feito:
- T034: `frontend/src/features/access/leaveGuard.ts` (`useUnsavedChanges`, `confirmLeave`), usado em `AppShell` (links, logo, "Sair"), `AccessApp` (voltar do navegador; âncora na mesma tela não pergunta) e `ResidentFormPage`.
- T035: testes no navegador a 200% e só por teclado; corrigidos 4 defeitos de CSS em `residents.css` (rolagem horizontal em Responsáveis, foco atrás da barra fixa de salvar, cartões de documento a 200%, círculos dos passos do QR). Detalhe e observações não corrigidas em `evidence.md` §5.
- T036: FR-009, FR-035 e edge case "CPF repetido" (`spec.md`), Decisões Invariantes 8 e 12 (`plan.md`) e `data-model.md` alinhados a D13/D14.
- T037: `evidence.md` §5 com os testes relatados pelo usuário; leitura do QR com celular real **não confirmada** e SC-001 **não medido**.
Contrato: `pytest backend/tests/contracts` → 14/14 (006: 5/5); travas 001–004 e 006 íntegras (005 sem trava).
Testes executados:
- `TEST_DATABASE_URL=…/neonur_test pytest backend/tests` → 380 passed, 0 skipped; `ruff check`/`format --check` limpos.
- `npm.cmd --prefix frontend test` → 26 arquivos, 181/181 (novo `residents-leave.test.tsx`, 5); `typecheck`, `lint`, `build` limpos.
- `E2E_ACCESS_PORT=8777 npm.cmd run test:e2e:access` → 60/60; `npm.cmd run test:e2e` → 54/54; capturas de 001/003/004 restauradas.
- Iterações: a 200% a rolagem horizontal era real (1 correção); a medição do foco coberto precisou desligar a rolagem suave no teste e foi conferida também sem a correção (falha nas três larguras).
Pendências: commit e publicação na prévia (só a pedido); QR com celular real, impressão física e SC-001 (manual); imagem Docker não reconstruída (mudança só de frontend).
