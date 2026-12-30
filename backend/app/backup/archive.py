"""Regras da cópia e da restauração sobre um contrato pequeno de armazenamento (021).

Nada aqui conhece o fornecedor (Constitution II): `gcs.py` implementa `ObjectBox`. As chaves
citam ids de residentes, por isso resultados e logs só levam contagens (FR-005).
"""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any, Protocol

KEEP_DAYS = 30
OBJECTS = "objects/"
POINTS = "points/"


class ObjectMissing(Exception):
    """O objeto de origem não existe (mais)."""


class ObjectExists(Exception):
    """A chave de destino já existe: nada é sobrescrito."""


class TargetNotEmpty(Exception):
    """A restauração só escreve em destino isolado e vazio."""


@dataclass(frozen=True, slots=True)
class StoredObject:
    key: str
    size: int
    crc32c: str
    created: datetime


class ObjectBox(Protocol):
    def listing(self, prefix: str = "") -> list[StoredObject]: ...

    def copy_in(self, source: ObjectBox, source_key: str, key: str) -> None:
        """Copia sem passar pelo disco. Levanta `ObjectMissing` ou `ObjectExists`."""
        ...

    def read_json(self, key: str) -> Any: ...

    def write_json(self, key: str, data: Any) -> None:
        """Levanta `ObjectExists` se a chave já existe."""
        ...

    def delete(self, key: str) -> None: ...


@dataclass(frozen=True, slots=True)
class BackupResult:
    complete: bool
    total: int  # arquivos na origem que fazem parte do ponto
    copied: int  # copiados nesta execução
    purged: int  # arquivos vencidos apagados do cofre
    refused: int = 0  # limpezas recusadas: aviso, nunca falha


@dataclass(frozen=True, slots=True)
class PointEntry:
    key: str  # chave original (`residents/<rid>/<fid>`)
    stored: str  # onde está no cofre
    size: int
    crc32c: str


@dataclass(frozen=True, slots=True)
class Point:
    at: datetime
    complete: bool
    entries: tuple[PointEntry, ...]


@dataclass(frozen=True, slots=True)
class RestoreReport:
    restored: int
    missing: tuple[str, ...]  # citados no banco e sem cópia íntegra no cofre
    extra: tuple[str, ...]  # no ponto e não citados no banco: só informados
    point_at: datetime | None = None  # o ponto usado como referência de `at`

    @property
    def ok(self) -> bool:
        return not self.missing


def run_backup(source: ObjectBox, vault: ObjectBox, *, now: datetime) -> BackupResult:
    """Copia o que falta, relê o cofre e só então declara o ponto completo (D-002, D-003)."""
    now = now.astimezone(UTC)
    run = now.strftime("%Y%m%dT%H%M%S")
    files = source.listing()
    held = _held(vault)
    pending = [f for f in files if _identity(f) not in held]
    gone: set[str] = set()
    for file in pending:
        try:
            # O sufixo da execução deixa uma cópia estragada para trás sem impedir a próxima.
            vault.copy_in(source, file.key, f"{OBJECTS}{file.key}/{run}")
        except ObjectMissing:
            gone.add(file.key)  # apagado durante a cópia: sai deste ponto, sem erro
        except ObjectExists:
            pass  # reenvio ou outra execução no mesmo segundo: a releitura decide
    held = _held(vault)  # nunca confiar no retorno da cópia
    expected = [f for f in files if f.key not in gone]
    entries = [
        PointEntry(f.key, held[_identity(f)], f.size, f.crc32c)
        for f in expected
        if _identity(f) in held
    ]
    complete = len(entries) == len(expected)
    vault.write_json(
        f"{POINTS}{run}.json",
        {
            "version": 1,
            "at": now.isoformat(),
            "complete": complete,
            "entries": [
                {"key": e.key, "stored": e.stored, "size": e.size, "crc32c": e.crc32c}
                for e in entries
            ],
        },
    )
    copied = sum(f.key not in gone and _identity(f) in held for f in pending)
    purged, refused = _purge(vault, now) if complete else (0, 0)
    return BackupResult(complete, len(expected), copied, purged, refused)


def load_points(vault: ObjectBox) -> list[Point]:
    """Todos os pontos do cofre, do mais antigo ao mais recente."""
    return sorted((_point(vault, o.key) for o in vault.listing(POINTS)), key=lambda p: p.at)


def restore(
    vault: ObjectBox, target: ObjectBox, cited: Iterable[str], *, at: datetime
) -> RestoreReport:
    """Recupera os arquivos que o banco restaurado no instante `at` cita."""
    if target.listing():
        raise TargetNotEmpty
    wanted = sorted(set(cited))
    points = [p for p in load_points(vault) if p.complete]
    reference = next((p for p in points if p.at >= at), None)
    # O banco e os arquivos são copiados em horas diferentes: um ponto só não basta (D-004).
    others = sorted((p for p in points if p is not reference), key=lambda p: abs(p.at - at))
    intact = {(o.key, o.size, o.crc32c) for o in vault.listing(OBJECTS)}
    chosen: dict[str, PointEntry] = {}
    for point in ([reference] if reference else []) + others:
        for entry in point.entries:
            if (entry.stored, entry.size, entry.crc32c) in intact:
                chosen.setdefault(entry.key, entry)
    for key in wanted:
        if key in chosen:
            try:
                target.copy_in(vault, chosen[key].stored, key)
            except ObjectMissing:
                pass  # sumiu do cofre depois da listagem: a releitura abaixo o dá como faltante
    arrived = {_identity(o) for o in target.listing()}
    missing = tuple(
        key
        for key in wanted
        if key not in chosen or (key, chosen[key].size, chosen[key].crc32c) not in arrived
    )
    extra = {e.key for e in reference.entries} - set(wanted) if reference else set()
    return RestoreReport(
        restored=len(wanted) - len(missing),
        missing=missing,
        extra=tuple(sorted(extra)),
        point_at=reference.at if reference else None,
    )


def _identity(file: StoredObject) -> tuple[str, int, str]:
    return file.key, file.size, file.crc32c


def _original(stored: str) -> str:
    """`objects/<chave original>/<execução>` -> chave original."""
    return stored.removeprefix(OBJECTS).rpartition("/")[0]


def _held(vault: ObjectBox) -> dict[tuple[str, int, str], str]:
    """O que o cofre tem de verdade, por (chave original, tamanho, crc32c)."""
    return {(_original(o.key), o.size, o.crc32c): o.key for o in vault.listing(OBJECTS)}


def _point(vault: ObjectBox, key: str) -> Point:
    data = vault.read_json(key)
    entries = tuple(
        PointEntry(e["key"], e["stored"], e["size"], e["crc32c"]) for e in data["entries"]
    )
    return Point(datetime.fromisoformat(data["at"]), data["complete"], entries)


def _purge(vault: ObjectBox, now: datetime) -> tuple[int, int]:
    """Tira pontos vencidos e os arquivos que só eles citavam. Só depois de cópia completa."""
    first_day = now.date() - timedelta(days=KEEP_DAYS)
    refused = 0
    cited: set[str] = set()
    for item in vault.listing(POINTS):
        point = _point(vault, item.key)
        # Por dia de calendário: um atraso de minutos não pode custar o ponto do 30º dia.
        if point.at.astimezone(UTC).date() < first_day:
            if _delete(vault, item.key):
                continue
            refused += 1
        if point.complete:
            cited.update(e.stored for e in point.entries)
    purged = 0
    for item in vault.listing(OBJECTS):
        # A idade respeita a retenção e protege cópias de execuções incompletas.
        if item.key in cited or now - item.created < timedelta(days=KEEP_DAYS):
            continue
        if _delete(vault, item.key):
            purged += 1
        else:
            refused += 1
    return purged, refused


def _delete(vault: ObjectBox, key: str) -> bool:
    try:
        vault.delete(key)
    except Exception:  # a cópia do dia já está feita: a recusa vira contagem, não falha
        return False
    return True
