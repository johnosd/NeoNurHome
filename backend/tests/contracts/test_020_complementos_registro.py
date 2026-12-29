"""Contratos travados de 020-complementos-registro (servidor). Não editar: a implementação cumpre.

Só a interface HTTP pública (contracts/api.md), com os fakes em memória das features anteriores e
os da 020 (`complementos_fakes_020.py`). Regras em logic/doses.md, logic/registro-profissional.md,
logic/avaliacao.md e logic/plantoes.md. Relógio: `FakeClock` da 004, 2026-12-07 12:00 UTC =
segunda-feira, 09:00 em São Paulo. A sessão expira com 30 minutos parada: depois de avançar o
relógio, entra-se de novo.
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
from tests.contracts.complementos_fakes_020 import (
    InMemoryAssessmentStore,
    InMemoryMedicationStore020,
    InMemoryRegistrationStore,
    InMemoryResidentsStore020,
    InMemoryShiftStore,
)
from tests.contracts.logs_fakes_009 import InMemoryLogsStore
from tests.contracts.medication_fakes_017 import InMemoryDoseTaskStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage
from tests.contracts.task_note_fakes_013 import InMemoryLogsStore013

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"
TODAY = "2026-12-07"  # segunda
TOMORROW = "2026-12-08"
INSULINA = {
    "name": "Insulina regular",
    "strength": "100 UI/mL",
    "form": "injetavel",
    "route": "subcutanea",
    "kind": "scheduled",
    "doseVariable": True,
    "doseUnit": "UI",
    "doseRule": "Conforme glicemia, ver tabela da prescrição",
}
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
        ("enfermeira", "enfermeiro", "Ana Lima"),
        ("cuidador", "cuidador", "Bia Cuidadora"),
    ):
        accounts.seed_account(username, PASSWORD, full_name=name, role=role, must_change=False)
    residents = InMemoryResidentsStore020()
    care = InMemoryCareStore()
    assignments = InMemoryAssignmentStore(care)
    tasks = InMemoryDoseTaskStore(care, assignments)
    medication = InMemoryMedicationStore020(care, tasks)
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
            registrations=InMemoryRegistrationStore(accounts),
        ),
        residents=ResidentsSettings(
            store=residents,
            files=InMemoryFileStorage(),
            enabled=True,
            assessments=InMemoryAssessmentStore(residents),
        ),
        care=CareSettings(
            store=care,
            enabled=True,
            assignments=assignments,
            tasks=tasks,
            shifts=InMemoryShiftStore(care),
        ),
        logs=LogsSettings(
            store=InMemoryLogsStore013(
                InMemoryLogsStore(accounts, residents), care, residents, tasks
            )
        ),
        medication=MedicationSettings(store=medication, enabled=True, require_reason=True),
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


def new_resident(client: TestClient, name: str) -> dict:
    response = client.post("/api/residents", json={"requestId": rid(), "data": {"name": name}})
    assert response.status_code == 201, response.text
    return response.json()["resident"]


def medication(client: TestClient, resident_id: str, times: list[str], **fields) -> dict:
    body = {"requestId": rid(), "schedule": {"kind": "daily", "times": times}, **fields}
    response = client.post(f"/api/medication/residents/{resident_id}/medications", json=body)
    assert response.status_code == 201, response.text
    return response.json()["medication"]


def routine(client: TestClient, day: str) -> dict:
    response = client.get(f"/api/care/routine?date={day}")
    assert response.status_code == 200, response.text
    return response.json()


def dose_task(client: TestClient, day: str, medication_id: str, time: str) -> dict:
    for row in routine(client, day)["tasks"]:
        if row["kind"] == "medication" and row["time"] == time:
            if row["medication"]["id"] == medication_id:
                return row
    raise AssertionError(f"dose {medication_id} {time} não está na Rotina de {day}")


def record(client: TestClient, task_id: str, **body):
    started_ = client.post(f"/api/care/tasks/{task_id}/start")
    assert started_.status_code in (200, 409), started_.text
    return client.post(f"/api/medication/doses/{task_id}/record", json={"requestId": rid(), **body})


def account_ids(client: TestClient) -> dict[str, dict]:
    response = client.get("/api/access/accounts")
    assert response.status_code == 200, response.text
    return {a["username"]: a for a in response.json()["accounts"]}


def test_us1_fr001_fr002_fr003_fr004_dose_aplicada_e_motivo(tmp_path):
    """US1/AC1-5 (FR-001 a FR-004): dose variável exige regra e unidade; "Administrado" exige a
    dose aplicada só no variável (também no "se necessário"); "Não administrado" exige motivo da
    lista e nota; a correção guarda o anterior com a dose aplicada dele."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        cida = new_resident(enfermeira, "Maria Aparecida Fictícia")["id"]

        sem_regra = {k: v for k, v in INSULINA.items() if k != "doseRule"}
        refused = enfermeira.post(
            f"/api/medication/residents/{cida}/medications",
            json={
                "requestId": rid(),
                "schedule": {"kind": "daily", "times": ["10:00"]},
                **sem_regra,
            },
        )
        assert refused.status_code == 400, refused.text
        assert refused.json()["field"] == "doseRule"  # FR-001

        insulina = medication(enfermeira, cida, ["10:00"], **INSULINA)
        assert (insulina["doseVariable"], insulina["doseUnit"]) == (True, "UI")
        losartana = medication(enfermeira, cida, ["10:00"], **LOSARTANA)
        assert losartana["doseVariable"] is False

        task = dose_task(enfermeira, TODAY, insulina["id"], "10:00")["id"]
        missing = record(enfermeira, task, administered=True)
        assert missing.status_code == 400, missing.text
        assert missing.json() == {
            "error": "invalid-field",
            "field": "appliedDose",
            "reason": "required",
        }
        for wrong in ("0", "-2", "abc", "10000", "1.234"):
            bad = record(enfermeira, task, administered=True, appliedDose=wrong)
            assert bad.status_code == 400 and bad.json()["field"] == "appliedDose", wrong
        saved = record(enfermeira, task, administered=True, appliedDose="4")
        assert saved.status_code == 200, saved.text
        first = saved.json()["dose"]["record"]
        assert first["applied"] == {"amount": "4", "unit": "UI"}  # FR-002
        assert "reason" not in first

        fixa = dose_task(cuidador, TODAY, losartana["id"], "10:00")["id"]
        extra = record(cuidador, fixa, administered=True, appliedDose="1")
        assert extra.status_code == 400 and extra.json()["field"] == "appliedDose"  # AC2
        no_reason = record(cuidador, fixa, administered=False, note="Internada desde ontem")
        assert no_reason.status_code == 400, no_reason.text
        assert no_reason.json()["field"] == "reason"  # FR-003
        unknown = record(cuidador, fixa, administered=False, reason="ferias", note="x")
        assert unknown.status_code == 400 and unknown.json()["field"] == "reason"
        no_note = record(cuidador, fixa, administered=False, reason="hospital")
        assert no_note.status_code == 400 and no_note.json()["field"] == "note"  # nota sempre
        skipped = record(
            cuidador, fixa, administered=False, reason="hospital", note="Internada desde ontem"
        )
        assert skipped.status_code == 200, skipped.text
        shown = skipped.json()["dose"]["record"]
        assert (shown["outcome"], shown["reason"]) == ("not_given", "hospital")
        assert "applied" not in shown

        clock.advance(hours=2)
        enfermeira = login(app, "enfermeira")
        fixed = enfermeira.post(
            f"/api/medication/administrations/{first['id']}/correct",
            json={"requestId": rid(), "administered": True, "appliedDose": "6"},
        )
        assert fixed.status_code == 200, fixed.text
        assert fixed.json()["administration"]["applied"] == {"amount": "6", "unit": "UI"}
        view = enfermeira.get(f"/api/medication/doses/{task}").json()["dose"]
        assert view["record"]["applied"]["amount"] == "6"  # FR-004
        assert [p["applied"]["amount"] for p in view["previous"]] == ["4"]

        prn = medication(
            enfermeira,
            cida,
            [],
            **{**INSULINA, "kind": "prn", "schedule": None, "prnWhen": "Glicemia acima de 300"},
        )
        url = f"/api/medication/medications/{prn['id']}/prn"
        body = {"requestId": rid(), "givenAt": f"{TODAY}T10:30", "note": "Glicemia 320"}
        assert enfermeira.post(url, json=body).json()["field"] == "appliedDose"  # AC5
        given = enfermeira.post(url, json={**body, "requestId": rid(), "appliedDose": "2.5"})
        assert given.status_code == 201, given.text
        assert given.json()["administration"]["applied"] == {"amount": "2.5", "unit": "UI"}


def test_us2_fr010_fr012_prontuario_sequencial_imutavel_e_visivel(tmp_path):
    """US2/AC2-3 (FR-010, FR-012; SC-003): número sequencial na criação, mantido no arquivamento e
    na reativação, nunca reutilizado nem editável, visível ao cuidador na lista e no perfil."""
    with started(tmp_path) as (app, _clock):
        gestora = login(app, "gestora")
        cuidador = login(app, "cuidador")
        ana = new_resident(gestora, "Ana Fictícia")
        bruno = new_resident(gestora, "Bruno Fictício")
        carla = new_resident(gestora, "Carla Fictícia")
        assert [r["recordNumber"] for r in (ana, bruno, carla)] == [1, 2, 3]

        for action in ("archive", "reactivate"):
            current = gestora.get(f"/api/residents/{bruno['id']}").json()["resident"]
            changed = gestora.post(
                f"/api/residents/{bruno['id']}/{action}",
                json={"requestId": rid(), "version": current["version"]},
            )
            assert changed.status_code == 200, changed.text
            assert changed.json()["resident"]["recordNumber"] == 2

        current = gestora.get(f"/api/residents/{carla['id']}").json()["resident"]
        edit = gestora.patch(
            f"/api/residents/{carla['id']}",
            json={"requestId": rid(), "version": current["version"], "data": {"recordNumber": 9}},
        )
        assert edit.status_code == 400, edit.text  # FR-012: não editável
        assert gestora.get(f"/api/residents/{carla['id']}").json()["resident"]["recordNumber"] == 3

        assert new_resident(gestora, "Davi Fictício")["recordNumber"] == 4
        listed = cuidador.get("/api/residents").json()["residents"]
        assert sorted(r["recordNumber"] for r in listed) == [1, 2, 3, 4]
        seen = cuidador.get(f"/api/residents/{ana['id']}").json()["resident"]
        assert seen["recordNumber"] == 1  # sempre visível, como o nome


def test_us2_fr007_fr008_registro_profissional_so_gestor_validado_e_auditado(tmp_path):
    """US2/AC4-6 (FR-007, FR-008): só o gestor edita (403 antes do corpo); conselho, número e
    UF validados; aparece em Contas; cada mudança vai ao Log de acesso com antes e depois."""
    with started(tmp_path) as (app, _clock):
        gestora = login(app, "gestora")
        enfermeira = login(app, "enfermeira")
        target = account_ids(gestora)["enfermeira"]
        assert target["registration"] is None
        url = f"/api/access/accounts/{target['id']}/registration"

        coren = {"council": "COREN", "number": "123456", "uf": "MG"}
        assert enfermeira.put(url, json={"registration": coren}).status_code == 403
        assert enfermeira.put(url, data=b"{nada").status_code == 403  # antes de ler o corpo

        for wrong, field in (
            ({**coren, "uf": "XX"}, "uf"),
            ({**coren, "number": "12 34"}, "number"),
            ({**coren, "number": ""}, "number"),
            ({**coren, "council": "CRX"}, "council"),
            ({**coren, "council": "OUTRO"}, "other"),
        ):
            bad = gestora.put(url, json={"registration": wrong})
            assert bad.status_code == 400, (wrong, bad.text)
            assert bad.json() == {"error": "invalid-field", "field": field}

        saved = gestora.put(url, json={"registration": {**coren, "uf": "mg"}})
        assert saved.status_code == 200, saved.text
        assert saved.json()["account"]["registration"]["label"] == "COREN 123456 MG"
        listed = account_ids(gestora)["enfermeira"]["registration"]
        assert (listed["council"], listed["number"], listed["uf"]) == ("COREN", "123456", "MG")

        removed = gestora.put(url, json={"registration": None})
        assert removed.status_code == 200 and removed.json()["account"]["registration"] is None

        events = [
            e
            for e in gestora.get("/api/access/audit").json()["events"]
            if e["type"] == "registration_changed"
        ]
        assert [(e["detail"]["from"], e["detail"]["to"]) for e in reversed(events)] == [
            (None, "COREN 123456 MG"),
            ("COREN 123456 MG", None),
        ]
        assert all(e["target"]["username"] == "enfermeira" for e in events)


def test_us3_fr013_fr014_fr016_fr017_avaliacao_tipo_assinatura_correcao_e_cuidador(tmp_path):
    """US3/AC1, AC2, AC4, AC5 (FR-013, FR-014, FR-015, FR-016, FR-017; SC-005): o cuidador nunca
    cria (403 antes do corpo) e não recebe avaliação oculta; data obrigatória e não futura; a
    mais antiga é a Admissão, mesmo transcrita depois; assinatura com o registro profissional;
    correção guarda a versão anterior."""
    with started(tmp_path) as (app, clock):
        gestora = login(app, "gestora")
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        ana = account_ids(gestora)["enfermeira"]["id"]
        coren = {"council": "COREN", "number": "123456", "uf": "MG"}
        assert (
            gestora.put(
                f"/api/access/accounts/{ana}/registration", json={"registration": coren}
            ).status_code
            == 200
        )
        joaquim = new_resident(gestora, "Joaquim Fictício")["id"]
        url = f"/api/residents/{joaquim}/assessments"

        assert cuidador.post(url, data=b"{nada").status_code == 403  # FR-014
        assert enfermeira.post(url, json={"requestId": rid(), "data": {}}).json()["field"] == (
            "assessedOn"
        )
        future = enfermeira.post(url, json={"requestId": rid(), "assessedOn": TOMORROW, "data": {}})
        assert future.status_code == 400 and future.json()["field"] == "assessedOn"  # FR-016

        request_id = rid()
        body = {
            "requestId": request_id,
            "assessedOn": TODAY,
            "data": {"vitals": {"weight": "72.5", "systolic": 130, "diastolic": 80}},
        }
        made = enfermeira.post(url, json=body)
        assert made.status_code == 201, made.text
        recent = made.json()["assessment"]
        assert recent["kind"] == "admission"
        assert recent["by"] == {"name": "Ana Lima", "registration": "COREN 123456 MG"}  # FR-009
        assert recent["data"]["vitals"]["weight"] == "72.5"
        assert enfermeira.post(url, json=body).json()["assessment"]["id"] == recent["id"]

        transcribed = enfermeira.post(
            url, json={"requestId": rid(), "assessedOn": "2026-10-01", "data": {}}
        )
        assert transcribed.status_code == 201, transcribed.text
        listed = enfermeira.get(url).json()["assessments"]
        assert [(a["id"], a["kind"]) for a in listed] == [  # FR-013: mais recente primeiro
            (recent["id"], "reassessment"),
            (transcribed.json()["assessment"]["id"], "admission"),
        ]

        clock.advance(minutes=10)
        enfermeira = login(app, "enfermeira")
        one = f"{url}/{recent['id']}"
        fix = {
            "requestId": rid(),
            "version": 1,
            "assessedOn": TODAY,
            "data": {"vitals": {"weight": "71.8"}},
        }
        corrected = enfermeira.post(f"{one}/correct", json=fix)
        assert corrected.status_code == 200, corrected.text
        assert corrected.json()["assessment"]["version"] == 2
        stale = enfermeira.post(f"{one}/correct", json={**fix, "requestId": rid()})
        assert stale.status_code == 409 and stale.json()["error"] == "assessment-changed"
        shown = enfermeira.get(one).json()["assessment"]
        assert shown["data"]["vitals"]["weight"] == "71.8"
        assert [v["version"] for v in shown["versions"]] == [1, 2]  # FR-017

        seen = cuidador.get(url)
        assert seen.status_code == 200, seen.text  # nasce visível (FR-015)
        assert seen.json()["permissions"]["canCreate"] is False
        hide = {"requestId": rid(), "role": "cuidador", "item": "nursingAssessment"}
        assert (
            gestora.put("/api/residents/visibility", json={**hide, "visible": False}).status_code
            == 200
        )
        hidden = cuidador.get(url)
        assert hidden.status_code == 403 and "71.8" not in hidden.text  # SC-005
        assert cuidador.get(one).status_code == 403
        history = cuidador.get(f"/api/residents/{joaquim}/history")
        assert "71.8" not in history.text and "72.5" not in history.text


def test_us4_fr021_fr022_fr023_plantoes_validos_e_rotina_agrupada(tmp_path):
    """US4/AC1-4, AC6 (FR-021 a FR-023; SC-006): só o gestor configura (403 antes do corpo);
    buraco e sobreposição recusados com o horário; o noturno que vira a meia-noite pertence ao
    dia em que começa; sem plantões, as linhas da Rotina não mudam."""
    with started(tmp_path) as (app, clock):
        gestora = login(app, "gestora")
        enfermeira = login(app, "enfermeira")
        cida = new_resident(enfermeira, "Maria Aparecida Fictícia")["id"]
        med = medication(enfermeira, cida, ["02:00", "08:00", "20:00"], **LOSARTANA)

        assert enfermeira.put("/api/care/shifts", data=b"{nada").status_code == 403  # AC6
        assert enfermeira.get("/api/care/shifts").status_code == 403
        current = gestora.get("/api/care/shifts").json()
        assert (current["shifts"], current["version"]) == ([], 0)

        def put(shifts, version=0):
            return gestora.put(
                "/api/care/shifts",
                json={"requestId": rid(), "version": version, "shifts": shifts},
            )

        gap = put(
            [
                {"name": "Diurno", "start": "07:00", "end": "18:00"},
                {"name": "Noturno", "start": "19:00", "end": "07:00"},
            ]
        )
        assert gap.status_code == 400, gap.text
        assert (gap.json()["error"], gap.json()["reason"], gap.json()["at"]) == (
            "invalid-shifts",
            "gap",
            "18:00",
        )
        overlap = put(
            [
                {"name": "Diurno", "start": "07:00", "end": "20:00"},
                {"name": "Noturno", "start": "19:00", "end": "07:00"},
            ]
        )
        assert (overlap.json()["reason"], overlap.json()["at"]) == ("overlap", "19:00")
        empty = put(
            [
                {"name": "A", "start": "07:00", "end": "07:00"},
                {"name": "B", "start": "07:00", "end": "19:00"},
            ]
        )
        assert empty.json()["reason"] == "empty"  # com 2+, início = fim é vazio
        twice = put(
            [
                {"name": "Dia", "start": "07:00", "end": "19:00"},
                {"name": "día", "start": "19:00", "end": "07:00"},
            ]
        )
        assert twice.json()["reason"] == "name"

        clock.advance(days=1)  # terça 09:00: a Rotina de terça é gerada inteira
        gestora = login(app, "gestora")
        before = {r["time"]: r for r in routine(gestora, TOMORROW)["tasks"]}
        assert all("shift" not in r for r in before.values())  # FR-022: sem plantões, igual

        saved = put(
            [
                {"name": "Noturno", "start": "19:00", "end": "07:00"},
                {"name": "Diurno", "start": "07:00", "end": "19:00"},
            ]
        )
        assert saved.status_code == 200, saved.text
        assert [s["name"] for s in saved.json()["shifts"]] == ["Diurno", "Noturno"]
        assert saved.json()["version"] == 1

        day = routine(gestora, TOMORROW)
        assert [s["name"] for s in day["shifts"]] == ["Diurno", "Noturno"]
        names = {s["key"]: s["name"] for s in day["shifts"]}
        rows = {
            r["time"]: r
            for r in day["tasks"]
            if r["kind"] == "medication" and r["medication"]["id"] == med["id"]
        }
        placed = {t: (names[r["shift"]["key"]], r["shift"]["day"]) for t, r in rows.items()}
        assert placed == {
            "02:00": ("Noturno", TODAY),  # FR-023: do dia em que o plantão começou
            "08:00": ("Diurno", TOMORROW),
            "20:00": ("Noturno", TOMORROW),
        }
