"""Rotas HTTP do relatório (019): `/api/reports/*`, contrato em contracts/api.md.

Mesmas convenções de `/api/care`: sessão antes de tudo, `Origin`, `no-store` e 422 sem eco pelo
guarda do acesso (`INTERNAL_API`), erros por `JSONResponse`, sem corpo Pydantic e papel conferido
antes de o corpo ser lido.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, FastAPI, Query, Request
from fastapi.responses import JSONResponse, Response

from app.access.routes import NO_STORE, ApiError
from app.care.assignment_routes import read_body
from app.care.routes import ActorDep, failure
from app.care.service import CareError
from app.reports.service import ReportsService


async def reports_service(request: Request, _actor: ActorDep) -> ReportsService:
    runtime = getattr(request.app.state, "reports", None)
    service = runtime.service if runtime is not None else None
    if service is None:
        raise ApiError(404, "not-found")  # módulo desligado não existe
    return service


ServiceDep = Annotated[ReportsService, Depends(reports_service)]
router = APIRouter(prefix="/api/reports")


@router.get("/residents")
async def search(actor: ActorDep, service: ServiceDep, q: str = Query("", max_length=100)):
    try:
        return JSONResponse(await service.search(actor, q), headers=NO_STORE)
    except CareError as error:
        return failure(error)


@router.get("/options")
async def options(actor: ActorDep, service: ServiceDep) -> Response:
    try:
        return JSONResponse(await service.options(actor), headers=NO_STORE)
    except CareError as error:
        return failure(error)


@router.get("/residents/{resident_id}")
async def preview(
    resident_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    params = request.query_params
    try:
        document, _chosen, _period = await service.document(
            actor,
            resident_id,
            since=params.get("from"),
            until=params.get("to"),
            shift=params.get("shift"),
            blocks=params.get("blocks"),
        )
    except CareError as error:
        return failure(error)
    return JSONResponse(document, headers=NO_STORE)


@router.post("/residents/{resident_id}/pdf")
async def generate(
    resident_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    try:
        service.allow(actor)  # antes de ler o corpo
        content, filename = await service.pdf(actor, resident_id, await read_body(request))
    except CareError as error:
        return failure(error)
    return Response(
        content,
        media_type="application/pdf",
        headers={**NO_STORE, "Content-Disposition": f'attachment; filename="{filename}"'},
    )


def install(application: FastAPI) -> None:
    application.include_router(router)
