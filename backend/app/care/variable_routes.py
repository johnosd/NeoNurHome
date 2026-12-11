"""Rotas HTTP das variáveis de cuidado (015), contrato em contracts/variables-api.md.

Mesmas convenções da 011: sessão (401), módulo (503), perfil ANTES de ler o corpo (403 mesmo com
corpo quebrado), sem corpo Pydantic nas escritas, erros sempre por `JSONResponse`.
Nenhuma rota expõe observações (FR-033).
"""

from typing import Annotated

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.responses import JSONResponse, Response

from app.access.routes import NO_STORE, ApiError
from app.care.assignment_routes import read_body
from app.care.routes import ActorDep, failure
from app.care.routes import ServiceDep as TemplatesDep
from app.care.service import CareError
from app.care.variable_service import VariableService


async def variable_service(request: Request, _actor: ActorDep) -> VariableService:
    runtime = getattr(request.app.state, "care", None)
    service = runtime.variables if runtime is not None else None
    if service is None:
        raise ApiError(503, "care-unavailable")
    return service


ServiceDep = Annotated[VariableService, Depends(variable_service)]

router = APIRouter(prefix="/api/care")


@router.get("/variables")
async def list_variables(actor: ActorDep, service: ServiceDep) -> Response:
    try:
        return JSONResponse(await service.list_variables(actor), headers=NO_STORE)
    except CareError as error:
        return failure(error)


@router.post("/variables")
async def create(request: Request, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        service.writer(actor)
        view, created = await service.create(actor, await read_body(request))
    except CareError as error:
        return failure(error)
    return JSONResponse(view, status_code=201 if created else 200, headers=NO_STORE)


@router.put("/variables/{code}")
async def save(code: str, request: Request, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        service.writer(actor)
        result = await service.save(actor, code, await read_body(request))
    except CareError as error:
        return failure(error)
    return JSONResponse(result, headers=NO_STORE)


@router.get("/variables/{code}/versions")
async def versions(code: str, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        return JSONResponse(await service.versions(actor, code), headers=NO_STORE)
    except CareError as error:
        return failure(error)


@router.post("/templates/{template_id}/fields/{key}/link")
async def link(
    template_id: str,
    key: str,
    request: Request,
    actor: ActorDep,
    service: ServiceDep,
    templates: TemplatesDep,
) -> Response:
    try:
        service.writer(actor)
        await service.link(actor, template_id, key, await read_body(request))
        return JSONResponse(await templates.get_template(actor, template_id), headers=NO_STORE)
    except CareError as error:
        return failure(error)


async def _set_active(request, code, actor, service, active: bool) -> Response:
    try:
        service.writer(actor)  # antes de ler o corpo
        result = await service.set_active(actor, code, await read_body(request), active)
        return JSONResponse(result, headers=NO_STORE)
    except CareError as error:
        return failure(error)


@router.post("/variables/{code}/deactivate")
async def deactivate(code: str, request: Request, actor: ActorDep, service: ServiceDep) -> Response:
    return await _set_active(request, code, actor, service, False)


@router.post("/variables/{code}/activate")
async def activate(code: str, request: Request, actor: ActorDep, service: ServiceDep) -> Response:
    return await _set_active(request, code, actor, service, True)


def install(application: FastAPI) -> None:
    application.include_router(router)
