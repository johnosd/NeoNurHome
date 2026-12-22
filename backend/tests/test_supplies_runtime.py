"""Partida dos materiais (018, T010): habilitação por estágio e por `SUPPLIES_ENABLED`."""

from types import SimpleNamespace

import pytest

from app.supplies import SuppliesSettings
from app.supplies.runtime import SuppliesConfigError, build_supplies_runtime
from tests.contracts.supplies_fakes_018 import InMemorySupplyStore

ACCESS = SimpleNamespace(pool=None, settings=None)
RESIDENTS = SimpleNamespace(service=SimpleNamespace(store=None))


def build(stage: str, env: dict, **settings):
    return build_supplies_runtime(
        SuppliesSettings(store=InMemorySupplyStore(), **settings),
        ACCESS,
        RESIDENTS,
        stage=stage,
        environ=env,
    )


def test_previa_ligada_e_producao_desligada_por_padrao():
    assert build("preview", {}).service is not None
    assert build("production", {}).service is None
    assert build("production", {"SUPPLIES_ENABLED": "true"}).service is not None
    assert build("preview", {"SUPPLIES_ENABLED": "false"}).service is None


def test_valor_invalido_recusa_citando_so_o_nome():
    with pytest.raises(SuppliesConfigError) as caught:
        build("preview", {"SUPPLIES_ENABLED": "talvez"})
    assert "SUPPLIES_ENABLED" in str(caught.value) and "talvez" not in str(caught.value)


def test_sem_banco_sem_injecao_ou_sem_residentes_fica_desligado():
    assert (
        build_supplies_runtime(None, ACCESS, RESIDENTS, stage="preview", environ={}).service is None
    )
    no_residents = SimpleNamespace(service=None)
    runtime = build_supplies_runtime(
        SuppliesSettings(store=InMemorySupplyStore()),
        ACCESS,
        no_residents,
        stage="preview",
        environ={},
    )
    assert runtime.service is None
