"""Fábrica de event loop para o uvicorn no Windows.

O psycopg assíncrono não funciona no `ProactorEventLoop` (padrão do asyncio no Windows).
Em desenvolvimento no Windows, com `DATABASE_URL` definida, inicie o servidor com
`--loop app.loop:selector_loop_factory`. Em Linux (imagem, Cloud Run, CI) o padrão serve.
"""

import asyncio


def selector_loop_factory() -> asyncio.AbstractEventLoop:
    return asyncio.SelectorEventLoop()
