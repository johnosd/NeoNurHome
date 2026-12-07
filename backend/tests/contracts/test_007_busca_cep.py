"""Contratos travados de 007-busca-cep (servidor). Não editar: a implementação deve satisfazê-los.

Só a interface pública (HTTP) é exercitada, com os fakes em memória do acesso (004) e dos
residentes (006) e provedores de CEP injetados. API em contracts/cep-api.md.
"""

import asyncio
import uuid

from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.main import create_app
from app.residents import ResidentsSettings
from app.residents.cep import CepAddress, CepProviderError
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage, InMemoryResidentsStore

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"
URL = "/api/residents/cep-lookup"
FAIL = "falha"
SLOW = "demora"
FOUND = CepAddress(street="Rua Fictícia", neighborhood="Centro", city="Contagem", state="MG")
BACKUP = CepAddress(street="Rua da Reserva", neighborhood="Sul", city="Betim", state="MG")


class FakeProvider:
    def __init__(self, answers: dict, default=None) -> None:
        self.answers = answers
        self.default = default
        self.calls: list[str] = []

    async def lookup(self, cep: str):
        self.calls.append(cep)
        answer = self.answers.get(cep, self.default)
        if answer == FAIL:
            raise CepProviderError("fora do ar")
        if answer == SLOW:
            await asyncio.sleep(5)
        return answer


def build(tmp_path, providers, *, enabled=True):
    accounts = InMemoryAccessStore()
    for username, role in (
        ("gestora", "gestor"),
        ("enfermeira", "enfermeiro"),
        ("cuidadora", "cuidador"),
    ):
        accounts.seed_account(username, PASSWORD, role=role, must_change=False)
    static = tmp_path / "dist"
    static.mkdir(exist_ok=True)
    return create_app(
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
            store=InMemoryResidentsStore(),
            files=InMemoryFileStorage(),
            enabled=enabled,
            cep_providers=tuple(providers),
            cep_timeout=0.05,
        ),
    )


def login(app, username: str) -> TestClient:
    client = TestClient(app, headers={"Origin": ORIGIN})
    response = client.post("/api/access/login", json={"username": username, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return client


def ask(client: TestClient, cep: str, target: str = "resident"):
    return client.post(URL, json={"cep": cep, "target": target})


def test_us3_fr013_fr014_reserva_so_quando_o_principal_falha_e_so_o_cep_sai(tmp_path):
    primary = FakeProvider(
        {"32040000": FOUND, "99999999": None, "11111000": FAIL, "22222000": SLOW, "33333000": FAIL}
    )
    backup = FakeProvider({"33333000": FAIL}, default=BACKUP)
    app = build(tmp_path, [primary, backup])
    with TestClient(app, headers={"Origin": ORIGIN}):
        client = login(app, "enfermeira")

        found = ask(client, "32040-000")
        assert found.status_code == 200, found.text
        assert found.json() == {
            "address": {
                "street": "Rua Fictícia",
                "neighborhood": "Centro",
                "city": "Contagem",
                "state": "MG",
            }
        }
        missing = ask(client, "99999999")
        assert (missing.status_code, missing.json()) == (404, {"error": "cep-not-found"})
        assert backup.calls == []  # "não existe" é resposta válida: a reserva paga não é chamada

        for cep in ("11111000", "22222000"):  # falha e demora: a reserva assume
            response = ask(client, cep)
            assert response.status_code == 200, response.text
            assert response.json()["address"]["street"] == "Rua da Reserva"
        both = ask(client, "33333000")
        assert (both.status_code, both.json()) == (503, {"error": "cep-unavailable"})

    # Só o CEP, já sem máscara, chega a cada serviço.
    assert primary.calls == ["32040000", "99999999", "11111000", "22222000", "33333000"]
    assert backup.calls == ["11111000", "22222000", "33333000"]


def test_fr012_fr018_constitution_so_quem_edita_o_endereco_visivel_consulta(tmp_path):
    provider = FakeProvider({}, default=CepAddress(city="Contagem", state="MG"))
    app = build(tmp_path, [provider])
    with TestClient(app, headers={"Origin": ORIGIN}):
        assert ask(TestClient(app, headers={"Origin": ORIGIN}), "32040000").status_code == 401
        nurse = login(app, "enfermeira")
        stranger = TestClient(app, headers={"Origin": "https://evil.test"})
        stranger.cookies = nurse.cookies
        assert ask(stranger, "32040000").status_code == 403
        caregiver = ask(login(app, "cuidadora"), "32040000")
        assert (caregiver.status_code, caregiver.json()) == (403, {"error": "forbidden"})
        for body, field in (
            ({"cep": "123", "target": "resident"}, "cep"),
            ({"cep": "3204000a", "target": "resident"}, "cep"),
            ({"cep": "32040000", "target": "outro"}, "target"),
        ):
            refused = nurse.post(URL, json=body)
            assert refused.status_code == 400, refused.text
            assert refused.json() == {"error": "invalid-field", "field": field}
        assert provider.calls == []

        partial = ask(nurse, "32040000")
        assert partial.status_code == 200
        assert partial.json() == {"address": {"city": "Contagem", "state": "MG"}}

        manager = login(app, "gestora")
        hidden = manager.put(
            "/api/residents/visibility",
            json={
                "requestId": str(uuid.uuid4()),
                "role": "enfermeiro",
                "item": "address",
                "visible": False,
            },
        )
        assert hidden.status_code == 200, hidden.text
        refused = ask(nurse, "32040000")
        assert refused.status_code == 403
        assert refused.json() == {"error": "field-hidden", "field": "address"}
        assert ask(nurse, "32040000", "contact").status_code == 200
        assert ask(manager, "32040000").status_code == 200
        assert len(provider.calls) == 3

    disabled = build(tmp_path, [provider], enabled=False)
    with TestClient(disabled, headers={"Origin": ORIGIN}):
        off = ask(login(disabled, "gestora"), "32040000")
        assert (off.status_code, off.json()) == (503, {"error": "residents-unavailable"})
    assert len(provider.calls) == 3
