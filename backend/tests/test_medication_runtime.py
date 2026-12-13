"""Partida da medicação (017, T014): `MEDICATION_ENABLED`, `MEDICATION_CAREGIVER_ROUTES`, padrão
por ambiente, módulo desligado sem banco e sem injeção, e `/me` sem a chave quando desligado."""

from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.care import CareSettings
from app.main import create_app
from app.medication import MedicationSettings
from app.medication.runtime import MedicationConfigError, caregiver_routes
from app.residents import ResidentsSettings
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.assignment_fakes_011 import InMemoryAssignmentStore
from tests.contracts.care_fakes_010 import InMemoryCareStore
from tests.contracts.medication_fakes_017 import InMemoryDoseTaskStore, InMemoryMedicationStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage, InMemoryResidentsStore

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"


def test_vias_do_cuidador_padrao_e_configuracao():
    assert caregiver_routes(MedicationSettings(), {}) == ("oral", "topica")
    env = {"MEDICATION_CAREGIVER_ROUTES": " oral, sublingual ,topica"}
    assert caregiver_routes(MedicationSettings(), env) == ("oral", "sublingual", "topica")
    assert caregiver_routes(MedicationSettings(), {"MEDICATION_CAREGIVER_ROUTES": ""}) == ()
    injected = MedicationSettings(caregiver_routes=("oral",))
    assert caregiver_routes(injected, env) == ("oral",)


@pytest.mark.parametrize("raw", ["oral,injecao-secreta", "oral,oral"])
def test_vias_invalidas_recusam_citando_so_o_nome(raw):
    with pytest.raises(MedicationConfigError) as error:
        caregiver_routes(MedicationSettings(), {"MEDICATION_CAREGIVER_ROUTES": raw})
    assert "MEDICATION_CAREGIVER_ROUTES" in str(error.value)
    assert "injecao-secreta" not in str(error.value)


def build(tmp_path, *, medication: MedicationSettings | None):
    accounts = InMemoryAccessStore()
    accounts.seed_account("enfermeira", PASSWORD, role="enfermeiro", must_change=False)
    residents = InMemoryResidentsStore()
    care = InMemoryCareStore()
    assignments = InMemoryAssignmentStore(care)
    tasks = InMemoryDoseTaskStore(care, assignments)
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
        care=CareSettings(store=care, enabled=True, assignments=assignments, tasks=tasks),
        medication=medication,
    )
    return app


def login(client: TestClient) -> None:
    response = client.post(
        "/api/access/login", json={"username": "enfermeira", "password": PASSWORD}
    )
    assert response.status_code == 200 and "modules" not in response.json()  # forma da 004


def test_sem_banco_e_sem_injecao_fica_desligada_e_me_nao_tem_a_chave(tmp_path):
    app = build(tmp_path, medication=None)
    with TestClient(app, headers={"Origin": ORIGIN}) as client:
        assert client.get("/api/medication/residents/x").status_code == 401  # sessão antes
        login(client)
        assert client.get("/api/access/me").json()["modules"] == {"care": True}
        response = client.get("/api/medication/residents/x")
        assert response.status_code == 404 and response.json() == {"error": "not-found"}
        assert app.state.care.tasks.doses is None
        assert app.state.care.tasks.sync.sources == []


@pytest.mark.parametrize(
    ("env", "enabled"), [({}, True), ({"MEDICATION_ENABLED": " FALSE "}, False)]
)
def test_previa_ligada_por_padrao_e_desligavel(tmp_path, monkeypatch, env, enabled):
    """Com o store injetado: a chave `medication` e os ganchos da Rotina só com o módulo ligado."""
    monkeypatch.delenv("MEDICATION_ENABLED", raising=False)
    for key, value in env.items():
        monkeypatch.setenv(key, value)
    accounts = InMemoryAccessStore()
    accounts.seed_account("enfermeira", PASSWORD, role="enfermeiro", must_change=False)
    care = InMemoryCareStore()
    assignments = InMemoryAssignmentStore(care)
    tasks = InMemoryDoseTaskStore(care, assignments)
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
        residents=ResidentsSettings(
            store=InMemoryResidentsStore(), files=InMemoryFileStorage(), enabled=True
        ),
        care=CareSettings(store=care, enabled=True, assignments=assignments, tasks=tasks),
        medication=MedicationSettings(store=InMemoryMedicationStore(care, tasks)),
    )
    with TestClient(app, headers={"Origin": ORIGIN}) as client:
        login(client)
        modules = client.get("/api/access/me").json()["modules"]
        assert modules == ({"care": True, "medication": True} if enabled else {"care": True})
        assert (app.state.care.tasks.doses is not None) is enabled
        assert bool(app.state.care.tasks.sync.sources) is enabled


def test_runtime_producao_desligada_por_padrao_e_ligada_por_variavel():
    from app.medication.runtime import build_medication_runtime

    care_store = InMemoryCareStore()
    tasks_store = InMemoryDoseTaskStore(care_store, InMemoryAssignmentStore(care_store))

    def fresh():
        tasks = SimpleNamespace(sync=SimpleNamespace(sources=[]), doses=None, tasks=tasks_store)
        return SimpleNamespace(tasks=tasks, service=SimpleNamespace(store=care_store))

    residents = SimpleNamespace(service=SimpleNamespace(store=InMemoryResidentsStore()))
    access = SimpleNamespace(pool=None, settings=None)
    settings = MedicationSettings(store=InMemoryMedicationStore(care_store, tasks_store))
    for env, enabled in (({}, False), ({"MEDICATION_ENABLED": "true"}, True)):
        care = fresh()
        built = build_medication_runtime(
            settings, access, care, residents, stage="production", environ=env
        )
        assert (built.service is not None) is enabled
        assert bool(care.tasks.sync.sources) is enabled


def test_valor_invalido_recusa_a_partida_citando_so_o_nome(tmp_path, monkeypatch):
    monkeypatch.setenv("MEDICATION_ENABLED", "talvez")
    app = build(tmp_path, medication=MedicationSettings())
    with pytest.raises(RuntimeError, match="invalid-medication-configuration") as error:
        with TestClient(app):
            pass
    assert "talvez" not in str(error.value)
