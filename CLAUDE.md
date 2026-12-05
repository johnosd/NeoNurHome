# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Read [AGENTS.md](AGENTS.md) too: it holds the repository rules (structure, ADR/SDD workflow, style, security, cost ceiling, Context7 usage) and is not repeated here. Communicate and write docs in Portuguese, keeping product terminology.

## Commands (PowerShell, from repo root)

Setup: `npm.cmd --prefix frontend ci`, `uv venv --python 3.14 .venv`, `uv pip sync --require-hashes --python .venv/Scripts/python.exe backend/requirements-dev.lock` (uv 0.11.29 only).

Run locally:

```powershell
npm.cmd --prefix frontend run build
$env:APP_STAGE='preview'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
npm.cmd --prefix frontend run dev   # optional hot reload on :5173, proxies /api to :8000
```

`.env` is not loaded automatically; use `uv run --env-file .env ...` when needed.

Checks (same set CI runs in `.github/workflows/ci.yml`):

```powershell
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint            # Biome
npm.cmd --prefix frontend test                # Vitest (unit + contracts)
.\.planning\scripts\powershell\check-contract-tests.ps1 -Slug 001-landing-institucional   # CI: node scripts/check-contract-tests.cjs --slug ...
.\.venv\Scripts\python.exe -m pytest backend/tests --basetemp=.test-tmp/<new-name>
.\.venv\Scripts\python.exe -m ruff check backend
.\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd --prefix frontend run build
```

E2E: build first, then from `frontend/`: `npx.cmd playwright install chromium` and `npm.cmd run test:e2e`. Playwright starts its own uvicorn on port 8765 using `.venv` and `frontend/dist`.

Single tests:
- Vitest: `npm.cmd --prefix frontend test -- tests/unit/hero-media.test.tsx` (add `-t "name"` to filter).
- pytest: `.\.venv\Scripts\python.exe -m pytest backend/tests/test_public_site.py -k <expr> --basetemp=.test-tmp/<new-name>`.
- Playwright: `npm.cmd run test:e2e -- --project=width-390 -g "<title>"` (projects: `width-390`, `width-768`, `width-1440`).

On Windows, use a fresh `--basetemp` name on each pytest run. Image smoke test: `docker build -t neonurhome:001-landing .`, run with `-p 127.0.0.1:18880:8080 -e APP_STAGE=preview`, then `python scripts/smoke-image.py http://127.0.0.1:18880`.

## Architecture

There is a single container. A multi-stage `Dockerfile` builds the Vite frontend with Node, and the Python runtime then serves `frontend/dist` through FastAPI. No Node runs at runtime. There is no database, login or remote storage yet: Firebase, PostgreSQL and R2 belong to future features.

Data flow for the landing:
1. `backend/app/main.py:create_app` is the composition root. On startup (`lifespan`) it reads the JSON chosen by `PUBLIC_SITE_CONFIG` (default `content/belotti.preview.json`) once and validates it with the strict Pydantic models in `backend/app/public_site.py` (`PublicationCandidate` = `site` + `approval`). The app refuses to start on an invalid stage, a config inside the static dir, unsafe media paths, or, when `APP_STAGE=production`, incomplete publication data, missing media files or a missing build. Changing content requires a restart.
2. Only `site` is serialized, into `app.state.public_json` with `preview` overridden by stage. `approval` never reaches a response. `GET /api/public/site` returns it. `GET /` serves `index.html` with `__SITE_TITLE__`/`__SITE_DESCRIPTION__` substituted. Only `/assets`, `/brand`, `/media`, `/fonts` are mounted from the build. Every response gets a strict CSP and security headers through middleware, so new external origins (e.g. maps iframe) must be added to the CSP.
3. `frontend/src/main.tsx` fetches `/api/public/site` and renders `features/landing/LandingPage`. The public schema is mirrored in `features/landing/types.ts`, and the publication rules in `features/landing/publication.ts` (also used by `npm run publication:check`). **Keep the Python models/rules and the TS types/rules in sync.**

Testing evidence lives in the feature folder: Playwright writes `e2e-results.json` into `.sdd/specs/001-landing-institucional/`. Contract tests (`frontend/tests/contracts/` and fixtures) are hash-locked by `contract-tests.lock`. Never edit them to make the implementation pass.

Backend code targets Python 3.14 syntax (e.g. unparenthesized `except A, B:` per PEP 758). Do not "fix" it to older forms.

## Workflow

Features follow SDD skills (`sdd-specify` → `sdd-plan` → `sdd-execute` → `sdd-converge`, plus `sdd-adr`, `sdd-bugfix`, `sdd-adhoc`) under `.claude/skills/`. Specs live in `.sdd/specs/NNN-slug/`, ADRs in `.sdd/adr/`, the constitution in `.planning/memory/constitution.md`, and priorities in `.planning/backlog.md`. The current feature is `001-landing-institucional`, and Google login is next. Visual work follows `DESIGN.md`/`PRODUCT.md`, the design system and wireframe v2 in `.docs/design-system/`.
