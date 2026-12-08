# Handoff: 008-residentes-celular (planejamento → execução)

## Contexto

- Repositório `J:\NeoNurHome`, branch `feature/landing-login` (HEAD `7aa7fc1`; 007 publicada na prévia). Stack: FastAPI (Python 3.14) + React 19/Vite/TS numa imagem no Cloud Run; PostgreSQL; residentes ligados só na prévia.
- Próximo comando: `/sdd-execute 008-residentes-celular`. Backlog: **Planejada**, 0/40.
- Arquivos não commitados de antes desta feature: `.planning/backlog.md`, `.sdd/specs/007-busca-cep/evidence.md`, `CLAUDE.md`, `infra/README.md` (registro da publicação da 007). **Nunca** versionar `.docs/brainstorm/cadastro/*.docx|*.xlsx` nem `infra/acesso-ao-banco.md`.

## O que a feature entrega

- **US1 (P1):** no celular, ＋ abre passo a passo de 14 perguntas; o residente nasce no nome e cada avanço grava só aquela resposta.
- **US2 (P1):** lista no celular com busca de uma linha, abas com contagem, lista/cards lembrados, ＋ flutuante (círculo). PC **continua igual**, só ganha a etiqueta "Cadastro incompleto · n%".
- **US3 (P2):** edição no celular em sanfona com um "Salvar"; PC continua em abas.
- **US4 (P2):** tela do residente nova **no PC e no celular** (cartão com foto, nome e QR; "‹ Residentes", "Editar", menu ⋯).
- **US5 (P3):** percentual sobre **25 itens** (20 opcionais ficam fora), igual para todos os perfis (decisão do usuário), "Cadastro incompleto" enquanto faltar um dos 10 essenciais; "Não informado" conta como vazio; nada é bloqueado (salva só com o nome).

## Leitura obrigatória, em ordem

1. `spec.md` — histórias, FR-001…FR-035, Clarifications (lista exata de itens e essenciais), divergências D1–D5.
2. `plan.md` — Decisões Invariantes, Constitution Check, estrutura, riscos R-001…R-008.
3. `tasks.md` — 7 fases, T001…T040.
4. `logic/completion.md` — tabela de "preenchido", essenciais, formato de `completion`, espelho TS.
5. `logic/wizard.md` — passos, rótulos (os contratos acham os campos por eles), gravação e erros.
6. `contracts/residents-api-008.md` — campos acrescentados (`completion`, `room`, `birthDate` na lista).
7. `quickstart.md`, `.planning/memory/constitution.md`, protótipos em `.docs/prototipos/residentes-celular/`.

## Testes de contrato

- `frontend/tests/contracts/008-residentes-celular.test.tsx` — 3 casos (2 na Phase 2, 1 na Phase 3).
- `backend/tests/contracts/test_008_residentes_celular.py` — 2 casos (Phase 1).
- Rodar: `npm.cmd --prefix frontend test -- tests/contracts/008-residentes-celular.test.tsx` e `.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_008_residentes_celular.py --basetemp=.test-tmp/<novo>`.
- Trava: `node scripts/check-contract-tests.cjs --slug 008-residentes-celular` → "3/5 casos; 2 arquivos" (só os Vitest contam; o pytest entra no SHA256).
- Pode quebrar: **007** (`frontend/tests/contracts/007-busca-cep.test.tsx` renderiza `ResidentFormPage` sem `matchMedia` → precisa continuar em abas por padrão) e **006** (pytest; só campos acrescentados são aceitos).

## Stubs criados

- `backend/app/residents/completion.py`: `COUNTED`, `ESSENTIALS`, `NOT_INFORMED` prontos; `is_filled`, `completion`, `summary` levantam `NotImplementedError`; ainda não chamados pelo serviço.
- `frontend/src/features/residents/completion.ts`: `COUNTED`, `ESSENTIALS` prontos; `isFilled`, `visibleFilled` lançam erro.
- `frontend/src/features/residents/ResidentWizardPage.tsx`: componente que lança `not implemented`.
- `frontend/src/features/residents/types.ts`: `Completion`, `SectionCompletion`; `ResidentView.completion?` e `ResidentSummary.room?/birthDate?/completion?` **opcionais** de propósito (fixtures antigas dos testes não têm).

## Armadilhas já mapeadas

- **Celular = `matchMedia` com `max-width`** (`MOBILE_QUERY = '(max-width: 767.98px)'`): o contrato da lista simula o celular respondendo `true` só a consultas `max-width`.
- **Contrato da lista** procura: link de nome exato "Cadastrar residente" (o "＋" deve ficar fora do nome acessível), botões "Lista"/"Cards" com `aria-pressed`, aba como **botão** com nome começando por "Arquivados"; o modo precisa sobreviver a desmontar e montar de novo (`localStorage`, que o teste limpa antes de cada caso).
- **Contrato do passo a passo**: rótulos acessíveis = perguntas (`'Qual é o nome completo do residente?'`, `/prefere ser chamad/i`, `/data de nascimento/i`, `/CPF/`), botão "Continuar" desabilitado sem nome, "Pular esta pergunta", sexo como **rádio** "Feminino" que avança sozinho; data em `type="date"` (ISO); pular não grava; a rede falsa responde a qualquer GET com a lista.
- O passo a passo grava **só uma chave** por PATCH com a `version` da última resposta; após falha de rede, repetir com o **mesmo** `requestId`; o POST do nome só uma vez.
- `"Não informado"` nunca conta; `allergies` é decidido por `allergyStatus`; `address` exige rua, número, cidade e UF; `contact` exige nome e telefone no mesmo responsável.
- `hidden` na resposta do perfil lista nomes de itens (ex.: `"paymentDay"`): isso é permitido; valores não.
- Testes da 006 não travados procuram "Perfil do residente", "Editar cadastro", "Arquivar residente" e "Trocar residente" (unit e E2E): atualizar na Phase 5 (T031, T032), sem afrouxar.
- `ResidentHeader` é usado pela tela do QR: não remover.
- Vitest: rodar de `J:\NeoNurHome` (letra maiúscula), pelo PowerShell. pytest no Windows: `--basetemp` novo a cada vez. 3 falhas de `test_release_script.py` no Windows já existem (R-007).
- E2E do acesso: porta 8767 pode estar ocupada → `E2E_ACCESS_PORT=8777`; depois de rodar, `git checkout --` nas evidências de 001/003/004/006.
- Mudança visual: D5 (percentual) **só depois do protótipo aprovado** (T001); qualquer divergência nova do wireframe ou dos protótipos → parar e perguntar. Propostas visuais sempre em HTML + PNG, nunca em texto.

## Pendências do Analyze

- A1 (MÉDIO): spec pede que o formato acompanhe a largura ao girar o aparelho; o plano mantém o passo a passo aberto (R-006). Confirmar com o usuário ou ajustar a spec.
- A2 (MÉDIO): SC-001 (≤ 4 min) e o teclado só se conferem no celular real, o que exige publicar na prévia (autorização do usuário).
- A3 (BAIXO): T035 deve conferir SC-003 (≥ 6 residentes na primeira tela) e SC-004 (foto, nome e QR sem rolar) por posição na tela, não só por presença.
- A4 (BAIXO): os 2 casos pytest não passam pela checagem automática de `skip` do verificador (R-008).

## Gate de pronto

- 5 contratos verdes; travas 001–008 íntegras.
- `npm.cmd --prefix frontend test`, `run typecheck`, `run lint`, `run build`; `pytest backend/tests` (com `TEST_DATABASE_URL`); `ruff check backend` e `ruff format --check backend`; `test:e2e:access` e `test:e2e`.
- Quickstart §3 em 390 e 1440; §4 no celular real é recomendado (gate só para SC-001, que o usuário confere).
- Docs no Polish: wireframe (FR-034), README, CLAUDE.md, backlog, `evidence.md`.
