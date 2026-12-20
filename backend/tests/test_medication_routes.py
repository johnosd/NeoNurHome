"""Rotas da medicação (017): receitas e ciclo de vida (T027) e doses (T034). Interface HTTP sobre os
fakes travados de 004/006/009/010/011/012/013 e da 017. Relógio: `FakeClock` da 004 (segunda
2026-12-07, 09:00 SP)."""

import asyncio
import uuid
from contextlib import contextmanager

from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.care import CareSettings
from app.logs import LogsSettings
from app.logs.service import LogsService
from app.logs.store import LogQuery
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
TODAY = "2026-12-07"
JPEG = b"\xff\xd8\xff\xe0" + b"0" * 64
PDF = b"%PDF-1.4 receita"
MED = {
    "name": "Losartana potássica",
    "strength": "50 mg",
    "form": "comprimido",
    "route": "oral",
    "dose": "1 comprimido",
    "kind": "scheduled",
    "schedule": {"kind": "daily", "times": ["10:00", "20:00"]},
}


@contextmanager
def started(tmp_path):
    accounts = InMemoryAccessStore()
    for username, role in (
        ("enfermeira", "enfermeiro"),
        ("cuidador", "cuidador"),
        ("cuidadora2", "cuidador"),
        ("gestora", "gestor"),
    ):
        accounts.seed_account(
            username, PASSWORD, full_name=username.title(), role=role, must_change=False
        )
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
        yield app, clock, medication


def login(app, username: str) -> TestClient:
    client = TestClient(app, headers={"Origin": ORIGIN})
    assert (
        client.post(
            "/api/access/login", json={"username": username, "password": PASSWORD}
        ).status_code
        == 200
    )
    return client


def rid() -> str:
    return str(uuid.uuid4())


def resident(client: TestClient) -> dict:
    response = client.post(
        "/api/residents", json={"requestId": rid(), "data": {"name": "Rui Fictício"}}
    )
    assert response.status_code == 201, response.text
    return response.json()["resident"]


def upload(client: TestClient, resident_id: str, data: bytes, request_id: str | None = None):
    query = f"requestId={request_id or rid()}"
    return client.post(
        f"/api/medication/residents/{resident_id}/prescription-files?{query}",
        content=data,
        headers={"Content-Type": "application/octet-stream"},
    )


def prescription(client: TestClient, resident_id: str, file_id: str, **fields):
    body = {
        "requestId": rid(),
        "fileId": file_id,
        "doctor": "Dr. Paulo Mendes",
        "issuedOn": TODAY,
        **fields,
    }
    return client.post(f"/api/medication/residents/{resident_id}/prescriptions", json=body)


def medication(client: TestClient, resident_id: str, **fields) -> dict:
    body = {"requestId": rid(), **MED, **fields}
    response = client.post(f"/api/medication/residents/{resident_id}/medications", json=body)
    assert response.status_code == 201, response.text
    return response.json()["medication"]


def test_receita_em_dois_passos_tipo_pelo_conteudo_e_reenvio(tmp_path):
    with started(tmp_path) as (app, _clock, _store):
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        rui = resident(enfermeira)["id"]

        assert upload(cuidador, rui, JPEG).status_code == 403  # antes de ler os bytes
        assert upload(enfermeira, rui, b"GIF89a....").status_code == 415
        assert upload(enfermeira, rui, b"x" * (10 * 1024 * 1024 + 1)).status_code == 413
        request_id = rid()
        first = upload(enfermeira, rui, JPEG, request_id)
        assert first.status_code == 201, first.text
        again = upload(enfermeira, rui, JPEG, request_id)
        assert again.status_code == 200 and again.json()["file"]["id"] == first.json()["file"]["id"]
        file_id = first.json()["file"]["id"]
        assert first.json()["file"] == {
            "id": file_id,
            "contentType": "image/jpeg",
            "size": len(JPEG),
        }

        missing = prescription(enfermeira, rui, file_id, doctor=" ")
        assert missing.status_code == 400 and missing.json()["field"] == "doctor"
        made = prescription(enfermeira, rui, file_id, validUntil="2026-12-10")
        assert made.status_code == 201, made.text
        rx = made.json()["prescription"]
        assert rx["validity"] == {"state": "expiring", "days": 3}
        assert rx["fileUrl"] == f"/api/medication/prescriptions/{rx['id']}/file"

        # O cuidador vê o arquivo (FR-003), servido sem cache.
        served = cuidador.get(rx["fileUrl"])
        assert served.status_code == 200 and served.content == JPEG
        assert "no-store" in served.headers["cache-control"]  # o guarda do acesso fixa `no-store`
        assert served.headers["content-disposition"].startswith("inline")

        tab = enfermeira.get(f"/api/medication/residents/{rui}").json()
        assert [p["id"] for p in tab["prescriptions"]] == [rx["id"]]


def test_receita_em_uso_nao_se_exclui_e_excluida_deixa_de_servir(tmp_path):
    with started(tmp_path) as (app, _clock, _store):
        enfermeira = login(app, "enfermeira")
        rui = resident(enfermeira)["id"]
        file_id = upload(enfermeira, rui, PDF).json()["file"]["id"]
        rx = prescription(enfermeira, rui, file_id).json()["prescription"]
        med = medication(enfermeira, rui, prescriptionId=rx["id"])
        assert "noPrescription" not in med["tags"]
        assert enfermeira.get(rx["fileUrl"]).headers["content-disposition"].startswith("attachment")

        in_use = enfermeira.post(
            f"/api/medication/prescriptions/{rx['id']}/delete",
            json={"requestId": rid(), "version": 1},
        )
        assert in_use.status_code == 409 and in_use.json()["error"] == "prescription-in-use"

        loose_file = upload(enfermeira, rui, PDF).json()["file"]["id"]
        loose = prescription(enfermeira, rui, loose_file, doctor="Dra. Lúcia").json()[
            "prescription"
        ]
        deleted = enfermeira.post(
            f"/api/medication/prescriptions/{loose['id']}/delete",
            json={"requestId": rid(), "version": 1},
        )
        assert deleted.status_code == 200, deleted.text
        assert enfermeira.get(loose["fileUrl"]).status_code == 404
        tab = enfermeira.get(f"/api/medication/residents/{rui}").json()
        assert [p["id"] for p in tab["prescriptions"]] == [rx["id"]]


def test_encerrar_hoje_e_no_futuro_e_encerrado_nao_muda(tmp_path):
    with started(tmp_path) as (app, _clock, _store):
        enfermeira = login(app, "enfermeira")
        rui = resident(enfermeira)["id"]
        today_med = medication(enfermeira, rui)
        later_med = medication(enfermeira, rui, name="Metformina", strength="850 mg")

        ended = enfermeira.post(
            f"/api/medication/medications/{today_med['id']}/end",
            json={"requestId": rid(), "version": today_med["version"], "reason": "Suspenso"},
        )
        assert ended.status_code == 200, ended.text
        view = ended.json()["medication"]
        assert view["status"] == "ended" and view["group"] == "ended" and view["endsOn"] == TODAY
        assert view["endReason"] == "Suspenso"
        routine = enfermeira.get("/api/care/routine").json()["tasks"]
        doses = {
            (t["medication"]["name"], t["time"]): t["status"]
            for t in routine
            if t["kind"] == "medication"
        }
        assert doses[("Losartana potássica", "10:00")] == "cancelled"

        future = enfermeira.post(
            f"/api/medication/medications/{later_med['id']}/end",
            json={"requestId": rid(), "version": later_med["version"], "on": "2026-12-10"},
        )
        assert future.status_code == 200
        assert future.json()["medication"]["endsOn"] == "2026-12-09"
        assert future.json()["medication"]["status"] == "active"

        refused = enfermeira.post(
            f"/api/medication/medications/{today_med['id']}",
            json={"requestId": rid(), "version": view["version"], **MED},
        )
        assert refused.status_code == 409 and refused.json()["error"] == "medication-ended"
        past = enfermeira.post(
            f"/api/medication/medications/{later_med['id']}/end",
            json={
                "requestId": rid(),
                "version": future.json()["medication"]["version"],
                "on": "2026-12-01",
            },
        )
        assert past.status_code == 400 and past.json()["field"] == "on"


def test_edicao_sem_diferenca_nao_grava_e_versao_antiga_conflita(tmp_path):
    with started(tmp_path) as (app, _clock, store):
        enfermeira = login(app, "enfermeira")
        rui = resident(enfermeira)["id"]
        med = medication(enfermeira, rui)
        same = enfermeira.post(
            f"/api/medication/medications/{med['id']}",
            json={"requestId": rid(), "version": med["version"], **MED, "startsOn": TODAY},
        )
        assert same.status_code == 200 and same.json()["medication"]["version"] == med["version"]
        assert store.changes_log == []
        changed = enfermeira.post(
            f"/api/medication/medications/{med['id']}",
            json={"requestId": rid(), "version": med["version"], **MED, "dose": "2 comprimidos"},
        )
        assert changed.status_code == 200 and changed.json()["medication"]["version"] == 2
        stale = enfermeira.post(
            f"/api/medication/medications/{med['id']}",
            json={"requestId": rid(), "version": 1, **MED, "dose": "3 comprimidos"},
        )
        assert stale.status_code == 409 and stale.json()["error"] == "medication-changed"


def test_residente_arquivado_recusa_escritas_e_cancela_doses(tmp_path):
    with started(tmp_path) as (app, _clock, _store):
        gestora = login(app, "gestora")
        enfermeira = login(app, "enfermeira")
        rui = resident(enfermeira)
        med = medication(enfermeira, rui["id"])
        archived = gestora.post(
            f"/api/residents/{rui['id']}/archive",
            json={"requestId": rid(), "version": rui["version"]},
        )
        assert archived.status_code == 200, archived.text
        routine = enfermeira.get("/api/care/routine").json()["tasks"]
        assert {t["status"] for t in routine if t["kind"] == "medication"} == {"cancelled"}
        refused = enfermeira.post(
            f"/api/medication/residents/{rui['id']}/medications", json={"requestId": rid(), **MED}
        )
        assert refused.status_code == 409 and refused.json()["error"] == "resident-archived"
        tab = enfermeira.get(f"/api/medication/residents/{rui['id']}")
        assert tab.status_code == 200 and tab.json()["permissions"]["canEdit"] is False
        assert [m["id"] for m in tab.json()["medications"]] == [med["id"]]


def test_modulo_desligado_responde_404_e_rotina_sem_doses(tmp_path):
    with started(tmp_path) as (app, _clock, _store):
        enfermeira = login(app, "enfermeira")
        rui = resident(enfermeira)["id"]
        medication(enfermeira, rui)
        app.state.medication.enabled = False
        app.state.care.tasks.doses = None
        assert enfermeira.get(f"/api/medication/residents/{rui}").status_code == 404
        tasks = enfermeira.get("/api/care/routine").json()["tasks"]
        assert [t for t in tasks if t["kind"] == "medication"] == []
        assert "medication" not in enfermeira.get("/api/access/me").json()["modules"]


# Doses (T034) ---------------------------------------------------------------------------------
def dose_rows(client: TestClient, day: str | None = None) -> dict[str, dict]:
    response = client.get("/api/care/routine" + (f"?date={day}" if day else ""))
    assert response.status_code == 200, response.text
    return {t["time"]: t for t in response.json()["tasks"] if t["kind"] == "medication"}


def view(client: TestClient, task_id: str) -> dict:
    response = client.get(f"/api/medication/doses/{task_id}")
    assert response.status_code == 200, response.text
    return response.json()["dose"]


def record(client: TestClient, task_id: str, administered: bool = True, note: str | None = None):
    body = {"requestId": rid(), "administered": administered, "note": note}
    return client.post(f"/api/medication/doses/{task_id}/record", json=body)


def test_dose_reservada_por_outra_pessoa_e_janela_encerrada(tmp_path):
    with started(tmp_path) as (app, clock, _store):
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        rui = resident(enfermeira)["id"]
        medication(enfermeira, rui)
        rows = dose_rows(cuidador)
        assert rows["10:00"]["medication"]["mayRecord"] is True
        task_id = rows["10:00"]["id"]

        assert cuidador.post(f"/api/care/tasks/{task_id}/start").status_code == 200
        seen = view(enfermeira, task_id)
        assert seen["mine"] is False and seen["holder"]["name"] == "Cuidador"
        assert seen["permissions"]["canRecord"] is False
        assert seen["permissions"]["canRelease"] is True
        taken = record(enfermeira, task_id)
        assert taken.status_code == 409 and taken.json()["error"] == "task-taken"
        assert taken.json()["holder"] == {"name": "Cuidador"}

        clock.advance(days=2)  # quarta: o prazo da dose de segunda terminou na terça
        cuidador = login(app, "cuidador")
        closed = record(cuidador, task_id)
        assert closed.status_code == 409 and closed.json()["error"] == "window-closed"
        late = view(cuidador, task_id)["permissions"]
        assert late["mayRecord"] is True and late["canRecord"] is False


def test_via_vale_a_do_momento_de_salvar_e_acomodacao_segue_a_visibilidade(tmp_path):
    with started(tmp_path) as (app, clock, _store):
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        rui = resident(enfermeira)["id"]
        residents = app.state.medication.service.residents.store
        made = enfermeira.get(f"/api/residents/{rui}").json()["resident"]
        saved = enfermeira.patch(
            f"/api/residents/{rui}",
            json={"requestId": rid(), "version": made["version"], "data": {"room": "8"}},
        )
        assert saved.status_code == 200, saved.text
        med = medication(enfermeira, rui)
        task_id = dose_rows(cuidador)["10:00"]["id"]
        assert view(cuidador, task_id)["resident"]["room"] == "8"
        residents.hidden.setdefault("cuidador", set()).add("room")
        assert view(cuidador, task_id)["resident"]["room"] is None
        assert view(enfermeira, task_id)["resident"]["room"] == "8"

        assert cuidador.post(f"/api/care/tasks/{task_id}/start").status_code == 200
        clock.advance(hours=1, minutes=5)
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        changed = enfermeira.post(
            f"/api/medication/medications/{med['id']}",
            json={"requestId": rid(), "version": med["version"], **MED, "route": "subcutanea"},
        )
        assert changed.status_code == 200, changed.text
        refused = record(cuidador, task_id)
        assert refused.status_code == 403
        row = dose_rows(cuidador)["10:00"]
        assert row["canStart"] is False and row["medication"]["mayRecord"] is False
        assert view(cuidador, task_id)["permissions"]["mayRecord"] is False
        assert record(enfermeira, task_id).status_code in (200, 409)  # 409: reserva do cuidador


def test_correcao_so_do_autor_ou_senior_e_fora_dos_registros_de_cuidado(tmp_path):
    with started(tmp_path) as (app, _clock, _store):
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        outra = login(app, "cuidadora2")
        rui = resident(enfermeira)["id"]
        medication(enfermeira, rui)
        task_id = dose_rows(cuidador)["10:00"]["id"]
        first = record(cuidador, task_id).json()["dose"]["record"]

        def correct(client, administration_id, **fields):
            body = {"requestId": rid(), "administered": False, "note": "Recusou", **fields}
            url = f"/api/medication/administrations/{administration_id}/correct"
            return client.post(url, json=body)

        assert correct(outra, first["id"]).status_code == 403
        assert view(outra, task_id)["permissions"]["canCorrect"] is False
        fixed = correct(enfermeira, first["id"])
        assert fixed.status_code == 200, fixed.text
        dose = fixed.json()["dose"]
        assert dose["status"] == "skipped" and dose["record"]["corrected"] is True
        assert [p["id"] for p in dose["previous"]] == [first["id"]]
        stale = correct(cuidador, first["id"])
        assert stale.status_code == 409 and stale.json()["error"] == "administration-changed"
        assert dose_rows(cuidador)["10:00"]["medication"]["note"] == "Recusou"
        # a aba Cuidados do residente nunca traz doses
        assert enfermeira.get(f"/api/care/residents/{rui}/records").json()["records"] == []


def test_se_necessario_horario_nota_via_e_logs_do_residente(tmp_path):
    with started(tmp_path) as (app, _clock, _store):
        gestora = login(app, "gestora")
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        rui = resident(enfermeira)["id"]
        prn = medication(enfermeira, rui, name="Dipirona", kind="prn", schedule=None, prnWhen="Dor")
        shot = medication(
            enfermeira,
            rui,
            name="Insulina",
            kind="prn",
            schedule=None,
            prnWhen="Se preciso",
            route="subcutanea",
        )

        def give(client, med, **fields):
            body = {"requestId": rid(), "givenAt": "2026-12-07T08:30", "note": "Dor", **fields}
            return client.post(f"/api/medication/medications/{med['id']}/prn", json=body)

        for fields, field, reason in (
            ({"givenAt": "2026-12-07T09:30"}, "givenAt", "future"),
            ({"givenAt": "2026-12-06T08:00"}, "givenAt", "too-old"),
            ({"note": " "}, "note", "required"),
        ):
            refused = give(cuidador, prn, **fields)
            assert refused.status_code == 400, refused.text
            assert (refused.json()["field"], refused.json()["reason"]) == (field, reason)
        assert give(cuidador, shot).status_code == 403
        request_id = rid()
        done = give(cuidador, prn, requestId=request_id)
        assert done.status_code == 201, done.text
        again = give(cuidador, prn, requestId=request_id)
        assert again.status_code == 200
        assert again.json()["administration"]["id"] == done.json()["administration"]["id"]

        events = gestora.get(f"/api/logs?kind=care&resident={rui}&limit=200").json()["events"]
        types = [e["type"] for e in events]
        assert types.count("prn_recorded") == 1 and "medication_created" in types
        other = resident(enfermeira)["id"]
        empty = gestora.get(f"/api/logs?kind=care&resident={other}&limit=200").json()["events"]
        assert [e for e in empty if e["type"] == "prn_recorded"] == []


def test_se_necessario_ultima_dose_vigente_total_do_dia_e_sem_bloqueio_de_intervalo(tmp_path):
    with started(tmp_path) as (app, _clock, _store):
        enfermeira = login(app, "enfermeira")
        rui = resident(enfermeira)["id"]
        prn = medication(
            enfermeira,
            rui,
            name="Dipirona",
            kind="prn",
            schedule=None,
            prnWhen="Dor",
            prnLimit="De 6 em 6 horas",
        )
        url = f"/api/medication/medications/{prn['id']}"

        def give(at: str, note: str = "Dor"):
            body = {"requestId": rid(), "givenAt": at, "note": note}
            response = enfermeira.post(f"{url}/prn", json=body)
            assert response.status_code == 201, response.text
            return response.json()["administration"]

        give("2026-12-07T06:10")
        second = give("2026-12-07T08:50")  # duas em menos de 3 h: o intervalo é só texto
        shown = enfermeira.get(url).json()["medication"]
        assert shown["dosesToday"] == 2
        assert shown["lastDose"]["at"] == "2026-12-07T08:50"

        fixed = enfermeira.post(
            f"/api/medication/administrations/{second['id']}/correct",
            json={"requestId": rid(), "administered": False, "note": "Não chegou a tomar"},
        )
        assert fixed.status_code == 200, fixed.text
        shown = enfermeira.get(url).json()["medication"]
        assert shown["dosesToday"] == 1  # a substituída não conta, e o "Não" também não
        assert shown["lastDose"]["outcome"] == "not_given"
        assert shown["lastDose"]["note"] == "Não chegou a tomar"


def test_logs_pedem_sem_medicacao_quando_o_modulo_esta_desligado():
    """FR-026/FR-030: desligada, a consulta dos Logs sai sem os eventos de medicação."""
    asked = []

    class Spy:
        async def list_logs(self, query):
            asked.append(query.include_medication)
            return []

    for enabled in (False, True):
        service = LogsService(
            Spy(), residents_enabled=True, care_enabled=True, medication_enabled=enabled
        )
        asyncio.run(service.list(LogQuery()))
    assert asked == [False, True]


def test_hoje_conta_as_doses_do_antigo_quando_a_troca_vale_a_partir_de_amanha(tmp_path):
    with started(tmp_path) as (app, _clock, _store):
        enfermeira = login(app, "enfermeira")
        rui = resident(enfermeira)["id"]
        old = medication(enfermeira, rui)
        url = f"/api/medication/residents/{rui}"
        before = enfermeira.get(url).json()["today"]
        assert before["total"] > 0
        body = {
            "requestId": rid(),
            "version": old["version"],
            "from": "2026-12-08",
            "strength": "100 mg",
            "dose": "1 comprimido",
        }
        done = enfermeira.post(f"/api/medication/medications/{old['id']}/replace", json=body)
        assert done.status_code == 201, done.text
        assert enfermeira.get(url).json()["today"]["total"] == before["total"]


# Convergência (T054, T055, T057, T059, T060) --------------------------------------------------
def replace_dose(client: TestClient, med: dict, start: str, **fields):
    body = {
        "requestId": rid(),
        "version": med["version"],
        "from": start,
        "strength": "1 g",
        "dose": "1 comprimido",
        **fields,
    }
    return client.post(f"/api/medication/medications/{med['id']}/replace", json=body)


def as_needed(client: TestClient, resident_id: str, **fields) -> dict:
    return medication(
        client, resident_id, name="Dipirona", kind="prn", schedule=None, prnWhen="Dor", **fields
    )


def give_now(client: TestClient, med: dict, **fields):
    body = {"requestId": rid(), "note": "Dor", **fields}
    return client.post(f"/api/medication/medications/{med['id']}/prn", json=body)


def test_se_necessario_trocado_registra_no_antigo_ate_o_ultimo_dia(tmp_path):
    """T054/T059, FR-011/FR-021: a troca agendada não deixa o residente sem onde registrar."""
    with started(tmp_path) as (app, clock, _store):
        enfermeira = login(app, "enfermeira")
        rui = resident(enfermeira)["id"]
        prn = as_needed(enfermeira, rui)
        swapped = replace_dose(enfermeira, prn, "2026-12-08").json()
        old, new = swapped["replaced"], swapped["medication"]
        assert old["inUseUntil"] == TODAY and new["inUseUntil"] is None

        done = give_now(enfermeira, old)
        assert done.status_code == 201, done.text
        early = give_now(enfermeira, new)
        assert early.status_code == 400, early.text
        assert (early.json()["field"], early.json()["reason"]) == ("givenAt", "before-med-start")

        clock.advance(hours=15, minutes=30)  # terça 00:30
        enfermeira = login(app, "enfermeira")
        over = give_now(enfermeira, old)
        assert over.status_code == 409 and over.json()["error"] == "medication-ended"
        late = give_now(enfermeira, old, givenAt="2026-12-07T23:30")  # dada antes da virada
        assert late.status_code == 201, late.text
        assert give_now(enfermeira, new).status_code == 201


def test_troca_agendada_permite_encerrar_o_antigo(tmp_path):
    """T055, FR-012: suspenso antes da data, o antigo para de gerar doses."""
    with started(tmp_path) as (app, _clock, _store):
        enfermeira = login(app, "enfermeira")
        rui = resident(enfermeira)["id"]
        med = medication(enfermeira, rui)
        swapped = replace_dose(enfermeira, med, "2026-12-14").json()
        old, new = swapped["replaced"], swapped["medication"]
        assert old["inUseUntil"] == "2026-12-13"
        assert [d["time"] for d in old["today"]] == ["10:00", "20:00"]
        url = f"/api/medication/medications/{old['id']}"

        # continua sem editar e sem trocar de novo; encerrar depois da troca não faz sentido
        assert replace_dose(enfermeira, old, TODAY).status_code == 409
        beyond = enfermeira.post(
            f"{url}/end", json={"requestId": rid(), "version": old["version"], "on": "2026-12-20"}
        )
        assert beyond.status_code == 400, beyond.text
        assert (beyond.json()["field"], beyond.json()["reason"]) == ("on", "after-replacement")

        ended = enfermeira.post(
            f"{url}/end",
            json={"requestId": rid(), "version": old["version"], "reason": "suspenso"},
        )
        assert ended.status_code == 200, ended.text
        shown = ended.json()["medication"]
        assert shown["inUseUntil"] is None and shown["status"] == "replaced"
        assert shown["replacedBy"]["id"] == new["id"]
        rows = dose_rows(enfermeira)
        assert [r["status"] for r in rows.values()] == ["cancelled", "cancelled"]


def test_troca_a_partir_de_hoje_nao_deixa_o_antigo_em_uso(tmp_path):
    with started(tmp_path) as (app, _clock, _store):
        enfermeira = login(app, "enfermeira")
        rui = resident(enfermeira)["id"]
        swapped = replace_dose(enfermeira, medication(enfermeira, rui), TODAY).json()
        old = swapped["replaced"]
        assert old["inUseUntil"] is None
        refused = enfermeira.post(
            f"/api/medication/medications/{old['id']}/end",
            json={"requestId": rid(), "version": old["version"]},
        )
        assert refused.status_code == 409 and refused.json()["error"] == "medication-ended"


def test_troca_escolhe_a_receita_e_o_agendamento(tmp_path):
    """T057 (protótipo, print 07): sem os campos, o novo herda; com eles, vale o escolhido."""
    with started(tmp_path) as (app, _clock, _store):
        enfermeira = login(app, "enfermeira")
        rui = resident(enfermeira)["id"]

        def receipt(doctor: str) -> str:
            file_id = upload(enfermeira, rui, PDF).json()["file"]["id"]
            made = prescription(enfermeira, rui, file_id, doctor=doctor)
            return made.json()["prescription"]["id"]

        first, second = receipt("Dr. Paulo"), receipt("Dra. Lúcia")

        def swap(**fields) -> dict:
            med = medication(enfermeira, rui, prescriptionId=first)
            response = replace_dose(enfermeira, med, "2026-12-08", **fields)
            assert response.status_code == 201, response.text
            return response.json()["medication"]

        inherited = swap()
        assert inherited["prescriptionId"] == first and inherited["inRoutine"] is True
        chosen = swap(prescriptionId=second, inRoutine=False)
        assert chosen["prescriptionId"] == second and chosen["inRoutine"] is False
        assert swap(prescriptionId=None)["prescriptionId"] is None

        med = medication(enfermeira, rui, prescriptionId=first)
        unknown = replace_dose(enfermeira, med, "2026-12-08", prescriptionId=rid())
        assert unknown.status_code == 400, unknown.text
        assert unknown.json()["field"] == "prescriptionId"
        flag = replace_dose(enfermeira, med, "2026-12-08", inRoutine="sim")
        assert flag.status_code == 400 and flag.json()["field"] == "inRoutine"


def test_arquivado_ainda_registra_e_corrige_a_dose_que_ja_passou(tmp_path):
    """T060 (decisão de 2026-12-20): o registro de uma dose dada não se perde; a aba e o
    "se necessário" ficam só para consulta."""
    with started(tmp_path) as (app, clock, _store):
        enfermeira = login(app, "enfermeira")
        gestora = login(app, "gestora")
        rui = resident(enfermeira)
        medication(enfermeira, rui["id"])
        prn = as_needed(enfermeira, rui["id"])
        task_id = dose_rows(enfermeira)["10:00"]["id"]
        clock.advance(hours=1, minutes=5)  # 10:05: a das 10:00 já passou da hora
        enfermeira = login(app, "enfermeira")
        gestora = login(app, "gestora")
        archived = gestora.post(
            f"/api/residents/{rui['id']}/archive",
            json={"requestId": rid(), "version": rui["version"]},
        )
        assert archived.status_code == 200, archived.text

        done = record(enfermeira, task_id)
        assert done.status_code == 200, done.text
        administration = done.json()["dose"]["record"]["id"]
        fixed = enfermeira.post(
            f"/api/medication/administrations/{administration}/correct",
            json={"requestId": rid(), "administered": False, "note": "Não tomou"},
        )
        assert fixed.status_code == 200, fixed.text
        refused = give_now(enfermeira, prn)
        assert refused.status_code == 409 and refused.json()["error"] == "resident-archived"
