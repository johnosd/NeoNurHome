"""Rotas HTTP do catálogo de cuidados (010): `/api/care/*`, contrato em contracts/care-api.md.

Mesmas convenções da 004/006: erros SEMPRE por `JSONResponse`; `Origin`, `no-store` e 422 sem eco
pelo guarda do acesso (`/api/care` em `INTERNAL_API`); sessão pelas dependências do acesso.
A sessão é conferida antes do módulo: sem sessão é 401 mesmo com o módulo desligado.
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

from app.access.routes import NO_STORE, ApiError, ready_principal
from app.access.service import Principal
from app.care.service import Actor, CareError, CareService

STATUS = {
    "forbidden": 403,
    "not-found": 404,
    "invalid-field": 400,
    "name-taken": 409,
    "template-changed": 409,
    "template-in-use": 409,
    # 011: associações
    "already-assigned": 409,
    "template-unavailable": 409,
    "assignment-changed": 409,
    "resident-archived": 409,
    "residents-unavailable": 503,
    # 012: Rotina
    "task-taken": 409,
    "task-closed": 409,
    "task-changed": 409,
    "window-closed": 409,
    "shifts-changed": 409,  # 020: plantões
    "medication-dose": 409,  # 017: dose só pelas rotas da medicação
    # 015: variáveis
    "variable-changed": 409,
    "variable-in-use": 409,
    "link-refused": 409,
}


def failure(error: CareError) -> JSONResponse:
    return JSONResponse(
        {"error": error.code, **error.extra},
        status_code=STATUS.get(error.code, 400),
        headers=NO_STORE,
    )


def actor_of(principal: Annotated[Principal, Depends(ready_principal)]) -> Actor:
    return Actor.of(principal.account)


ActorDep = Annotated[Actor, Depends(actor_of)]


async def care_service(request: Request, _actor: ActorDep) -> CareService:
    runtime = getattr(request.app.state, "care", None)
    service = runtime.service if runtime is not None else None
    if service is None:
        raise ApiError(503, "care-unavailable")
    return service


ServiceDep = Annotated[CareService, Depends(care_service)]


class CreateBody(BaseModel):
    requestId: str = Field(max_length=64)
    definition: dict[str, Any]


class UpdateBody(BaseModel):
    requestId: str = Field(max_length=64)
    version: int
    definition: dict[str, Any]


class ActionBody(BaseModel):
    requestId: str = Field(max_length=64)


router = APIRouter(prefix="/api/care")


@router.get("/templates")
async def list_templates(actor: ActorDep, service: ServiceDep) -> Response:
    return JSONResponse(await service.list_templates(actor))


@router.post("/templates")
async def create(body: CreateBody, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        view, created = await service.create(actor, body.requestId, body.definition)
    except CareError as error:
        return failure(error)
    return JSONResponse({"template": view}, status_code=201 if created else 200)


@router.get("/templates/{template_id}")
async def get_template(template_id: str, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        return JSONResponse(await service.get_template(actor, template_id))
    except CareError as error:
        return failure(error)


@router.put("/templates/{template_id}")
async def update(
    template_id: str, body: UpdateBody, actor: ActorDep, service: ServiceDep
) -> Response:
    try:
        result = await service.update(
            actor, template_id, body.requestId, body.version, body.definition
        )
    except CareError as error:
        return failure(error)
    return JSONResponse(result)


async def _set_active(template_id, body, actor, service, active: bool) -> Response:
    try:
        return JSONResponse(await service.set_active(actor, template_id, body.requestId, active))
    except CareError as error:
        return failure(error)


@router.post("/templates/{template_id}/deactivate")
async def deactivate(
    template_id: str, body: ActionBody, actor: ActorDep, service: ServiceDep
) -> Response:
    return await _set_active(template_id, body, actor, service, False)


@router.post("/templates/{template_id}/activate")
async def activate(
    template_id: str, body: ActionBody, actor: ActorDep, service: ServiceDep
) -> Response:
    return await _set_active(template_id, body, actor, service, True)


@router.post("/templates/{template_id}/delete")
async def delete(
    template_id: str, body: ActionBody, actor: ActorDep, service: ServiceDep
) -> Response:
    try:
        return JSONResponse(await service.delete(actor, template_id, body.requestId))
    except CareError as error:
        return failure(error)


@router.get("/templates/{template_id}/versions")
async def versions(template_id: str, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        return JSONResponse(await service.versions(actor, template_id))
    except CareError as error:
        return failure(error)


@router.get("/templates/{template_id}/versions/{number}")
async def version(template_id: str, number: int, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        return JSONResponse(await service.version(actor, template_id, number))
    except CareError as error:
        return failure(error)


def install(application: FastAPI) -> None:
    application.include_router(router)
