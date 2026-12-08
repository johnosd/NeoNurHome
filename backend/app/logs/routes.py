"""Rota dos logs (009): `GET /api/logs`, contrato em contracts/logs-api.md.

Só o gestor (sessão pronta); erros SEMPRE por `JSONResponse`, como no acesso (004). `no-store`
e o 422 sem eco da entrada vêm de `app.access.routes` (que reconhece o prefixo `/api/logs`).
"""

from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, FastAPI, Query, Request
from fastapi.responses import JSONResponse, Response

from app.access.routes import ApiError, ManagerPrincipal, error_response
from app.logs.service import LogsService, decode_cursor
from app.logs.store import LogKind, LogQuery

router = APIRouter()


async def logs_service(request: Request) -> LogsService:
    service = getattr(request.app.state, "logs", None)
    if service is None:
        raise ApiError(503, "access-unavailable")
    return service


ServiceDep = Annotated[LogsService, Depends(logs_service)]


def _utc(value: datetime | None) -> datetime | None:
    if value is not None and value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value


@router.get("/api/logs")
async def list_logs(
    _manager: ManagerPrincipal,  # antes do serviço: sem sessão é 401, outro perfil é 403
    service: ServiceDep,
    kind: LogKind = "all",
    account: UUID | None = None,
    resident: UUID | None = None,
    since: datetime | None = None,
    until: datetime | None = None,
    before: str | None = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> Response:
    try:
        cursor = decode_cursor(before) if before is not None else None
    except ValueError:
        return error_response(422, "invalid-request")
    query = LogQuery(
        kind=kind,
        account_id=str(account) if account else None,
        resident_id=str(resident) if resident else None,
        since=_utc(since),
        until=_utc(until),
        before=cursor,
        limit=limit,
    )
    return JSONResponse(await service.list(query))


def install(application: FastAPI) -> None:
    application.include_router(router)
