"""019: habilitação do módulo, período e plantão (logic/report.md §3)."""

from datetime import UTC, date, datetime, time

import pytest

from app.care.service import CareError
from app.care.shifts import Shift
from app.reports import ReportsSettings
from app.reports.period import parse_period
from app.reports.runtime import ReportsConfigError, _enabled

NOW = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)  # 09:00 em São Paulo
NIGHT = Shift("s2", "Noturno", time(19, 0), time(7, 0))


@pytest.mark.parametrize(
    ("raw", "stage", "expected"),
    [("", "preview", True), ("", "production", False), ("true", "production", True)],
)
def test_habilitacao_por_ambiente_e_estagio(raw, stage, expected):
    assert _enabled(ReportsSettings(), stage, {"REPORTS_ENABLED": raw}) is expected


def test_valor_invalido_cita_so_o_nome():
    with pytest.raises(ReportsConfigError) as error:
        _enabled(ReportsSettings(), "preview", {"REPORTS_ENABLED": "segredo"})
    assert "REPORTS_ENABLED" in str(error.value) and "segredo" not in str(error.value)


def test_plantao_que_vira_a_meia_noite():
    period = parse_period("2026-12-05", None, "s2", [NIGHT], NOW)
    assert (period.since, period.until) == (date(2026, 12, 5), date(2026, 12, 6))
    assert period.label == "Plantão Noturno de 05/12/2026 (19:00 a 07:00)"
    assert period.holds_day(date(2026, 12, 5)) and not period.holds_day(date(2026, 12, 6))
    assert period.holds(datetime(2026, 12, 6, 9, 59, tzinfo=UTC))  # 06:59 local
    assert not period.holds(datetime(2026, 12, 6, 10, 0, tzinfo=UTC))


@pytest.mark.parametrize(
    ("since", "until", "shift", "field"),
    [
        ("2026-12-08", "2026-12-08", None, "from"),
        ("2026-02-30", "2026-12-07", None, "from"),
        ("2026-12-07", None, None, "to"),
        ("2026-12-07", None, "s9", "shift"),
    ],
)
def test_periodo_recusado(since, until, shift, field):
    with pytest.raises(CareError) as error:
        parse_period(since, until, shift, [NIGHT], NOW)
    assert error.value.extra["field"] == field
