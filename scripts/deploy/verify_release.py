"""Verifica a versão servida por uma URL da landing (002-deploy-landing, logic §9).

Uso: python scripts/deploy/verify_release.py URL --digest sha256:<64 hex> --stage preview|production

Só biblioteca padrão. Imprime apenas o resultado e códigos `[a-z-]+`; nunca corpo de
resposta, cabeçalhos ou URLs com tokens. Tolera a inicialização com mínimo zero.
"""

import argparse
import json
import re
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

DIGEST = re.compile(r"sha256:[0-9a-f]{64}")
ATTEMPTS = 30
WAIT_SECONDS = 2


def fetch(url: str, timeout: float = 10) -> tuple[int, dict[str, str], bytes]:
    request = Request(url, headers={"User-Agent": "neonurhome-verify/1"})
    with urlopen(request, timeout=timeout) as response:
        headers = {key.lower(): value for key, value in response.headers.items()}
        return response.status, headers, response.read()


def wait_healthy(base: str) -> bool:
    # No Cloud Run, caminhos terminados em "z" (ex.: /healthz) são reservados pelo
    # frontend do Google e nunca chegam ao contêiner (R-011). A prontidão remota usa a
    # rota pública de versão; /healthz segue válido localmente (smoke-image.py).
    for attempt in range(ATTEMPTS):
        try:
            status, _, body = fetch(base + "/api/public/version")
            if status == 200 and set(json.loads(body)) == {"commit", "image"}:
                return True
        except (HTTPError, URLError, TimeoutError, ConnectionError, ValueError):
            pass
        if attempt < ATTEMPTS - 1:
            time.sleep(WAIT_SECONDS)
    return False


def release_issues(base: str, digest: str, stage: str) -> list[str]:
    if not wait_healthy(base):
        return ["unhealthy"]
    issues: list[str] = []
    try:
        _, _, body = fetch(base + "/api/public/version")
        if json.loads(body).get("image") != digest:
            issues.append("digest-mismatch")
        _, headers, body = fetch(base + "/api/public/site")
        site = json.loads(body)
        if site.get("preview") is not (stage == "preview") or "approval" in site:
            issues.append("stage-mismatch")
        noindex = "noindex" in headers.get("x-robots-tag", "").lower()
        if noindex is not (stage == "preview"):
            issues.append("indexing-mismatch")
        status, _, body = fetch(base + "/")
        if status != 200 or b"__SITE_TITLE__" in body:
            issues.append("page-unavailable")
    except (
        HTTPError,
        URLError,
        TimeoutError,
        ConnectionError,
        ValueError,
        AttributeError,
    ):
        issues.append("request-failed")
    return issues


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="verify-release")
    parser.add_argument("url")
    parser.add_argument("--digest", required=True)
    parser.add_argument("--stage", required=True, choices=["preview", "production"])
    args = parser.parse_args(argv)
    if not DIGEST.fullmatch(args.digest) or not args.url.startswith(
        ("https://", "http://")
    ):
        print("verify-release: blocked: invalid-arguments")
        return 2
    issues = release_issues(args.url.rstrip("/"), args.digest, args.stage)
    if issues:
        print(f"verify-release: blocked: {', '.join(issues)}")
        return 1
    print(f"verify-release: ok ({args.stage})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
