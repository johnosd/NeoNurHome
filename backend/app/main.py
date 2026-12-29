"""Composition root: one public API plus explicitly mounted compiled assets."""

import json
import os
import re
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException

from app.access import AccessConfigError, AccessSettings
from app.access.pages import install_pages
from app.access.routes import install as install_access_routes
from app.access.runtime import build_runtime
from app.care import CareSettings
from app.care.assignment_routes import install as install_assignment_routes
from app.care.routes import install as install_care_routes
from app.care.runtime import CareConfigError, build_care_runtime
from app.care.task_routes import install as install_task_routes
from app.care.task_service import ArchiveHook
from app.care.variable_routes import install as install_variable_routes
from app.csp import csp_header
from app.logs import LogsSettings
from app.logs.routes import install as install_logs_routes
from app.logs.runtime import build_logs_runtime
from app.medication import MedicationSettings
from app.medication.routes import install as install_medication_routes
from app.medication.runtime import MedicationConfigError, build_medication_runtime
from app.public_site import PublicationCandidate, is_inside, media_paths, safe_media_path
from app.release_gate import production_issues
from app.reports import ReportsSettings
from app.reports.routes import install as install_reports_routes
from app.reports.runtime import ReportsConfigError, build_reports_runtime
from app.residents import ResidentsSettings
from app.residents.routes import install as install_residents_routes
from app.residents.runtime import ResidentsConfigError, build_residents_runtime
from app.seo import render_index, robots_txt, sitemap_xml
from app.supplies import SuppliesSettings
from app.supplies.routes import install as install_supplies_routes
from app.supplies.runtime import SuppliesConfigError, build_supplies_runtime

ROOT = Path(__file__).resolve().parents[2]
COMMIT_PATTERN = re.compile(r"[0-9a-f]{7,40}")
DIGEST_PATTERN = re.compile(r"sha256:[0-9a-f]{64}")


def _validated_env(name: str, pattern: re.Pattern[str]) -> str | None:
    value = os.getenv(name, "")
    return value if pattern.fullmatch(value) else None


def create_app(
    *,
    config_path: Path | None = None,
    static_dir: Path | None = None,
    stage: str | None = None,
    access: AccessSettings | None = None,
    residents: ResidentsSettings | None = None,
    logs: LogsSettings | None = None,
    care: CareSettings | None = None,
    medication: MedicationSettings | None = None,
    supplies: SuppliesSettings | None = None,
    reports: ReportsSettings | None = None,
) -> FastAPI:
    config = config_path or Path(
        os.getenv("PUBLIC_SITE_CONFIG", ROOT / "content/belotti.preview.json")
    )
    static = static_dir or Path(os.getenv("STATIC_DIR", ROOT / "frontend/dist"))
    mode = stage if stage is not None else os.getenv("APP_STAGE", "preview")
    # Identidade da versão servida (FR-004): só valores no formato esperado, nunca texto livre.
    version_json = json.dumps(
        {
            "commit": _validated_env("APP_COMMIT", COMMIT_PATTERN),
            "image": _validated_env("APP_IMAGE_DIGEST", DIGEST_PATTERN),
        }
    )

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        if mode not in ("preview", "production"):
            raise RuntimeError("invalid-stage")
        if is_inside(static, config):
            raise RuntimeError("unsafe-configuration-location")
        try:
            if config.stat().st_size > 1_000_000:
                raise ValueError("oversized")
            candidate = PublicationCandidate.model_validate(json.loads(config.read_text("utf-8")))
        except OSError, ValueError:
            raise RuntimeError("invalid-configuration") from None
        if any(not safe_media_path(path) for path in media_paths(candidate)):
            raise RuntimeError("unsafe-media-path")
        if mode == "production":
            # Mesma regra do gate executado na imagem candidata antes da promoção (ADR-007).
            issues = production_issues(config, static)
            if issues:
                raise RuntimeError(", ".join(issues))
        # Defesa em profundidade (FR-009): a prévia nunca expõe IDs de medição, e o frontend
        # também ignora `measurement` quando `preview` é verdadeiro.
        site = candidate.site.model_copy(
            update={
                "preview": mode == "preview",
                **({"measurement": None} if mode == "preview" else {}),
            }
        )
        application.state.csp = csp_header(site.measurement is not None)
        application.state.measurement_active = site.measurement is not None
        application.state.has_privacy = site.privacy is not None
        # Only serialized public values survive startup; approval never enters a response.
        application.state.public_json = site.model_dump_json()
        html = (
            (static / "index.html").read_text("utf-8")
            if (static / "index.html").is_file()
            else None
        )
        # Head e shell por página, calculados uma vez (003/US3); sem custo por requisição.
        application.state.html = render_index(html, site, "home") if html else None
        application.state.privacy_html = (
            render_index(html, site, "privacy") if html and site.privacy else None
        )
        application.state.login_html = render_index(html, site, "login") if html else None
        application.state.app_html = render_index(html, site, "app") if html else None
        application.state.robots = robots_txt(site)
        application.state.sitemap = sitemap_xml(site)
        # Acesso da equipe (004): opcional. Sem DATABASE_URL a landing funciona como sempre.
        try:
            runtime = build_runtime(access)
        except AccessConfigError as exc:
            raise RuntimeError(f"invalid-access-configuration: {exc}") from None
        await runtime.start()
        application.state.access = runtime
        # Residentes (006): mesmo pool; produção desligada sem RESIDENTS_ENABLED=true.
        try:
            application.state.residents = build_residents_runtime(
                residents, runtime, stage=mode, static_dir=static
            )
        except ResidentsConfigError as exc:
            await runtime.close()
            raise RuntimeError(f"invalid-residents-configuration: {exc}") from None
        # Cuidados (010): mesmo pool; produção desligada sem CARE_ENABLED=true.
        try:
            application.state.care = build_care_runtime(
                care, runtime, stage=mode, residents=application.state.residents
            )
        except CareConfigError as exc:
            await runtime.close()
            raise RuntimeError(f"invalid-care-configuration: {exc}") from None
        # Rotina (012): o arquivamento do residente ajusta as tarefas (D-004, FR-028).
        tasks = application.state.care.tasks
        residents_service = application.state.residents.service
        if tasks is not None and residents_service is not None:
            residents_service.archive_watchers.append(ArchiveHook(tasks))
        # Medicação (017): mesmo banco da Rotina; produção desligada sem MEDICATION_ENABLED=true.
        # Ligada, acopla as doses à Rotina (ganchos, D-001); sem banco e sem injeção, desligada.
        try:
            application.state.medication = build_medication_runtime(
                medication,
                runtime,
                application.state.care,
                application.state.residents,
                stage=mode,
            )
        except MedicationConfigError as exc:
            await runtime.close()
            raise RuntimeError(f"invalid-medication-configuration: {exc}") from None
        # Materiais (018): mesmo pool; produção desligada sem SUPPLIES_ENABLED=true (D-009).
        try:
            application.state.supplies = build_supplies_runtime(
                supplies, runtime, application.state.residents, stage=mode
            )
        except SuppliesConfigError as exc:
            await runtime.close()
            raise RuntimeError(f"invalid-supplies-configuration: {exc}") from None
        # Relatório (019): só leitura; produção desligada sem REPORTS_ENABLED=true.
        try:
            application.state.reports = build_reports_runtime(
                reports,
                runtime,
                residents=application.state.residents,
                care=application.state.care,
                medication=application.state.medication,
                supplies=application.state.supplies,
                institution=site.institution.name,
                logo=candidate.report.logo if candidate.report else None,
                static_dir=static,
                stage=mode,
            )
        except ReportsConfigError as exc:
            await runtime.close()
            raise RuntimeError(f"invalid-reports-configuration: {exc}") from None
        # Logs (009): só leitura, no mesmo pool; sem banco a rota responde 503.
        application.state.logs = build_logs_runtime(
            logs,
            runtime,
            application.state.residents,
            application.state.care,
            medication_enabled=application.state.medication.service is not None,
            supplies_enabled=application.state.supplies.service is not None,
            reports_enabled=application.state.reports.service is not None,
        )
        try:
            yield
        finally:
            await runtime.close()

    application = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    @application.exception_handler(HTTPException)
    async def http_error(_request: Request, exc: HTTPException):
        return JSONResponse(
            {"error": "not-found" if exc.status_code == 404 else "request-failed"},
            status_code=exc.status_code,
        )

    # 004: rotas e páginas do acesso; antes do middleware de cabeçalhos para ficar por dentro dele.
    install_access_routes(application)
    install_residents_routes(application)
    install_care_routes(application)
    install_variable_routes(application)
    install_assignment_routes(application)
    install_task_routes(application)
    install_medication_routes(application)
    install_supplies_routes(application)
    install_reports_routes(application)
    install_logs_routes(application)
    install_pages(application)

    @application.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        if mode == "preview":
            # Prévia por link não divulgado (ADR-007): fora de buscadores.
            response.headers["X-Robots-Tag"] = "noindex, nofollow"
        # `state.csp` é calculado no lifespan; antes disso vale a política base.
        path = request.url.path
        if path == "/app" or path.startswith("/app/"):
            measurement = getattr(application.state, "measurement_active", False)
            response.headers["Content-Security-Policy"] = csp_header(measurement, internal=True)
        else:
            response.headers["Content-Security-Policy"] = getattr(
                application.state, "csp", None
            ) or csp_header(False)
        return response

    @application.get("/api/public/site")
    async def public_site():
        return Response(
            application.state.public_json,
            media_type="application/json",
            headers={"Cache-Control": "no-store"},
        )

    @application.get("/api/public/version")
    async def public_version():
        return Response(
            version_json, media_type="application/json", headers={"Cache-Control": "no-store"}
        )

    @application.get("/healthz")
    async def health():
        return {"status": "ok"}

    @application.get("/")
    async def index():
        if application.state.html is None:
            return HTMLResponse(
                "<h1>Apresentação em preparação</h1><p>Build indisponível.</p>", 503
            )
        return HTMLResponse(application.state.html, headers={"Cache-Control": "no-store"})

    @application.get("/privacidade")
    async def privacy():
        # Só existe com aviso de privacidade no conteúdo aprovado (FR-016).
        if not application.state.has_privacy:
            raise HTTPException(404)
        if application.state.privacy_html is None:
            return await index()  # build indisponível: mesma resposta 503 da raiz
        return HTMLResponse(application.state.privacy_html, headers={"Cache-Control": "no-store"})

    @application.get("/robots.txt")
    async def robots():
        return Response(
            application.state.robots,
            media_type="text/plain",
            headers={"Cache-Control": "no-store"},
        )

    @application.get("/sitemap.xml")
    async def sitemap():
        # Na prévia (ou sem `seo`) não há sitemap: nada a oferecer a buscadores.
        if application.state.sitemap is None:
            raise HTTPException(404)
        return Response(
            application.state.sitemap,
            media_type="application/xml",
            headers={"Cache-Control": "no-store"},
        )

    for folder in ("assets", "brand", "media", "fonts"):
        if (static / folder).is_dir():
            application.mount(f"/{folder}", StaticFiles(directory=static / folder), name=folder)
    return application


app = create_app()
