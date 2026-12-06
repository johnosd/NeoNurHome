"""Check the real HTTP surface of a locally started final image (standard library only).

Uso: python scripts/smoke-image.py [URL] [com-banco|sem-banco]
Sem o segundo argumento, o estado do acesso da equipe (004) aceita 401 ou 503.
"""

import json
import re
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlparse
from urllib.request import urlopen

base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080"
database = sys.argv[2] if len(sys.argv) > 2 else None
assert database in (None, "com-banco", "sem-banco"), (
    "segundo argumento: com-banco ou sem-banco"
)
for attempt in range(30):
    try:
        with urlopen(base + "/healthz", timeout=2) as response:
            assert json.load(response) == {"status": "ok"}
        break
    except HTTPError:
        raise
    except (URLError, TimeoutError, ConnectionError):
        if attempt == 29:
            raise
        time.sleep(1)
with urlopen(base + "/", timeout=5) as response:
    html = response.read().decode("utf-8")
    assert "Casa de Repouso Belotti" in html and "__SITE_TITLE__" not in html
for path in re.findall(r'(?:src|href)="(/assets/[^\"]+)"', html):
    with urlopen(base + path, timeout=5) as response:
        assert response.status == 200
with urlopen(base + "/api/public/site", timeout=5) as response:
    site = json.load(response)
    assert site["preview"] is True and "approval" not in site
    # 002-deploy-landing: prévia fora de buscadores (ADR-007).
    assert "noindex" in (response.headers.get("X-Robots-Tag") or "").lower()
with urlopen(base + "/api/public/version", timeout=5) as response:
    version = json.load(response)
    assert set(version) == {"commit", "image"}
    assert version["commit"] is None or re.fullmatch(
        r"[0-9a-f]{7,40}", version["commit"]
    )
for path in [site["branding"]["logoLight"], "/fonts/inter-400.woff2"]:
    with urlopen(base + path, timeout=5) as response:
        assert response.status == 200
for path in [
    "/login",
    "/api/unknown",
    "/content/belotti.preview.json",
    "/assets/missing.js",
]:
    try:
        urlopen(base + path, timeout=5)
        raise AssertionError(f"Expected 404: {path}")
    except HTTPError as error:
        assert error.code == 404

# 004-acesso-equipe: páginas e API do acesso da equipe.
with urlopen(base + "/entrar", timeout=5) as response:
    login = response.read().decode("utf-8")
    assert response.status == 200 and "__SITE_TITLE__" not in login
    assert "noindex" in (response.headers.get("X-Robots-Tag") or "").lower()
    assert "no-store" in (response.headers.get("Cache-Control") or "").lower()
    assert 'rel="canonical"' not in login and "application/ld+json" not in login
with urlopen(
    base + "/app", timeout=5
) as response:  # sem sessão: redireciona para a entrada
    assert response.status == 200 and urlparse(response.url).path == "/entrar"
    assert parse_qs(urlparse(response.url).query) == {"retorno": ["/app"]}
try:
    urlopen(base + "/api/access/me", timeout=5)
    raise AssertionError("/api/access/me sem sessão deveria recusar")
except HTTPError as error:
    expected = {"com-banco": {401}, "sem-banco": {503}}.get(database, {401, 503})
    assert error.code in expected, (
        f"/api/access/me respondeu {error.code}, esperado {expected}"
    )
    body = json.load(error)
    assert body == {
        "error": "unauthenticated" if error.code == 401 else "access-unavailable"
    }
with urlopen(base + "/robots.txt", timeout=5) as response:
    assert "/entrar" not in response.read().decode("utf-8")
print(
    "Final image HTTP smoke passed: HTML, API, assets, fonts, brand, restricted routes, "
    f"acesso da equipe ({database or 'estado do banco não exigido'})."
)
