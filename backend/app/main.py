"""Composition root: one public API plus explicitly mounted compiled assets."""

import json
import os
from contextlib import asynccontextmanager
from html import escape
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException

from app.public_site import (
    PublicationCandidate,
    is_inside,
    media_paths,
    publication_issues,
    safe_media_path,
    validate_files,
)

ROOT = Path(__file__).resolve().parents[2]


def create_app(
    *, config_path: Path | None = None, static_dir: Path | None = None, stage: str | None = None
) -> FastAPI:
    config = config_path or Path(
        os.getenv("PUBLIC_SITE_CONFIG", ROOT / "content/belotti.preview.json")
    )
    static = static_dir or Path(os.getenv("STATIC_DIR", ROOT / "frontend/dist"))
    mode = stage if stage is not None else os.getenv("APP_STAGE", "preview")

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
            issues = publication_issues(candidate)
            if issues:
                raise RuntimeError(", ".join(issues))
            try:
                validate_files(candidate, config, static)
            except OSError, UnicodeError:
                raise RuntimeError("invalid-publication-files") from None
            if not (static / "index.html").is_file():
                raise RuntimeError("missing-build")
        site = candidate.site.model_copy(update={"preview": mode == "preview"})
        # Only serialized public values survive startup; approval never enters a response.
        application.state.public_json = site.model_dump_json()
        title = site.institution.name + (" — Prévia de validação" if site.preview else "")
        html = (
            (static / "index.html").read_text("utf-8")
            if (static / "index.html").is_file()
            else None
        )
        application.state.html = (
            html.replace("__SITE_TITLE__", escape(title, quote=True)).replace(
                "__SITE_DESCRIPTION__", escape(site.institution.summary, quote=True)
            )
            if html
            else None
        )
        yield

    application = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    @application.exception_handler(HTTPException)
    async def http_error(_request: Request, exc: HTTPException):
        return JSONResponse(
            {"error": "not-found" if exc.status_code == 404 else "request-failed"},
            status_code=exc.status_code,
        )

    @application.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; img-src 'self'; media-src 'self'; font-src 'self'; "
            "style-src 'self'; script-src 'self'; connect-src 'self'; "
            "base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
            "; frame-src https://www.google.com"
        )
        return response

    @application.get("/api/public/site")
    async def public_site():
        return Response(
            application.state.public_json,
            media_type="application/json",
            headers={"Cache-Control": "no-store"},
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

    for folder in ("assets", "brand", "media", "fonts"):
        if (static / folder).is_dir():
            application.mount(f"/{folder}", StaticFiles(directory=static / folder), name=folder)
    return application


app = create_app()
