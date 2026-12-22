"""Regras puras dos materiais (018, T008): período, dia, nome normalizado, código, limites de
data por perfil e janela de correção. Sem HTTP e sem banco."""

from datetime import UTC, datetime, time

import pytest

from app.care.routine import house_instant
from app.care.service import CareError
from app.supplies import rules
from app.supplies.models import ItemSnapshot, UseRecord

NOW = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)  # segunda 09:00 em São Paulo


def at(day: int, hour: int, minute: int = 0) -> datetime:
    from datetime import date

    return house_instant(date(2026, 12, day), time(hour, minute))


def use(used_at: datetime, *, actor: str = "a1", **changes) -> UseRecord:
    base = dict(
        id="u1",
        resident_id="r1",
        item_id="i1",
        snapshot=ItemSnapshot("Fralda M", "Fraldas", "unidade"),
        quantity=1,
        unit_price_cents=240,
        used_at=used_at,
        recorded_at=used_at,
        actor_id=actor,
        actor_name="Ana",
        request_id="q1",
        replaces_id=None,
        voided=False,
        void_reason=None,
        replaced_by_id=None,
    )
    base.update(changes)
    return UseRecord(**base)


@pytest.mark.parametrize(
    ("hour", "minute", "period"),
    [
        (0, 0, "night"),
        (6, 59, "night"),
        (7, 0, "morning"),
        (11, 59, "morning"),
        (12, 0, "afternoon"),
        (18, 59, "afternoon"),
        (19, 0, "night"),
        (23, 59, "night"),
    ],
)
def test_periodo_inclui_o_inicio_e_exclui_o_fim(hour, minute, period):
    assert rules.period_of(at(4, hour, minute)) == period


def test_madrugada_conta_no_proprio_dia_e_no_mes_novo():
    assert rules.day_of(at(4, 2)).isoformat() == "2026-12-04"
    from datetime import date

    since, until = rules.month_bounds(date(2026, 12, 1))
    assert since <= at(1, 2) < until
    assert rules.month_days(date(2026, 2, 1)) == 28
    assert rules.month_days(date(2028, 2, 1)) == 29


def test_nome_sem_acentos_nem_maiusculas():
    assert rules.name_key("  Fralda   GERIÁTRICA  m ") == "fralda geriatrica m"


@pytest.mark.parametrize("raw", ["FRD-G_01", "a.b", "X" * 40])
def test_codigo_valido(raw):
    assert rules.code(raw) == raw


@pytest.mark.parametrize(
    ("raw", "reason"), [("tem espaço", "invalid"), ("X" * 41, "too-long"), ("ç", "invalid")]
)
def test_codigo_invalido(raw, reason):
    with pytest.raises(CareError) as caught:
        rules.code(raw)
    assert caught.value.extra == {"field": "code", "reason": reason}


def test_codigo_vazio_e_ausente():
    assert rules.code(None) is None and rules.code("  ") is None


@pytest.mark.parametrize("raw", [0, 100, True, "1", 1.5])
def test_quantidade_invalida(raw):
    with pytest.raises(CareError):
        rules.quantity(raw)


def test_quantidade_padrao():
    assert rules.quantity(None) == 1 and rules.quantity(99) == 99


def test_preco_em_centavos():
    body = {"name": "Luva", "category": "Higiene", "unit": "par", "priceCents": 0}
    assert rules.parse_item(body).price_cents == 0
    for bad in (-1, 1_000_000, 2.4, "240", None):
        with pytest.raises(CareError):
            rules.parse_item({**body, "priceCents": bad})


def test_data_do_uso_por_perfil():
    assert rules.used_at(None, now=NOW, senior=False) == NOW
    assert rules.used_at("2026-12-06T00:00", now=NOW, senior=False) == at(6, 0)
    for raw, reason in (("2026-12-05T23:59", "too-old"), ("2026-12-07T09:01", "future")):
        with pytest.raises(CareError) as caught:
            rules.used_at(raw, now=NOW, senior=False)
        assert caught.value.extra["reason"] == reason
    assert rules.used_at("2026-11-01T10:00", now=NOW, senior=True) == house_instant(
        __import__("datetime").date(2026, 11, 1), time(10)
    )
    with pytest.raises(CareError):
        rules.used_at("07/12/2026 09:00", now=NOW, senior=True)


def test_janela_do_autor_ate_o_fim_do_dia_seguinte():
    record = use(at(6, 22))
    assert rules.can_correct(record, actor_id="a1", senior=False, now=at(7, 23, 59))
    assert not rules.can_correct(record, actor_id="a1", senior=False, now=at(8, 0, 1))
    assert not rules.can_correct(record, actor_id="outro", senior=False, now=at(7, 8))
    assert rules.can_correct(record, actor_id="outro", senior=True, now=at(30, 8))
    assert not rules.can_correct(use(at(6, 8), voided=True), actor_id="a1", senior=True, now=NOW)
    assert not rules.can_correct(
        use(at(6, 8), replaced_by_id="u2"), actor_id="a1", senior=True, now=NOW
    )


def test_vista_do_cuidador_sem_dinheiro():
    record = use(at(7, 8), snapshot=ItemSnapshot("Fralda M", "Fraldas", "unidade", "FRD-M"))
    seen = rules.use_view(record, senior=False, actor_id="a1", now=NOW)
    assert not set(seen) & set(rules.MONEY_KEYS)
    assert seen["item"] == {
        "name": "Fralda M",
        "category": "Fraldas",
        "unit": "unidade",
        "code": "FRD-M",
    }
    senior = rules.use_view(record, senior=True, actor_id="x", now=NOW)
    assert senior["unitPriceCents"] == 240 and senior["valueCents"] == 240
