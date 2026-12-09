"""Rotas `/api/care` (010): entrada inválida, 422 sem eco e limites. Complementa o contrato travado.

Usa o mesmo app com fakes em memória do contrato (importa só os auxiliares de montagem).
"""

from datetime import UTC, datetime

import pytest

from app.care.models import CareEvent, CareEventRecord
from tests.contracts.test_010_catalogo_cuidados import login, rid, started


def definition(**changes):
    base = {"name": "Curativo", "fields": [{"key": "a", "label": "Local", "type": "text"}]}
    return {**base, **changes}


def field(**changes):
    return {"key": "a", "label": "Local", "type": "text", **changes}


@pytest.fixture
def nurse(tmp_path):
    with started(tmp_path) as (app, _care):
        yield login(app, "enfermeira")


def create(client, body):
    return client.post("/api/care/templates", json=body)


@pytest.mark.parametrize("request_id", ["nao-e-uuid", "", "12345678-1234-1234-1234-12345678901"])
def test_request_id_invalido_e_400_com_o_campo(nurse, request_id):
    response = create(nurse, {"requestId": request_id, "definition": definition()})
    assert response.status_code == 400
    assert response.json() == {"error": "invalid-field", "field": "requestId", "reason": "invalid"}


@pytest.mark.parametrize(
    "body",
    [
        {"definition": definition()},  # sem requestId
        {"requestId": rid()},  # sem definição
        {"requestId": rid(), "definition": "texto"},  # definição que não é objeto
        {"requestId": 12, "definition": definition()},  # requestId que não é texto
        {"requestId": "x" * 65, "definition": definition()},  # maior que o limite do corpo
    ],
)
def test_corpo_malformado_e_422_sem_eco_da_entrada(nurse, body):
    response = create(nurse, body)
    assert response.status_code == 422
    assert response.headers["cache-control"] == "no-store"
    # Nada do que foi enviado volta na resposta (sem `input`, sem o valor).
    assert "input" not in response.text
    assert "x" * 65 not in response.text


def test_json_que_nao_e_json_e_422_sem_eco(nurse):
    response = nurse.post(
        "/api/care/templates",
        content='{"requestId": "segredo-123"',
        headers={"content-type": "application/json"},
    )
    assert response.status_code == 422
    assert "segredo-123" not in response.text


@pytest.mark.parametrize(
    ("body", "where"),
    [
        (definition(name="n" * 100), None),
        (definition(description="d" * 500), None),
        (definition(fields=[field(group="g" * 80)]), None),
        (definition(fields=[field(unit="u" * 30)]), None),
        (definition(fields=[field(label="l" * 100)]), None),
        (definition(name="n" * 101), "name"),
        (definition(description="d" * 501), "description"),
        (definition(fields=[field(group="g" * 81)]), "fields.0.group"),
        (definition(fields=[field(unit="u" * 31)]), "fields.0.unit"),
        (definition(fields=[field(label="l" * 101)]), "fields.0.label"),
    ],
)
def test_limites_de_tamanho_no_valor_exato(nurse, body, where):
    response = create(nurse, {"requestId": rid(), "definition": body})
    if where is None:
        assert response.status_code == 201, response.text
    else:
        assert response.status_code == 400
        assert response.json()["field"] == where
        assert response.json()["reason"] == "too-long"


def test_limite_de_40_campos_e_de_30_alternativas(nurse):
    forty = [field(key=f"k{i}", label=f"Campo {i}") for i in range(40)]
    assert (
        create(nurse, {"requestId": rid(), "definition": definition(fields=forty)}).status_code
        == 201
    )
    over = [field(key=f"k{i}", label=f"Campo {i}") for i in range(41)]
    response = create(
        nurse, {"requestId": rid(), "definition": definition(name="Outro", fields=over)}
    )
    assert (response.status_code, response.json()["reason"]) == (400, "too-many-fields")

    thirty = [f"Opção {i}" for i in range(30)]
    ok = create(
        nurse,
        {
            "requestId": rid(),
            "definition": definition(name="Escolha", fields=[field(type="single", options=thirty)]),
        },
    )
    assert ok.status_code == 201
    bad = create(
        nurse,
        {
            "requestId": rid(),
            "definition": definition(
                name="Escolha demais", fields=[field(type="single", options=[*thirty, "Opção 30"])]
            ),
        },
    )
    assert (bad.status_code, bad.json()["reason"]) == (400, "options-count")


def test_o_erro_nao_devolve_o_valor_digitado(nurse):
    secret = "valor-que-nao-pode-voltar"
    response = create(
        nurse,
        {"requestId": rid(), "definition": definition(fields=[field(type="integer", min=secret)])},
    )
    assert response.status_code == 400
    assert secret not in response.text


def test_logs_com_o_modulo_desligado_nao_traz_eventos_de_cuidados(tmp_path):
    with started(tmp_path, care_enabled=False) as (app, care):
        event = CareEvent(
            "template_created", datetime(2026, 12, 9, tzinfo=UTC), None, "Sistema", "x", "X", 1
        )
        care.events.append(CareEventRecord(1, event))
        manager = login(app, "gestora")
        assert manager.get("/api/care/templates").status_code == 503
        found = manager.get("/api/logs?limit=200").json()["events"]
        assert all(e["kind"] != "care" for e in found)
        assert manager.get("/api/logs?kind=care").json()["events"] == []
