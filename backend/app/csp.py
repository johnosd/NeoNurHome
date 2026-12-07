"""Content-Security-Policy da landing (ADR-008).

A política base não muda na prévia nem em produção sem medição. Com medição ativa, soma
somente os domínios do Google estritamente necessários para GA4 + conversão do Ads, de
https://developers.google.com/tag-platform/security/guides/csp (research R3 da 003).
Nunca há 'unsafe-inline' nem 'unsafe-eval'.
"""

BASE_DIRECTIVES: dict[str, list[str]] = {
    "default-src": ["'self'"],
    "img-src": ["'self'"],
    "media-src": ["'self'"],
    "font-src": ["'self'"],
    "style-src": ["'self'"],
    "script-src": ["'self'"],
    "connect-src": ["'self'"],
    "base-uri": ["'none'"],
    "frame-ancestors": ["'none'"],
    "form-action": ["'none'"],
    "frame-src": ["https://www.google.com"],
}

# Constante única: qualquer mudança passa por revisão (risco R-002 da 003).
MEASUREMENT_CSP: dict[str, list[str]] = {
    "script-src": [
        "https://www.googletagmanager.com",
        "https://www.googleadservices.com",
        "https://www.google.com",
    ],
    "img-src": [
        "https://www.googletagmanager.com",
        "https://*.google-analytics.com",
        "https://*.g.doubleclick.net",
        "https://www.googleadservices.com",
        "https://googleads.g.doubleclick.net",
        "https://pagead2.googlesyndication.com",
        "https://*.google.com",
        "https://*.google.com.br",
    ],
    "connect-src": [
        "https://www.googletagmanager.com",
        "https://*.google-analytics.com",
        "https://*.analytics.google.com",
        "https://*.g.doubleclick.net",
        "https://www.googleadservices.com",
        "https://googleads.g.doubleclick.net",
        "https://pagead2.googlesyndication.com",
        "https://ad.doubleclick.net",
        "https://*.google.com",
        "https://*.google.com.br",
    ],
    "frame-src": ["https://www.googletagmanager.com"],
}


def csp_header(measurement_active: bool, *, internal: bool = False) -> str:
    """`internal=True` (só `/app/**`): `blob:` em `img-src` para a prévia da foto (006, R6)."""
    directives = {name: list(values) for name, values in BASE_DIRECTIVES.items()}
    if internal:
        directives["img-src"].append("blob:")
    if measurement_active:
        for name, extra in MEASUREMENT_CSP.items():
            directives[name].extend(extra)
    return "; ".join(f"{name} {' '.join(values)}" for name, values in directives.items())
