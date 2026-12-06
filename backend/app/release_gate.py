"""Gate de promoção para produção (feature 002-deploy-landing).

Fonte única das regras que impedem a produção: usada pela inicialização em
`APP_STAGE=production` e pelo CLI executado dentro da imagem candidata antes
de qualquer implantação. Regras em .sdd/specs/002-deploy-landing/logic/release-flow.md.
"""

import argparse
import hashlib
import json
import os
import re
import sys
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from app.public_site import (
    PublicationCandidate,
    is_inside,
    publication_issues,
    publication_warnings,
    validate_files,
)

APPROVAL_BINDING_KEY = "site-sha256"
_BINDING = re.compile(rf"^{APPROVAL_BINDING_KEY}:[ \t]*([0-9a-f]{{64}})[ \t]*$", re.MULTILINE)
_CODE = re.compile(r"^[a-z-]+$")
MAX_CONFIG_BYTES = 1_000_000


def site_digest(site: dict[str, Any]) -> str:
    """SHA-256 hexadecimal do objeto `site` cru em JSON canônico."""
    raw = json.dumps(site, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _unique(codes: list[str]) -> list[str]:
    return list(dict.fromkeys(codes))


def production_issues(config: Path, static: Path) -> list[str]:
    """Códigos de pendência que impedem a produção; lista vazia quando apto."""
    try:
        if config.stat().st_size > MAX_CONFIG_BYTES:
            return ["invalid-configuration"]
        raw = json.loads(config.read_text("utf-8"))
        candidate = PublicationCandidate.model_validate(raw)
    except OSError, ValueError:
        return ["invalid-configuration"]

    issues: list[str] = []
    if is_inside(static, config):
        issues.append("unsafe-configuration-location")
    issues.extend(publication_issues(candidate))
    if issues:
        return _unique(issues)

    try:
        validate_files(candidate, config, static)
    except RuntimeError as error:
        code = str(error)
        return [code if _CODE.fullmatch(code) else "invalid-publication-files"]
    except OSError, UnicodeError:
        return ["invalid-publication-files"]
    if not (static / "index.html").is_file():
        return ["missing-build"]

    approval = config.parent / (candidate.approval.reference or "")
    try:
        match = _BINDING.search(approval.read_text(encoding="utf-8"))
    except OSError, UnicodeError:
        return ["invalid-publication-files"]
    if not match or match.group(1) != site_digest(raw["site"]):
        return ["content-not-approved"]
    return []


def production_warnings(config: Path, environ: Mapping[str, str] | None = None) -> list[str]:
    """Alertas não bloqueantes: medição desligada, SEO incompleto, endereço divergente (003) e
    acesso da equipe sem banco configurado no ambiente da verificação (004)."""
    try:
        candidate = PublicationCandidate.model_validate(json.loads(config.read_text("utf-8")))
    except OSError, ValueError:
        return []
    warnings = publication_warnings(candidate)
    env = os.environ if environ is None else environ
    if not env.get("DATABASE_URL", "").strip():
        warnings = [*warnings, "access-unconfigured"]
    return warnings


def main(argv: list[str] | None = None) -> int:
    """CLI `python -m app.release_gate --config PATH --static PATH`; imprime só códigos."""
    parser = argparse.ArgumentParser(prog="release-gate", add_help=True)
    parser.add_argument("--config", required=True, type=Path)
    parser.add_argument("--static", required=True, type=Path)
    args = parser.parse_args(argv)
    try:
        issues = production_issues(args.config, args.static)
    except Exception:  # Nenhum detalhe interno pode vazar na saída.
        issues = ["invalid-configuration"]
    issues = [code if _CODE.fullmatch(code) else "invalid-configuration" for code in issues]
    if issues:
        print(f"release-gate: blocked: {', '.join(_unique(issues))}")
        return 1
    warnings = [code for code in production_warnings(args.config) if _CODE.fullmatch(code)]
    if warnings:
        print(f"release-gate: warning: {', '.join(_unique(warnings))}")
    print("release-gate: ok")
    return 0


if __name__ == "__main__":
    sys.exit(main())
