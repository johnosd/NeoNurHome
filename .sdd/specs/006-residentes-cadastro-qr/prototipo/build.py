"""Gera prototipo/index.html (feature 006) a partir de template.html. Dados fictícios.

Uso: .venv/Scripts/python.exe .sdd/specs/006-residentes-cadastro-qr/prototipo/build.py
"""

import io
import sys
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parents[3] / "backend"))

import segno  # noqa: E402

from app.residents.catalog import ALWAYS_VISIBLE, DEFAULT_HIDDEN, ITEMS, SECTIONS  # noqa: E402

qr = segno.make(
    "https://casaderepousobelotti.com.br/app/residentes/6f1c2d3e-0000-4000-8000-00000000a001",
    error="m",
)
buffer = io.BytesIO()
qr.save(buffer, kind="svg", scale=1, border=2, xmldecl=False, svgns=True, omitsize=True)
qr_svg = buffer.getvalue().decode()

person = (
    '<svg viewBox="0 0 24 24" width="40%" height="40%" fill="none" stroke="#633c29" '
    'stroke-width="1.6"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 '
    '8 6"/></svg>'
)

cards = []
for name, archived in (("Helena Prado", False), ("José Almeida", False), ("Maria da Silva", False)):
    cards.append(
        f'<article class="card"><div class="who"><div class="avatar">{person}</div><div>'
        f'<div class="eyebrow">Residente</div><div class="name">{name}</div>'
        f'<div class="muted">Foto não adicionada</div></div></div>'
        f'<div class="actions"><a class="btn primary" onclick="go(\'perfil\')">Abrir perfil ›</a>'
        f'<a class="btn" onclick="go(\'qr\')">▦ QR</a></div></article>'
    )

rows = []
labels = dict((key, title) for key, title, _ in SECTIONS)
current = None
for item, (section, label) in ITEMS.items():
    if item in ALWAYS_VISIBLE:
        continue
    if section != current:
        current = section
        rows.append(f'<tr class="s"><td colspan="3">{labels[section]}</td></tr>')
    shown = "CPF (residente e responsáveis)" if item == "cpf" else label
    checked = "" if item in DEFAULT_HIDDEN else " checked"
    rows.append(
        f"<tr><td>{shown}</td>"
        f'<td class="c"><input type="checkbox" aria-label="{shown} — Enfermeiro"{checked}></td>'
        f'<td class="c"><input type="checkbox" aria-label="{shown} — Cuidador"{checked}></td></tr>'
    )

html = (HERE / "template.html").read_text("utf-8")
html = (
    html.replace("__CARDS__", "\n".join(cards))
    .replace("__VISROWS__", "\n".join(rows))
    .replace("__QR__", qr_svg)
    .replace("__PHOTO__", "MS")
)
(HERE / "index.html").write_text(html, "utf-8")
print("ok:", HERE / "index.html")
