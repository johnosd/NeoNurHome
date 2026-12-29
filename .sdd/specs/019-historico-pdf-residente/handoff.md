# Handoff — 019 Relatório do residente

## Contexto

`J:\NeoNurHome`, planejado no branch `fix/017-convergencia` (criar um branch curto para a 019 a
partir de `main`, levando estes arquivos ainda não commitados). FastAPI + React/Vite + PostgreSQL.
Próximo comando: `/sdd-execute 019-historico-pdf-residente`. Backlog: Planejada.

## O que entrega

- US1 (P1): prévia na tela pela aba do perfil ou por "Relatórios" no menu.
- US2 (P1): PDF A4 único, gerado na hora, não guardado.
- US3 (P1): grades, medições e destaques fiéis (correções, SR, RNG).
- US4 (P2): escolher blocos. US5 (P2): cuidador recusado, sem reais, evento em Logs.
- Menu: "Histórico" vira "Relatórios" só com o módulo ligado; cuidador vê indisponível.

## Leitura obrigatória, em ordem

1. `spec.md` — requisitos. 2. `plan.md` — decisões D-001..D-009 e riscos. 3. `tasks.md`.
4. `logic/report.md` — fonte de cada dado e regras. 5. `logic/pdf.md`. 6. `contracts/api.md` —
forma exata do documento. 7. `data-model.md`. 8. `quickstart.md`.
9. `.docs/prototipos/relatorio-residente/` (aprovado em 2026-12-27). 10. constitution.

## Contratos travados

`backend/tests/contracts/test_019_relatorio_residente.py` (5 casos; us1 na Phase 2, us3 na
Phase 3, us2 na Phase 4) e `reports_fakes_019.py`.

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/contracts/test_019_relatorio_residente.py --basetemp=.test-tmp/<novo>
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 019-historico-pdf-residente
```

Podem quebrar: travas 009/010/017/018 (menu, `modules` por igualdade, Logs).

## Stubs criados (não travados)

- `backend/app/reports/__init__.py`: `ReportsSettings{store, reader, enabled}` (definitivo).
- `backend/app/reports/store.py`: `ReportStore`, `ReportReader`, `ReportEvent` (congelados pelo fake).
- `backend/app/main.py`: parâmetro `reports` aceito e **ignorado** até a T005.
- `pyproject.toml` e locks: `fpdf2`, `pypdf` já instalados na `.venv`.

## Armadilhas

- Os contratos leem `cell.text` exato; a forma está em `contracts/api.md` — não inventar outra.
- `authors` sempre entra; `empty` olha todos os módulos, não os blocos escolhidos.
- Logs: id da vista não pode começar com `r-` (é dos residentes).
- `administrations_for_resident` filtra por `given_at` (instante do registro na dose da Rotina).
- CPF é oculto ao enfermeiro por padrão: nos testes, cadastrar com a gestora.
- Destaques mostram só o valor vigente (o contrato recusa o anterior ali).
- Unidade do material é texto livre: total = quantidade, unidade em `sub` (sem plural).
- `report.logo` fora de `site` (senão muda o hash de aprovação e o contrato 002).
- `modules.reports` só quando ligado.
- Vitest só de `J:\NeoNurHome` (J maiúsculo); nunca `biome format` na árvore toda.
- E2E sobrescreve evidências de outras features: restaurar com `git checkout`.
- `0011` na prévia exige autorização antes do push para `main`.

## Pendências do Analyze

- A-001 (MEDIUM): SC-001 e SC-003/93 dias só são provados na T031 e num celular real; registrar o que faltar como aberto.
- A-002 (LOW): spec FR-009 fala em "observação" na tabela de medições; a origem é a observação do atendimento (campo de texto) ou "Avaliação de enfermagem" — seguir o protótipo.
- A-003 (LOW): spec segue com "Status: Draft" e a lista "Out of Scope" ainda diz que prontuário e COREN não existem (superado pela 020 e pelo FR-022); não muda o que implementar.

## Gate de pronto

5/5 contratos e trava; `pytest backend/tests` (com `TEST_DATABASE_URL`), ruff, `typecheck`,
`lint`, `test`, `build`, `test:e2e:access`, imagem Docker; quickstart; CLAUDE.md/README na Phase 6.
Passada em celular real: recomendação (vira item aberto), não gate do código.
