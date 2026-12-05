"""Check the real HTTP surface of a locally started final image (standard library only)."""

import json
import re
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080"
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
    assert version["commit"] is None or re.fullmatch(r"[0-9a-f]{7,40}", version["commit"])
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
print(
    "Final image HTTP smoke passed: HTML, API, assets, fonts, brand, restricted routes."
)
