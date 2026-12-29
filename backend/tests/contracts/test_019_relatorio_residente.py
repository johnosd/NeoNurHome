"""Contratos travados de 019-historico-pdf-residente (servidor). Não editar.

Só a interface HTTP pública (contracts/api.md), com os fakes em memória das features anteriores e
os da 019 (`reports_fakes_019.py`). Regras em logic/report.md e logic/pdf.md. Relógio: `FakeClock`
da 004, 2026-12-07 12:00 UTC = segunda-feira, 09:00 em São Paulo. A sessão expira com 30 minutos
parada: depois de avançar o relógio, entra-se de novo.
"""

import io
import re
import uuid
from contextlib import contextmanager

from fastapi.testclient import TestClient
from pypdf import PdfReader

from app.access import AccessSettings
from app.care import CareSettings
from app.main import create_app
from app.medication import MedicationSettings
from app.reports import ReportsSettings
from app.residents import ResidentsSettings
from app.supplies import SuppliesSettings
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.assignment_fakes_011 import InMemoryAssignmentStore
from tests.contracts.care_fakes_010 import InMemoryCareStore
from tests.contracts.complementos_fakes_020 import (
    InMemoryAssessmentStore,
    InMemoryMedicationStore020,
    InMemoryRegistrationStore,
    InMemoryResidentsStore020,
)
from tests.contracts.reports_fakes_019 import (
    InMemoryReportReader,
    InMemoryReportStore,
    InMemoryReportTaskStore,
)
from tests.contracts.residents_fakes_006 import InMemoryFileStorage
from tests.contracts.supplies_fakes_018 import InMemorySupplyStore
from tests.contracts.variable_fakes_015 import InMemoryObservationStore, InMemoryVariableStore

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"
MONDAY, WEDNESDAY = "2026-12-07", "2026-12-09"
CPF = "529.982.247-25"
VALUES = {
    "temperature": "36.5",
    "heartRate": 72,
    "respiratoryRate": 16,
    "saturation": 97,
    "systolic": "120",
    "diastolic": "80",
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
def started(tmp_path, *, enabled: bool = True):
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
    tasks = InMemoryReportTaskStore(care, assignments)
    variables = InMemoryVariableStore(care)
    reports = InMemoryReportStore()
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
            variables=variables,
            observations=InMemoryObservationStore(tasks, variables),
        ),
        medication=MedicationSettings(store=InMemoryMedicationStore020(care, tasks), enabled=True),
        supplies=SuppliesSettings(store=InMemorySupplyStore(), enabled=True),
        reports=ReportsSettings(store=reports, reader=InMemoryReportReader(tasks), enabled=enabled),
    )
    with TestClient(app, headers={"Origin": ORIGIN}):
        yield app, clock, reports


def login(app, username: str) -> TestClient:
    client = TestClient(app, headers={"Origin": ORIGIN})
    response = client.post("/api/access/login", json={"username": username, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return client


def rid() -> str:
    return str(uuid.uuid4())


def ok(response, status: int = 200) -> dict:
    assert response.status_code == status, response.text
    return response.json()


def new_resident(client: TestClient, name: str = "Maria Fictícia", **data) -> str:
    body = {"requestId": rid(), "data": {"name": name, **data}}
    return ok(client.post("/api/residents", json=body), 201)["resident"]["id"]


def assign_vitals(client: TestClient, resident_id: str, times: list[str]) -> None:
    found = ok(client.get("/api/care/templates"))["templates"]
    template = next(t for t in found if t["name"] == "Sinais vitais")
    body = {
        "requestId": rid(),
        "templateId": template["id"],
        "schedules": [{"kind": "daily", "times": times}],
    }
    ok(client.post(f"/api/care/residents/{resident_id}/assignments", json=body), 201)


def rows_of_routine(client: TestClient) -> list[dict]:
    return ok(client.get("/api/care/routine"))["tasks"]


def complete(client: TestClient, task_id: str, temperature: str) -> None:
    body = {"requestId": rid(), "values": {**VALUES, "temperature": temperature}}
    ok(client.post(f"/api/care/tasks/{task_id}/complete", json=body))


def report(client: TestClient, resident_id: str, since=MONDAY, until=MONDAY, blocks=None) -> dict:
    params = {"from": since, "to": until} | ({"blocks": blocks} if blocks else {})
    return ok(client.get(f"/api/reports/residents/{resident_id}", params=params))


def block(document: dict, key: str) -> dict:
    return next(b for b in document["blocks"] if b["key"] == key)


def table(document: dict, block_key: str, key: str) -> list[list[dict]]:
    units = block(document, block_key)["units"]
    return next(u for u in units if u["type"] == "table" and u["key"] == key)["rows"]


def texts(rows: list[list[dict]]) -> list[list[str]]:
    return [[cell["text"] for cell in row] for row in rows]


def keys_of(document: dict) -> list[str]:
    return [b["key"] for b in document["blocks"]]


def pdf(client: TestClient, resident_id: str, request_id: str, **extra):
    body = {"requestId": request_id, "from": MONDAY, "to": MONDAY, **extra}
    return client.post(f"/api/reports/residents/{resident_id}/pdf", json=body)


def plain(value: str) -> str:
    return re.sub(r"\s+", "", value)


def test_us1_us5_fr001_fr004_fr006_acesso_periodo_e_modulo(tmp_path):
    """US1/AC5,7,8 e US5/AC1: cuidador recusado antes do corpo na consulta, na busca e no PDF;
    período inválido recusado; sem registro avisa; módulo desligado não existe."""
    with started(tmp_path) as (app, _clock, events):
        enfermeira = login(app, "enfermeira")
        maria = new_resident(enfermeira)
        cuidador = login(app, "cuidador")
        url = f"/api/reports/residents/{maria}"
        window = {"from": MONDAY, "to": MONDAY}
        for response in (
            cuidador.get(url, params=window),
            cuidador.get("/api/reports/residents", params={"q": "Maria"}),
            cuidador.post(f"{url}/pdf", json={"nada": True}),
        ):
            assert response.status_code == 403, response.text
            assert response.json()["error"] == "forbidden"
        assert ok(enfermeira.get("/api/access/me"))["modules"]["reports"] is True

        found = ok(enfermeira.get("/api/reports/residents", params={"q": "maria"}))["residents"]
        assert [(r["id"], r["recordNumber"], r["archived"]) for r in found] == [(maria, 1, False)]

        for since, until, field in (
            ("2026-12-07", "2026-12-06", "from"),
            ("2026-09-05", "2026-12-07", "from"),  # 94 dias
            ("2026-12-07", "2026-12-08", "to"),  # futuro
            ("ontem", "2026-12-07", "from"),
        ):
            response = enfermeira.get(url, params={"from": since, "to": until})
            assert response.status_code == 400, response.text
            assert response.json()["field"] == field
        ok(enfermeira.get(url, params={"from": "2026-09-06", "to": "2026-12-07"}))  # 93 dias

        empty = report(enfermeira, maria)
        assert empty["empty"] is True and empty["blocks"] == []
        assert events.events == []  # consultar não grava

    with started(tmp_path, enabled=False) as (app, _clock, _events):
        gestora = login(app, "gestora")
        assert "reports" not in ok(gestora.get("/api/access/me"))["modules"]
        maria = new_resident(gestora)
        off = gestora.get(f"/api/reports/residents/{maria}", params=window)
        assert off.status_code == 404


def test_us3_fr008_fr010_fr017_grade_correcao_sem_registro_e_destaques(tmp_path):
    """US3/AC1,4: corrigido com o valor anterior; não realizado com motivo; "SR" só com a janela
    da 012 fechada (segunda), terça e quarta "em aberto" fora dos destaques."""
    with started(tmp_path) as (app, clock, _events):
        enfermeira = login(app, "enfermeira")
        maria = new_resident(enfermeira)
        assign_vitals(enfermeira, maria, ["10:00", "14:00", "18:00"])
        morning, afternoon, _night = rows_of_routine(enfermeira)
        complete(enfermeira, morning["id"], "38.4")
        version = ok(enfermeira.get(f"/api/care/tasks/{morning['id']}"))["task"]["version"]
        ok(
            enfermeira.post(
                f"/api/care/tasks/{morning['id']}/correct",
                json={
                    "requestId": rid(),
                    "version": version,
                    "values": {**VALUES, "temperature": "37.5"},
                },
            )
        )
        skip = {"requestId": rid(), "reason": "refused", "note": "Recusou a aferição"}
        ok(enfermeira.post(f"/api/care/tasks/{afternoon['id']}/skip", json=skip))

        clock.advance(days=1)
        rows_of_routine(login(app, "enfermeira"))  # terça gera as tarefas do dia
        clock.advance(days=1)
        enfermeira = login(app, "enfermeira")
        document = report(enfermeira, maria, MONDAY, WEDNESDAY)

        assert keys_of(document) == [
            "highlights",
            "measures",
            "care",
            "medication",
            "supplies",
            "authors",
        ]
        grid = texts(table(document, "care", "care-grid"))
        assert grid == [
            ["10:00 · Sinais vitais", "R*", "…", "…"],
            ["14:00 · Sinais vitais", "N", "…", "…"],
            ["18:00 · Sinais vitais", "SR", "…", "…"],
        ]
        assert table(document, "care", "care-grid")[0][1]["sub"] == "AL"
        found = texts(table(document, "highlights", "highlights"))
        assert [(row[0][-11:], row[1]) for row in found] == [
            ("07/12 10:00", "Fora da faixa"),
            ("07/12 14:00", "Não realizado"),
            ("07/12 18:00", "Sem registro"),
        ]
        assert "37,5" in found[0][2] and "38,4" not in found[0][2]
        assert "Recusou a aferição" in found[1][2]
        first = table(document, "measures", "measures")[0]
        notes = " ".join(cell.get("note", "") for cell in first)
        assert "antes" in notes and "38,4" in notes and "AL" in notes
        assert texts(table(document, "authors", "authors"))[0][:3] == [
            "AL",
            "Ana Lima",
            "Enfermeiro",
        ]


def test_us3_fr013_fr014_fr015_doses_e_materiais_vigentes_sem_reais(tmp_path):
    """US3/AC2,3,9: dose corrigida para não administrada; "se necessário" sem "SR"; material
    corrigido soma o vigente e o anulado some; nenhum preço na resposta."""
    with started(tmp_path) as (app, clock, _events):
        enfermeira = login(app, "enfermeira")
        maria = new_resident(enfermeira)
        medications = f"/api/medication/residents/{maria}/medications"
        daily = {"requestId": rid(), **LOSARTANA, "schedule": {"kind": "daily", "times": ["10:00"]}}
        ok(enfermeira.post(medications, json=daily), 201)
        prn_body = {
            "requestId": rid(),
            **LOSARTANA,
            "name": "Dipirona",
            "strength": "500 mg",
            "kind": "prn",
            "schedule": None,
            "prnWhen": "Febre ou dor",
        }
        prn = ok(enfermeira.post(medications, json=prn_body), 201)["medication"]

        item_body = {
            "requestId": rid(),
            "name": "Fralda M",
            "category": "Fraldas",
            "unit": "unidade",
            "priceCents": 240,
        }
        item = ok(enfermeira.post("/api/supplies/items", json=item_body), 201)["item"]
        uses = f"/api/supplies/residents/{maria}/uses"
        kept = ok(enfermeira.post(uses, json={"requestId": rid(), "itemId": item["id"]}), 201)
        gone = ok(
            enfermeira.post(uses, json={"requestId": rid(), "itemId": item["id"], "quantity": 7}),
            201,
        )
        ok(
            enfermeira.post(
                f"/api/supplies/uses/{kept['use']['id']}/correct",
                json={"requestId": rid(), "quantity": 2},
            )
        )
        ok(
            enfermeira.post(
                f"/api/supplies/uses/{gone['use']['id']}/void",
                json={"requestId": rid(), "reason": "Lançado errado"},
            )
        )

        clock.advance(hours=1, minutes=5)  # 10:05
        enfermeira = login(app, "enfermeira")
        task = next(t for t in rows_of_routine(enfermeira) if t["kind"] == "medication")
        first = ok(
            enfermeira.post(
                f"/api/medication/doses/{task['id']}/record",
                json={"requestId": rid(), "administered": True},
            )
        )
        record_id = first["dose"]["record"]["id"]
        ok(
            enfermeira.post(
                f"/api/medication/administrations/{record_id}/correct",
                json={
                    "requestId": rid(),
                    "administered": False,
                    "reason": "refused",
                    "note": "Cuspiu o comprimido",
                },
            )
        )
        ok(
            enfermeira.post(
                f"/api/medication/medications/{prn['id']}/prn",
                json={"requestId": rid(), "givenAt": f"{MONDAY}T09:30", "note": "Febre 38"},
            ),
            201,
        )
        document = report(enfermeira, maria)

        assert texts(table(document, "medication", "dose-grid")) == [
            ["10:00 · Losartana potássica 50 mg", "NA*"]
        ]
        exceptions = texts(table(document, "medication", "dose-exceptions"))
        assert [row[1] for row in exceptions] == ["se necessário", "10:00"]
        assert exceptions[0][2] == "09:30" and exceptions[0][3].startswith("Dipirona 500 mg")
        assert exceptions[1][4] == "Não administrado"
        assert "Recusou" in exceptions[1][5] and "Cuspiu o comprimido" in exceptions[1][5]
        assert "Administr" in table(document, "medication", "dose-exceptions")[1][5]["note"]
        current = texts(table(document, "medication", "current-meds"))
        assert sorted(row[0] for row in current) == [
            "Dipirona 500 mg",
            "Losartana potássica 50 mg",
        ]
        kinds = [row[1] for row in texts(table(document, "highlights", "highlights"))]
        assert kinds == ["Se necessário", "Não administrado"]
        assert texts(table(document, "supplies", "supply-totals")) == [["Fralda M", "2"]]
        days = texts(table(document, "supplies", "supply-days"))
        assert len(days) == 1 and "Fralda M 2" in days[0][1] and "7" not in days[0][2]
        raw = str(document).lower()
        assert not any(word in raw for word in ("pricecents", "valuecents", "r$", "2,40"))


def test_us2_us4_fr022_fr023_fr028_pdf_igual_a_previa_e_um_evento(tmp_path):
    """US2/AC1,2,5, US4/AC1-3 e SC-007: PDF sem cache, nome seguro, mesmo conteúdo da prévia,
    só a identificação mínima, um evento por `requestId`, blocos escolhidos."""
    with started(tmp_path) as (app, _clock, events):
        # o CPF é oculto ao enfermeiro (006): quem cadastra com ele é a gestora
        maria = new_resident(login(app, "gestora"), "Maria Fictícia", cpf=CPF)
        enfermeira = login(app, "enfermeira")
        assign_vitals(enfermeira, maria, ["10:00"])
        complete(enfermeira, rows_of_routine(enfermeira)[0]["id"], "38.4")
        request_id = rid()

        response = pdf(enfermeira, maria, request_id)
        assert response.status_code == 200, response.text
        assert response.headers["content-type"] == "application/pdf"
        assert response.headers["cache-control"] == "no-store"
        assert (
            'filename="relatorio-1-maria-ficticia-2026-12-07-2026-12-07.pdf"'
            in response.headers["content-disposition"]
        )
        pages = PdfReader(io.BytesIO(response.content)).pages
        body = plain("".join(page.extract_text() for page in pages))
        document = report(enfermeira, maria)
        assert document["institution"]["name"]
        for expected in (
            document["institution"]["name"],
            "Maria Fictícia",
            "Ana Lima",
            f"Página 1 de {len(pages)}",
            "dados de saúde",
            "Responsável / assinatura",
        ):
            assert plain(expected) in body, expected
        for part in document["blocks"]:
            assert plain(part["title"]) in body
            for unit in part["units"]:
                for row in unit.get("rows", []):
                    for cell in row:
                        assert plain(cell["text"]) in body, cell["text"]
        assert CPF not in body and "R$" not in body

        assert pdf(enfermeira, maria, request_id).status_code == 200
        [event] = events.events
        assert (event.resident_id, event.actor_name) == (maria, "Ana Lima")
        assert (event.date_from.isoformat(), event.date_to.isoformat()) == (MONDAY, MONDAY)
        assert event.blocks == ("highlights", "measures", "care", "medication", "supplies")

        chosen = ["highlights", "supplies"]
        partial = report(enfermeira, maria, blocks=",".join(chosen))
        assert keys_of(partial) == ["highlights", "supplies", "authors"]
        assert not any(u.get("key") == "highlights" for u in block(partial, "highlights")["units"])
        assert pdf(enfermeira, maria, rid(), blocks=chosen).status_code == 200
        assert events.events[-1].blocks == ("highlights", "supplies")
        for none in (["highlights"], []):
            refused = pdf(enfermeira, maria, rid(), blocks=none)
            assert refused.status_code == 400 and refused.json()["field"] == "blocks"
        assert len(events.events) == 2


def test_us3_fr009_resumo_e_tabela_das_medicoes(tmp_path):
    """US3/AC5,6: contagem, mínimo, máximo, média, última e fora da faixa; PA junta; faixa da
    época marcada com texto."""
    with started(tmp_path) as (app, clock, _events):
        enfermeira = login(app, "enfermeira")
        maria = new_resident(enfermeira)
        assign_vitals(enfermeira, maria, ["10:00", "14:00", "18:00"])
        ids = [row["id"] for row in rows_of_routine(enfermeira)]
        for task_id, temperature in zip(ids, ("38.4", "36.1", "36.8"), strict=True):
            complete(login(app, "enfermeira"), task_id, temperature)
            clock.advance(hours=1)
        document = report(login(app, "enfermeira"), maria)

        summary = {row[0]: row for row in texts(table(document, "measures", "summary"))}
        temperature = next(row for name, row in summary.items() if name.startswith("Temperatura"))
        assert temperature[2:5] == ["3", "36,1", "▲ 38,4"]
        assert temperature[5] == "37,1"
        assert temperature[6] == "36,8" and temperature[7] == "1"
        units = block(document, "measures")["units"]
        measured = next(u for u in units if u.get("key") == "measures")
        columns = measured["columns"]
        assert columns[:2] == ["Dia", "Hora"] and columns[-2:] == ["Observação", "Autor"]
        assert "PA mmHg" in columns and not any("Sist" in c or "Diast" in c for c in columns)
        pressure = columns.index("PA mmHg")
        assert [row[pressure]["text"] for row in measured["rows"]] == ["120/80"] * 3
        heat = next(i for i, c in enumerate(columns) if c.startswith("Temperatura"))
        assert [row[heat]["text"] for row in measured["rows"]] == ["▲ 38,4", "36,1", "36,8"]
