"""Páginas HTML do acesso da equipe: `/entrar` e `/app/**` (004).

O servidor decide pela sessão: sem ela, `/app/**` redireciona para `/entrar` e NENHUM HTML
interno é enviado; com ela, `/entrar` leva ao destino seguro. O shell é o `index.html` da
build (o React escolhe a tela pelo caminho). Cabeçalhos `no-store`/`noindex` vêm do guarda.
"""

from urllib.parse import quote

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, RedirectResponse, Response

from app.access.returnpath import safe_return_path
from app.access.routes import COOKIE
from app.access.service import Unauthenticated

BUILD_MISSING = "<h1>Apresentação em preparação</h1><p>Build indisponível.</p>"


def install_pages(application: FastAPI) -> None:
    async def has_session(request: Request) -> bool:
        runtime = getattr(application.state, "access", None)
        service = await runtime.service() if runtime is not None else None
        if service is None:
            return False
        try:
            await service.authenticate(request.cookies.get(COOKIE))
        except Unauthenticated:
            return False
        return True

    def shell(name: str) -> Response:
        html = getattr(application.state, name, None)
        if html is None:
            return HTMLResponse(BUILD_MISSING, 503)  # mesma resposta da raiz sem build
        return HTMLResponse(html)

    @application.get("/entrar")
    async def login_page(request: Request, retorno: str | None = None) -> Response:
        if await has_session(request):
            return RedirectResponse(safe_return_path(retorno), status_code=302)
        return shell("login_html")

    @application.get("/app")
    @application.get("/app/{rest:path}")
    async def internal_page(request: Request, rest: str = "") -> Response:
        if not await has_session(request):
            original = request.url.path + (f"?{request.url.query}" if request.url.query else "")
            target = quote(safe_return_path(original), safe="/")
            return RedirectResponse(f"/entrar?retorno={target}", status_code=302)
        return shell("app_html")
