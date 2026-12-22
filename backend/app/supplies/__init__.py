"""Materiais (feature 018): cadastro de materiais com preço, registro de uso por residente e
fechamento do mês em quantidade e valor (custo da casa).

`SuppliesSettings` é a porta de configuração e injeção de `create_app(supplies=…)`, como
`MedicationSettings` na 017. Sem injeção, a partida escolhe pelo ambiente (plan.md, D-009):

* store: PostgreSQL do mesmo pool do acesso; sem banco e sem injeção, o módulo fica desligado;
* habilitação: exige Residentes ligados; prévia ligada, produção DESLIGADA salvo
  `SUPPLIES_ENABLED=true`.
"""

from dataclasses import dataclass

from app.supplies.store import SupplyStore


@dataclass(frozen=True, slots=True)
class SuppliesSettings:
    store: SupplyStore | None = None  # None: PostgreSQL do acesso (se houver banco)
    enabled: bool | None = None  # None: pelo estágio e por SUPPLIES_ENABLED
