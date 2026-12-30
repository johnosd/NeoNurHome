"""PDF do relatório (019): desenha o documento de contracts/api.md com fpdf2 (logic/pdf.md).

Recebe SÓ o documento (e os bytes do logo): não lê store nem relógio. A4 retrato; a informação
está sempre no texto, o realce (negrito, cinza) é só apoio (FR-025).
"""

import io
import unicodedata
from collections import defaultdict
from collections.abc import Collection, Mapping, Sequence
from datetime import datetime
from pathlib import Path
from typing import Any

from fpdf import FPDF
from fpdf.enums import (
    MethodReturnValue,
    TableCellFillMode,
    TableHeadingsDisplay,
    WrapMode,
    XPos,
    YPos,
)
from fpdf.fonts import FontFace, TTFFont

FONTS = Path(__file__).parent / "fonts"
FAMILY = "dejavu"
MARGIN = 12
INK, GREY, SOFT = (20, 20, 20), (90, 90, 90), (232, 232, 232)
# Uma linha de tabela não se divide entre páginas: acima desta altura (mm), o texto continua na
# linha seguinte. Bem menor que a página, para caber junto do cabeçalho repetido.
MAX_ROW = 150
CONFIDENTIAL = (
    "Documento confidencial: contém dados de saúde do residente; uso restrito ao seu cuidado. "
    "Registros feitos no sistema com login individual: autoria, data e hora são as do registro. "
    "Correções mantêm o valor anterior na nota."
)
# Frações da largura útil por tabela; as grades são calculadas pelo número de dias.
WIDTHS: Mapping[str, tuple[float, ...]] = {
    "highlights": (15, 15, 62, 8),
    "summary": (22, 14, 10, 10, 10, 10, 14, 10),
    "care-records": (11, 7, 17, 15, 42, 8),
    "current-meds": (24, 16, 18, 24, 18),
    "dose-exceptions": (10, 10, 8, 22, 13, 30, 7),
    "off-routine": (13, 75, 12),
    "supply-totals": (70, 30),
    "supply-days": (11, 67, 22),
    "authors": (12, 40, 22, 26),
}
MAX_WIDTHS = 50_000
EMPTY = "Nenhum registro neste período."
SYMBOL = "[símbolo]"
# Seletores de variação e tons de pele: só mudam a aparência do caractere anterior.
_MODIFIERS = frozenset(map(chr, (*range(0xFE00, 0xFE10), *range(0x1F3FB, 0x1F400))))


def _date(value: str) -> str:
    return f"{value[8:10]}/{value[5:7]}/{value[:4]}"


def _moment(value: str) -> str:
    at = datetime.fromisoformat(value)
    return f"{at:%d/%m/%Y} às {at:%H:%M}"


class _Widths(dict[int, int]):
    """Larguras dos caracteres (inteiras) e a soma dos textos já medidos neste documento."""

    def __init__(self, widths: defaultdict[int, int]) -> None:
        super().__init__(widths)
        self.default = widths.default_factory() if widths.default_factory else 0
        self.texts = {"": 0}

    def __missing__(self, char: int) -> int:
        return self.default


class _Font(TTFFont):
    """Ao quebrar linhas, a fpdf2 mede a linha inteira de novo a cada letra: em um mês de registros
    eram segundos de processador. Aqui o texto com uma letra a mais custa só a letra. As medidas
    são as mesmas, e o PDF também (`test_reports_pdf_speed.py`)."""

    __slots__ = ()

    def get_text_width(self, text: str, font_size_pt: float, text_shaping_params: Any):
        if text_shaping_params or self.is_symbol:
            return super().get_text_width(text, font_size_pt, text_shaping_params)
        self.biggest_size_pt = max(self.biggest_size_pt, font_size_pt)
        widths = self.cw
        total = widths.texts.get(text)
        if total is None:
            before = widths.texts.get(text[:-1])
            if before is None:
                total = sum(widths[ord(char)] for char in text)
            else:
                total = before + widths[ord(text[-1])]
            if len(widths.texts) >= MAX_WIDTHS:  # documento enorme: a memória fica limitada
                widths.texts = {"": 0}
            widths.texts[text] = total
        return len(text), total * font_size_pt * 0.001


class _Report(FPDF):
    def __init__(self, document: Mapping[str, Any]) -> None:
        super().__init__(orientation="portrait", unit="mm", format="A4")
        for style, suffix in (("", ""), ("B", "-Bold"), ("I", "-Oblique")):
            self.add_font(FAMILY, style, str(FONTS / f"DejaVuSans{suffix}.ttf"))
        for font in self.fonts.values():
            font.cw = _Widths(font.cw)
            font.__class__ = _Font
        known = set.intersection(*(set(font.cmap) for font in self.fonts.values()))
        self.document = _drawable(document, known)
        self.set_margins(MARGIN, MARGIN, MARGIN)
        self.set_auto_page_break(True, margin=20)
        self.set_text_color(*INK)

    def header(self) -> None:
        if self.page_no() == 1:
            return
        resident = self.document["resident"]
        parts = [
            self.document["institution"]["name"],
            resident["name"],
            f"prontuário nº {resident.get('recordNumber') or '—'}",
            self.document["period"]["label"],
        ]
        self.set_font(FAMILY, size=7)
        self.set_text_color(*GREY)
        self.multi_cell(0, 3.5, " · ".join(parts), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        self.set_text_color(*INK)
        self.ln(2)

    def footer(self) -> None:
        self.set_y(-17)
        self.set_font(FAMILY, size=6)
        self.set_text_color(*GREY)
        self.multi_cell(0, 2.8, CONFIDENTIAL, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        self.set_font(FAMILY, "B", 7)
        self.cell(0, 4, f"Página {self.page_no()} de {{nb}}", align="R")
        self.set_text_color(*INK)

    # Blocos -------------------------------------------------------------------------------------
    def line_of(self, text: str, size: float, style: str = "", *, height: float = 4.5) -> None:
        self.set_font(FAMILY, style, size)
        self.multi_cell(0, height, text, new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    def room(self, height: float) -> None:
        """Título nunca fica sozinho no pé da página."""
        if self.get_y() + height > self.page_break_trigger:
            self.add_page()

    def first_page(self, logo: bytes | None) -> None:
        document = self.document
        top = self.get_y()
        if logo:
            self.image(io.BytesIO(logo), x=MARGIN, y=top, h=12)
            self.set_y(top + 14)
        self.line_of(document["institution"]["name"], 12, "B", height=6)
        self.line_of("Relatório do residente", 15, "B", height=8)
        resident, period = document["resident"], document["period"]
        by = document["generatedBy"]
        author = by["name"] + (f" ({by['registration']})" if by.get("registration") else "")
        included = [b["title"] for b in document["blocks"] if b["key"] != "authors"]
        missing = [k for k in document["availableBlocks"] if k not in _keys(document)]
        blocks = ", ".join(included) or "—"
        if included and missing:
            blocks += " — este documento não traz todos os blocos."
        archived = " · ARQUIVADO" if resident["archived"] else ""
        boxes = [
            (
                f"Residente · prontuário nº {resident.get('recordNumber') or '—'}{archived}",
                resident["name"],
            ),
            ("Período", period["label"]),
            ("Gerado em", f"{_moment(document['generatedAt'])} por {author}"),
            ("Blocos incluídos", blocks),
        ]
        self.ln(2)
        for label, value in boxes:
            self.set_text_color(*GREY)
            self.line_of(label, 7, height=3.5)
            self.set_text_color(*INK)
            self.line_of(value, 9, "B")
            self.ln(1)

    def unit(self, unit: Mapping[str, Any]) -> None:
        kind = unit["type"]
        if kind == "cards":
            for card in unit["cards"]:
                self.line_of(f"{card['title']}: {card['text']}", 8)
        elif kind == "empty":
            self.line_of(unit["text"], 8, "I")
        elif kind == "legend":
            self.set_text_color(*GREY)
            self.line_of(unit["text"], 6, height=3)
            self.set_text_color(*INK)
        else:
            self.data_table(unit)
        self.ln(2)

    def widths(self, unit: Mapping[str, Any]) -> tuple[float, ...]:
        count = len(unit["columns"])
        if unit["key"].endswith("-grid"):
            label = max(36, 190 - 16 * (count - 1))
            label = min(label, 70)
            return (label, *([(190 - label) / (count - 1)] * (count - 1)))
        if unit["key"] == "measures":
            observed = "Observação" in unit["columns"]  # só a primeira faixa a tem
            values = count - (4 if observed else 3)
            text = max(14, 34 - 3.5 * values) if observed else 0
            each = (100 - 11 - 7 - 8 - text) / max(values, 1)
            return (11, 7, *([each] * values), *([text] if observed else []), 8)
        return WIDTHS[unit["key"]]

    def data_table(self, unit: Mapping[str, Any]) -> None:
        grid = unit["key"].endswith("-grid")
        size = 6 if grid or len(unit["columns"]) > 9 else 7
        if unit.get("title"):
            self.room(30)
            self.line_of(unit["title"], 9, "B", height=5)
        if unit.get("note"):
            self.set_text_color(*GREY)
            self.line_of(unit["note"], 6.5, height=3.2)
            self.set_text_color(*INK)
        self.set_font(FAMILY, size=size)
        self.set_draw_color(150, 150, 150)
        align = ["LEFT"] * len(unit["columns"])
        if grid:
            align = ["LEFT", *["CENTER"] * (len(unit["columns"]) - 1)]
        widths, padding = self.widths(unit), 0.6 if grid else 1
        columns = [
            max(4, self.epw * w / sum(widths) - 2 * (padding + self.c_margin)) for w in widths
        ]
        # Na grade a célula leva só a marca; a nota de correção sai inteira logo abaixo.
        rows = [
            self.fit([_content(c, note=not grid) for c in cells], columns, size)
            for cells in unit["rows"]
        ]
        self.set_font(FAMILY, size=size)
        with self.table(
            col_widths=widths,
            headings_style=FontFace(emphasis="BOLD", fill_color=SOFT),
            line_height=size * 0.5,
            padding=padding,
            text_align=tuple(align),
            v_align="TOP",
            wrapmode=WrapMode.WORD,
            cell_fill_mode=TableCellFillMode.NONE,
            repeat_headings=TableHeadingsDisplay.ON_TOP_OF_EVERY_PAGE,
        ) as table:
            table.row(unit["columns"])
            for pieces in rows:
                for parts in pieces:
                    row = table.row()
                    for text, style in parts:
                        row.cell(text, style=style)
        if grid:
            self.grid_notes(unit)

    def fit(
        self,
        cells: Sequence[tuple[str, FontFace | None]],
        widths: Sequence[float],
        size: float,
    ) -> list[list[tuple[str, FontFace | None]]]:
        """Uma linha do documento em uma ou mais linhas da tabela, pela altura que o texto
        ocupa na largura de cada coluna: nada é cortado nem derruba a geração."""
        most = int(MAX_ROW / (size * 0.5))
        columns = []
        for (text, style), width in zip(cells, widths, strict=True):
            self.set_font(FAMILY, "B" if style and style.emphasis else "", size)
            parts = [text]
            # Quebrando por palavra, duas linhas seguidas sempre somam mais que a largura: abaixo
            # deste teto o texto não passa da altura, e não precisa ser medido linha a linha.
            lines = []
            if 2 * self.get_string_width(text) / width + text.count("\n") + 2 > most:
                lines = self.multi_cell(
                    width, size * 0.5, text, dry_run=True, output=MethodReturnValue.LINES
                )
            if len(lines) > most:
                parts = ["\n".join(lines[i : i + most]) for i in range(0, len(lines), most)]
            columns.append((parts, style))
        height = max(len(parts) for parts, _style in columns)
        return [
            [(parts[i] if i < len(parts) else "", style) for parts, style in columns]
            for i in range(height)
        ]

    def grid_notes(self, unit: Mapping[str, Any]) -> None:
        for cells in unit["rows"]:
            for column, cell in zip(unit["columns"], cells, strict=True):
                if cell.get("note"):
                    where = f"{column} · {cells[0]['text']}"
                    self.ln(1)
                    self.set_font(FAMILY, size=6.5)
                    self.multi_cell(
                        0,
                        3.2,
                        f"{where}: {cell['note']}",
                        align="L",
                        new_x=XPos.LMARGIN,
                        new_y=YPos.NEXT,
                    )


def _drawable(value: Any, known: Collection[int]) -> Any:
    """O documento só com o que a fonte desenha: um emoji sem desenho sumiria sem aviso, então
    vira SYMBOL. Tabulação e controle viram espaço; modificadores invisíveis saem."""
    if isinstance(value, Mapping):
        return {key: _drawable(item, known) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_drawable(item, known) for item in value]
    if not isinstance(value, str) or (value.isascii() and value.isprintable()):
        return value
    found: list[str] = []
    for char in unicodedata.normalize("NFC", value.replace("\r\n", "\n")):
        category = unicodedata.category(char)
        if char == "\n":
            found.append(char)
        elif category == "Cc":
            found.append(" ")
        elif category == "Cf" or char in _MODIFIERS:
            continue
        elif ord(char) in known:
            found.append(char)
        elif not found or found[-1] != SYMBOL:
            found.append(SYMBOL)
    return "".join(found)


def _keys(document: Mapping[str, Any]) -> set[str]:
    return {block["key"] for block in document["blocks"]}


def _content(cell: Mapping[str, str], *, note: bool) -> tuple[str, FontFace | None]:
    parts = (cell["text"], cell.get("sub"), cell.get("note") if note else None)
    tone, style = cell.get("tone"), None
    if tone in ("alert", "ng", "warn"):
        style = FontFace(emphasis="BOLD")
    if tone == "out":
        style = FontFace(fill_color=SOFT)
    return "\n".join(filter(None, parts)), style


def render(document: Mapping[str, Any], *, logo: bytes | None = None) -> bytes:
    pdf = _Report(document)
    document = pdf.document
    pdf.set_title("Relatório do residente")
    pdf.add_page()
    pdf.first_page(logo)
    if document["empty"]:
        pdf.ln(4)
        pdf.line_of(EMPTY, 10, "I")
    for block in document["blocks"]:
        pdf.ln(3)
        pdf.room(30)
        pdf.line_of(block["title"], 12, "B", height=6)
        if block.get("note"):
            pdf.set_text_color(*GREY)
            pdf.line_of(block["note"], 7, height=3.5)
            pdf.set_text_color(*INK)
        pdf.ln(1)
        for unit in block["units"]:
            pdf.unit(unit)
    pdf.room(22)
    pdf.ln(14)
    y = pdf.get_y()
    pdf.set_font(FAMILY, size=8)
    for x, width, label in ((MARGIN, 120, "Responsável / assinatura"), (MARGIN + 130, 56, "Data")):
        pdf.line(x, y, x + width, y)
        pdf.set_xy(x, y + 1)
        pdf.cell(width, 4, label)
    return bytes(pdf.output())
