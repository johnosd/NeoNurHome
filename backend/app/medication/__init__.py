"""Medicação do residente (feature 017): medicamentos, receitas e doses na Rotina.

`MedicationSettings` é a porta de configuração e injeção de `create_app(medication=…)`, como
`CareSettings` na 010. Sem injeção, a partida escolhe pelo ambiente (plan.md, D-010):

* store: PostgreSQL do mesmo pool do acesso; sem banco e sem injeção, o módulo fica desligado;
* habilitação: exige Cuidados (Rotina) e Residentes ligados; prévia ligada, produção DESLIGADA
  salvo `MEDICATION_ENABLED=true`;
* vias do cuidador: `MEDICATION_CAREGIVER_ROUTES` (configuração institucional, ADR-012), padrão
  `oral,topica`; valor inválido recusa a partida citando só o nome da variável.
"""

from dataclasses import dataclass

from app.medication.store import MedicationStore


@dataclass(frozen=True, slots=True)
class MedicationSettings:
    store: MedicationStore | None = None  # None: PostgreSQL do acesso (se houver banco)
    enabled: bool | None = None  # None: pelo estágio e por MEDICATION_ENABLED
    caregiver_routes: tuple[str, ...] | None = None  # None: MEDICATION_CAREGIVER_ROUTES
    # 020 (US1): motivo obrigatório no "Não administrado" (FR-003). None: ligado com o store
    # PostgreSQL da partida e DESLIGADO com store injetado, que é como os contratos travados da
    # 017 rodam (um deles corrige para "não" com nota e sem motivo). Os contratos da 020 passam
    # True. Dose variável e dose aplicada não dependem disto (D-007).
    require_reason: bool | None = None
