"""Contratos da 018 (insumos). TRAVADOS: o executor só pode fazê-los passar, nunca editá-los.

Interface pública: rotas HTTP `/api/supplies/*` (contracts/supplies-api.md) sobre os fakes
travados de 004 e 006 e o `InMemorySupplyStore` da 018. Relógio: `FakeClock` da 004
(segunda-feira 2026-12-07, 09:00 em São Paulo). Instantes da API: `YYYY-MM-DDTHH:MM` no fuso
da casa. A sessão da 004 expira com 30 min sem uso: depois de avançar o relógio, novo login.
"""

import re
import uuid
from contextlib import contextmanager
from typing import Any

from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.main import create_app
from app.residents import ResidentsSettings
from app.supplies import SuppliesSettings
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage, InMemoryResidentsStore
from tests.contracts.supplies_fakes_018 import InMemorySupplyStore

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"
TODAY = "2026-12-07"


@contextmanager
def started(tmp_path, *, enabled: bool = True):
    accounts = InMemoryAccessStore()
    for username, role in (
        ("enfermeira", "enfermeiro"),
        ("gestora", "gestor"),
        ("cuidador", "cuidador"),
        ("cuidadora2", "cuidador"),
    ):
        accounts.seed_account(
            username, PASSWORD, full_name=username.title(), role=role, must_change=False
        )
    clock = FakeClock()
    static = tmp_path / "dist"
    static.mkdir(exist_ok=True)
    app = create_app(
        stage="preview",
        static_dir=static,
        access=AccessSettings(
            store=accounts,
            clock=clock,
            password_log_n=4,
            cookie_secure=False,
            allowed_origins=(ORIGIN,),
        ),
        residents=ResidentsSettings(
            store=InMemoryResidentsStore(), files=InMemoryFileStorage(), enabled=True
        ),
        supplies=SuppliesSettings(store=InMemorySupplyStore(), enabled=enabled),
    )
    with TestClient(app, headers={"Origin": ORIGIN}):
        yield app, clock


def login(app, username: str) -> TestClient:
    client = TestClient(app, headers={"Origin": ORIGIN})
    response = client.post("/api/access/login", json={"username": username, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return client


def rid() -> str:
    return str(uuid.uuid4())


def new_resident(client: TestClient, name: str = "Maria Fictícia") -> dict:
    response = client.post("/api/residents", json={"requestId": rid(), "data": {"name": name}})
    assert response.status_code == 201, response.text
    return response.json()["resident"]


def new_item(client: TestClient, name: str, price: int, **fields) -> Any:
    body = {
        "requestId": rid(),
        "name": name,
        "category": "Fraldas",
        "unit": "unidade",
        "priceCents": price,
        **fields,
    }
    return client.post("/api/supplies/items", json=body)


def item(client: TestClient, name: str, price: int) -> dict:
    response = new_item(client, name, price)
    assert response.status_code == 201, response.text
    return response.json()["item"]


def use(client: TestClient, resident_id: str, item_id: str, **fields) -> Any:
    body = {"requestId": rid(), "itemId": item_id, **fields}
    return client.post(f"/api/supplies/residents/{resident_id}/uses", json=body)


def tab(client: TestClient, resident_id: str, month: str | None = None) -> dict:
    query = f"?month={month}" if month else ""
    response = client.get(f"/api/supplies/residents/{resident_id}{query}")
    assert response.status_code == 200, response.text
    return response.json()


def keys(data: Any) -> set[str]:
    """Todas as chaves de um JSON, em qualquer profundidade."""
    if isinstance(data, dict):
        found = set(data)
        for value in data.values():
            found |= keys(value)
        return found
    if isinstance(data, list):
        return set().union(*(keys(v) for v in data)) if data else set()
    return set()


MONEY = re.compile(r"price|valuecents", re.IGNORECASE)  # `canSeeValues` não é dinheiro


def test_us1_fr001_fr002_fr004_fr005_cadastro_reajuste_e_cuidador(tmp_path):
    """US1/AC1-5: só gestor e enfermeiro cadastram (403 antes de ler o corpo); nome único sem
    acentos nem maiúsculas; reajuste vale dali em diante e fica no histórico; insumo usado não
    se exclui, só se desativa, e deixa de ser escolhido."""
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        rui = new_resident(enfermeira)["id"]

        refused = cuidador.post("/api/supplies/items", json={"nada": True})
        assert refused.status_code == 403 and refused.json()["error"] == "forbidden"  # FR-005

        request_id = rid()
        made = new_item(enfermeira, "Fralda geriátrica M", 240, requestId=request_id)
        assert made.status_code == 201, made.text
        fralda = made.json()["item"]
        assert fralda["priceCents"] == 240 and fralda["active"] is True
        again = new_item(enfermeira, "Fralda geriátrica M", 240, requestId=request_id)
        assert again.status_code == 200 and again.json()["item"]["id"] == fralda["id"]  # FR-008

        taken = new_item(enfermeira, "FRALDA GERIATRICA m", 300)  # FR-002
        assert taken.status_code == 409 and taken.json()["error"] == "item-name-taken"
        bad = new_item(enfermeira, "Luva", -1)
        assert bad.status_code == 400 and bad.json()["field"] == "priceCents"

        first = use(enfermeira, rui, fralda["id"])
        assert first.status_code == 201, first.text
        assert first.json()["use"]["unitPriceCents"] == 240

        raised = enfermeira.post(
            f"/api/supplies/items/{fralda['id']}",
            json={
                "requestId": rid(),
                "version": fralda["version"],
                "name": "Fralda geriátrica M",
                "category": "Fraldas",
                "unit": "unidade",
                "priceCents": 260,
            },
        )
        assert raised.status_code == 200, raised.text
        fralda = raised.json()["item"]
        history = enfermeira.get(f"/api/supplies/items/{fralda['id']}/history").json()["events"]
        changed = [e for e in history if e["changes"] and "priceCents" in e["changes"]]
        assert changed[0]["changes"]["priceCents"] == {"before": 240, "after": 260}  # FR-004

        second = use(enfermeira, rui, fralda["id"])
        assert second.json()["use"]["unitPriceCents"] == 260
        prices = sorted(u["unitPriceCents"] for u in tab(enfermeira, rui)["uses"])
        assert prices == [240, 260]  # o uso antigo não mudou

        in_use = enfermeira.post(
            f"/api/supplies/items/{fralda['id']}/delete",
            json={"requestId": rid(), "version": fralda["version"]},
        )
        assert in_use.status_code == 409 and in_use.json()["error"] == "item-in-use"  # FR-003
        off = enfermeira.post(
            f"/api/supplies/items/{fralda['id']}/active",
            json={"requestId": rid(), "version": fralda["version"], "active": False},
        )
        assert off.status_code == 200 and off.json()["item"]["active"] is False
        assert fralda["id"] not in [c["id"] for c in tab(cuidador, rui)["choices"]]
        refused_use = use(cuidador, rui, fralda["id"])
        assert refused_use.status_code == 409 and refused_use.json()["error"] == "item-inactive"


def test_us2_fr006_fr007_fr008_fr010_fr012_acao_rapida_sugestao_e_reenvio(tmp_path):
    """US2/AC1-6: o uso grava quantidade (padrão 1), hora (padrão agora), autor e a cópia do
    insumo; reenviar não duplica; a ação rápida sugere o insumo da última troca; o cuidador lança
    só até o início de ontem; residente arquivado não recebe uso."""
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        gestora = login(app, "gestora")
        cuidador = login(app, "cuidador")
        maria = new_resident(enfermeira)
        fralda_m = item(enfermeira, "Fralda geriátrica M", 240)
        fralda_g = item(enfermeira, "Fralda geriátrica G", 260)

        seen = tab(cuidador, maria["id"])
        assert seen["suggested"] is None  # FR-010: sem uso anterior, pede para escolher
        assert {c["id"] for c in seen["choices"]} == {fralda_m["id"], fralda_g["id"]}

        request_id = rid()
        done = use(cuidador, maria["id"], fralda_g["id"], requestId=request_id)
        assert done.status_code == 201, done.text
        record = done.json()["use"]
        assert record["quantity"] == 1 and record["usedAt"] == f"{TODAY}T09:00"
        assert record["item"] == {
            "name": "Fralda geriátrica G",
            "category": "Fraldas",
            "unit": "unidade",
        }
        assert record["by"]["name"] == "Cuidador" and record["period"] == "morning"
        again = use(cuidador, maria["id"], fralda_g["id"], requestId=request_id)
        assert again.status_code == 200 and again.json()["use"]["id"] == record["id"]  # FR-008
        assert [u["id"] for u in tab(cuidador, maria["id"])["uses"]] == [record["id"]]
        assert tab(cuidador, maria["id"])["suggested"] == fralda_g["id"]  # FR-010

        for fields, field, reason in (
            ({"quantity": 0}, "quantity", "invalid"),
            ({"quantity": 100}, "quantity", "invalid"),
            ({"usedAt": f"{TODAY}T09:30"}, "usedAt", "future"),
            ({"usedAt": "2026-12-05T23:59"}, "usedAt", "too-old"),  # FR-009: antes de ontem
        ):
            refused = use(cuidador, maria["id"], fralda_m["id"], **fields)
            assert refused.status_code == 400, refused.text
            assert (refused.json()["field"], refused.json()["reason"]) == (field, reason)
        yesterday = use(
            cuidador, maria["id"], fralda_m["id"], usedAt="2026-12-06T00:00", quantity=2
        )
        assert yesterday.status_code == 201 and yesterday.json()["use"]["period"] == "night"
        older = use(enfermeira, maria["id"], fralda_m["id"], usedAt="2026-11-20T10:00")
        assert older.status_code == 201  # gestor e enfermeiro lançam em qualquer data passada

        archived = gestora.post(
            f"/api/residents/{maria['id']}/archive",
            json={"requestId": rid(), "version": maria["version"]},
        )
        assert archived.status_code == 200, archived.text
        refused = use(cuidador, maria["id"], fralda_g["id"])
        assert refused.status_code == 409 and refused.json()["error"] == "resident-archived"


def test_us3_fr017_fr018_fr020_fechamento_periodos_virada_e_preco_do_dia(tmp_path):
    """US3/AC1-3, SC-002/SC-003: o uso conta no dia e no período em que foi feito (início incluso,
    fim excluso; 02h do dia 1º conta no mês novo); o valor é a quantidade vezes o preço gravado
    em cada uso, nunca o preço atual."""
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        maria = new_resident(enfermeira)["id"]
        fralda = item(enfermeira, "Fralda geriátrica M", 200)

        for at in (
            "2026-12-03T06:59",
            "2026-12-03T07:00",
            "2026-12-03T11:59",
            "2026-12-03T12:00",
            "2026-12-03T18:59",
            "2026-12-03T19:00",
            "2026-12-01T02:00",
            "2026-11-30T23:30",
        ):
            assert use(enfermeira, maria, fralda["id"], usedAt=at).status_code == 201
        raised = enfermeira.post(
            f"/api/supplies/items/{fralda['id']}",
            json={
                "requestId": rid(),
                "version": fralda["version"],
                "name": "Fralda geriátrica M",
                "category": "Fraldas",
                "unit": "unidade",
                "priceCents": 300,
            },
        )
        assert raised.status_code == 200, raised.text
        assert use(enfermeira, maria, fralda["id"], usedAt="2026-12-04T08:00").status_code == 201

        december = enfermeira.get(f"/api/supplies/closing?month=2026-12&resident={maria}")
        assert december.status_code == 200, december.text
        data = december.json()
        [row] = data["rows"]
        assert row["residentId"] == maria and row["itemId"] == fralda["id"]
        assert row["morning"] == {"quantity": 3, "valueCents": 700}  # 07:00, 11:59, dia 4 08:00
        assert row["afternoon"] == {"quantity": 2, "valueCents": 400}  # 12:00, 18:59
        assert row["night"] == {"quantity": 3, "valueCents": 600}  # 06:59, 19:00, dia 1º 02:00
        assert row["total"] == {"quantity": 8, "valueCents": 1700}
        assert data["totals"]["total"] == {"quantity": 8, "valueCents": 1700}

        november = enfermeira.get(f"/api/supplies/closing?month=2026-11&resident={maria}").json()
        assert november["totals"]["total"] == {"quantity": 1, "valueCents": 200}

        day = enfermeira.get(f"/api/supplies/closing/day?date=2026-12-03&resident={maria}")
        assert day.status_code == 200, day.text
        periods = [u["period"] for u in day.json()["uses"]]
        assert periods == ["night", "morning", "morning", "afternoon", "afternoon", "night"]


def test_us4_fr013_fr014_correcao_janela_anulacao_e_registro_anterior(tmp_path):
    """US4/AC1-4: o autor corrige até o fim do dia seguinte; depois só gestor e enfermeiro; a
    correção substitui a vigente e guarda a anterior; anular tira o uso dos totais; só a linha
    vigente pode mudar; outro cuidador não corrige o uso alheio."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        maria = new_resident(enfermeira)["id"]
        fralda = item(enfermeira, "Fralda geriátrica M", 200)
        first = use(cuidador, maria, fralda["id"]).json()["use"]

        def correct(client: TestClient, use_id: str, **fields):
            body = {"requestId": rid(), **fields}
            return client.post(f"/api/supplies/uses/{use_id}/correct", json=body)

        other = login(app, "cuidadora2")
        assert correct(other, first["id"], quantity=3).status_code == 403

        fixed = correct(cuidador, first["id"], quantity=2)
        assert fixed.status_code == 200, fixed.text
        second = fixed.json()["use"]
        assert second["id"] != first["id"] and second["quantity"] == 2 and second["corrected"]
        assert second["usedAt"] == first["usedAt"]
        stale = correct(cuidador, first["id"], quantity=4)
        assert stale.status_code == 409 and stale.json()["error"] == "use-changed"

        clock.advance(days=1, hours=14)  # terça 23:00: ainda o dia seguinte
        cuidador = login(app, "cuidador")
        third = correct(cuidador, second["id"], quantity=1)
        assert third.status_code == 200, third.text
        third_id = third.json()["use"]["id"]

        clock.advance(hours=1, minutes=30)  # quarta 00:30: janela do autor fechada
        cuidador = login(app, "cuidador")
        late = correct(cuidador, third_id, quantity=5)
        assert late.status_code == 409 and late.json()["error"] == "window-closed"
        enfermeira = login(app, "enfermeira")
        senior = correct(enfermeira, third_id, quantity=5)
        assert senior.status_code == 200, senior.text  # gestor e enfermeiro, a qualquer tempo
        current = senior.json()["use"]["id"]
        assert [u["quantity"] for u in tab(enfermeira, maria)["uses"]] == [5]

        voided = enfermeira.post(
            f"/api/supplies/uses/{current}/void",
            json={"requestId": rid(), "reason": "Lançado em duplicidade"},
        )
        assert voided.status_code == 200, voided.text
        assert voided.json()["use"]["voided"] is True
        assert tab(enfermeira, maria)["uses"] == []
        closing = enfermeira.get(f"/api/supplies/closing?month=2026-12&resident={maria}").json()
        assert closing["rows"] == []
        assert closing["totals"]["total"] == {"quantity": 0, "valueCents": 0}


def test_fr022_fr023_fr025_sc005_cuidador_sem_preco_e_modulo_desligado(tmp_path):
    """FR-022/FR-023, SC-005: o cuidador nunca recebe preço nem valor e não abre cadastro nem
    fechamento; enfermagem vê os valores. FR-025: desligado, as rotas não existem e `/me` não
    tem a chave do módulo."""
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        maria = new_resident(enfermeira)["id"]
        fralda = item(enfermeira, "Fralda geriátrica M", 240)

        for path in (
            "/api/supplies/items",
            f"/api/supplies/items/{fralda['id']}/history",
            "/api/supplies/closing?month=2026-12",
            "/api/supplies/closing/day?date=2026-12-07",
        ):
            response = cuidador.get(path)
            assert response.status_code == 403, (path, response.text)

        recorded = use(cuidador, maria, fralda["id"])
        assert recorded.status_code == 201, recorded.text
        corrected = cuidador.post(
            f"/api/supplies/uses/{recorded.json()['use']['id']}/correct",
            json={"requestId": rid(), "quantity": 2},
        )
        assert corrected.status_code == 200, corrected.text
        for payload in (tab(cuidador, maria), recorded.json(), corrected.json()):
            assert not [k for k in keys(payload) if MONEY.search(k)], payload

        seen = tab(enfermeira, maria)
        assert seen["permissions"]["canSeeValues"] is True
        assert seen["uses"][0]["unitPriceCents"] == 240 and seen["uses"][0]["valueCents"] == 480
        assert "supplies" in enfermeira.get("/api/access/me").json()["modules"]

    with started(tmp_path, enabled=False) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        assert "supplies" not in enfermeira.get("/api/access/me").json()["modules"]
        assert enfermeira.get("/api/supplies/items").status_code == 404
        off = new_item(enfermeira, "Fralda geriátrica M", 240)
        assert off.status_code == 404 and off.json()["error"] == "not-found"
