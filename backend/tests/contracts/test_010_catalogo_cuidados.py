"""Contratos travados de 010-catalogo-cuidados (servidor). Não editar: a implementação cumpre.

Só a interface HTTP pública, com os fakes em memória do acesso (004), dos residentes (006), dos
logs (009) e do catálogo (010). Formato em contracts/care-api.md; regras em logic/catalog.md.
"""

import uuid
from contextlib import contextmanager

from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.care import CareSettings
from app.logs import LogsSettings
from app.main import create_app
from app.residents import ResidentsSettings
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.care_fakes_010 import InMemoryCareStore, InMemoryLogsStore010
from tests.contracts.logs_fakes_009 import InMemoryLogsStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage, InMemoryResidentsStore

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"
SEED_NAMES = {
    "Sinais vitais",
    "Mobilidade e auxílio",
    "Higiene, pele e unhas",
    "Eliminações",
    "Sono e repouso",
    "Evolução diária",
    "Hidratação assistida",
    "Glicemia",
    "Nutrição",
    "Controle diário",
}


def build(tmp_path, *, care_enabled: bool = True):
    accounts = InMemoryAccessStore()
    for username, role in (
        ("gestora", "gestor"),
        ("enfermeira", "enfermeiro"),
        ("cuidador", "cuidador"),
    ):
        accounts.seed_account(username, PASSWORD, role=role, must_change=False)
    residents = InMemoryResidentsStore()
    care = InMemoryCareStore()
    static = tmp_path / "dist"
    static.mkdir(exist_ok=True)
    app = create_app(
        stage="preview",
        static_dir=static,
        access=AccessSettings(
            store=accounts,
            clock=FakeClock(),
            password_log_n=4,
            cookie_secure=False,
            allowed_origins=(ORIGIN,),
        ),
        residents=ResidentsSettings(store=residents, files=InMemoryFileStorage(), enabled=True),
        care=CareSettings(store=care, enabled=care_enabled),
        logs=LogsSettings(store=InMemoryLogsStore010(InMemoryLogsStore(accounts, residents), care)),
    )
    return app, care


@contextmanager
def started(tmp_path, *, care_enabled: bool = True):
    """Roda a partida (lifespan) do app, como nos contratos da 009."""
    app, care = build(tmp_path, care_enabled=care_enabled)
    with TestClient(app, headers={"Origin": ORIGIN}):
        yield app, care


def login(app, username: str) -> TestClient:
    client = TestClient(app, headers={"Origin": ORIGIN})
    response = client.post("/api/access/login", json={"username": username, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return client


def rid() -> str:
    return str(uuid.uuid4())


def templates(client: TestClient) -> list[dict]:
    response = client.get("/api/care/templates")
    assert response.status_code == 200, response.text
    return response.json()["templates"]


def by_name(client: TestClient, name: str) -> dict:
    return next(t for t in templates(client) if t["name"] == name)


def as_definition(template: dict) -> dict:
    return {
        "name": template["name"],
        "description": template["description"],
        "fields": template["fields"],
    }


def create(client: TestClient, definition: dict, request_id: str | None = None):
    return client.post(
        "/api/care/templates", json={"requestId": request_id or rid(), "definition": definition}
    )


def test_us1_fr002_fr004_fr033_fr034_sc002_catalogo_nasce_com_os_10_modelos_para_todos_os_perfis(
    tmp_path,
):
    with started(tmp_path) as (app, _):
        cuidador = login(app, "cuidador")
        assert cuidador.get("/api/access/me").json()["modules"] == {"care": True}

        body = cuidador.get("/api/care/templates").json()
        assert body["permissions"] == {"canEdit": False}  # FR-004: cuidador só consulta
        found = body["templates"]
        assert {t["name"] for t in found} == SEED_NAMES and len(found) == 10
        assert all(t["version"] == 1 and t["builtIn"] and t["active"] for t in found)
        assert all(t["canDelete"] is False for t in found)  # quem não edita não exclui

        vitals = next(t for t in found if t["name"] == "Sinais vitais")
        shape = [
            (f["label"], f["type"], f["unit"], f["group"], f["min"], f["max"], f["required"])
            for f in vitals["fields"]
        ]
        assert shape == [  # FR-034 item 1, na ordem; FR 12 a 20 e "FC" (clarificações da spec)
            ("Temperatura", "decimal", "°C", None, 35, 36.9, True),
            ("Frequência cardíaca (FC)", "integer", "bpm", None, 60, 100, True),
            ("Frequência respiratória (FR)", "integer", "resp/min", None, 12, 20, True),
            ("Saturação", "integer", "%", None, 91, 100, True),
            ("Sistólica", "decimal", "mmHg", "Pressão arterial", 90, 140, True),
            ("Diastólica", "decimal", "mmHg", "Pressão arterial", 60, 90, True),
        ]
        control = next(t for t in found if t["name"] == "Controle diário")
        incidents = next(f for f in control["fields"] if f["label"] == "Intercorrências")
        assert incidents["type"] == "multiple"
        assert incidents["options"] == [
            "Febre",
            "Vômito",
            "Assadura",
            "Lesão",
            "Queda",
            "Removido para P.S.",
        ]

        # Uma única vez: novas leituras, por outro perfil, não duplicam (FR-033).
        enfermeira = login(app, "enfermeira")
        again = enfermeira.get("/api/care/templates").json()
        assert again["permissions"] == {"canEdit": True}
        assert sorted(t["id"] for t in again["templates"]) == sorted(t["id"] for t in found)

    # FR-002: módulo desligado não funciona e o menu fica desativado.
    with started(tmp_path, care_enabled=False) as (off, _):
        gestora = login(off, "gestora")
        assert gestora.get("/api/access/me").json()["modules"] == {"care": False}
        response = gestora.get("/api/care/templates")
        assert response.status_code == 503 and response.json() == {"error": "care-unavailable"}


def test_us1_ac5_fr004_constitution_i_cuidador_nao_altera_e_a_api_exige_sessao_e_origem(tmp_path):
    with started(tmp_path) as (app, _):
        assert TestClient(app).get("/api/care/templates").status_code == 401
        cuidador = login(app, "cuidador")
        vitals = by_name(cuidador, "Sinais vitais")
        path = f"/api/care/templates/{vitals['id']}"
        attempts = [
            create(
                cuidador,
                {"name": "Curativo", "fields": [{"key": "a", "label": "Local", "type": "text"}]},
            ),
            cuidador.put(
                path, json={"requestId": rid(), "version": 1, "definition": as_definition(vitals)}
            ),
            cuidador.post(f"{path}/deactivate", json={"requestId": rid()}),
            cuidador.post(f"{path}/delete", json={"requestId": rid()}),
        ]
        for response in attempts:
            assert response.status_code == 403, response.text
            assert response.json() == {"error": "forbidden"}

        gestora = login(app, "gestora")
        response = gestora.post(
            f"{path}/deactivate", json={"requestId": rid()}, headers={"Origin": "https://evil.test"}
        )
        assert response.status_code == 403 and response.json() == {"error": "origin-not-allowed"}

        after = templates(gestora)
        assert len(after) == 10
        assert by_name(gestora, "Sinais vitais") == {**vitals, "canDelete": True}  # nada mudou


def test_us2_fr010_fr011_fr012_fr013_fr014_fr015_criar_modelo_com_8_tipos_e_recusar_o_invalido(
    tmp_path,
):
    with started(tmp_path) as (app, _):
        enfermeira = login(app, "enfermeira")
        fields = [
            {"key": "f-local", "label": "Local", "type": "text", "min": 1, "max": 5},
            {"key": "f-desc", "label": "Descrição", "type": "textarea"},
            {
                "key": "f-gazes",
                "label": "Gazes",
                "type": "integer",
                "unit": "un",
                "min": 0,
                "max": 10,
                "options": ["a", "b"],
            },
            {
                "key": "f-temp",
                "label": "Temperatura",
                "type": "decimal",
                "unit": "°C",
                "min": 35,
                "max": 37.5,
                "required": True,
            },
            {
                "key": "f-aspecto",
                "label": "Aspecto",
                "type": "single",
                "options": ["Limpo", "Com secreção"],
            },
            {
                "key": "f-sinais",
                "label": "Sinais",
                "type": "multiple",
                "group": "Observação",
                "options": ["Dor", "Odor", "Febre"],
            },
            {"key": "f-trocado", "label": "Curativo trocado", "type": "yesno"},
            {"key": "f-hora", "label": "Horário", "type": "time"},
        ]
        request_id = rid()
        response = create(
            enfermeira,
            {"name": "  Curativo  ", "description": "Troca diária", "fields": fields},
            request_id,
        )
        assert response.status_code == 201, response.text
        made = response.json()["template"]
        assert (made["name"], made["version"], made["active"], made["builtIn"]) == (
            "Curativo",
            1,
            True,
            False,
        )
        assert [f["key"] for f in made["fields"]] == [f["key"] for f in fields]
        assert [f["type"] for f in made["fields"]] == [
            "text",
            "textarea",
            "integer",
            "decimal",
            "single",
            "multiple",
            "yesno",
            "time",
        ]
        local, _, gazes, temp, aspect, signs, swapped, _ = made["fields"]
        assert (local["min"], local["max"]) == (None, None)  # FR-015: faixa só em número
        assert gazes["options"] == [] and swapped["options"] == []  # alternativas só em escolha
        assert (temp["min"], temp["max"], temp["required"], temp["unit"]) == (35, 37.5, True, "°C")
        assert aspect["options"] == ["Limpo", "Com secreção"] and signs["group"] == "Observação"
        assert local["unit"] is None and local["group"] is None and local["required"] is False

        replay = create(
            enfermeira, {"name": "Curativo", "fields": fields}, request_id
        )  # duplo toque
        assert replay.status_code == 200 and replay.json()["template"]["id"] == made["id"]

        def field(**extra):
            return {"key": "a", "label": "Campo", **extra}

        invalid = [
            (
                {"name": " sinais VÍTAIS ", "fields": [field(type="text")]},
                409,
                {"error": "name-taken"},
            ),
            (
                {"name": "  ", "fields": [field(type="text")]},
                400,
                {"field": "name", "reason": "required"},
            ),
            (
                {"name": "X1", "fields": [field(type="integer", min=10, max=5)]},
                400,
                {"field": "fields.0.min", "reason": "min-max"},
            ),
            (
                {"name": "X2", "fields": [field(type="integer", min=1.5)]},
                400,
                {"field": "fields.0.min", "reason": "not-integer"},
            ),
            (
                {"name": "X3", "fields": [field(type="decimal", max=36.955)]},
                400,
                {"field": "fields.0.max", "reason": "decimal-places"},
            ),
            (
                {"name": "X4", "fields": [field(type="single", options=["Só uma"])]},
                400,
                {"field": "fields.0.options", "reason": "options-count"},
            ),
            (
                {"name": "X5", "fields": [field(type="multiple", options=["Lesão", " lesao "])]},
                400,
                {"field": "fields.0.options", "reason": "option-duplicate"},
            ),
            (
                {"name": "X6", "fields": [field(type="text"), field(type="text")]},
                400,
                {"field": "fields.1.key", "reason": "duplicate-key"},
            ),
            (
                {
                    "name": "X7",
                    "fields": [{**field(type="text"), "key": f"k{i}"} for i in range(41)],
                },
                400,
                {"field": "fields", "reason": "too-many-fields"},
            ),
            ({"name": "X8", "fields": []}, 400, {"field": "fields", "reason": "no-fields"}),
        ]
        for definition, status, expected in invalid:
            response = create(enfermeira, definition)
            assert response.status_code == status, (definition["name"], response.text)
            body = response.json()
            assert {key: body.get(key) for key in expected} == expected, (definition["name"], body)
            if status == 400:
                assert body["error"] == "invalid-field"
        assert len(templates(enfermeira)) == 11  # nada inválido foi gravado


def test_us3_fr026_fr027_fr028_fr031_constitution_v_nova_versao_preserva_a_anterior_sem_duplicar(
    tmp_path,
):
    with started(tmp_path) as (app, _):
        gestora = login(app, "gestora")
        vitals = by_name(gestora, "Sinais vitais")
        path = f"/api/care/templates/{vitals['id']}"

        same = gestora.put(
            path, json={"requestId": rid(), "version": 1, "definition": as_definition(vitals)}
        )
        assert same.status_code == 200, same.text
        assert (
            same.json()["changed"] is False and same.json()["template"]["version"] == 1
        )  # sem mudança

        fields = [dict(f) for f in vitals["fields"]]
        saturation = next(f for f in fields if f["label"] == "Saturação")
        saturation["min"] = 92
        fields = fields[1:] + fields[:1]  # Temperatura vai para o fim
        edit = {
            "requestId": rid(),
            "version": 1,
            "definition": {**as_definition(vitals), "fields": fields},
        }
        saved = gestora.put(path, json=edit)
        assert saved.status_code == 200, saved.text
        assert saved.json()["changed"] is True and saved.json()["template"]["version"] == 2
        assert (
            gestora.put(path, json=edit).json()["template"]["version"] == 2
        )  # reenvio: sem versão 3

        stale = gestora.put(path, json={**edit, "requestId": rid()})  # baseado na versão 1
        assert stale.status_code == 409 and stale.json() == {
            "error": "template-changed",
            "version": 2,
        }

        versions = gestora.get(f"{path}/versions").json()["versions"]
        assert [v["number"] for v in versions] == [2, 1]
        assert [v["actorName"] for v in versions] == ["Gestora", "Sistema"]
        assert (
            versions[0]["summary"]["changed"] == ["Saturação"]
            and versions[0]["summary"]["reordered"] is True
        )
        assert versions[0]["summary"]["added"] == [] and versions[0]["summary"]["removed"] == []

        first = gestora.get(f"{path}/versions/1").json()["version"]["definition"]["fields"]
        assert first == vitals["fields"]  # a versão 1 continua íntegra
        current = gestora.get(path).json()["template"]["fields"]
        assert current[-1]["label"] == "Temperatura"
        assert {f["key"] for f in current} == {f["key"] for f in first}  # FR-027: mesma identidade


def test_us4_us5_fr029_fr030_fr032_desativar_excluir_so_sem_uso_e_tudo_em_logs(tmp_path):
    with started(tmp_path) as (app, care):
        enfermeira = login(app, "enfermeira")
        draft = {"name": "Curativo", "fields": [{"key": "a", "label": "Local", "type": "text"}]}
        made = create(enfermeira, draft).json()["template"]
        path = f"/api/care/templates/{made['id']}"

        off = enfermeira.post(f"{path}/deactivate", json={"requestId": rid()})
        assert off.status_code == 200 and off.json()["template"]["active"] is False
        assert (
            enfermeira.post(f"{path}/deactivate", json={"requestId": rid()}).status_code == 200
        )  # já estava
        listed = by_name(enfermeira, "Curativo")
        assert (
            listed["active"] is False and listed["version"] == 1
        )  # continua consultável, sem versão
        on = enfermeira.post(f"{path}/activate", json={"requestId": rid()}).json()["template"]
        assert on["active"] is True and on["version"] == 1

        vitals = by_name(enfermeira, "Sinais vitais")
        care.mark_used(vitals["id"])
        assert by_name(enfermeira, "Sinais vitais")["canDelete"] is False
        blocked = enfermeira.post(
            f"/api/care/templates/{vitals['id']}/delete", json={"requestId": rid()}
        )
        assert blocked.status_code == 409 and blocked.json() == {"error": "template-in-use"}

        delete_id = rid()
        deleted = enfermeira.post(f"{path}/delete", json={"requestId": delete_id})
        assert deleted.status_code == 200 and deleted.json() == {"deleted": True}
        assert (
            enfermeira.post(f"{path}/delete", json={"requestId": delete_id}).status_code == 200
        )  # reenvio
        assert enfermeira.get(path).status_code == 404
        assert "Curativo" not in {t["name"] for t in templates(enfermeira)}
        assert create(enfermeira, {**draft, "name": "curativo"}).status_code == 201  # nome liberado

        gestora = login(app, "gestora")
        assert enfermeira.get("/api/logs").status_code == 403  # Logs continua só do gestor
        events = gestora.get("/api/logs?kind=care&limit=200").json()["events"]
        assert events and {e["kind"] for e in events} == {"care"}
        first = [e for e in events if e["template"]["id"] == made["id"]]
        assert [e["type"] for e in first] == [
            "template_deleted",
            "template_activated",
            "template_deactivated",
            "template_created",
        ]
        assert {e["actor"]["name"] for e in first} == {"Enfermeira"}
        assert {e["template"]["name"] for e in first} == {"Curativo"}
        assert (
            events[0]["type"] == "template_created" and events[0]["template"]["name"] == "curativo"
        )
        seeded = [e for e in events if e["actor"]["name"] == "Sistema"]
        assert len(seeded) == 10 and {e["type"] for e in seeded} == {"template_created"}
        assert any(e["kind"] == "care" for e in gestora.get("/api/logs?limit=200").json()["events"])
