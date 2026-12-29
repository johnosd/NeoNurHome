"""019: casos pela API, com o mesmo aparato (travado) dos contratos."""

from tests.contracts.test_019_relatorio_residente import (
    MONDAY,
    login,
    new_resident,
    ok,
    report,
    rid,
    started,
    table,
    texts,
)


def assess(client, resident_id):
    body = {"requestId": rid(), "assessedOn": MONDAY, "data": {"vitals": {"weight": "58.4"}}}
    ok(client.post(f"/api/residents/{resident_id}/assessments", json=body), 201)


def test_avaliacao_entra_e_some_quando_o_perfil_nao_a_ve(tmp_path):
    with started(tmp_path) as (app, _clock, _events):
        gestora = login(app, "gestora")
        enfermeira = login(app, "enfermeira")
        maria = new_resident(enfermeira)
        assess(enfermeira, maria)
        assert "58,4" in str(texts(table(report(enfermeira, maria), "measures", "measures")))

        rule = {
            "requestId": rid(),
            "role": "enfermeiro",
            "item": "nursingAssessment",
            "visible": False,
        }
        changed = gestora.put("/api/residents/visibility", json=rule)
        assert changed.status_code == 200, changed.text
        assert report(enfermeira, maria)["empty"] is True


def test_busca_acha_arquivado_por_prontuario_e_opcoes(tmp_path):
    with started(tmp_path) as (app, _clock, _events):
        gestora = login(app, "gestora")
        maria = new_resident(gestora)
        version = ok(gestora.get(f"/api/residents/{maria}"))["resident"]["version"]
        body = {"requestId": rid(), "version": version}
        ok(gestora.post(f"/api/residents/{maria}/archive", json=body))
        found = ok(gestora.get("/api/reports/residents", params={"q": "1"}))["residents"]
        assert [(r["id"], r["archived"]) for r in found] == [(maria, True)]
        options = ok(gestora.get("/api/reports/options"))
        assert options["today"] == MONDAY and options["shifts"] == []
        assert [b["key"] for b in options["blocks"]][0] == "highlights"
        assert gestora.get("/api/reports/residents/x?from=a&to=b").status_code == 400
