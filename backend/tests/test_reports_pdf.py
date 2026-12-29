"""019: o PDF no limite (logic/pdf.md): 93 dias, muitas colunas e linhas, textos longos, logo."""

import io
from pathlib import Path

from pypdf import PdfReader

from app.reports.pdf import render

LOGO = (
    Path(__file__).resolve().parents[2] / "frontend" / "public" / "brand" / "belotti-colorido.png"
)
NAME = "Maria Aparecida de Nome Muito Comprido Fictício " * 2


def grid(key, days, rows):
    columns = ["Horário e item", *(f"{n:02d}/12" for n in range(1, days + 1))]
    cell = {"text": "NA*", "sub": "999,5 UI · AL2", "note": "* corrigido", "tone": "ng"}
    body = [[{"text": f"10:00 · Item {n} de nome comprido"}, *([cell] * days)] for n in range(rows)]
    return {"type": "table", "key": key, "title": key, "columns": columns, "rows": body}


def document(units, *, empty=False):
    return {
        "resident": {"id": "r", "name": NAME[:80], "recordNumber": 7, "archived": True},
        "institution": {"name": "Casa Fictícia", "logo": None},
        "period": {"from": "2026-09-06", "to": "2026-12-07", "label": "06/09 a 07/12"},
        "generatedAt": "2026-12-07T09:00",
        "generatedBy": {"name": "Ana Lima", "registration": "COREN 1 SP"},
        "availableBlocks": ["highlights", "care"],
        "empty": empty,
        "blocks": [] if empty else [{"key": "care", "title": "Cuidados", "units": units}],
    }


def read(content: bytes) -> tuple[int, str]:
    pages = PdfReader(io.BytesIO(content)).pages
    return len(pages), "".join("".join(p.extract_text().split()) for p in pages)


def test_grades_cheias_tabela_de_12_variaveis_e_texto_maior_que_a_pagina():
    measures = {
        "type": "table",
        "key": "measures",
        "columns": ["Dia", "Hora", *(f"Variável {n}" for n in range(12)), "Observação", "Autor"],
        "rows": [[{"text": "▲ 38,4"}] * 16 for _ in range(93 * 3)],
    }
    long = {
        "type": "table",
        "key": "care-records",
        "columns": ["Dia", "Hora", "Cuidado", "Situação", "Registro", "Autor"],
        "rows": [[{"text": "x"}] * 4 + [{"text": "palavra " * 2000 + "FIM"}, {"text": "AL"}]],
    }
    units = [grid("dose-grid", 16, 40), grid("care-grid", 1, 2), measures, long]
    pages, text = read(render(document(units), logo=LOGO.read_bytes()))
    assert pages > 5
    assert f"Página{pages}de{pages}" in text and "FIM" in text and "ARQUIVADO" in text
    assert "Responsável/assinatura" in text


def test_documento_vazio_avisa():
    _pages, text = read(render(document([], empty=True)))
    assert "Nenhumregistronesteperíodo" in text
