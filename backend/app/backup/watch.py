"""Vigia das cópias (021): percebe a cópia que falhou e, sobretudo, a que não rodou.

`problems` é pura e recebe as datas prontas. A leitura dos backups do banco fica atrás de
`DatabaseBackups`, para os testes não falarem com a nuvem.
"""

from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any, Protocol

from app.care.schedule import HOUSE_TZ

# A conferência das 05:00 vem 26 h depois da última cópia das 03:00: com 26 h, o aviso só sairia
# às 17:00 (logic/backup.md §5).
LATE = timedelta(hours=25)
DRILL_EVERY = timedelta(days=90)


def problems(
    now: datetime,
    files_at: datetime | None,
    database_at: datetime | None,
    drill_at: datetime | None,
) -> list[str]:
    found = []
    if files_at is None or now - files_at > LATE:
        found.append("files-backup-late")
    if database_at is None or now - database_at > LATE:
        found.append("database-backup-late")
    house = now.astimezone(HOUSE_TZ)
    reminder = house.weekday() == 0 and house.hour < 12  # um lembrete por semana, não por dia
    if reminder and (drill_at is None or now - drill_at >= DRILL_EVERY):
        found.append("restore-drill-due")
    return found


class DatabaseBackups(Protocol):
    def last_success(self) -> datetime | None:
        """Término do último backup automático concluído; `None` se não há nenhum."""
        ...


class CloudSqlBackups:
    """Lista de backups pela API do Cloud SQL (`projeto:região:instância`)."""

    def __init__(self, instance: str, session: Callable[[], Any]) -> None:
        project, _, name = instance.split(":")
        self._url = (
            f"https://sqladmin.googleapis.com/v1/projects/{project}/instances/{name}/backupRuns"
        )
        self._session = session

    def last_success(self) -> datetime | None:
        answer = self._session().get(self._url, params={"maxResults": 50}, timeout=30)
        answer.raise_for_status()
        # Só o automático: um backup feito à mão não pode esconder que a rotina parou.
        ends = [
            datetime.fromisoformat(run["endTime"])
            for run in answer.json().get("items", [])
            if run.get("status") == "SUCCESSFUL" and run.get("type") == "AUTOMATED"
        ]
        return max(ends, default=None)
