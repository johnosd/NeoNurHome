"""Rotas HTTP da Rotina (012), contrato em contracts/routine-api.md.

Mesmas convenções de `/api/care` (010/011): sessão pelas dependências do acesso (401 antes de
tudo), `Origin`, `no-store` e 422 sem eco pelo guarda do acesso (`/api/care` em `INTERNAL_API`),
erros SEMPRE por `JSONResponse`. Sem corpo Pydantic: o serviço lê o JSON (`read`) só depois de
conferir a permissão que depende da tarefa (autor, dono da reserva).
"""

from collections.abc import Awaitable, Callable
from typing import Annotated, Any

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.responses import JSONResponse, Response

from app.access.routes import NO_STORE, ApiError
from app.care.assignment_routes import read_body
from app.care.routes import ActorDep, failure
from app.care.service import CareError
from app.care.shift_service import ShiftService
from app.care.task_service import TaskService


async def task_service(request: Request, _actor: ActorDep) -> TaskService:
    runtime = getattr(request.app.state, "care", None)
    service = runtime.tasks if runtime is not None else None
    if service is None:
        raise ApiError(503, "care-unavailable")
    return service


ServiceDep = Annotated[TaskService, Depends(task_service)]


def _json(result: Any, status_code: int = 200) -> JSONResponse:
    return JSONResponse(result, status_code=status_code, headers=NO_STORE)


async def _run(call: Callable[[], Awaitable[Any]]) -> Response:
    try:
        return _json(await call())
    except CareError as error:
        return failure(error)


router = APIRouter(prefix="/api/care")


async def shift_service(request: Request, _actor: ActorDep) -> ShiftService:
    runtime = getattr(request.app.state, "care", None)
    if runtime is None or runtime.tasks is None:
        raise ApiError(503, "care-unavailable")
    if runtime.shifts is None:  # 020: recurso desligado
        raise ApiError(404, "not-found")
    return runtime.shifts


ShiftDep = Annotated[ShiftService, Depends(shift_service)]


@router.get("/shifts")
async def get_shifts(actor: ActorDep, service: ShiftDep) -> Response:
    return await _run(lambda: service.get(actor))


@router.put("/shifts")
async def put_shifts(request: Request, actor: ActorDep, service: ShiftDep) -> Response:
    return await _run(lambda: service.save(actor, lambda: read_body(request)))


@router.get("/routine")
async def routine(request: Request, actor: ActorDep, service: ServiceDep) -> Response:
    return await _run(lambda: service.routine(actor, request.query_params.get("date")))


@router.get("/routine/summary")
async def routine_summary(request: Request, actor: ActorDep, service: ServiceDep) -> Response:
    return await _run(lambda: service.routine_summary(actor, request.query_params.get("day")))


@router.get("/routine/options")
async def options(actor: ActorDep, service: ServiceDep) -> Response:
    return await _run(lambda: service.options(actor))


@router.post("/tasks")
async def add_task(request: Request, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        result, created = await service.add(actor, lambda: read_body(request))
    except CareError as error:
        return failure(error)
    return _json(result, 201 if created else 200)


@router.get("/tasks/{task_id}")
async def get_task(task_id: str, actor: ActorDep, service: ServiceDep) -> Response:
    return await _run(lambda: service.task(actor, task_id))


@router.get("/residents/{resident_id}/records")
async def records(
    resident_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    raw_limit = request.query_params.get("limit")
    try:
        limit = None if raw_limit is None else int(raw_limit)
    except ValueError:
        return failure(CareError("invalid-field", field="limit", reason="invalid"))
    before = request.query_params.get("before")
    return await _run(lambda: service.records(actor, resident_id, before=before, limit=limit))


@router.post("/routine/pause")
async def pause(request: Request, actor: ActorDep, service: ServiceDep) -> Response:
    return await _run(lambda: service.pause(actor, lambda: read_body(request)))


@router.post("/routine/resume")
async def resume(request: Request, actor: ActorDep, service: ServiceDep) -> Response:
    return await _run(lambda: service.resume(actor, lambda: read_body(request)))


ACTIONS = {
    "start": TaskService.start,
    "release": TaskService.release,
    "leave": TaskService.leave,  # fechar o popup: só a própria reserva
    "complete": TaskService.complete,
    "skip": TaskService.skip,
    "undo-skip": TaskService.undo_skip,
    "correct": TaskService.correct,
    "cancel": TaskService.cancel,
    "note": TaskService.set_note,  # 013: observação só deste horário
}


@router.post("/tasks/{task_id}/{action}")
async def task_action(
    task_id: str, action: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    method = ACTIONS.get(action)
    if method is None:
        return failure(CareError("not-found"))
    return await _run(lambda: method(service, actor, task_id, lambda: read_body(request)))


def install(application: FastAPI) -> None:
    application.include_router(router)
