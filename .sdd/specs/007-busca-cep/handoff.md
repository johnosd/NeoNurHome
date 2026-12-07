# Handoff — 007-busca-cep

## Contexto

- Repositório `J:\NeoNurHome`, branch `feature/landing-login` (nome antigo; commits locais da 006 ainda não enviados ao `main`).
- FastAPI (Python 3.14) + React 19/TypeScript, imagem única. Status no backlog: **Planejada**.
- Próximo comando: `/sdd-execute 007-busca-cep`.
- Nada desta feature foi commitado: spec, plano, contratos, stubs e `backlog.md` estão no disco.

## O que a feature entrega

- **US1 (P1):** CEP completo preenche o endereço do residente; cursor no número; falha vira preenchimento manual.
- **US2 (P2):** o mesmo em cada responsável, sem interferir nos outros.
- **US3 (P3):** reserva paga prevista (não implementada).
- Decisões que surpreendem: trocar o CEP **substitui** o endereço e limpa número/complemento só quando vem rua; CEP único de cidade **mantém** rua, bairro e número; o texto "Preenchimento manual…" **sai** (divergência autorizada do wireframe); o desenho dos avisos **precisa de aprovação** do usuário antes (T001, protótipo/capturas, nunca ASCII).

## Leitura obrigatória, em ordem

1. `spec.md` — regras e casos de borda.
2. `plan.md` — decisões invariantes (9 explica o `applied`), estrutura, riscos.
3. `tasks.md` — T001–T019 por fase.
4. `logic/cep-autofill.md` — algoritmo da tela; ler inteiro antes de tocar no formulário.
5. `contracts/cep-api.md` — rota, ordem das conferências, códigos.
6. `research.md` — ViaCEP conferido, `urllib`, POST, prazos, E2E.
7. `quickstart.md` e `.planning/memory/constitution.md`.

## Testes de contrato

| Arquivo travado | Casos | Fase |
| --- | --- | --- |
| `frontend/tests/contracts/007-busca-cep.test.tsx` | 3 | 1 |
| `backend/tests/contracts/test_007_busca_cep.py` | 2 | 1 (`fr012`) e 3 (`us3`) |

```powershell
npm.cmd --prefix frontend test -- tests/contracts/007-busca-cep.test.tsx
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_007_busca_cep.py --basetemp=.test-tmp/<nome-novo>
node scripts/check-contract-tests.cjs --slug 007-busca-cep   # mostra 3/5: os 2 pytest não são contados
```

Vermelhos hoje (conferido): tela `expected '' to be 'Rua Fictícia'` (e variantes); servidor `405`. Base verde: 380 pytest e 181 Vitest fora deles.
Travas de outras features que podem ser afetadas: `006` (usa `ResidentsSettings`, o formulário não está travado); `001–004` não são tocadas.

## Stubs criados

- `backend/app/residents/cep.py`: tipos e protocolo prontos; `CepLookup.lookup` e `ViaCepProvider.lookup` levantam `NotImplementedError`.
- `backend/app/residents/__init__.py`: `ResidentsSettings.cep_providers` e `cep_timeout` (ainda não lidos pelo `runtime.py`).

## Armadilhas já mapeadas

- `residents-validation.test.tsx` (linhas ~233–260) trata qualquer POST como salvamento: a consulta é um POST (T011, filtrar por URL).
- Nesse e noutros testes o `fetch` falso responde a **lista** para a consulta de CEP: corpo sem `address` deve ser tratado como indisponível, sem quebrar.
- `hasData()` conta qualquer chave menos `id`: o `uid` novo precisa ser ignorado.
- `AddressFields` desmonta ao trocar de aba: o estado da busca não pode morar nele.
- Não declarar `target` como `Literal` no modelo Pydantic: valor errado deve dar `400 invalid-field`, não `422`.
- Registrar a rota antes de `/{resident_id}`; o `access_guard` já cobre `/api/residents`.
- CEP nunca em log nem em URL da nossa API; `User-Agent` genérico.
- Python 3.14: `except A, B:` sem parênteses é válido neste repositório.
- Vitest roda de `J:\NeoNurHome` (letra maiúscula); pytest completo pela Bash; porta 8767 pode estar ocupada (`E2E_ACCESS_PORT=8777`); E2E sobrescreve capturas de 001/003/004 (restaurar com `git checkout`).
- Alguns arquivos usam CRLF: editar preservando o fim de linha.

## Pendências do Analyze

- **A1 (MEDIUM):** FR-004 diz "o endereço já tinha um CEP completo diferente"; o plano lê como "o CEP dono do endereço na tela" (CEP que falhou não conta). Recomendação: manter e, se o usuário discordar, emendar a Invariante 9.
- **A2 (LOW):** US2 não tem contrato; remoção de responsável com busca pendente depende só dos testes do executor (T012/T013).
- **A3 (LOW):** a trava não conta nem confere `skip` nos 2 casos pytest (R-006).
- **A4 (LOW):** SC-002 (3 s) só é verificável com o serviço real, na passada manual.

## Gate de pronto

Contratos verdes + travas íntegras (001–004, 006, 007); `typecheck`, `lint`, `build`, Vitest, pytest com `TEST_DATABASE_URL` (conformidade executada, não ignorada), `ruff check`/`format --check`; `test:e2e:access` e `test:e2e`; `/security-review` sem achado aberto; quickstart §3 com o serviço real (recomendado; se não feito, declarar); `README.md`, `CLAUDE.md`, `.env.example`, `evidence.md`. Nada de push ou nuvem sem autorização.
