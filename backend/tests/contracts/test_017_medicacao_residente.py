"""Contratos travados de 017-medicacao-residente (servidor). Não editar: a implementação cumpre.

Só a interface HTTP pública, com os fakes em memória de 004/006/009/010/011/012/013 e os da 017
(`medication_fakes_017.py`). Formato em contracts/medication-api.md; regras em logic/lifecycle.md
e logic/doses.md. Relógio: `FakeClock` da 004, 2026-12-07 12:00 UTC = segunda-feira, 09:00 em
São Paulo. Sessões expiram com 30 minutos parados: depois de cada avanço longo, entra-se de novo.
"""

import uuid
from contextlib import contextmanager

from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.care import CareSettings
from app.logs import LogsSettings
from app.main import create_app
from app.medication import MedicationSettings
from app.residents import ResidentsSettings
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.assignment_fakes_011 import InMemoryAssignmentStore
from tests.contracts.care_fakes_010 import InMemoryCareStore
from tests.contracts.logs_fakes_009 import InMemoryLogsStore
from tests.contracts.medication_fakes_017 import InMemoryDoseTaskStore, InMemoryMedicationStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage, InMemoryResidentsStore
from tests.contracts.task_note_fakes_013 import InMemoryLogsStore013

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"
TODAY = "2026-12-07"  # segunda
TOMORROW = "2026-12-08"
LOSARTANA = {
    "name": "Losartana potássica",
    "strength": "50 mg",
    "form": "comprimido",
    "route": "oral",
    "dose": "1 comprimido",
    "kind": "scheduled",
}


@contextmanager
def started(tmp_path):
    accounts = InMemoryAccessStore()
    for username, role, name in (
        ("gestora", "gestor", "Gestora Fictícia"),
        ("enfermeira", "enfermeiro", "Enfermeira Fictícia"),
        ("cuidador", "cuidador", "Ana Cuidadora"),
        ("cuidador2", "cuidador", "Bia Cuidadora"),
    ):
        accounts.seed_account(username, PASSWORD, full_name=name, role=role, must_change=False)
    residents = InMemoryResidentsStore()
    care = InMemoryCareStore()
    assignments = InMemoryAssignmentStore(care)
    tasks = InMemoryDoseTaskStore(care, assignments)
    medication = InMemoryMedicationStore(care, tasks)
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
        care=CareSettings(store=care, enabled=True, assignments=assignments, tasks=tasks),
        logs=LogsSettings(
            store=InMemoryLogsStore013(
                InMemoryLogsStore(accounts, residents), care, residents, tasks
            )
        ),
        medication=MedicationSettings(store=medication, enabled=True),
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


def new_resident(client: TestClient, name: str) -> str:
    response = client.post("/api/residents", json={"requestId": rid(), "data": {"name": name}})
    assert response.status_code == 201, response.text
    return response.json()["resident"]["id"]


def create(client: TestClient, resident_id: str, times: list[str], request_id=None, **fields):
    body = {
        "requestId": request_id or rid(),
        **LOSARTANA,
        "schedule": {"kind": "daily", "times": times},
        **fields,
    }
    return client.post(f"/api/medication/residents/{resident_id}/medications", json=body)


def created(response) -> dict:
    assert response.status_code == 201, response.text
    return response.json()["medication"]


def tab(client: TestClient, resident_id: str) -> dict:
    response = client.get(f"/api/medication/residents/{resident_id}")
    assert response.status_code == 200, response.text
    return response.json()


def doses(client: TestClient, day: str | None = None) -> dict[str, dict]:
    """Linhas de dose da Rotina, por horário."""
    response = client.get("/api/care/routine" + (f"?date={day}" if day else ""))
    assert response.status_code == 200, response.text
    return {t["time"]: t for t in response.json()["tasks"] if t["kind"] == "medication"}


def dose(client: TestClient, task_id: str) -> dict:
    response = client.get(f"/api/medication/doses/{task_id}")
    assert response.status_code == 200, response.text
    return response.json()["dose"]


def record(client: TestClient, task_id: str, administered: bool, note=None, request_id=None):
    body = {"requestId": request_id or rid(), "administered": administered}
    if note is not None:
        body["note"] = note
    return client.post(f"/api/medication/doses/{task_id}/record", json=body)


def test_us1_fr002_fr008_fr011_fr014_cadastro_e_troca_de_dose(tmp_path):
    """US1/AC1, AC4, AC7: a enfermeira cadastra sem receita e troca a dose a partir de amanhã;
    os dois ficam ligados; o cuidador vê tudo, sem "Sem receita anexada", e o servidor recusa
    as ações de cadastro dele; reenviar o mesmo pedido não duplica."""
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        maria = new_resident(enfermeira, "Maria Fictícia")

        request_id = rid()
        med = created(create(enfermeira, maria, ["20:00", "08:00"], request_id=request_id))
        assert med["summary"] == "Todos os dias às 08:00 e 20:00"
        assert med["inRoutine"] is True
        assert med["startsOn"] == TODAY
        assert med["status"] == "active"
        assert med["group"] == "scheduled"
        assert "noPrescription" in med["tags"]

        again = create(enfermeira, maria, ["20:00", "08:00"], request_id=request_id)
        assert again.status_code == 200, again.text  # FR-018/Constitution V: reenvio
        assert again.json()["medication"]["id"] == med["id"]
        assert [m["id"] for m in tab(enfermeira, maria)["medications"]] == [med["id"]]

        # FR-002: cadastro, edição e troca recusados ao cuidador pelo servidor
        assert create(cuidador, maria, ["09:00"]).status_code == 403
        refused = cuidador.post(
            f"/api/medication/medications/{med['id']}/replace",
            json={
                "requestId": rid(),
                "version": med["version"],
                "from": TOMORROW,
                "strength": "100 mg",
                "dose": "1 comprimido",
            },
        )
        assert refused.status_code == 403, refused.text
        assert refused.json()["error"] == "forbidden"

        # FR-003: o cuidador vê a lista, sem a etiqueta "Sem receita anexada" e sem editar
        seen = tab(cuidador, maria)
        assert seen["permissions"]["canEdit"] is False
        assert [m["id"] for m in seen["medications"]] == [med["id"]]
        assert "noPrescription" not in seen["medications"][0]["tags"]

        # FR-011: trocar a dose a partir de amanhã
        response = enfermeira.post(
            f"/api/medication/medications/{med['id']}/replace",
            json={
                "requestId": rid(),
                "version": med["version"],
                "from": TOMORROW,
                "strength": "100 mg",
                "dose": "1 comprimido",
                "reason": "Dose aumentada",
            },
        )
        assert response.status_code == 201, response.text
        new, old = response.json()["medication"], response.json()["replaced"]
        assert new["strength"] == "100 mg" and new["name"] == "Losartana potássica"
        assert new["startsOn"] == TOMORROW
        assert new["summary"] == "Todos os dias às 08:00 e 20:00"
        assert new["status"] == "future" and "startsOn" in new["tags"]
        assert new["replaces"]["id"] == old["id"] == med["id"]
        assert old["endsOn"] == TODAY
        assert old["status"] == "replaced" and old["group"] == "ended"
        assert "replaced" in old["tags"]
        assert old["replacedBy"]["id"] == new["id"]

        listed = {m["id"]: m for m in tab(enfermeira, maria)["medications"]}
        assert set(listed) == {old["id"], new["id"]}
        assert listed[old["id"]]["group"] == "ended"
        assert listed[new["id"]]["group"] == "scheduled"


def test_us2_fr015_fr017_fr018_fr024_fr027_dose_na_rotina(tmp_path):
    """US2/AC1-4: os horários viram doses na Rotina com a etiqueta de medicamento; atrasam após
    30 min (também no "Hoje" da aba e no painel 014); "Não" exige observação; "Sim" conclui com
    autor e cópia dos dados; reenviar o mesmo registro não duplica."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        rui = new_resident(enfermeira, "Rui Fictício")
        created(create(enfermeira, rui, ["10:00", "20:00"]))

        rows = doses(enfermeira)
        assert set(rows) == {"10:00", "20:00"}
        row = rows["10:00"]
        assert row["status"] == "pending" and row["template"] is None
        assert row["resident"]["name"] == "Rui Fictício"
        block = row["medication"]
        assert (block["name"], block["strength"], block["dose"], block["route"]) == (
            "Losartana potássica",
            "50 mg",
            "1 comprimido",
            "oral",
        )
        assert block["nurseOnly"] is False

        clock.advance(hours=1, minutes=31)  # 10:31: a dose das 10:00 atrasou
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        assert doses(cuidador)["10:00"]["status"] == "late"
        assert tab(enfermeira, rui)["today"] == {"recorded": 0, "total": 2, "late": 1}
        panel = enfermeira.get("/api/care/routine/summary").json()
        assert panel["counts"]["late"] == 1 and panel["total"] == 2  # FR-027

        task_id = doses(cuidador)["10:00"]["id"]
        opened = cuidador.post(f"/api/care/tasks/{task_id}/start")
        assert opened.status_code == 200, opened.text
        shown = dose(cuidador, task_id)
        assert shown["permissions"]["canRecord"] is True
        assert shown["resident"]["name"] == "Rui Fictício"
        assert shown["medication"]["strength"] == "50 mg"

        missing = record(cuidador, task_id, False)
        assert missing.status_code == 400, missing.text
        assert missing.json() == {"error": "invalid-field", "field": "note", "reason": "required"}

        request_id = rid()
        response = record(cuidador, task_id, True, request_id=request_id)
        assert response.status_code == 200, response.text
        saved = response.json()["dose"]
        assert saved["status"] == "done"
        assert saved["record"]["outcome"] == "given"
        assert saved["record"]["by"]["name"] == "Ana Cuidadora"
        assert saved["record"]["snapshot"] == {
            "name": "Losartana potássica",
            "strength": "50 mg",
            "form": "comprimido",
            "route": "oral",
            "dose": "1 comprimido",
        }

        replay = record(cuidador, task_id, True, request_id=request_id)
        assert replay.status_code == 200, replay.text
        assert replay.json()["dose"]["record"]["id"] == saved["record"]["id"]
        assert tab(enfermeira, rui)["today"] == {"recorded": 1, "total": 2, "late": 0}
        assert doses(enfermeira)["10:00"]["status"] == "done"


def test_us2_fr019_sc004_via_restrita_e_rotas_da_rotina_recusadas(tmp_path):
    """US2/AC5, FR-019, SC-004: com o padrão de vias, a dose subcutânea não abre nem registra
    pelo cuidador (servidor), inclusive no "se necessário"; e nenhuma dose é concluída ou marcada
    "não realizada" pelas rotas de cuidado da 012, que não conhecem a regra da via."""
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        eva = new_resident(enfermeira, "Eva Fictícia")
        created(
            create(
                enfermeira,
                eva,
                ["10:00"],
                name="Insulina NPH",
                strength="100 UI/mL",
                form="injetavel",
                route="subcutanea",
                dose="10 UI",
            )
        )

        row = doses(cuidador)["10:00"]
        assert row["medication"]["nurseOnly"] is True
        assert row["canStart"] is False
        task_id = row["id"]
        assert cuidador.post(f"/api/care/tasks/{task_id}/start").status_code == 403
        assert dose(cuidador, task_id)["permissions"]["canRecord"] is False
        refused = record(cuidador, task_id, True)
        assert refused.status_code == 403, refused.text
        assert refused.json()["error"] == "forbidden"

        for action, body in (
            ("complete", {"requestId": rid(), "values": {}}),
            ("skip", {"requestId": rid(), "reason": "refused"}),
        ):
            bypass = enfermeira.post(f"/api/care/tasks/{task_id}/{action}", json=body)
            assert bypass.status_code == 409, bypass.text
            assert bypass.json()["error"] == "medication-dose"

        done = record(enfermeira, task_id, True)
        assert done.status_code == 200, done.text
        assert done.json()["dose"]["status"] == "done"

        prn = created(
            create(
                enfermeira,
                eva,
                [],
                name="Insulina regular",
                strength="100 UI/mL",
                form="injetavel",
                route="subcutanea",
                dose="Conforme glicemia anotada",
                kind="prn",
                schedule=None,
                prnWhen="Glicemia acima de 300 mg/dL",
            )
        )
        assert prn["group"] == "prn" and "prn" in prn["tags"]
        assert "10:00" in doses(enfermeira) and len(doses(enfermeira)) == 1  # FR-009
        body = {"requestId": rid(), "givenAt": f"{TODAY}T09:00", "note": "Glicemia 320 mg/dL"}
        url = f"/api/medication/medications/{prn['id']}/prn"
        assert cuidador.post(url, json=body).status_code == 403
        given = enfermeira.post(url, json=body)
        assert given.status_code == 201, given.text
        assert given.json()["administration"]["outcome"] == "given"


def test_us4_fr013_agendamento_desligado_e_religado_no_meio_do_dia(tmp_path):
    """US4/AC2-3, FR-013: desligar o agendamento cancela as doses de hoje ainda pendentes ou
    atrasadas e preserva as registradas; religar volta só as que ainda vão acontecer."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        rui = new_resident(enfermeira, "Rui Fictício")
        med = created(create(enfermeira, rui, ["09:30", "10:00", "14:00"]))

        clock.advance(minutes=40)  # 09:40
        cuidador = login(app, "cuidador")
        given = record(cuidador, doses(cuidador)["09:30"]["id"], True)  # sem abrir antes
        assert given.status_code == 200, given.text

        clock.advance(minutes=80)  # 11:00: a das 10:00 está atrasada, a das 14:00 pendente
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        assert doses(enfermeira)["10:00"]["status"] == "late"
        url = f"/api/medication/medications/{med['id']}/routine"
        current = tab(enfermeira, rui)["medications"][0]
        assert (
            cuidador.post(
                url, json={"requestId": rid(), "version": current["version"], "enabled": False}
            ).status_code
            == 403
        )

        off = enfermeira.post(
            url, json={"requestId": rid(), "version": current["version"], "enabled": False}
        )
        assert off.status_code == 200, off.text
        assert off.json()["medication"]["inRoutine"] is False
        assert "outOfRoutine" in off.json()["medication"]["tags"]
        rows = doses(enfermeira)
        assert {t: r["status"] for t, r in rows.items()} == {
            "09:30": "done",
            "10:00": "cancelled",
            "14:00": "cancelled",
        }

        on = enfermeira.post(
            url,
            json={
                "requestId": rid(),
                "version": off.json()["medication"]["version"],
                "enabled": True,
            },
        )
        assert on.status_code == 200, on.text
        rows = doses(enfermeira)
        assert {t: r["status"] for t, r in rows.items()} == {
            "09:30": "done",
            "10:00": "cancelled",
            "14:00": "pending",
        }


def test_us2_fr010_fr018_fr020_correcao_preserva_e_copia_dos_dados(tmp_path):
    """US2/AC6, FR-018, FR-020, SC-002: o registro guarda a cópia dos dados da época mesmo depois
    de editar o medicamento; a correção (autor, ou gestor e enfermeiro, até o fim do dia seguinte)
    grava um registro novo e preserva o anterior; só o vigente se corrige."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        rui = new_resident(enfermeira, "Rui Fictício")
        med = created(create(enfermeira, rui, ["10:00"]))

        clock.advance(hours=1, minutes=5)  # 10:05
        cuidador = login(app, "cuidador")
        enfermeira = login(app, "enfermeira")
        task_id = doses(cuidador)["10:00"]["id"]
        first = record(cuidador, task_id, True)
        assert first.status_code == 200, first.text
        first_id = first.json()["dose"]["record"]["id"]

        edit = {
            "requestId": rid(),
            "version": med["version"],
            **LOSARTANA,
            "strength": "100 mg",
            "schedule": {"kind": "daily", "times": ["10:00"]},
            "inRoutine": True,
            "startsOn": TODAY,
        }
        edited = enfermeira.post(f"/api/medication/medications/{med['id']}", json=edit)
        assert edited.status_code == 200, edited.text
        assert edited.json()["medication"]["strength"] == "100 mg"
        shown = dose(enfermeira, task_id)
        assert shown["medication"]["strength"] == "100 mg"
        assert shown["record"]["snapshot"]["strength"] == "50 mg"  # FR-018

        clock.advance(days=1)  # terça 10:05: ainda na janela (fim do dia seguinte)
        cuidador = login(app, "cuidador")
        outra = login(app, "cuidador2")
        enfermeira = login(app, "enfermeira")
        url = f"/api/medication/administrations/{first_id}/correct"
        assert (
            outra.post(
                url, json={"requestId": rid(), "administered": False, "note": "Recusou"}
            ).status_code
            == 403
        )
        missing = cuidador.post(url, json={"requestId": rid(), "administered": False})
        assert missing.status_code == 400, missing.text
        assert missing.json()["field"] == "note"

        fixed = cuidador.post(
            url, json={"requestId": rid(), "administered": False, "note": "Recusou"}
        )
        assert fixed.status_code == 200, fixed.text
        second_id = fixed.json()["administration"]["id"]
        shown = dose(enfermeira, task_id)
        assert shown["status"] == "skipped"
        assert shown["record"]["id"] == second_id
        assert (shown["record"]["outcome"], shown["record"]["note"]) == ("not_given", "Recusou")
        assert [(p["id"], p["outcome"], p["by"]["name"]) for p in shown["previous"]] == [
            (first_id, "given", "Ana Cuidadora")
        ]
        assert doses(enfermeira, TODAY)["10:00"]["status"] == "skipped"

        stale = enfermeira.post(url, json={"requestId": rid(), "administered": True, "note": None})
        assert stale.status_code == 409, stale.text
        assert stale.json()["error"] == "administration-changed"

        events = enfermeira.get(f"/api/medication/medications/{med['id']}/history")
        assert events.status_code == 200, events.text
        types = [e["type"] for e in events.json()["events"]]
        assert {
            "medication_created",
            "medication_updated",
            "dose_recorded",
            "dose_corrected",
        } <= set(types)

        clock.advance(days=1)  # quarta 10:05: janela fechada para todos
        enfermeira = login(app, "enfermeira")
        late = enfermeira.post(
            f"/api/medication/administrations/{second_id}/correct",
            json={"requestId": rid(), "administered": True},
        )
        assert late.status_code == 409, late.text
        assert late.json()["error"] == "window-closed"
