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

Team access (feature 004) needs PostgreSQL: `docker compose -f docker-compose.dev.yml up -d db`, then `$env:PYTHONPATH='backend'; $env:DATABASE_URL='postgresql://neonur:neonur@127.0.0.1:55432/neonur_dev'; python -m app.db.migrate` and `python -m app.access.bootstrap create-manager --username … --name …` (password prompted without echo). With `DATABASE_URL` on **Windows**, start uvicorn with `--loop app.loop:selector_loop_factory` (async psycopg does not run on the default Proactor loop; Linux is unaffected). Set `ACCESS_COOKIE_SECURE=false` and `ACCESS_ALLOWED_ORIGINS=http://127.0.0.1:8000` locally. `TEST_DATABASE_URL=postgresql://neonur:neonur@127.0.0.1:55432/neonur_test` enables the PostgreSQL conformance, migration and bootstrap tests (otherwise skipped with a reason, which is NOT a pass). E2E: `cd frontend; npm.cmd run test:e2e:access` (ports 8767/8768, database `neonur_e2e`, fictional accounts; the seed script refuses non-local hosts).

Single tests:
- Vitest: `npm.cmd --prefix frontend test -- tests/unit/hero-media.test.tsx` (add `-t "name"` to filter).
- pytest: `.\.venv\Scripts\python.exe -m pytest backend/tests/test_public_site.py -k <expr> --basetemp=.test-tmp/<new-name>`.
- Playwright: `npm.cmd run test:e2e -- --project=width-390 -g "<title>"` (projects: `width-390`, `width-768`, `width-1440`).

On Windows, use a fresh `--basetemp` name on each pytest run. Run Vitest from `J:\NeoNurHome` with an **uppercase** drive letter: from `j:\` every suite fails with "failed to find the current suite". Image smoke test: `docker build --build-arg APP_COMMIT=$(git rev-parse HEAD) -t neonurhome:local .`, run with `-p 127.0.0.1:18881:8080` (18880 is taken by the `belotti-001-validation` container), then `python scripts/smoke-image.py http://127.0.0.1:18881`. In Git Bash, set `MSYS_NO_PATHCONV=1` before passing `/app/...` paths to `docker run`.

Contract locks: `node scripts/check-contract-tests.cjs --slug <001-landing-institucional|002-deploy-landing|003-landing-seo-conversao|004-acesso-equipe>`. The adapter supports Vitest (`frontend/tests/contracts/`) and pytest (`backend/tests/contracts/`).

Deploy (feature 002): pushes to `main` publish the tested image to the `neonurhome-preview` Cloud Run service. Production promotion and rollback are the manual `Release` workflow (`gh workflow run release.yml -f action=promote|rollback -f target=production|rehearsal`). Cloud resources come from `scripts/deploy/provision.ps1 -Step … [-DryRun]`, always with the `app-casa-repouso` project and `southamerica-east1` region explicit (the local gcloud default project is a different one). Every cloud or GitHub change needs the user's authorization first. To rebuild the whole cloud infrastructure from scratch use `infra/up.ps1` (dry-run by default, `-Execute` only with authorization, refuses any gcloud account other than the client's `casaderepousobelotti@gmail.com`); `infra/README.md` is the runbook (steps, costs, what stays manual, current state). Never commit secrets.

## Architecture

There is a single container. A multi-stage `Dockerfile` builds the Vite frontend with Node, and the Python runtime then serves `frontend/dist` through FastAPI. No Node runs at runtime. PostgreSQL (access, ADR-010) arrived with feature 004 and the landing runs without it when `DATABASE_URL` is unset; the private buckets (Firebase Storage / Cloud Storage, ADR-011, instead of R2) exist in the cloud but there is no storage code yet, it belongs to a future feature. Firebase Authentication is not used.

Data flow for the landing:
1. `backend/app/main.py:create_app` is the composition root. On startup (`lifespan`) it reads the JSON chosen by `PUBLIC_SITE_CONFIG` (default `content/belotti.preview.json`) once and validates it with the strict Pydantic models in `backend/app/public_site.py` (`PublicationCandidate` = `site` + `approval`). The app refuses to start on an invalid stage, a config inside the static dir, unsafe media paths, or, when `APP_STAGE=production`, incomplete publication data, missing media files or a missing build. Changing content requires a restart.
2. Only `site` is serialized, into `app.state.public_json` with `preview` overridden by stage. `approval` never reaches a response. `GET /api/public/site` returns it. `GET /` serves `index.html` with `__SITE_TITLE__`/`__SITE_DESCRIPTION__` substituted. Only `/assets`, `/brand`, `/media`, `/fonts` are mounted from the build. Every response gets a strict CSP and security headers through middleware, so new external origins (e.g. maps iframe) must be added to the CSP.
3. `frontend/src/main.tsx` fetches `/api/public/site` and renders `features/landing/LandingPage`. The public schema is mirrored in `features/landing/types.ts`, and the publication rules in `features/landing/publication.ts` (also used by `npm run publication:check`). **Keep the Python models/rules and the TS types/rules in sync.**

4. Production rules live in `backend/app/release_gate.py` (`production_issues`), which both the production startup and the promotion gate use (`python -m app.release_gate` runs inside the candidate image). The approval record must contain `site-sha256:` equal to the canonical hash of the raw `site` object. The TS mirror is `frontend/scripts/approval-binding.ts`; it is Node-only and must never be imported from `src/`. In the preview stage every response gets `X-Robots-Tag: noindex`. `GET /api/public/version` exposes `APP_COMMIT` (build arg) and `APP_IMAGE_DIGEST` (set at deploy). Keep `/healthz` exactly `{"status":"ok"}`. Cloud Run reserves `/healthz` publicly, so remote checks use `/api/public/version`.

5. Feature 003 (SEO, WhatsApp CTAs, consent-based measurement), prepared but **not activated** (content has `measurement: null`, no real GA4/Ads IDs; ADR-008). `backend/app/seo.py` is a pure module: at startup it renders per-page head (canonical, Open Graph, icon, JSON-LD `LocalBusiness`, production only) and a semantic content shell into the `<!--app-head-->`/`<!--app-shell-->` markers of `index.html` (React replaces the shell with `createRoot`; the shell's `h2` literals are compared to the React source in `test_seo.py`). The app serves `/privacidade` (404 without `site.privacy`), `/robots.txt` and `/sitemap.xml`. `backend/app/csp.py` builds the CSP: unchanged in preview and in production without measurement; with `site.measurement` it adds only the listed Google origins. The preview forces `measurement: null` in `/api/public/site`. Google/gtag live only in `frontend/src/features/consent/measurement.ts`, and nothing loads before the visitor accepts. New `site` fields are optional and covered by the approval hash; the gate (`release_gate.py`) blocks `invalid-conversion-content`, `invalid-measurement`, `missing-privacy-notice` and only warns for `measurement-disabled`, `seo-incomplete`, `seo-address-mismatch`. Contracts 001 (H1 = institution name; one link named exactly "Conversar pelo WhatsApp" without `?text=`) and 002 (workspace reuses `content/belotti.preview.json` and expects a clean gate with only `media/test.*`) constrain any new content or rule. Any change to page structure must be shown to the user (mockup) before it is applied.

6. Feature 004 (team access by username and password, ADR-010; no Firebase/Google). `backend/app/access/` holds the pieces: `models.py`/`store.py` (the `AccessStore` Protocol is frozen by the locked fake `backend/tests/contracts/access_fakes_004.py`), `postgres.py` (psycopg 3 pool, one transaction per operation, last-manager guard with ordered `SELECT … FOR UPDATE`), `service.py` (use cases, no FastAPI/psycopg), `routes.py` (`/api/access/*`, errors always by `JSONResponse`, never `HTTPException`), `pages.py` (`/entrar`, `/app/**`), `runtime.py` (optional at startup: no `DATABASE_URL` means `503 access-unavailable` and the landing is unchanged; outdated schema refuses to start), `bootstrap.py` (first manager CLI), `passwords.py` (scrypt N=2^15,r=8,p=3), `returnpath.py` (safe `retorno`, mirrored in `frontend/src/features/access/returnPath.ts`: keep both in sync). Migrations are SQL files run only by `python -m app.db.migrate`, never at startup. The session is an opaque token (only its SHA-256 is stored) in the `__session` cookie (the only cookie Firebase Hosting forwards, ADR-009); CSRF is checked by `Origin` against `ACCESS_ALLOWED_ORIGINS`, never `Host`. The footer button "Acesso da equipe" stays a `button` (contract 003-C02) and navigates to `/entrar`. Cloud state (updated 2026-12-07): feature 004 itself created nothing, but on 2026-12-06 the user authorized and the project created Cloud SQL `neonurhome-db` (Enterprise, `db-f1-micro`, no SLA), the production service with minimum 1 instance and the real manager `admin`; the restore drill was done. Still pending before real resident data: real staff accounts, a larger DB tier, measured cost, file backup (ADR-011) and revisiting the 6-character minimum password (`provision.ps1 -Step sql` is dry-run by default; `release.sh` refuses a database with minimum 0). `scripts/dev/` is ruff-checked in CI.

Testing evidence lives in the feature folder: Playwright writes `e2e-results.json` into `.sdd/specs/001-landing-institucional/`, so a local E2E run overwrites the 001 evidence (and some 001/003 screenshots); restore them with `git checkout -- .sdd/specs/001-landing-institucional .sdd/specs/003-landing-seo-conversao` unless the change is intended. The access E2E writes into `.sdd/specs/004-acesso-equipe/` instead. Synthetic-production E2E (`cd frontend; npm.cmd run test:e2e:production`, port 8766, fake IDs) writes into `.sdd/specs/003-landing-seo-conversao/` instead. Contract tests (`frontend/tests/contracts/` and fixtures) are hash-locked by `contract-tests.lock`. Never edit them to make the implementation pass.

Backend code targets Python 3.14 syntax (e.g. unparenthesized `except A, B:` per PEP 758). Do not "fix" it to older forms.

## Workflow

Features follow SDD skills (`sdd-specify` → `sdd-plan` → `sdd-execute` → `sdd-converge`, plus `sdd-adr`, `sdd-bugfix`, `sdd-adhoc`) under `.claude/skills/`. Specs live in `.sdd/specs/NNN-slug/`, ADRs in `.sdd/adr/`, the constitution in `.planning/memory/constitution.md`, and priorities in `.planning/backlog.md`. Features 001 to 005 are implemented and in production (commit `51fe00d`, 2026-12-07); no feature is in execution. The care product (residents, shift sheet, medication, diapers, QR, history/PDF) has no code yet; the next feature is 006 (residents, photo, list/search, QR, per-profile field visibility), specified and planned on 2026-12-07 (`.sdd/specs/006-residentes-cadastro-qr/`, 5 locked pytest contracts, stubs in `backend/app/residents/`) and waiting for `sdd-execute` (see `.docs/roadmap-2026-12-07.md`). Access is username/password with accounts pre-registered by the manager (feature 004, ADR-010; replaces the old Google login plan, no Firebase Auth). Per ADR-007/ADR-010, real data or real accounts require production with a minimum of 1 instance and restricted preview access; the preview may offer the login screen only with fictional accounts. Visual work follows `DESIGN.md`/`PRODUCT.md`, the design system and wireframe v2 in `.docs/design-system/`.
