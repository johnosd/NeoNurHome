"""Unitários de 006: visibilidade, validação e armazenamento local/Cloud Storage (sem rede)."""

import asyncio
import uuid
from datetime import date

import pytest

from app.residents.catalog import DEFAULT_HIDDEN
from app.residents.files import GcsFileStorage, LocalFileStorage, StoredFileMissing, object_key
from app.residents.validation import (
    InvalidField,
    apply_changes,
    check_dates,
    normalize_changes,
)
from app.residents.visibility import (
    HIDDEN,
    FieldHidden,
    check_writable,
    hidden_for,
    mask_changes,
    merge_contacts,
    project,
)

RULES = {"enfermeiro": DEFAULT_HIDDEN, "cuidador": DEFAULT_HIDDEN | {"medicalNotes"}}
DATA = {
    "name": "Helena",
    "cpf": "52998224725",
    "rg": "MG-1",
    "medicalNotes": "Hipertensão",
    "allergyStatus": "Alergias informadas",
    "allergies": "Dipirona",
    "contacts": [{"id": "c1", "name": "Carla", "cpf": "11144477735", "phone": "31"}],
}


# Visibilidade ----------------------------------------------------------------------------------
def test_gestor_ve_tudo_e_nome_foto_nunca_ocultos():
    assert hidden_for("gestor", RULES) == frozenset()
    assert "name" not in hidden_for("cuidador", {"cuidador": {"name", "photo", "rg"}})
    assert hidden_for("cuidador", {"cuidador": {"name", "photo", "rg"}}) == {"rg"}


def test_projecao_remove_ocultos_inclusive_nos_responsaveis():
    hidden = hidden_for("cuidador", RULES)
    seen = project(DATA, hidden)
    assert "cpf" not in seen and "rg" not in seen and "medicalNotes" not in seen
    assert seen["allergies"] == "Dipirona"
    assert seen["contacts"] == [{"id": "c1", "name": "Carla", "phone": "31"}]
    alergias = project(DATA, frozenset({"allergies"}))
    assert "allergyStatus" not in alergias and "allergies" not in alergias


@pytest.mark.parametrize(
    "payload, item",
    [
        ({"cpf": ""}, "cpf"),
        ({"allergyStatus": "Não informado"}, "allergies"),
        ({"contacts": [{"id": "c1", "cpf": "1"}]}, "cpf"),
    ],
)
def test_escrita_de_item_oculto_e_recusada(payload, item):
    hidden = frozenset({"cpf", "allergies"})
    with pytest.raises(FieldHidden) as refused:
        check_writable(payload, hidden)
    assert refused.value.item == item


def test_mescla_preserva_subcampos_ocultos_por_id():
    current = DATA["contacts"]
    merged = merge_contacts(
        current,
        [{"id": "c1", "name": "Carla", "phone": "32"}, {"name": "Novo"}],
        frozenset({"cpf"}),
    )
    assert merged[0] == {"id": "c1", "name": "Carla", "phone": "32", "cpf": "11144477735"}
    assert "cpf" not in merged[1]


def test_historico_mascarado_para_o_perfil():
    changes = {
        "cpf": {"before": None, "after": "52998224725"},
        "medicalNotes": {"before": "A", "after": "B"},
        "contacts": {"before": None, "after": DATA["contacts"]},
        "documents": {"before": None, "after": {"id": "f", "name": "rg.pdf"}},
    }
    seen = mask_changes(changes, frozenset({"cpf", "documents"}))
    assert seen["cpf"] == HIDDEN and seen["documents"] == HIDDEN
    assert seen["medicalNotes"] == {"before": "A", "after": "B"}
    assert "cpf" not in seen["contacts"]["after"][0]
    assert "52998224725" not in str(seen) and "11144477735" not in str(seen)


# Validação -------------------------------------------------------------------------------------
def test_normaliza_e_remove_vazios():
    out = normalize_changes(
        {
            "name": "  Maria   da Silva  ",
            "cpf": "529.982.247-25",
            "monthlyFee": "2500",
            "paymentDay": "10",
            "birthDate": "1940-02-29",
            "room": "",
            "address": {"postalCode": "32.040-000", "city": "Contagem"},
            "inventory": [{"description": "Óculos", "quantity": 1}, {}],
        }
    )
    assert out["name"] == "Maria da Silva" and out["cpf"] == "52998224725"
    assert out["monthlyFee"] == "2500.00" and out["paymentDay"] == 10
    assert out["room"] is None
    assert out["address"] == {"postalCode": "32040000", "city": "Contagem"}
    assert len(out["inventory"]) == 1 and uuid.UUID(out["inventory"][0]["id"])


@pytest.mark.parametrize(
    "payload, field",
    [
        ({"name": " "}, "name"),
        ({"cpf": "123"}, "cpf"),
        ({"paymentDay": 32}, "paymentDay"),
        ({"paymentDay": True}, "paymentDay"),
        ({"monthlyFee": "-1"}, "monthlyFee"),
        ({"monthlyFee": "2.500,00"}, "monthlyFee"),
        ({"birthDate": "1940-02-30"}, "birthDate"),
        ({"sex": "X"}, "sex"),
        ({"address": {"postalCode": "123"}}, "address.postalCode"),
        ({"contacts": [{"phone": "31999990000"}]}, "contacts.0.name"),
        ({"contacts": [{"name": "Ana Lima", "email": "x"}]}, "contacts.0.email"),
        ({"inventory": [{"description": "x", "quantity": 0}]}, "inventory.0.quantity"),
        ({"inventory": [{"quantity": 2}]}, "inventory.0.description"),
        ({"senha": "x"}, "senha"),
    ],
)
def test_erros_citam_o_campo_e_nunca_o_valor(payload, field):
    with pytest.raises(InvalidField) as error:
        normalize_changes(payload)
    assert error.value.field == field
    assert "2.500" not in str(error.value) and "123" not in str(error.value)


def test_detalhes_de_alergia_so_com_alergias_informadas():
    data = apply_changes(DATA, {"allergyStatus": "Nenhuma alergia relatada"})
    assert "allergies" not in data
    data = apply_changes(DATA, {"rg": None})
    assert "rg" not in data and data["allergies"] == "Dipirona"


# Arquivos --------------------------------------------------------------------------------------
def run(coro):
    return asyncio.run(coro)


def test_armazenamento_local(tmp_path):
    storage = LocalFileStorage(tmp_path / "arquivos")
    key = object_key(str(uuid.uuid4()), str(uuid.uuid4()))
    run(storage.put(key, b"abc", "image/png"))
    assert run(storage.get(key)) == b"abc"
    with pytest.raises(FileExistsError):
        run(storage.put(key, b"outro", "image/png"))
    run(storage.delete(key))
    run(storage.delete(key))  # idempotente
    with pytest.raises(StoredFileMissing):
        run(storage.get(key))
    for bad in ("../fora", "residents/../../x", "/abs/x", "residents/a/b"):
        with pytest.raises(ValueError):
            run(storage.put(bad, b"x", "image/png"))


class FakeBlob:
    def __init__(self, objects: dict, key: str) -> None:
        self.objects, self.key = objects, key

    def upload_from_string(self, data, content_type, if_generation_match):
        assert if_generation_match == 0
        self.objects[self.key] = (data, content_type)

    def download_as_bytes(self):
        from google.api_core.exceptions import NotFound

        if self.key not in self.objects:
            raise NotFound("x")
        return self.objects[self.key][0]

    def delete(self):
        from google.api_core.exceptions import NotFound

        if self.key not in self.objects:
            raise NotFound("x")
        del self.objects[self.key]


class FakeClient:
    def __init__(self) -> None:
        self.objects: dict = {}
        self.buckets: list[str] = []

    def bucket(self, name):
        self.buckets.append(name)
        client = self

        class Bucket:
            def blob(self, key):
                return FakeBlob(client.objects, key)

        return Bucket()


def test_cloud_storage_com_cliente_falso():
    client = FakeClient()
    storage = GcsFileStorage("bucket-teste", client_factory=lambda: client)
    key = object_key(str(uuid.uuid4()), str(uuid.uuid4()))
    run(storage.put(key, b"pdf", "application/pdf"))
    assert client.objects[key] == (b"pdf", "application/pdf")
    assert run(storage.get(key)) == b"pdf"
    run(storage.delete(key))
    run(storage.delete(key))
    with pytest.raises(StoredFileMissing):
        run(storage.get(key))
    assert client.buckets == ["bucket-teste"]


# Ficha de admissão do cliente (D12) -------------------------------------------------------------
def test_campos_da_ficha_de_admissao():
    out = normalize_changes(
        {
            "birthplace": "Contagem/MG",
            "origin": "Instituição de saúde",
            "originDetails": "Hospital X",
            "arrival": "Cadeira de rodas",
            "informant": "Acompanhante",
            "informantName": "Carla",
            "clinicalHistory": ["HAS", "DM", "HAS"],
            "swallowingDifficulty": "Não",
            "diagnosis": "Alzheimer leve",
        }
    )
    assert out["clinicalHistory"] == ["DM", "HAS"]  # ordem do catálogo, sem repetição
    assert out["arrival"] == "Cadeira de rodas"
    data = apply_changes({"name": "A"}, out)
    assert data["originDetails"] == "Hospital X" and data["informantName"] == "Carla"
    data = apply_changes(data, {"origin": "Residência (sozinho)", "informant": "Residente"})
    assert "originDetails" not in data and "informantName" not in data


@pytest.mark.parametrize(
    "payload, field",
    [
        ({"clinicalHistory": ["Gripe"]}, "clinicalHistory"),
        ({"clinicalHistory": "HAS"}, "clinicalHistory"),
        ({"arrival": "Andando"}, "arrival"),
        ({"swallowingDifficulty": True}, "swallowingDifficulty"),
    ],
)
def test_ficha_de_admissao_valores_invalidos(payload, field):
    with pytest.raises(InvalidField) as error:
        normalize_changes(payload)
    assert error.value.field == field


def test_itens_compostos_da_ficha_seguem_a_visibilidade():
    data = {
        "name": "A",
        "origin": "Outros",
        "originDetails": "x",
        "clinicalHistory": ["DM"],
        "clinicalHistoryNotes": "y",
        "informant": "Acompanhante",
        "informantName": "z",
    }
    seen = project(data, frozenset({"origin", "clinicalHistory", "informant"}))
    assert seen == {"name": "A"}
    with pytest.raises(FieldHidden) as refused:
        check_writable({"clinicalHistoryNotes": "w"}, frozenset({"clinicalHistory"}))
    assert refused.value.item == "clinicalHistory"


# Validações pedidas no teste do usuário (2026-12-07): nome, CPF, datas, telefone e UF -----------
TODAY = date(2026, 12, 7)


@pytest.mark.parametrize(
    "payload, field",
    [
        ({"name": "Maria"}, "name"),
        ({"name": "Maria 2"}, "name"),
        ({"name": "Maria @ Silva"}, "name"),
        ({"cpf": "529.982.247-26"}, "cpf"),
        ({"cpf": "111.111.111-11"}, "cpf"),
        ({"birthDate": "2026-12-08"}, "birthDate"),
        ({"birthDate": "1906-12-06"}, "birthDate"),
        ({"admissionDate": "2027-01-01"}, "admissionDate"),
        ({"monthlyFeeStart": "2028-01-01"}, "monthlyFeeStart"),
        ({"address": {"state": "Minas"}}, "address.state"),
        ({"contacts": [{"name": "Carla"}]}, "contacts.0.name"),
        ({"contacts": [{"name": "Carla Prado", "phone": "3199999000"}]}, "contacts.0.phone"),
        ({"contacts": [{"name": "Carla Prado", "phone": "31899990000"}]}, "contacts.0.phone"),
        ({"contacts": [{"name": "Carla Prado", "phone": "01999990000"}]}, "contacts.0.phone"),
        (
            {"contacts": [{"name": "Carla Prado", "address": {"state": "XX"}}]},
            "contacts.0.address.state",
        ),
    ],
)
def test_regras_novas_de_campo(payload, field):
    with pytest.raises(InvalidField) as error:
        normalize_changes(payload, TODAY)
    assert error.value.field == field


def test_regras_novas_aceitam_e_normalizam():
    out = normalize_changes(
        {
            "name": "Ana L.",
            "birthDate": "1906-12-07",
            "admissionDate": "2026-12-07",
            "monthlyFeeStart": "2027-06-01",
            "address": {"state": "mg"},
            "contacts": [
                {"name": "José D'Ávila-Souza", "phone": "(31) 99999-0000"},
                {"name": "Bia Reis", "phone": "(31) 3333-4444"},
            ],
        },
        TODAY,
    )
    assert out["name"] == "Ana L."
    assert out["address"] == {"state": "MG"}
    assert [c["phone"] for c in out["contacts"]] == ["31999990000", "3133334444"]
    assert out["contacts"][0]["name"] == "José D'Ávila-Souza"


def test_entrada_antes_do_nascimento_e_recusada():
    check_dates({"birthDate": "1940-01-01", "admissionDate": "2026-01-01"})
    check_dates({"admissionDate": "2026-01-01"})
    with pytest.raises(InvalidField) as error:
        check_dates({"birthDate": "1940-01-01", "admissionDate": "1939-12-31"})
    assert error.value.field == "admissionDate"
