# Handoff — 010-catalogo-cuidados (sdd-plan → sdd-execute)

## Contexto

- Repositório `J:\NeoNurHome`, branch `feature/cuidados`. Stack: FastAPI (Python 3.14) + React 19/TS/Vite num contêiner, com PostgreSQL.
- Próximo comando: `/sdd-execute 010-catalogo-cuidados`. No backlog, a feature está como **Planejada** (0/44).
- Arquivos que já existem em disco desde o planejamento e não estão commitados:
  - `backend/app/care/*` (stubs + modelos/Protocol prontos);
  - `backend/app/logs/store.py` (origem `care`);
  - `backend/app/main.py` (`create_app(care=…)` já ligado);
  - os 2 arquivos de contrato travados e a pasta da spec.

## O que a feature entrega

- **US1 (P1):** menu "Cuidados" ativo quando o módulo está ligado, com abas Rotina e Residente **desativadas, "Em breve"**. O catálogo nasce com 10 modelos (FR-034) e todos os perfis o leem; **só gestor e enfermeiro** alteram.
- **US2 (P1):** criar um modelo com 8 tipos (texto curto, texto longo, inteiro, decimal com 2 casas, escolha única, múltipla escolha, Sim/Não, horário) e prévia ao vivo.
- **US3 (P1):** editar cria a versão N+1 e preserva a anterior. Salvar sem mudança **não** cria versão. O reenvio não duplica, e uma versão desatualizada recebe 409.
- **US4 (P2):** duplicar, desativar e reativar (sem versão nova). Excluir **só se nunca usado**, com exclusão lógica que libera o nome.
- **US5 (P3):** eventos em Configurações › Logs com tipo "Cuidados" (os modelos prontos aparecem com o autor "Sistema").
- Decisões do usuário que contrariam o óbvio:
  - FR do Sinais vitais é **12 a 20**, não os 60 a 100 do documento;
  - o rótulo é **"Frequência cardíaca (FC)"**, não "FV";
  - existe um **10º modelo "Controle diário"** (folha mensal da casa);
  - o rascunho **não** é guardado: só há o aviso ao sair;
  - módulo **ligado na prévia e desligado na produção**.

## Leitura obrigatória, em ordem

1. `spec.md`: requisitos FR-001 a FR-036 e o conteúdo exato dos 10 modelos (FR-034).
2. `plan.md`: decisões D-001 a D-014, riscos R-001 a R-011 e a estratégia de testes.
3. `tasks.md`: 7 fases, T001 a T044, e o checklist.
4. `logic/catalog.md`: ordem das validações e motivos, ordem do `PUT`/`delete` (reenvio antes do conflito) e semente única.
5. `logic/editor.md`: módulo pelo `/me`, rotas, layout por largura, editor, prévia e Logs.
6. `data-model.md`: SQL da `0003_care` e o formato do jsonb.
7. `contracts/care-api.md`: rotas, formas, erros, `/me` e `/api/logs`.
8. `quickstart.md`: verificação manual e os itens de nuvem.
9. `.planning/memory/constitution.md` e as memórias `estrutura-visual-aprovacao.md` e `ferramentas-sdd.md`.

## Testes de contrato

- Travados (pytest, 5 casos):
  - `backend/tests/contracts/test_010_catalogo_cuidados.py`: us1 ×2 (Phase 2), us2 (Phase 4), us3 (Phase 5) e us4_us5 (Phase 6);
  - `backend/tests/contracts/care_fakes_010.py`: `InMemoryCareStore` e `InMemoryLogsStore010`, que congelam o Protocol de `app/care/store.py`.
- Rodar: `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_010_catalogo_cuidados.py --basetemp=.test-tmp/<novo>` (`-k us1|us2|us3|us4` por fase).
- Integridade: `.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 010-catalogo-cuidados`.
- Satisfazibilidade: no planejamento, uma implementação descartável deixou **25/25** contratos (002 a 010) verdes. Ela foi removida e uma cópia ficou fora do repositório, em `C:\Users\johns\AppData\Local\Temp\claude\s\211165302872\scratchpad\prototipo010\`. A cópia pode sumir: use-a só como referência, nunca como fonte.
- Travas de outras features que esta pode quebrar:
  - **009** (Vitest): espera "Cuidados" desativado quando a sessão não informa `modules` e serve 404 a URLs desconhecidas (D-003);
  - **009** (pytest): o fake de Logs, inalterado;
  - **004**: `/me`;
  - **006** e **008** (Vitest): a barra inferior e o menu.

## Stubs criados

- `app/care/__init__.py` (`CareSettings`), `models.py` e `store.py` estão **prontos**. `store.py` é congelado pelo fake; não mude as assinaturas.
- `app/care/definitions.py`, `seed.py`, `service.py` e `routes.py` são stubs. Têm as assinaturas e as constantes de limite; os corpos levantam `NotImplementedError`, e `routes.py` não tem nenhuma rota.
- `app/care/runtime.py` é um stub que sempre devolve `CareRuntime(None, enabled=False)`; precisa ser completado (T010).
- `app/logs/store.py` já tem `care` em `LogSource`/`LogKind`/`SOURCE_RANK`, `LogQuery.include_care` e `LogEntry.care`.
- `app/main.py` já aceita `care=`, monta `application.state.care` e instala as rotas. **Falta** passar `care.enabled` a `build_logs_runtime` (T014/T033).

## Armadilhas já mapeadas

- Os contratos rodam a partida dentro de `with TestClient(app)`. Sem a partida, tudo dá 503 `access-unavailable`.
- No `PUT`, `find_request(requestId)` vem **antes** da checagem de versão; senão o reenvio depois do sucesso vira 409 (o contrato us3 cobra isso).
- A ordem das validações é cobrada pelo contrato us2:
  - `min > max` aponta para `fields.i.min`;
  - os erros de alternativas apontam para `fields.i.options`;
  - chave repetida aponta para a **segunda** ocorrência;
  - lista vazia é `no-fields` e mais de 40 é `too-many-fields`, ambas em `fields`.
- `forbidden` sai **antes** de validar o corpo (o contrato us1_ac5 manda corpo válido e inválido).
- Desativar o que já está inativo devolve 200 **sem evento**. O contrato conta exatamente 4 eventos do "Curativo".
- `test_db_migrate.py` fixa a lista de migrações (linhas 57, 68 e 103); inclua `0003_care` (R-011).
- `backend/tests/test_release_script.py` tem 3 falhas **antigas** (ambiente Windows, conferido com stash). Não é regressão (R-008).
- A partida recusa esquema desatualizado. **Não** faça push para `main` sem a `0003` aplicada na prévia, o que exige autorização (T043).
- A tela não pode sondar `/api/care` para descobrir o módulo; ela usa só `session.modules?.care` (D-003).
- jsdom não tem `matchMedia`, e isso vale como PC largo. O contrato 008 simula o celular respondendo `true` a qualquer `max-width`. Use `(max-width: 1199.98px)` para o editor estreito.
- Vitest só funciona a partir de `J:\` em **maiúscula**. Pytest precisa de `--basetemp` novo a cada execução.
- Arquivos de contrato precisam estar em LF. A trava recusa CRLF.
- Wireframe de 5 MB: busque só nas linhas curtas (regex no arquivo inteiro trava). Ao atualizar, mude só as rotas de cuidados.
- Gate visual: **nenhuma** task de UI antes do T003 (protótipo HTML + PNG aprovado). Qualquer mudança além das autorizadas na spec exige parar e perguntar.

## Pendências do Analyze

- **A1 (MEDIUM):** o SC-001 (criar pelo celular em até 4 minutos) não tem medição em task. Recomendação: cronometrar no T041 (quickstart) e registrar em `evidence.md`.
- **A2 (MEDIUM):** o edge case "sessão expirada ou perfil alterado durante a edição, sem apagar o que foi digitado" não tem teste explícito. Recomendação: incluir no `care-editor.test.tsx` (401/403 ao salvar mantém o rascunho e explica).
- **A3 (LOW):** o FR-024 cita "acima da barra inferior", mas o D-012 esconde a barra no editor. Recomendação: o protótipo (T002) mostra o editor sem barra; registrar a confirmação do usuário no T003.
- **A4 (LOW):** o SC-007 (até 3 interações do menu até os campos) é verificado só implicitamente. Recomendação: uma asserção no `care.spec.ts`.

## Gate de pronto

- Contratos 010 em 5/5 verdes e todas as travas (001 a 010) íntegras.
- `pytest backend/tests` (só as 3 falhas antigas do R-008), ruff check/format, `npm run typecheck`, `lint`, `test` e `build`.
- Conformidade PostgreSQL executada de fato e `test:e2e:access` em 390/768/1440 com texto a 200%.
- Quickstart executado e registrado.
- Docs no Polish: CLAUDE.md (seção 010 e lista de travas), CI com a trava 010 e wireframe V9.
- A passada em telefone real é **recomendação**, não gate.
- A migração na prévia (T043) exige autorização do usuário.
