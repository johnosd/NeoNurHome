# Handoff — 009-tela-inicial-menu

## Contexto

- **Repositório e stack:** `J:\NeoNurHome`, branch `feature/landing-login`. Python 3.14/FastAPI + React 19/Vite numa imagem só.
- **Próximo comando:** `/sdd-execute 009-tela-inicial-menu`. No backlog a feature está "Planejada", 0/40.
- **Já em disco desta sessão:**
  - stubs `backend/app/logs/{__init__,store,service}.py` e o parâmetro `logs=` em `create_app` (`backend/app/main.py`);
  - os 3 arquivos travados;
  - o protótipo aprovado em `.docs/prototipos/tela-inicial/` (`index.html` + `prints/`).

## O que a feature entrega

- **US1 (P1):** barra lateral, topo com contexto e chip do perfil (⌄ com "Alterar senha"/"Sair"), em ≥ 768 px.
  - Itens: Visão geral, Residentes, depois Cuidados, Medicação, Materiais e Histórico **acinzentados, sem link e sem "Em breve"**, depois Configurações.
  - Configurações é só do gestor e agrupa **Contas** (tela de equipe atual), **Perfis de acesso** (visibilidade atual) e **Logs**.
- **US2 (P1):** `/app` vira "Visão geral": "Cadastrar residente" (se pode), "Localizar residente" e o total de ativos.
  - **Nenhum nome ou foto de residente**: o usuário recusou a tabela do wireframe ("só contagem").
  - Data, plantão, fichas e trocas ficam de fora até existirem os módulos.
- **US3 (P2):** no celular, topo só com a marca e o círculo do perfil e barra inferior **Painel · Residentes · Mais** (sem Cuidados).
  - "Mais" abre uma folha com Módulos, Configurações e Sua conta (Alterar senha, página institucional, **Sair**).
  - A barra some no cadastro novo, na edição e na troca de senha.
  - "Sair" no celular fica a um toque, uma emenda da 004 FR-018.
- **US4 (P3):** Logs (`/app/logs`, `GET /api/logs`) junta o registro de acessos e o histórico de **todos** os residentes, com filtros, páginas e link para o residente. `/app/acessos` redireciona para lá.

## Leitura obrigatória, em ordem

1. `spec.md`: requisitos FR-001–022 (FR-004a–g são de Logs) e divergências D1–D9, todas aprovadas.
2. `evidence.md`: aprovações do protótipo (gate FR-021 já cumprido).
3. `plan.md`: decisões invariantes 1–9 e riscos R-001–R-008.
4. `tasks.md`: fases 0–5.
5. `logic/navigation.md`: regras do menu, moldura, folha e Visão geral.
6. `logic/logs.md`: ordem `(at, rank, id)`, cursor, filtros, SQL e composição.
7. `contracts/logs-api.md`: formato de `/api/logs` e como a tela consome.
8. `quickstart.md`: verificação manual.
9. `.planning/memory/constitution.md` e `.planning/memory/estrutura-visual-aprovacao.md`: fidelidade ao protótipo e permissão para qualquer mudança visual.

## Testes de contrato

- `frontend/tests/contracts/009-tela-inicial-menu.test.tsx`: 3 casos (US1 → Phase 1, US2 → Phase 2, US3 → Phase 3).
- `backend/tests/contracts/test_009_tela_inicial_menu.py`: 2 casos (Phase 4).
- `backend/tests/contracts/logs_fakes_009.py`: fake travado, referência de filtros e ordem.

Os dois casos pytest foram provados cumpríveis com uma implementação descartável.

Comandos:

```powershell
Set-Location J:\NeoNurHome
npm.cmd --prefix frontend test -- tests/contracts/009-tela-inicial-menu.test.tsx
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_009_tela_inicial_menu.py --basetemp=.test-tmp/<nome-novo>
node scripts/check-contract-tests.cjs --slug 009-tela-inicial-menu
```

Travas vizinhas que esta feature pode quebrar: **008** (contrato do ＋ flutuante e `ResidentsListPage`), **004** (fakes de acesso usados pelo fake 009) e **006** (fake de residentes). Conferir as três a cada fase.

## Stubs criados

- `backend/app/logs/__init__.py`: `LogsSettings(store)`, definitivo.
- `backend/app/logs/store.py`: `LogQuery`, `LogCursor`, `LogEntry` (com `.cursor`), `SOURCE_RANK`, `LogsStore`. Definitivo; o fake travado depende desses nomes e campos, então **não renomear**.
- `backend/app/logs/service.py`: `encode_cursor`, `decode_cursor` e `LogsService.list` com `NotImplementedError`. É o ponto de partida.
- `backend/app/main.py`: parâmetro `logs: LogsSettings | None` aceito e ainda **ignorado**; a T027 monta o runtime.

## Armadilhas já mapeadas

- **Uma versão por largura, em JS (`useMobile`).** Duplicar "Cadastrar residente" ou "Localizar residente" (versões PC e celular escondidas por CSS) quebra o contrato US2 (`getByRole` acha dois). No celular, a `nav` "Navegação principal" **não pode existir** no DOM (contrato US3).
- **Nomes acessíveis exatos usados pelos contratos:**
  - `nav` "Navegação principal" e `nav` "Navegação no celular";
  - `dialog` "Mais opções";
  - links "Painel", "Residentes", "Contas", "Perfis de acesso", "Logs", "Alterar senha" (`/app/senha`), "Ver página institucional" (`href="/"`);
  - botões "Mais" e "Sair";
  - `h1` "Visão geral";
  - o total no texto `"{n}…Residentes ativos"`.
- **Desabilitados:** o texto do rótulo fica dentro de um elemento `[aria-disabled="true"]` **sem `href`**, e não pode ser `link`.
- **Configurações:** o contrato abre `/app/logs` e espera os links Contas, Perfis de acesso e Logs dentro da `nav` principal, com Logs `aria-current="page"`. Os subitens aparecem quando a tela atual é de Configurações.
- **Folha "Mais":** o foco entra na folha ao abrir. O Esc é disparado **na folha** (`keyDown` no dialog) e o foco precisa voltar ao botão "Mais".
- **Celular simulado:** responde verdadeiro a qualquer consulta com `max-width` (R-002). Não mudar `MOBILE_QUERY`.
- **Rotas internas por prefixo:** `access/routes.py` reconhece-as em `invalid_request` e em `access_guard`; sem `/api/logs` nos dois, o 422 ecoa a entrada e falta o `no-store`.
- **Ordem e cursor de Logs:**
  - no mesmo instante, residentes vêm antes de acessos (rank 1 > 0, ordem decrescente);
  - cursor estritamente menor;
  - `resident=` nunca casa evento de acesso;
  - com residentes desligados, `kind=residents` e `resident=` devolvem lista vazia, não erro.
- **PATCH com chave desconhecida:** devolve 200 sem gravar histórico, como se viu nesta sessão. A chave de alergias é `allergyStatus`, não `allergies`; use as chaves de `catalog.py`.
- **Vitest:** rodar de `J:\NeoNurHome` com a letra maiúscula. Cada pytest precisa de um `--basetemp` novo.
- **E2E local:** sobrescreve as evidências de 001/003 (restaurar) e escreve as da 004.
- **Marca:** `/brand/belotti-simbolo.png` é **branco**. Na barra clara, usar `mask-image` com `--bl-bronze` (não há asset colorido só do símbolo).
- **Erros do servidor:** sempre `JSONResponse` (regra da 004), nunca `HTTPException`.

## Pendências do Analyze

- **A1 (MEDIUM):** o protótipo mostra "Casa Belotti" na marca, e o conteúdo tem "Casa de Repouso Belotti" (R-005). Perguntar ao usuário na T004, antes da Phase 1; não criar campo novo no `site` sem aprovação, porque muda o hash de aprovação.
- **A2 (LOW):** a US1/AC2 (Residentes marcado nas telas de um residente) está só nos testes de unidade (T013), não no contrato. Garantir a T013.
- **A3 (LOW):** a SC-001 (1 clique no PC, 2 toques no celular) não tem verificação explícita. Cobrir no E2E da T035.

## Gate de pronto

- 5 contratos verdes e travas 001–009 íntegras, com a trava 009 no CI (T003).
- Frontend: `typecheck`, `lint`, `test`, `build`.
- Backend: pytest com `TEST_DATABASE_URL` (pulado não é passou); `ruff check` e `ruff format --check`.
- E2E: `test:e2e:access` e o da landing.
- Smoke da imagem e `quickstart.md`.
- Polish:
  - emendas da 004/008;
  - wireframe V8, mostrado ao usuário antes;
  - README/CLAUDE.md;
  - `evidence.md` e backlog.
- Celular real é recomendação, não gate.
- Publicar na prévia só com autorização (push em `main`). Não há migração nem recurso de nuvem.
