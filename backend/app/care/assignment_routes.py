"""Rotas HTTP das associações de cuidado (011), contrato em contracts/assignments-api.md.

Mesmas convenções de `/api/care` (010): sessão pelas dependências do acesso (401 antes de tudo),
`Origin`, `no-store` e 422 sem eco pelo guarda do acesso (`/api/care` em `INTERNAL_API`), erros
SEMPRE por `JSONResponse`. Nas escritas NÃO há corpo Pydantic: a permissão é checada antes de o
JSON ser lido (D-007), para o cuidador receber 403 mesmo com corpo inválido.
"""

import json
from collections.abc import Awaitable, Callable, Mapping
from typing import Annotated, Any

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.responses import JSONResponse, Response

from app.access.routes import NO_STORE, ApiError
from app.care.assignment_service import AssignmentService
from app.care.routes import ActorDep, failure
from app.care.service import Actor, CareError

MAX_BODY = 64 * 1024


async def assignment_service(request: Request, _actor: ActorDep) -> AssignmentService:
    runtime = getattr(request.app.state, "care", None)
    service = runtime.assignments if runtime is not None else None
    if service is None:
        raise ApiError(503, "care-unavailable")
    return service


ServiceDep = Annotated[AssignmentService, Depends(assignment_service)]


async def read_body(request: Request) -> Mapping[str, Any]:
    raw = await request.body()
    if len(raw) > MAX_BODY:
        raise CareError("invalid-field", field="body", reason="too-large")
    try:
        data = json.loads(raw or b"null")
    except ValueError:
        data = None
    if not isinstance(data, dict):
        raise CareError("invalid-field", field="body", reason="invalid")
    return data


def _json(result: Any, status_code: int = 200) -> JSONResponse:
    return JSONResponse(result, status_code=status_code, headers=NO_STORE)


async def _write(
    request: Request,
    actor: Actor,
    service: AssignmentService,
    run: Callable[[Mapping[str, Any]], Awaitable[Any]],
) -> Response:
    try:
        service.writer(actor)  # antes de ler o corpo
        return _json(await run(await read_body(request)))
    except CareError as error:
        return failure(error)


router = APIRouter(prefix="/api/care")


@router.get("/residents/{resident_id}/assignments")
async def list_assignments(resident_id: str, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        return _json(await service.list_for_resident(actor, resident_id))
    except CareError as error:
        return failure(error)


@router.post("/residents/{resident_id}/assignments")
async def create_assignment(
    resident_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    try:
        service.writer(actor)
        view, created = await service.create(actor, resident_id, await read_body(request))
    except CareError as error:
        return failure(error)
    return _json(view, 201 if created else 200)


@router.get("/assignments/{assignment_id}")
async def get_assignment(assignment_id: str, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        return _json(await service.get(actor, assignment_id))
    except CareError as error:
        return failure(error)


@router.put("/assignments/{assignment_id}")
async def update_assignment(
    assignment_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    return await _write(request, actor, service, lambda b: service.update(actor, assignment_id, b))


ACTIONS = {
    "pause": AssignmentService.pause,
    "resume": AssignmentService.resume,
    "end": AssignmentService.end,
    "reopen": AssignmentService.reopen,
    "update-version": AssignmentService.update_version,
    "delete": AssignmentService.delete,
}


@router.post("/assignments/{assignment_id}/{action}")
async def assignment_action(
    assignment_id: str, action: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    method = ACTIONS.get(action)
    if method is None:
        return failure(CareError("not-found"))
    return await _write(request, actor, service, lambda b: method(service, actor, assignment_id, b))


def install(application: FastAPI) -> None:
    application.include_router(router)
