"""Catálogo de cuidados (feature 010): modelos de formulário configuráveis, com versões.

`CareSettings` é a porta de configuração e injeção de `create_app(care=…)`, como
`ResidentsSettings` na 006. Sem injeção, a partida escolhe pelo ambiente (logic/catalog.md):

* store: PostgreSQL do mesmo pool do acesso (exige `DATABASE_URL`);
* habilitação: prévia ligada; produção DESLIGADA salvo `CARE_ENABLED=true` (spec FR-001).
"""

from dataclasses import dataclass

from app.care.store import CareStore


@dataclass(frozen=True, slots=True)
class CareSettings:
    store: CareStore | None = None  # None: PostgreSQL do acesso (se houver banco)
    enabled: bool | None = None  # None: pelo estágio e por CARE_ENABLED
