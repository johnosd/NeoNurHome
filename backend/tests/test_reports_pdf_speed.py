"""021 (R-013): a medição rápida de texto não pode mudar o PDF aprovado pelo cliente."""

import io

import pytest
from fpdf.fonts import TTFFont
from pypdf import PdfReader

from app.reports import pdf
from tests.test_reports_pdf import document, grid

LONG = "Recusou o café; ofereci de novo às 10:30 e aceitou. " * 6
TEXTS = ("R*", "Pressão arterial 120 × 80 mmHg\nPA — antes: 150", LONG, "a" * 90, "", "😀 bem")


def sample() -> dict:
    records = {
        "type": "table",
        "key": "care-records",
        "title": "Registros",
        "columns": ["Quando", "Autor", "Cuidado", "Situação", "Detalhe", "Nota"],
        "rows": [
            [{"text": "07/12 10:00"}, {"text": "AL"}, {"text": text}, {"text": "Feito"}]
            + [{"text": text, "tone": "alert" if n % 2 else ""}, {"text": "x"}]
            for n, text in enumerate(TEXTS * 3)
        ],
    }
    return document([records, grid("care-grid", 31, 12)])


def pages(content: bytes) -> list[bytes]:
    return [page.get_contents().get_data() for page in PdfReader(io.BytesIO(content)).pages]


@pytest.mark.parametrize("remembered", [50_000, 2])
def test_r013_o_pdf_sai_igual_ao_da_biblioteca(monkeypatch, remembered):
    monkeypatch.setattr(pdf, "MAX_WIDTHS", remembered)  # 2: a memória é esvaziada o tempo todo
    fast = pages(pdf.render(sample()))
    monkeypatch.setattr(pdf, "_Font", TTFFont)  # a medição original da fpdf2
    assert pages(pdf.render(sample())) == fast
    assert len(fast) > 1
