"""Contratos travados de 008-residentes-celular (servidor). Não editar: a implementação cumpre.

Só a interface pública (HTTP) é exercitada, com os fakes em memória do acesso (004) e dos
residentes (006). Regra do percentual e do essencial em logic/completion.md; formato da
resposta em contracts/residents-api-008.md.
"""

import uuid

from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.main import create_app
from app.residents import ResidentsSettings
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage, InMemoryResidentsStore

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
CPF = "52998224725"  # número de teste, fictício
ALL_ESSENTIALS = [
    "photo",
    "birthDate",
    "cpf",
    "address",
    "room",
    "admissionDate",
    "dependency",
    "allergies",
    "contact",
]


def build(tmp_path):
    accounts = InMemoryAccessStore()
    for username, role in (("gestora", "gestor"), ("enfermeira", "enfermeiro")):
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
            store=InMemoryResidentsStore(), files=InMemoryFileStorage(), enabled=True
        ),
    )


def login(app, username: str) -> TestClient:
    client = TestClient(app, headers={"Origin": ORIGIN})
    response = client.post("/api/access/login", json={"username": username, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return client


def rid() -> str:
    return str(uuid.uuid4())


def create(client: TestClient, name: str) -> dict:
    response = client.post("/api/residents", json={"requestId": rid(), "data": {"name": name}})
    assert response.status_code == 201, response.text
    return response.json()["resident"]


def patch(client: TestClient, resident: dict, data: dict) -> dict:
    response = client.patch(
        f"/api/residents/{resident['id']}",
        json={"requestId": rid(), "version": resident["version"], "data": data},
    )
    assert response.status_code == 200, response.text
    return response.json()["resident"]


def summary(client: TestClient, resident_id: str) -> dict:
    listed = client.get("/api/residents")
    assert listed.status_code == 200, listed.text
    return next(item for item in listed.json()["residents"] if item["id"] == resident_id)


def test_fr025_fr026_fr027_fr028_percentual_conta_25_itens_e_o_essencial_decide_o_incompleto(
    tmp_path,
):
    app = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        gestora = login(app, "gestora")
        resident = create(gestora, "Maria Aparecida Souza")
        done = resident["completion"]
        assert (done["percent"], done["incomplete"]) == (4, True)  # 1 de 25
        assert done["missing"] == ALL_ESSENTIALS
        assert done["missingHidden"] == 0
        assert sum(section["total"] for section in done["sections"].values()) == 25
        assert done["sections"]["files"]["total"] == 0
        assert summary(gestora, resident["id"])["completion"] == {"percent": 4, "incomplete": True}

        # Itens opcionais e "Não informado" não mudam nada.
        resident = patch(
            gestora,
            resident,
            {
                "preferredName": "Cida",
                "rg": "MG-12.345.678",
                "profession": "Costureira",
                "nationality": "Brasileira",
                "birthplace": "Contagem",
                "medicalNotes": "Sem observações",
                "diagnosis": "Hipertensão",
                "surgeries": "Nenhuma",
                "religiousPractices": "Católica",
                "monthlyFeeStart": "2026-11-01",
                "sex": "Não informado",
                "dependency": "Não informado",
                "allergyStatus": "Não informado",
                # Endereço sem número ainda não conta.
                "address": {"street": "Rua Fictícia", "city": "Contagem", "state": "MG"},
            },
        )
        assert resident["completion"]["percent"] == 4
        assert resident["completion"]["missing"] == ALL_ESSENTIALS

        upload = gestora.post(
            f"/api/residents/{resident['id']}/files",
            params={"category": "photo", "name": "foto.png", "requestId": rid()},
            content=PNG,
            headers={"Content-Type": "image/png"},
        )
        assert upload.status_code == 201, upload.text
        resident = gestora.get(f"/api/residents/{resident['id']}").json()["resident"]
        resident = patch(
            gestora,
            resident,
            {
                "birthDate": "1941-03-14",
                "cpf": CPF,
                "address": {
                    "street": "Rua Fictícia",
                    "number": "120",
                    "city": "Contagem",
                    "state": "MG",
                },
                "room": "8",
                "admissionDate": "2026-11-02",
                "dependency": "Grau II",
                "allergyStatus": "Nenhuma alergia relatada",
                "contacts": [{"name": "Paulo Souza", "phone": "31999990000"}],
            },
        )
        done = resident["completion"]
        # photo, name, birthDate, cpf, address, room, admissionDate, dependency, allergies,
        # contactName e contactPhone: 11 de 25.
        assert (done["percent"], done["incomplete"]) == (44, False)
        assert done["missing"] == [] and done["missingHidden"] == 0
        assert done["sections"]["personal"]["filled"] == 5
        listed = summary(gestora, resident["id"])
        assert listed["completion"] == {"percent": 44, "incomplete": False}
        assert (listed["room"], listed["birthDate"]) == ("8", "1941-03-14")


def test_fr030_constitution_i_percentual_igual_para_todos_sem_revelar_item_oculto(tmp_path):
    app = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        gestora = login(app, "gestora")
        enfermeira = login(app, "enfermeira")  # por padrão não vê CPF, RG e mensalidade
        empty = create(gestora, "José Almeida")
        seen = enfermeira.get(f"/api/residents/{empty['id']}").json()["resident"]["completion"]
        assert seen["percent"] == empty["completion"]["percent"] == 4
        assert seen["missing"] == [item for item in ALL_ESSENTIALS if item != "cpf"]
        assert seen["missingHidden"] == 1  # falta um essencial que o perfil não vê (o CPF)

        filled = patch(gestora, empty, {"cpf": CPF, "paymentDay": 10})
        assert filled["completion"]["percent"] == 12  # name, cpf, paymentDay: 3 de 25
        view = enfermeira.get(f"/api/residents/{filled['id']}")
        listed = enfermeira.get("/api/residents")
        done = view.json()["resident"]["completion"]
        assert done["percent"] == 12
        assert "cpf" not in done["missing"] and done["missingHidden"] == 0
        assert done["sections"]["personal"]["hiddenFilled"] == 1
        assert done["sections"]["admission"]["hiddenFilled"] == 1
        listed_item = summary(enfermeira, filled["id"])
        assert listed_item["completion"] == {"percent": 12, "incomplete": True}
        # O valor oculto continua sem sair do servidor por nenhum caminho.
        assert CPF not in view.text and CPF not in listed.text
        assert "paymentDay" not in view.json()["resident"]["data"]
