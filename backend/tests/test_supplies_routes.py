"""018, US1: rotas do cadastro de materiais além dos contratos travados (T035).

Histórico, exclusão só sem uso, edição sem diferença que não grava, versão desatualizada e o
código opcional (D-013). Usa a mesma montagem dos contratos (fakes travados de 004, 006 e 018).
"""

from tests.contracts.test_018_insumos_fechamento_mensal import (
    item,
    login,
    new_item,
    new_resident,
    rid,
    started,
    use,
)


def update(client, current: dict, **changes):
    body = {
        "requestId": rid(),
        "version": current["version"],
        "name": current["name"],
        "code": current.get("code"),
        "category": current["category"],
        "unit": current["unit"],
        "priceCents": current["priceCents"],
        **changes,
    }
    return client.post(f"/api/supplies/items/{current['id']}", json=body)


def history(client, item_id: str) -> list[dict]:
    response = client.get(f"/api/supplies/items/{item_id}/history")
    assert response.status_code == 200, response.text
    return response.json()["events"]


def test_historico_mais_recente_primeiro_com_antes_e_depois(tmp_path):
    with started(tmp_path) as (app, _clock):
        nurse = login(app, "enfermeira")
        created = item(nurse, "Fralda M", 240)
        response = update(nurse, created, priceCents=260)
        assert response.status_code == 200, response.text
        updated = response.json()["item"]
        assert updated["version"] == created["version"] + 1
        off = nurse.post(
            f"/api/supplies/items/{created['id']}/active",
            json={"requestId": rid(), "version": updated["version"], "active": False},
        )
        assert off.status_code == 200, off.text
        assert off.json()["item"]["active"] is False

        events = history(login(app, "gestora"), created["id"])
        assert [event["type"] for event in events] == [
            "supply_item_deactivated",
            "supply_item_updated",
            "supply_item_created",
        ]
        assert events[1]["changes"] == {"priceCents": {"before": 240, "after": 260}}
        assert events[1]["by"] == {"name": "Enfermeira"}
        assert events[2]["changes"] is None


def test_edicao_sem_diferenca_nao_grava(tmp_path):
    with started(tmp_path) as (app, _clock):
        nurse = login(app, "enfermeira")
        created = item(nurse, "Fralda M", 240)
        response = update(nurse, created)
        assert response.status_code == 200, response.text
        assert response.json()["item"]["version"] == created["version"]
        assert [event["type"] for event in history(nurse, created["id"])] == ["supply_item_created"]


def test_versao_desatualizada_responde_item_changed_com_a_versao_atual(tmp_path):
    with started(tmp_path) as (app, _clock):
        nurse = login(app, "enfermeira")
        created = item(nurse, "Fralda M", 240)
        assert update(nurse, created, priceCents=250).status_code == 200
        stale = update(nurse, created, priceCents=270)
        assert stale.status_code == 409
        assert stale.json() == {"error": "item-changed", "version": created["version"] + 1}


def test_excluir_so_sem_uso(tmp_path):
    with started(tmp_path) as (app, _clock):
        manager = login(app, "gestora")
        unused = item(manager, "Fralda P", 220)
        used = item(manager, "Fralda G", 260)
        resident = new_resident(manager)
        assert use(manager, resident["id"], used["id"]).status_code == 201

        gone = manager.post(
            f"/api/supplies/items/{unused['id']}/delete",
            json={"requestId": rid(), "version": unused["version"]},
        )
        assert gone.status_code == 200, gone.text
        blocked = manager.post(
            f"/api/supplies/items/{used['id']}/delete",
            json={"requestId": rid(), "version": used["version"]},
        )
        assert blocked.status_code == 409
        assert blocked.json()["error"] == "item-in-use"

        names = [entry["name"] for entry in manager.get("/api/supplies/items").json()["items"]]
        assert names == ["Fralda G"]


def test_codigo_opcional_unico_sem_diferenciar_maiusculas(tmp_path):
    with started(tmp_path) as (app, _clock):
        nurse = login(app, "enfermeira")
        with_code = new_item(nurse, "Fralda G", 260, code="FRD-G-01")
        assert with_code.status_code == 201, with_code.text
        assert with_code.json()["item"]["code"] == "FRD-G-01"
        without = item(nurse, "Fralda M", 240)
        assert without["code"] is None

        taken = new_item(nurse, "Fralda XG", 280, code="frd-g-01")
        assert taken.status_code == 409
        assert taken.json()["error"] == "item-code-taken"

        bad = new_item(nurse, "Fralda XG", 280, code="código com espaço")
        assert bad.status_code == 400
        assert bad.json() == {"error": "invalid-field", "field": "code", "reason": "invalid"}

        # Vazio vale "sem código" (não colide com outro material sem código).
        blank = new_item(nurse, "Fralda XG", 280, code="  ")
        assert blank.status_code == 201, blank.text
        assert blank.json()["item"]["code"] is None


def test_cuidador_recebe_403_antes_de_ler_o_corpo(tmp_path):
    with started(tmp_path) as (app, _clock):
        nurse = login(app, "enfermeira")
        created = item(nurse, "Fralda M", 240)
        caregiver = login(app, "cuidador")
        for path in (
            "/api/supplies/items",
            f"/api/supplies/items/{created['id']}",
            f"/api/supplies/items/{created['id']}/active",
            f"/api/supplies/items/{created['id']}/delete",
        ):
            response = caregiver.post(path, content=b"{nao e json")
            assert response.status_code == 403, path
            assert response.json() == {"error": "forbidden"}
        assert caregiver.get("/api/supplies/items").status_code == 403
        assert caregiver.get(f"/api/supplies/items/{created['id']}/history").status_code == 403


# Fase 4 (US3): fechamento do mês além do contrato us3 (T020) -----------------------------------
def closing(client, query: str) -> dict:
    response = client.get(f"/api/supplies/closing?{query}")
    assert response.status_code == 200, response.text
    return response.json()


def test_fechamento_filtra_por_material_categoria_e_residente(tmp_path):
    with started(tmp_path) as (app, _clock):
        manager = login(app, "gestora")
        fralda = item(manager, "Fralda G", 260)
        luva_response = new_item(manager, "Luva", 60, category="Higiene", unit="par")
        luva = luva_response.json()["item"]
        maria = new_resident(manager, "Maria Fictícia")
        joao = new_resident(manager, "João Fictício")
        for resident, chosen, quantity, at in (
            (maria, fralda, 1, "2026-12-07T08:00"),
            (maria, luva, 2, "2026-12-06T13:00"),
            (joao, fralda, 3, "2026-12-06T20:00"),
        ):
            response = use(manager, resident["id"], chosen["id"], quantity=quantity, usedAt=at)
            assert response.status_code == 201, response.text

        everything = closing(manager, "month=2026-12")
        assert everything["totals"]["total"] == {"quantity": 6, "valueCents": 1160}
        assert everything["categories"] == ["Fraldas", "Higiene"]
        assert everything["days"] == 31
        assert everything["byDay"] == [
            {"date": "2026-12-07", "quantity": 1, "valueCents": 260},
            {"date": "2026-12-06", "quantity": 5, "valueCents": 900},
        ]

        by_item = closing(manager, f"month=2026-12&item={fralda['id']}")
        assert [(r["residentName"], r["total"]["quantity"]) for r in by_item["rows"]] == [
            ("João Fictício", 3),
            ("Maria Fictícia", 1),
        ]
        # As categorias continuam as do mês inteiro: o filtro não esvazia a própria lista.
        assert by_item["categories"] == ["Fraldas", "Higiene"]

        by_category = closing(manager, "month=2026-12&category=Higiene")
        assert by_category["totals"]["total"] == {"quantity": 2, "valueCents": 120}
        assert by_category["rows"][0]["afternoon"] == {"quantity": 2, "valueCents": 120}

        by_resident = closing(manager, f"month=2026-12&resident={maria['id']}")
        assert by_resident["totals"]["total"]["quantity"] == 3

        day = manager.get(f"/api/supplies/closing/day?date=2026-12-06&resident={joao['id']}").json()
        assert [(u["residentName"], u["quantity"], u["valueCents"]) for u in day["uses"]] == [
            ("João Fictício", 3, 780)
        ]


def test_mes_sem_usos_e_mes_invalido(tmp_path):
    with started(tmp_path) as (app, _clock):
        manager = login(app, "gestora")
        empty = closing(manager, "month=2026-11")
        assert empty["rows"] == [] and empty["byDay"] == [] and empty["categories"] == []
        assert empty["totals"]["total"] == {"quantity": 0, "valueCents": 0}
        assert empty["days"] == 30
        bad = manager.get("/api/supplies/closing?month=2026-13")
        assert bad.status_code == 400
        assert bad.json() == {"error": "invalid-field", "field": "month", "reason": "bad-month"}
        caregiver = login(app, "cuidador")
        assert caregiver.get("/api/supplies/closing").status_code == 403
        assert caregiver.get("/api/supplies/closing/day?date=2026-12-07").status_code == 403


# Fase 5 (US4): correção e anulação além do contrato us4 (T023) ---------------------------------
def correct(client, use_id: str, **fields):
    return client.post(f"/api/supplies/uses/{use_id}/correct", json={"requestId": rid(), **fields})


def void(client, use_id: str, **fields):
    return client.post(f"/api/supplies/uses/{use_id}/void", json={"requestId": rid(), **fields})


def test_trocar_o_material_leva_o_preco_e_a_copia_do_novo(tmp_path):
    with started(tmp_path) as (app, _clock):
        nurse = login(app, "enfermeira")
        m = item(nurse, "Fralda M", 240)
        g = item(nurse, "Fralda G", 260)
        resident = new_resident(nurse)
        first = use(nurse, resident["id"], m["id"], quantity=2).json()["use"]
        fixed = correct(nurse, first["id"], itemId=g["id"])
        assert fixed.status_code == 200, fixed.text
        body = fixed.json()["use"]
        assert body["id"] != first["id"]
        assert body["item"]["name"] == "Fralda G"
        assert (body["quantity"], body["unitPriceCents"], body["valueCents"]) == (2, 260, 520)
        assert body["corrected"] is True
        assert body["usedAt"] == first["usedAt"]  # mantém a hora do uso


def test_correcao_sem_diferenca_nao_grava_e_anulacao_dupla_recusa(tmp_path):
    with started(tmp_path) as (app, _clock):
        nurse = login(app, "enfermeira")
        m = item(nurse, "Fralda M", 240)
        resident = new_resident(nurse)
        first = use(nurse, resident["id"], m["id"]).json()["use"]
        same = correct(nurse, first["id"], itemId=m["id"], quantity=1)
        assert same.status_code == 200
        assert same.json()["use"]["id"] == first["id"]

        voided = void(nurse, first["id"], reason="lançado em duplicidade")
        assert voided.status_code == 200, voided.text
        assert voided.json()["use"]["voided"] is True
        again = void(nurse, first["id"])
        assert again.status_code == 409 and again.json()["error"] == "use-changed"
        assert correct(nurse, first["id"], quantity=3).json()["error"] == "use-changed"
        # O anulado sai da aba e do total.
        tab_view = nurse.get(f"/api/supplies/residents/{resident['id']}").json()
        assert tab_view["uses"] == [] and tab_view["totals"] == []


def test_residente_arquivado_nao_recebe_uso_mas_corrige(tmp_path):
    with started(tmp_path) as (app, _clock):
        manager = login(app, "gestora")
        m = item(manager, "Fralda M", 240)
        resident = new_resident(manager)
        first = use(manager, resident["id"], m["id"]).json()["use"]
        archived = manager.post(
            f"/api/residents/{resident['id']}/archive",
            json={"requestId": rid(), "version": resident["version"]},
        )
        assert archived.status_code == 200, archived.text
        refused = use(manager, resident["id"], m["id"])
        assert refused.status_code == 409 and refused.json()["error"] == "resident-archived"
        fixed = correct(manager, first["id"], quantity=2)
        assert fixed.status_code == 200, fixed.text
        assert void(manager, fixed.json()["use"]["id"]).status_code == 200
