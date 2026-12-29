"""Cadastro de residentes, foto, anexos e QR (feature 006).

`ResidentsSettings` é a porta de configuração e injeção de `create_app(residents=…)`, como
`AccessSettings` na 004. Sem injeção, a partida escolhe pelo ambiente (logic/runtime.md):

* store: PostgreSQL do mesmo pool do acesso (exige `DATABASE_URL`);
* arquivos: `FILES_STORAGE=gcs` + `FILES_BUCKET`, ou `FILES_STORAGE=local` + `FILES_LOCAL_DIR`;
  sem configuração, os anexos respondem `503 files-unavailable` e o resto funciona;
* habilitação: prévia ligada; produção DESLIGADA salvo `RESIDENTS_ENABLED=true`
  (gate de dados reais, spec FR-041).
"""

from dataclasses import dataclass

from app.residents.assessments import AssessmentStore
from app.residents.catalog import MAX_FILES_PER_CATEGORY
from app.residents.cep import PROVIDER_TIMEOUT_SECONDS, CepProvider
from app.residents.files import FileStorage
from app.residents.store import ResidentsStore


@dataclass(frozen=True, slots=True)
class ResidentsSettings:
    store: ResidentsStore | None = None  # None: PostgreSQL do acesso (se houver banco)
    files: FileStorage | None = None  # None: pelo ambiente (FILES_*), ou indisponível
    enabled: bool | None = None  # None: pelo estágio e por RESIDENTS_ENABLED
    max_files_per_category: int = MAX_FILES_PER_CATEGORY
    # 007: provedores de CEP na ordem de tentativa. None: o gratuito, pelo ambiente.
    cep_providers: tuple[CepProvider, ...] | None = None
    cep_timeout: float = PROVIDER_TIMEOUT_SECONDS
    # 020 (US3): avaliações de enfermagem. None: PostgreSQL do acesso; sem banco e sem injeção,
    # o recurso fica desligado (rotas 404) e o perfil é exatamente o de antes (D-009).
    assessments: AssessmentStore | None = None
