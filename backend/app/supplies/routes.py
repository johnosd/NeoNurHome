"""Rotas HTTP dos materiais (018): `/api/supplies/*`, contrato em contracts/supplies-api.md.

Mesmas convenções da 010 a 017: sessão pelas dependências do acesso (401 antes de tudo, mesmo com
o módulo desligado), `Origin`, `no-store` e 422 sem eco pelo guarda do acesso (`/api/supplies` em
`INTERNAL_API`), erros SEMPRE por `JSONResponse`. Sem corpo Pydantic: o JSON só é lido depois da
permissão. Com o módulo desligado, toda rota responde `404 not-found`.
"""

from collections.abc import Awaitable, Callable
from typing import Annotated, Any

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.responses import JSONResponse, Response

from app.access.routes import NO_STORE, ApiError
from app.care.assignment_routes import read_body
from app.care.routes import ActorDep
from app.care.service import CareError
from app.supplies.service import SuppliesService

STATUS = {
    "forbidden": 403,
    "not-found": 404,
    "invalid-field": 400,
    "item-name-taken": 409,
    "item-code-taken": 409,
    "item-changed": 409,
    "item-in-use": 409,
    "item-inactive": 409,
    "resident-archived": 409,
    "window-closed": 409,
    "use-changed": 409,
    "residents-unavailable": 503,
}


def failure(error: CareError) -> JSONResponse:
    return JSONResponse(
        {"error": error.code, **error.extra},
        status_code=STATUS.get(error.code, 400),
        headers=NO_STORE,
    )


async def supplies_service(request: Request, _actor: ActorDep) -> SuppliesService:
    runtime = getattr(request.app.state, "supplies", None)
    service = runtime.service if runtime is not None else None
    if service is None:
        raise ApiError(404, "not-found")  # módulo desligado: a rota "não existe" (FR-025)
    return service


ServiceDep = Annotated[SuppliesService, Depends(supplies_service)]


def _json(result: Any, status_code: int = 200) -> JSONResponse:
    return JSONResponse(result, status_code=status_code, headers=NO_STORE)


async def _run(call: Callable[[], Awaitable[Any]]) -> Response:
    try:
        return _json(await call())
    except CareError as error:
        return failure(error)


async def _created(call: Callable[[], Awaitable[tuple[Any, bool]]]) -> Response:
    try:
        result, created = await call()
    except CareError as error:
        return failure(error)
    return _json(result, 201 if created else 200)


router = APIRouter(prefix="/api/supplies")


# Materiais (US1) ------------------------------------------------------------------------------
@router.get("/items")
async def list_items(actor: ActorDep, service: ServiceDep) -> Response:
    return await _run(lambda: service.list_items(actor))


@router.post("/items")
async def create_item(request: Request, actor: ActorDep, service: ServiceDep) -> Response:
    async def call():
        service.writer(actor)  # o cuidador recebe 403 antes de o corpo ser lido (FR-005)
        return await service.create_item(actor, await read_body(request))

    return await _created(call)


@router.post("/items/{item_id}")
async def update_item(
    item_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    async def call():
        service.writer(actor)
        return await service.update_item(actor, item_id, await read_body(request))

    return await _run(call)


@router.post("/items/{item_id}/active")
async def set_active(
    item_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    async def call():
        service.writer(actor)
        return await service.set_active(actor, item_id, await read_body(request))

    return await _run(call)


@router.post("/items/{item_id}/delete")
async def delete_item(
    item_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    async def call():
        service.writer(actor)
        return await service.delete_item(actor, item_id, await read_body(request))

    return await _run(call)


@router.get("/items/{item_id}/history")
async def item_history(item_id: str, actor: ActorDep, service: ServiceDep) -> Response:
    return await _run(lambda: service.item_history(actor, item_id))


# Aba do residente e usos (US2, US4) -----------------------------------------------------------
@router.get("/residents/{resident_id}")
async def tab(
    resident_id: str, actor: ActorDep, service: ServiceDep, month: str | None = None
) -> Response:
    return await _run(lambda: service.tab(actor, resident_id, month))


@router.post("/residents/{resident_id}/uses")
async def record_use(
    resident_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    return await _created(
        lambda: service.record_use(actor, resident_id, lambda: read_body(request))
    )


@router.post("/uses/{use_id}/correct")
async def correct(use_id: str, request: Request, actor: ActorDep, service: ServiceDep) -> Response:
    return await _run(lambda: service.correct(actor, use_id, lambda: read_body(request)))


@router.post("/uses/{use_id}/void")
async def void(use_id: str, request: Request, actor: ActorDep, service: ServiceDep) -> Response:
    return await _run(lambda: service.void(actor, use_id, lambda: read_body(request)))


# Fechamento do mês (US3) ----------------------------------------------------------------------
@router.get("/closing")
async def closing(
    actor: ActorDep,
    service: ServiceDep,
    month: str | None = None,
    item: str | None = None,
    category: str | None = None,
    resident: str | None = None,
) -> Response:
    return await _run(
        lambda: service.closing(actor, month, item=item, category=category, resident=resident)
    )


@router.get("/closing/day")
async def closing_day(
    actor: ActorDep,
    service: ServiceDep,
    date: str | None = None,
    item: str | None = None,
    category: str | None = None,
    resident: str | None = None,
) -> Response:
    return await _run(
        lambda: service.closing_day(actor, date, item=item, category=category, resident=resident)
    )


def install(application: FastAPI) -> None:
    application.include_router(router)
