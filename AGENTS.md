# Repository Guidelines

## Project Structure & Module Organization

This repository contains the public landing, the team area (access, residents, care catalog and variables, care scheduling, the shift "Rotina", medication, materials/supplies and Logs), its FastAPI backend, product documentation, architecture decisions, and SDD tooling. The landing and team access (001–005) are in production; residents, care, medication and materials (006–015, 017, 018) run only in the preview, with fictional data. The resident history by period with the individual PDF (019) is specified but not built; 016 (access hours) is postponed (see `.planning/backlog.md`).

- `.docs/`: product plan, scope, research, and roadmap.
- [Design system](.docs/design-system/design-system-belotti-responsivo.html): responsive visual reference. Use the [wireframe](.docs/design-system/wireframes/wireframes-casa-belotti.html) (cumulative file up to V8: v2 is the landing structure, V7–V8 the team area) and [V9](.docs/design-system/wireframes/wireframes-casa-belotti-v9.html) for care, supplies and medication, together with the approved prototypes in `.docs/prototipos/`; demonstration content is not production data.
- [ADRs](.sdd/adr/): accepted architectural decisions and amendments.
- [Architecture](.docs/arquitetura/): architecture documentation; consult alongside ADRs.
- [Research](.docs/research/): studies and supporting evidence.
- [Initial brainstorm](.docs/brainstorm/): early app ideas; confirm scope against the product plan and accepted decisions.
- `.planning/backlog.md`: feature/ad hoc/bug history tables, the next deliveries ("Próximas entregas"), open items of delivered features and future ideas.
- `.planning/scripts/powershell/` and `.planning/templates/`: planning utilities.
- `.agents/skills/` and `.claude/skills/`: repository-specific contribution workflows (SDD skills).
- `.docs/roadmap-AAAA-MM-DD.md`: dated roadmap snapshots (not the master plan).

`frontend/src/features/landing/` contains public components; assets live in `frontend/public/`. Backend code/tests live in `backend/app/` and `backend/tests/`. Configuration and approval records stay in `content/`, outside public mounts. Frontend tests use `frontend/tests/{contracts,unit,e2e}/`. Team access (feature 004, ADR-010) lives in `backend/app/access/` and `backend/app/db/` (SQL migrations run only by `python -m app.db.migrate`), `frontend/src/features/access/` and `frontend/tests/e2e/access/`; local PostgreSQL comes from `docker-compose.dev.yml`, with fictional data only. Residents live in `backend/app/residents/` and `frontend/src/features/residents/`; care (catalog, variables, assignments, Rotina, notes, panel) in `backend/app/care/` and `frontend/src/features/care/`; medication in `backend/app/medication/` and `frontend/src/features/medication/`; materials in `backend/app/supplies/` and `frontend/src/features/supplies/`; Logs in `backend/app/logs/`. Each optional module has an `*_ENABLED` flag (on in preview, off in production by default). Migrations are `backend/app/db/migrations/NNNN_*.sql`.

## Build, Test, and Development Commands

Run from the repository root in PowerShell:

```powershell
# Inspect prerequisites without creating a feature.
powershell.exe -NoProfile -File .planning/scripts/powershell/check-prerequisites.ps1 -Stage specify -Json

# Preview the next ADR path without writing it.
powershell.exe -NoProfile -File .planning/scripts/powershell/new-adr.ps1 "Decision title" -DryRun -Json
```

Frontend: `npm.cmd --prefix frontend ci`, then `run typecheck`, `run lint`, `test`, or `run build`. After building/installing Chromium, `run test:e2e` starts the local backend. Python: use uv 0.11.29 throughout local setup, CI and Docker. Create `.venv` with `uv venv --python 3.14 .venv`, then `uv pip sync --require-hashes --python .venv/Scripts/python.exe backend/requirements-dev.lock`. Run `.venv/Scripts/python.exe -m pytest backend/tests` and `-m ruff check backend`. PostgreSQL-backed tests need `TEST_DATABASE_URL` (otherwise they are skipped with a reason, which is not a pass); with `DATABASE_URL` on Windows, uvicorn needs `--loop app.loop:selector_loop_factory`; the access E2E is `npm.cmd run test:e2e:access`. See README/quickstart for complete commands and Windows temp-directory handling.

## Coding Style & Naming Conventions

Preserve existing Markdown structure and Portuguese product terminology. Use UTF-8 and relative documentation links. Name ADRs `ADR-NNN-slug.md` and feature folders `.sdd/specs/NNN-slug/`.

Use four-space Python indentation and two-space TypeScript indentation. Biome checks frontend; Ruff checks/formats backend. Pin dependencies and consume lockfiles. Preserve the verified OpenTelemetry compatibility pin when updating FastAPI.

## Testing Guidelines

Use Vitest/Testing Library, pytest and Playwright. No numeric coverage threshold is established. Never edit locked tests/fixtures to accommodate implementation; verify with `.planning/scripts/powershell/check-contract-tests.ps1 -Slug <slug>` for each locked feature (001–004, 006–015, 017 and 018; 005 is not in CI; the full list is in `CLAUDE.md`). Locked files must be LF. Distinguish local, synthetic, image, remote CI, preview and production evidence. Validate responsive UI against the wireframe.

## Commit & Pull Request Guidelines

Commits follow a Conventional-Commits style in Portuguese, scoped by feature number when there is one: `feat(012): …`, `fix(011): …`, `docs(011): …`, `test: …`. PRs should explain scope, link backlog/spec/ADR references, list validation and limitations, and include screenshots for UI changes. Preserve unrelated changes.

## Architecture, Security & Agent Instructions

Follow ADRs: modular FastAPI plus React/TypeScript/Vite, one application container, external PostgreSQL, in-app username/password authentication with accounts pre-registered by the manager (ADR-010; no Firebase or Google login), and private files in Firebase Storage / Cloud Storage (ADR-011; R2 was dropped), reached only by the backend with the Cloud Run identity. One isolated deployment per institution in its own cloud project, same image, differing only by configuration (ADR-012): never hard-code a house's name, brand or time zone. Authentication alone grants no permissions: the backend checks the active account and profile on every request.

Use the SDD specification, planning, execution, and convergence workflow for features. Preserve ADR history through explicit amendments. Never commit credentials or resident data. Every cloud or GitHub change (deploy, migration, promotion, provisioning) needs the user's authorization first. Infrastructure targets near-zero recurring cost with a R$220/month ceiling, valid once the house agrees (until then, create no new paid resource; ADR-001, 2026-12-30).

For library or platform documentation, use Context7: resolve the library ID first, then query the relevant concept. Verify current APIs rather than relying on recollection.
