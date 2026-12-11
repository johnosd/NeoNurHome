"""Contratos travados de 015-variaveis-cuidado (servidor). Não editar: a implementação cumpre.

Interface HTTP pública mais a leitura `app.state.care.observations` (FR-026 não tem rota nesta
etapa), com os fakes em memória de 004/006/009/010/011/013 e os da 015. Formato em
contracts/variables-api.md; regras em logic/variables.md e logic/observations.md. Relógio:
`FakeClock` da 004, 2026-12-07 12:00 UTC = segunda-feira, 09:00 em São Paulo.
"""

import asyncio
import uuid
from contextlib import contextmanager
from datetime import UTC, datetime
from decimal import Decimal

from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.care import CareSettings
from app.care.variable_models import OutOfRange
from app.logs import LogsSettings
from app.main import create_app
from app.residents import ResidentsSettings
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.assignment_fakes_011 import InMemoryAssignmentStore
from tests.contracts.care_fakes_010 import InMemoryCareStore
from tests.contracts.logs_fakes_009 import InMemoryLogsStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage, InMemoryResidentsStore
from tests.contracts.task_note_fakes_013 import InMemoryLogsStore013
from tests.contracts.variable_fakes_015 import (
    InMemoryObservationStore,
    InMemoryObservedTaskStore,
    InMemoryVariableStore,
)

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"
NURSE = "Enfermeira Fictícia"
SINCE, UNTIL = datetime(2026, 12, 1, tzinfo=UTC), datetime(2027, 1, 1, tzinfo=UTC)
VITALS = {
    "temperature": "38.2",
    "heartRate": 72,
    "respiratoryRate": 16,
    "saturation": 97,
    "systolic": "120",
    "diastolic": "80",
}


@contextmanager
def started(tmp_path):
    accounts = InMemoryAccessStore()
    for username, role, name in (
        ("gestora", "gestor", "Gestora Fictícia"),
        ("enfermeira", "enfermeiro", NURSE),
        ("cuidador", "cuidador", "Ana Cuidadora"),
    ):
        accounts.seed_account(username, PASSWORD, full_name=name, role=role, must_change=False)
    residents = InMemoryResidentsStore()
    care = InMemoryCareStore()
    assignments = InMemoryAssignmentStore(care)
    tasks = InMemoryObservedTaskStore(care, assignments)
    variables = InMemoryVariableStore(care)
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
        residents=ResidentsSettings(store=residents, files=InMemoryFileStorage(), enabled=True),
        care=CareSettings(
            store=care,
            enabled=True,
            assignments=assignments,
            tasks=tasks,
            variables=variables,
            observations=InMemoryObservationStore(tasks, variables),
        ),
        logs=LogsSettings(
            store=InMemoryLogsStore013(
                InMemoryLogsStore(accounts, residents), care, residents, tasks
            )
        ),
    )
    with TestClient(app, headers={"Origin": ORIGIN}):
        yield app, clock


def rid() -> str:
    return str(uuid.uuid4())


def login(app, username: str) -> TestClient:
    client = TestClient(app, headers={"Origin": ORIGIN})
    response = client.post("/api/access/login", json={"username": username, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return client


def ok(response, status: int = 200) -> dict:
    assert response.status_code == status, response.text
    return response.json()


def variables(client: TestClient) -> dict[str, dict]:
    return {v["code"]: v for v in ok(client.get("/api/care/variables"))["variables"]}


def template(client: TestClient, name: str) -> dict:
    found = ok(client.get("/api/care/templates"))["templates"]
    return next(t for t in found if t["name"] == name)


def definition(item: dict, fields: list[dict] | None = None) -> dict:
    return {
        "name": item["name"],
        "description": item["description"],
        "fields": item["fields"] if fields is None else fields,
    }


def create(client: TestClient, name: str, fields: list[dict]):
    body = {"requestId": rid(), "definition": {"name": name, "fields": fields}}
    return client.post("/api/care/templates", json=body)


def save(client: TestClient, item: dict, fields: list[dict]):
    body = {
        "requestId": rid(),
        "version": item["version"],
        "definition": definition(item, fields),
    }
    return client.put(f"/api/care/templates/{item['id']}", json=body)


def edit_variable(client: TestClient, item: dict, **changes):
    content = {k: item[k] for k in ("name", "type", "unit", "min", "max", "options")} | changes
    return client.put(
        f"/api/care/variables/{item['code']}",
        json={"requestId": rid(), "version": item["version"], "variable": content},
    )


def link(client: TestClient, template_id: str, key: str, variable: str, **extra):
    return client.post(
        f"/api/care/templates/{template_id}/fields/{key}/link",
        json={"requestId": rid(), "variable": variable, **extra},
    )


def resident(client: TestClient, name: str) -> str:
    body = {"requestId": rid(), "data": {"name": name}}
    return ok(client.post("/api/residents", json=body), 201)["resident"]["id"]


def task(client: TestClient, resident_id: str, template_id: str) -> str:
    """Atividade pontual para agora: a forma mais curta de ter um atendimento aberto."""
    body = {
        "requestId": rid(),
        "residentId": resident_id,
        "templateId": template_id,
        "when": "now",
    }
    return ok(client.post("/api/care/tasks", json=body), 201)["task"]["id"]


def act(client: TestClient, task_id: str, action: str, **body):
    return client.post(
        f"/api/care/tasks/{task_id}/{action}",
        json={"requestId": body.pop("request", rid()), **body},
    )


def complete(client: TestClient, resident_id: str, template_id: str, values: dict) -> dict:
    task_id = task(client, resident_id, template_id)
    return ok(act(client, task_id, "complete", values=values))["task"]


def series(app, resident_id: str, variable: str) -> list:
    store = app.state.care.observations
    return asyncio.run(store.series(resident_id, variable, since=SINCE, until=UNTIL))


def saved(app, task_id: str) -> list:
    return asyncio.run(app.state.care.observations.for_task(task_id))


def test_us1_fr005_fr012_fr013_fr015_fr016_fr017_fr018_formularios_usam_variaveis(tmp_path):
    """US1: catálogo inicial uma vez; os modelos prontos apontam para a mesma variável; o campo
    herda tudo da variável; repetida, desativada ou desconhecida é recusada; perfis."""
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        body = ok(enfermeira.get("/api/care/variables"))
        assert body["permissions"] == {"canEdit": False}  # FR-005: consulta, não altera
        found = {v["code"]: v for v in body["variables"]}
        assert len(found) == 31 and all(v["version"] == 1 and v["active"] for v in found.values())
        temperature = found["temperatura"]
        assert (temperature["name"], temperature["type"], temperature["unit"]) == (
            "Temperatura",
            "decimal",
            "°C",
        )
        assert (temperature["min"], temperature["max"], temperature["usedBy"]) == (35, 36.9, 2)
        assert found["pressao_sistolica"]["name"] == "Pressão sistólica"
        assert {"urina_odor", "fezes_odor", "intercorrencias"} <= set(found)  # FR-013
        assert login(app, "cuidador").get("/api/care/variables").status_code == 403

        vitals, control = (template(enfermeira, n) for n in ("Sinais vitais", "Controle diário"))
        by_key = {f["key"]: f.get("variable") for f in vitals["fields"]}
        shared = {f["key"]: f.get("variable") for f in control["fields"] if f["key"] in by_key}
        assert by_key["temperature"] == "temperatura" and len(shared) == 5
        assert shared == {k: by_key[k] for k in shared}  # FR-015: a mesma nos dois
        assert (
            next(f for f in control["fields"] if f["key"] == "incidentNotes").get("variable")
            is None
        )

        # FR-017: o que vier do formulário para um campo de variável não vale; o resto vale.
        temp = {"key": "f-temp", "variable": "temperatura", "label": "Febre?", "max": 99}
        peso = {"key": "f-peso", "label": "Peso", "type": "decimal", "unit": "kg", "max": 90}
        made = ok(create(enfermeira, "Pesagem", [{**temp, "required": True}, peso]), 201)
        first, second = made["template"]["fields"]
        assert (first["label"], first["type"], first["unit"]) == ("Temperatura", "decimal", "°C")
        assert (first["min"], first["max"], first["required"]) == (35, 36.9, True)
        assert (second.get("variable"), second["label"], second["max"]) == (None, "Peso", 90)
        same = ok(save(enfermeira, made["template"], [{**first, "max": 50}, second]))
        assert same["changed"] is False  # a faixa é da variável: nada a salvar

        gestora = login(app, "gestora")
        path = "/api/care/variables/glicemia/deactivate"
        ok(gestora.post(path, json={"requestId": rid(), "version": 1}))
        for field, reason in (
            ({"key": "f-b", "variable": "temperatura"}, "duplicate-variable"),  # FR-018
            ({"key": "f-c", "variable": "nao_existe"}, "unknown-variable"),
            ({"key": "f-d", "variable": "glicemia"}, "inactive-variable"),  # FR-008
            ({**peso, "variable": "saturacao"}, "variable-changed"),  # a chave guarda o sentido
        ):
            keep = [f for f in (first, second) if f["key"] != field["key"]]
            refused = save(enfermeira, made["template"], [*keep, field])
            expected = {
                "error": "invalid-field",
                "field": f"fields.{len(keep)}.variable",
                "reason": reason,
            }
            assert refused.status_code == 400 and refused.json() == expected
        # A desativada continua valendo no modelo que já a usa.
        glicemia = template(enfermeira, "Glicemia")
        renamed = [{**f, "required": False} for f in glicemia["fields"]]
        assert ok(save(enfermeira, glicemia, renamed))["template"]["version"] == 2


def test_us2_fr021_fr022_fr023_fr024_fr025_sc001_cada_valor_vira_observacao(tmp_path):
    """US2: uma linha por valor, com a fotografia; a mesma série em dois modelos; múltipla escolha
    por alternativa; reenvio não duplica; correção substitui só o que mudou."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        ana = resident(enfermeira, "Ana Fictícia")
        vitals, control = (
            template(enfermeira, n)["id"] for n in ("Sinais vitais", "Controle diário")
        )
        first = task(enfermeira, ana, vitals)
        request = rid()
        for _ in range(5):  # SC-006
            ok(act(enfermeira, first, "complete", request=request, values=VITALS))
        assert len(saved(app, first)) == 6
        clock.advance(minutes=3)
        second = complete(
            enfermeira,
            ana,
            control,
            {
                "temperature": "36.4",
                "ateWell": False,
                "incidents": ["Febre", "Queda"],
                "incidentNotes": "Caiu da cadeira.",
            },
        )["id"]

        found = series(app, ana, "temperatura")  # SC-001 e SC-002: sem chave, versão ou modelo
        assert [(o.data.number, o.data.alert) for o in found] == [
            (Decimal("38.2"), "high"),
            (Decimal("36.4"), None),
        ]
        one = found[0]
        assert (one.data.unit, one.data.range_min, one.data.range_max) == (
            "°C",
            Decimal("35"),
            Decimal("36.9"),
        )
        assert (one.template_id, one.template_version) == (vitals, 1)
        assert (one.data.field_label, one.recorded_by_name) == ("Temperatura", NURSE)
        assert one.measured_at == one.recorded_at == datetime(2026, 12, 7, 12, 0, tzinfo=UTC)

        rows = [
            (o.data.variable, o.data.kind, o.data.text, o.data.flag) for o in saved(app, second)
        ]
        assert rows == [  # FR-023: vazios não gravam; `False` é um valor
            ("temperatura", "number", None, None),
            ("alimentou_bem", "yesno", None, False),
            ("intercorrencias", "option", "Febre", None),
            ("intercorrencias", "option", "Queda", None),
            (None, "text", "Caiu da cadeira.", None),
        ]

        skipped = task(enfermeira, ana, control)
        ok(act(enfermeira, skipped, "skip", reason="refused"))
        assert saved(app, skipped) == []

        clock.advance(minutes=10)
        version = ok(enfermeira.get(f"/api/care/tasks/{first}"))["task"]["version"]
        fixed = {"version": version, "values": {**VITALS, "temperature": "36.8"}}
        request = rid()
        for _ in range(2):
            ok(act(enfermeira, first, "correct", request=request, **fixed))
        found = series(app, ana, "temperatura")
        assert [o.data.number for o in found] == [Decimal("36.8"), Decimal("36.4")]
        assert found[0].measured_at == one.measured_at  # a medida continua no lugar da série
        assert found[0].recorded_at == datetime(2026, 12, 7, 12, 13, tzinfo=UTC)
        trail = saved(app, first)
        assert len(trail) == 7  # só a temperatura ganhou linha nova
        replaced = [o for o in trail if o.superseded_at is not None]
        assert [(o.data.number, o.superseded_by_name) for o in replaced] == [
            (Decimal("38.2"), NURSE)
        ]


def test_us3_fr005_fr006_fr007_fr009_fr010_fr019_sc008_gestor_mantem_as_variaveis(tmp_path):
    """US3: criar e editar com versão; tipo, unidade e alternativas presos depois do uso; a faixa
    nova vale já, sem versão do modelo e sem mexer no que foi gravado; só o gestor."""
    with started(tmp_path) as (app, clock):
        gestora, enfermeira = login(app, "gestora"), login(app, "enfermeira")
        for client in (enfermeira, login(app, "cuidador")):  # Constitution I: antes do corpo
            for method, path in (
                ("POST", ""),
                ("PUT", "/temperatura"),
                ("POST", "/temperatura/deactivate"),
            ):
                denied = client.request(method, f"/api/care/variables{path}", content=b"{quebrado")
                assert denied.status_code == 403 and denied.json() == {"error": "forbidden"}

        content = {"name": "  Peso corporal ", "type": "decimal", "unit": "kg"}
        body = {"requestId": rid(), "variable": content}
        peso = ok(gestora.post("/api/care/variables", json=body), 201)["variable"]
        assert (peso["code"], peso["name"], peso["used"]) == (
            "peso_corporal",
            "Peso corporal",
            False,
        )
        assert (
            ok(gestora.post("/api/care/variables", json=body))["variable"]["code"] == peso["code"]
        )
        again = {"requestId": rid(), "variable": {**content, "name": "PESO corporal"}}
        taken = gestora.post("/api/care/variables", json=again)
        assert taken.status_code == 409 and taken.json() == {"error": "name-taken"}
        unused = ok(edit_variable(gestora, peso, name="Peso", unit="g"))[
            "variable"
        ]  # sem uso: pode
        assert (unused["code"], unused["unit"], unused["version"]) == ("peso_corporal", "g", 2)
        stale = edit_variable(gestora, peso, max=80)
        assert stale.status_code == 409
        assert stale.json() == {"error": "variable-changed", "version": 2}

        ana = resident(enfermeira, "Ana Fictícia")
        vitals = template(enfermeira, "Sinais vitais")
        before = complete(enfermeira, ana, vitals["id"], VITALS)
        assert before["record"]["alerts"] == {"temperature": "high"}
        opened = task(enfermeira, ana, vitals["id"])  # aberto ANTES da mudança

        temperature = variables(gestora)["temperatura"]
        for change, field in (({"type": "integer", "max": 37}, "type"), ({"unit": "°F"}, "unit")):
            refused = edit_variable(gestora, temperature, **change)
            assert refused.status_code == 409
            assert refused.json() == {"error": "variable-in-use", "field": field}
        changed = ok(edit_variable(gestora, temperature, max="38,5"))["variable"]
        assert (changed["max"], changed["version"]) == (38.5, 2)
        assert ok(edit_variable(gestora, changed))["changed"] is False

        clock.advance(minutes=5)
        shown = ok(enfermeira.get(f"/api/care/tasks/{opened}"))["task"]["fields"][0]
        assert shown["max"] == 38.5  # FR-019
        after = ok(act(enfermeira, opened, "complete", values=VITALS))["task"]
        assert after["record"]["alerts"] == {}
        assert template(enfermeira, "Sinais vitais")["version"] == 1
        fixed = {"version": before["version"], "values": {**VITALS, "heartRate": 80}}
        kept = ok(act(enfermeira, before["id"], "correct", **fixed))["task"]
        assert kept["record"]["alerts"] == {"temperature": "high"}  # valor não corrigido: intacto
        assert [(o.data.alert, o.data.range_max) for o in series(app, ana, "temperatura")] == [
            ("high", Decimal("36.9")),
            (None, Decimal("38.5")),
        ]

        mobility = variables(gestora)["mobilidade"]
        labels = [o["label"] for o in mobility["options"]]
        dropped = edit_variable(gestora, mobility, options=mobility["options"][1:])
        assert dropped.json() == {"error": "variable-in-use", "field": "options"}
        options = [{"label": "Muletas", "active": True}] + [
            {"label": label, "active": label != "Andador"} for label in labels
        ]
        ok(edit_variable(gestora, mobility, options=options))
        field = template(enfermeira, "Mobilidade e auxílio")["fields"][0]
        assert field["options"] == ["Muletas", "Deambula", "Cadeirante", "Acamado(a)"]

        versions = ok(gestora.get("/api/care/variables/temperatura/versions"))["versions"]
        assert [(v["number"], v["actorName"]) for v in versions] == [
            (2, "Gestora Fictícia"),
            (1, "Sistema"),
        ]
        events = ok(gestora.get("/api/logs?kind=care&limit=200"))["events"]
        types = [e["type"] for e in events if e["type"].startswith("variable_")]
        assert types == ["variable_updated"] * 3 + ["variable_created"]


def test_us4_fr028_fr029_fr030_ligar_campo_livre_traz_o_historico(tmp_path):
    """US4: o vínculo junta o histórico à série sem mudar o registro; refazer substitui; recusa
    incompatível, unidade sem confirmar, repetida e quem não é gestor."""
    with started(tmp_path) as (app, clock):
        gestora, enfermeira = login(app, "gestora"), login(app, "enfermeira")
        fields = [
            {"key": "f-peso", "label": "Peso do dia", "type": "integer"},
            {"key": "f-temp", "variable": "temperatura"},
            {"key": "f-obs", "label": "Notas", "type": "text"},
        ]
        made = ok(create(enfermeira, "Pesagem", fields), 201)["template"]
        ana = resident(enfermeira, "Ana Fictícia")
        old = complete(enfermeira, ana, made["id"], {"f-peso": 61, "f-temp": "36.5"})
        record = saved(app, old["id"])
        for name, code in (("Peso", "peso"), ("Massa", "massa")):
            content = {"name": name, "type": "decimal", "unit": "kg", "max": 60}
            body = {"requestId": rid(), "variable": content}
            created = ok(gestora.post("/api/care/variables", json=body), 201)["variable"]
            assert created["code"] == code
        assert series(app, ana, "peso") == []

        assert link(enfermeira, made["id"], "f-peso", "peso").status_code == 403
        for key, variable, reason in (
            ("f-peso", "peso", "unit-unconfirmed"),
            ("f-peso", "evacuou", "type"),
            ("f-peso", "temperatura", "duplicate"),
            ("f-temp", "peso", "not-free"),
        ):
            refused = link(gestora, made["id"], key, variable)
            assert refused.status_code == 409, reason
            assert refused.json() == {"error": "link-refused", "reason": reason}
        assert link(gestora, made["id"], "f-nada", "peso").status_code == 404

        linked = ok(link(gestora, made["id"], "f-peso", "massa", unitConfirmed=True))["template"]
        assert linked["version"] == 1 and linked["fields"][0]["variable"] == "massa"
        clock.advance(minutes=1)
        complete(enfermeira, ana, made["id"], {"f-peso": 62, "f-temp": "36.6"})
        assert [o.data.number for o in series(app, ana, "massa")] == [61, 62]
        # Refazer: a série inteira muda de variável, inclusive o gravado com o vínculo antigo.
        ok(link(gestora, made["id"], "f-peso", "peso", unitConfirmed=True))
        assert [o.data.number for o in series(app, ana, "peso")] == [61, 62]
        assert series(app, ana, "massa") == []
        assert saved(app, old["id"]) == record  # FR-029: o original não muda
        assert ok(enfermeira.get(f"/api/care/tasks/{old['id']}"))["task"]["record"] == old["record"]

        newest = ok(gestora.get("/api/logs?kind=care&limit=1"))["events"][0]
        assert newest["type"] == "variable_linked" and newest["template"]["name"] == "Pesagem"


def test_fr026_fr027_sc003_sc004_remover_campo_preserva_a_serie_e_a_contagem(tmp_path):
    """O caso do usuário: tirar o campo do formulário não apaga nada; a consulta traz os valores
    até a última vez. Contagem por residente distinto, não por medida."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        ana, rui, eva = (resident(enfermeira, f"{n} Fictício") for n in ("Ana", "Rui", "Eva"))
        vitals = template(enfermeira, "Sinais vitais")
        for who, systolic in ((ana, "150"), (ana, "160"), (rui, "141"), (eva, "140"), (eva, "80")):
            complete(enfermeira, who, vitals["id"], {**VITALS, "systolic": systolic})
            clock.advance(minutes=1)
        store = app.state.care.observations

        def count(since, until):
            return asyncio.run(store.out_of_range("pressao_sistolica", since=since, until=until))

        assert count(SINCE, UNTIL) == OutOfRange(high=2, low=1)  # 140 é o limite: não alerta
        start = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)
        assert count(start, start.replace(minute=2)) == OutOfRange(high=1, low=0)  # fim exclusivo

        before = series(app, ana, "frequencia_cardiaca")
        kept = [f for f in vitals["fields"] if f["key"] != "heartRate"]
        updated = ok(save(enfermeira, vitals, kept))["template"]
        assert updated["version"] == 2
        values = {k: v for k, v in VITALS.items() if k != "heartRate"}
        complete(enfermeira, ana, vitals["id"], values)
        assert series(app, ana, "frequencia_cardiaca") == before and len(before) == 2
        assert len(series(app, ana, "temperatura")) == 3

        # Recriar o campo com outra chave continua a MESMA série.
        again = [*updated["fields"], {"key": "f-fc", "variable": "frequencia_cardiaca"}]
        assert ok(save(enfermeira, updated, again))["template"]["version"] == 3
        complete(enfermeira, ana, vitals["id"], {**values, "f-fc": 90})
        assert [o.data.number for o in series(app, ana, "frequencia_cardiaca")] == [72, 72, 90]
