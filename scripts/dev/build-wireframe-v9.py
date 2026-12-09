"""Gera o wireframe V9 (feature 010) a partir do wireframe atual, sem alterá-lo.

Lê `.docs/design-system/wireframes/wireframes-casa-belotti.html` (V8) e grava
`wireframes-casa-belotti-v9.html` ao lado, com o bloco `scripts/dev/v9-block.js` acrescentado e o
CSS das telas de cuidados tirado do protótipo aprovado (`.docs/prototipos/catalogo-cuidados/`),
com os seletores prefixados por `.v9c` e as consultas de largura trocadas por `@container viewport`.

Uso: python scripts/dev/build-wireframe-v9.py
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WIRE = ROOT / ".docs" / "design-system" / "wireframes"
SOURCE = WIRE / "wireframes-casa-belotti.html"
TARGET = WIRE / "wireframes-casa-belotti-v9.html"
PROTOTYPE = ROOT / ".docs" / "prototipos" / "catalogo-cuidados-lista" / "index.html"
BLOCK = Path(__file__).with_name("v9-block.js")

SKIP = ("dialog", ".dhead", ".dbody", ".fab", ".fsheet", ".proto")

BASE = (
    ".v9c{--bg:#f8f4ee;--surface:#fff;--soft:#f1eadf;--pearl:#e9dfd3;--primary:#633c29;"
    "--primary-h:#523020;--deep:#352018;--text:#2c1b14;--text2:#594a40;--border:#ddd1c3;"
    "--border2:#9b8978;--off:#a99c90;--warn:#8a4b0f;--warn-bg:#fbf0dc;--err:#a3271a;"
    "font-family:Inter,Arial,sans-serif;color:var(--text);line-height:1.45}"
    ".v9c *{box-sizing:border-box}"
    ".v9c button,.v9c input,.v9c select,.v9c textarea{font:inherit;color:inherit}"
    ".v9c a{color:inherit}"
    ".v9c .ico{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;"
    "stroke-linecap:round;stroke-linejoin:round;flex:none}"
    ".v9c .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}"
    ".v9c fieldset.plain{border:0;padding:0;margin:0}"
    ".v9c fieldset.plain legend{padding:0;font-weight:500;margin-bottom:6px}"
)

EXTRA = (
    ".v9c .countrow .field.inl{display:flex!important;flex-direction:row;align-items:center;gap:8px}"
    ".v9c .countrow .field.inl label{margin:0;white-space:nowrap}"
    ".v9c .fab{position:sticky;bottom:84px;margin:8px 0 0 auto;width:56px;height:56px;"
    "border-radius:50%;background:var(--primary);color:#fff;display:grid;place-items:center;"
    "text-decoration:none;box-shadow:0 6px 16px rgb(53 32 24/.35);z-index:5}"
    ".v9c .fab .ico{width:26px;height:26px}"
    ".v9c .savebar{margin:24px 0 0;border-radius:12px 12px 0 0}"
    ".v9c .fsheet{display:flex;flex-direction:column;min-height:70vh;background:var(--bg)}"
    ".v9c .fsheet header{display:flex;align-items:center;justify-content:space-between;gap:8px;"
    "padding:8px 8px 8px 16px;background:var(--surface);border:1px solid var(--border);"
    "border-radius:12px 12px 0 0;min-height:60px}"
    ".v9c .fsheet header strong{font-size:1.0625rem}"
    ".v9c .fsheet header span{display:block;color:var(--text2);font-size:.8125rem;font-weight:400}"
    ".v9c .fsheet .body{flex:1;padding:16px;display:grid;gap:14px;align-content:start}"
    ".v9c .fsheet footer{position:sticky;bottom:0;display:flex;gap:8px;justify-content:space-between;"
    "padding:.75rem 1rem;background:var(--surface);border:1px solid var(--border);"
    "border-radius:0 0 12px 12px}"
    ".v9c .fsheet footer .btn.pri{flex:1}"
)

RESPONSIVE = (
    "@container viewport (min-width:768px){.v9c .mob{display:none!important}}"
    "@container viewport (min-width:1200px){"
    ".v9c .ed.wide{grid-template-columns:minmax(0,1fr) minmax(340px,440px);align-items:start;gap:36px}"
    ".v9c .ed.wide .pvside{position:sticky;top:16px;max-height:calc(100dvh - 120px);overflow:auto}}"
    "@container viewport (max-width:767.98px){"
    ".v9c .desk{display:none!important}"
    ".v9c .ctabs{margin:14px 0 20px}"
    ".v9c .tpl{grid-template-columns:minmax(0,1fr);background:var(--surface);"
    "border:1px solid var(--border);border-radius:12px;padding:14px 16px;margin-bottom:10px}"
    ".v9c .acts{display:grid;grid-template-columns:1fr 1fr 44px;gap:8px}"
    ".v9c .acts .btn{width:100%}"
    ".v9c .acts>.iconbtn{grid-column:3}"
    ".v9c .g2{grid-template-columns:minmax(0,1fr)}"
    ".v9c .fh .mv{display:none}"
    ".v9c .acc{background:var(--surface);border:1px solid var(--border);border-radius:12px;"
    "margin-bottom:8px;padding:0 12px}"
    ".v9c .acc>summary{padding:8px 0}.v9c .acc-body{padding:12px 0 16px}"
    ".v9c .acc-body .fl li{grid-template-columns:minmax(0,1fr)}"
    ".v9c .acc-body .acts{display:grid;grid-template-columns:1fr 1fr 44px}"
    ".v9c .countrow{align-items:flex-start;flex-direction:column;gap:4px}"
    ".v9c .countrow .ctrl{justify-content:space-between;width:100%}"
    ".v9c .pager .btn{flex:1;max-width:160px}.v9c .pager{margin-bottom:84px}}"
)


def strip_at_rules(css: str) -> str:
    """Tira os blocos `@media`: as consultas de largura são reescritas à mão em RESPONSIVE."""
    out, depth, at_rule = [], 0, False
    for char in css:
        if char == "@" and depth == 0:
            at_rule = True
        if not at_rule:
            out.append(char)
        if char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                at_rule = False
    return "".join(out)


def scoped_css() -> str:
    text = PROTOTYPE.read_text("utf-8")
    start = text.index("/* cabeçalho do módulo e abas")
    end = text.index("@media (min-width:768px){", start)
    chunk = re.sub(r"/\*.*?\*/", "", text[start:end], flags=re.DOTALL)
    chunk = strip_at_rules(chunk)
    rules = []
    for selector, body in re.findall(r"([^{}]+)\{([^{}]*)\}", chunk):
        parts = [part.strip() for part in selector.split(",") if part.strip()]
        parts = [part for part in parts if not part.startswith(SKIP)]
        if not parts:
            continue
        rules.append(
            ",".join(f".v9c {part}" for part in parts) + "{" + body.strip() + "}"
        )
    return BASE + "".join(rules) + EXTRA + RESPONSIVE


def main() -> None:
    html = SOURCE.read_text("utf-8")
    marker = "  <script>window.Belotti.boot();</script>"
    if html.count(marker) != 1 or "<span>V8 · tela inicial e menu</span>" not in html:
        raise SystemExit("O wireframe de origem mudou: confira os pontos de inserção.")
    block = BLOCK.read_text("utf-8").replace(
        "__CSS__", json.dumps(scoped_css(), ensure_ascii=False)
    )
    out = html.replace(
        "<span>V8 · tela inicial e menu</span>",
        "<span>V9 · catálogo de cuidados</span>",
    )
    out = out.replace(marker, block + marker)
    TARGET.write_text(out, "utf-8", newline="\n")
    print(f"Gerado {TARGET.relative_to(ROOT)} ({TARGET.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
