"""Rotas HTTP da medicação (017): `/api/medication/*`, contrato em contracts/medication-api.md.

Mesmas convenções da 010 a 015: sessão pelas dependências do acesso (401 antes de tudo, mesmo com o
módulo desligado), `Origin`, `no-store` e 422 sem eco pelo guarda do acesso (`/api/medication` em
`INTERNAL_API`), erros SEMPRE por `JSONResponse`. Sem corpo Pydantic: o JSON só é lido depois da
permissão. Com o módulo desligado, toda rota responde `404 not-found`.
"""

from collections.abc import Awaitable, Callable, Mapping
from typing import Annotated, Any

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.responses import JSONResponse, Response

from app.access.routes import NO_STORE, ApiError
from app.care.assignment_routes import read_body
from app.care.routes import ActorDep
from app.care.service import Actor, CareError
from app.medication.service import MedicationService
from app.residents.routes import _read_limited

STATUS = {
    "forbidden": 403,
    "not-found": 404,
    "invalid-field": 400,
    "file-too-large": 413,
    "unsupported-type": 415,
    "medication-changed": 409,
    "prescription-changed": 409,
    "administration-changed": 409,
    "medication-ended": 409,
    "prescription-in-use": 409,
    "resident-archived": 409,
    "task-taken": 409,
    "task-closed": 409,
    "window-closed": 409,
    "residents-unavailable": 503,
    "files-unavailable": 503,
}
EXTENSIONS = {"image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf"}


def failure(error: CareError) -> JSONResponse:
    return JSONResponse(
        {"error": error.code, **error.extra},
        status_code=STATUS.get(error.code, 400),
        headers=NO_STORE,
    )


async def medication_service(request: Request, _actor: ActorDep) -> MedicationService:
    runtime = getattr(request.app.state, "medication", None)
    service = runtime.service if runtime is not None else None
    if service is None:
        raise ApiError(404, "not-found")  # módulo desligado: a rota "não existe" (FR-030)
    return service


ServiceDep = Annotated[MedicationService, Depends(medication_service)]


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


async def _write(
    request: Request,
    actor: Actor,
    service: MedicationService,
    run: Callable[[Mapping[str, Any]], Awaitable[Any]],
) -> Response:
    """Cadastro: o cuidador recebe 403 antes de o corpo ser lido (FR-002)."""
    try:
        service.writer(actor)
        return _json(await run(await read_body(request)))
    except CareError as error:
        return failure(error)


router = APIRouter(prefix="/api/medication")


# Aba do residente e cadastro (US1) ------------------------------------------------------------
@router.get("/residents/{resident_id}")
async def tab(resident_id: str, actor: ActorDep, service: ServiceDep) -> Response:
    return await _run(lambda: service.tab(actor, resident_id))


@router.get("/residents/{resident_id}/grid")
async def grid(
    resident_id: str, actor: ActorDep, service: ServiceDep, month: str | None = None
) -> Response:
    return await _run(lambda: service.grid(actor, resident_id, month))


@router.post("/residents/{resident_id}/medications")
async def create(
    resident_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    async def call():
        service.writer(actor)
        view, created = await service.create(actor, resident_id, await read_body(request))
        return {"medication": view}, created

    return await _created(call)


@router.get("/medications/{medication_id}")
async def get_medication(medication_id: str, actor: ActorDep, service: ServiceDep) -> Response:
    return await _run(lambda: service.get(actor, medication_id))


@router.post("/medications/{medication_id}")
async def update(
    medication_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    return await _write(request, actor, service, lambda b: service.update(actor, medication_id, b))


@router.post("/medications/{medication_id}/replace")
async def replace(
    medication_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    async def call():
        service.writer(actor)
        return await service.replace(actor, medication_id, await read_body(request))

    return await _created(call)


@router.post("/medications/{medication_id}/end")
async def end(
    medication_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    return await _write(request, actor, service, lambda b: service.end(actor, medication_id, b))


@router.post("/medications/{medication_id}/routine")
async def routine(
    medication_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    return await _write(request, actor, service, lambda b: service.routine(actor, medication_id, b))


@router.post("/medications/{medication_id}/prn")
async def prn(
    medication_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    return await _created(
        lambda: service.record_prn(actor, medication_id, lambda: read_body(request))
    )


@router.get("/medications/{medication_id}/history")
async def history(medication_id: str, actor: ActorDep, service: ServiceDep) -> Response:
    return await _run(lambda: service.history(actor, medication_id))


# Receitas -------------------------------------------------------------------------------------
@router.post("/residents/{resident_id}/prescription-files")
async def upload(
    resident_id: str,
    request: Request,
    actor: ActorDep,
    service: ServiceDep,
    requestId: str = "",
) -> Response:
    async def call():
        service.writer(actor)  # antes de ler os bytes
        body = await _read_limited(request)
        return await service.upload(actor, resident_id, request_id=requestId, body=body)

    return await _created(call)


@router.post("/residents/{resident_id}/prescriptions")
async def add_prescription(
    resident_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    async def call():
        service.writer(actor)
        return await service.add_prescription(actor, resident_id, await read_body(request))

    return await _created(call)


@router.post("/prescriptions/{prescription_id}")
async def update_prescription(
    prescription_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    return await _write(
        request, actor, service, lambda b: service.update_prescription(actor, prescription_id, b)
    )


@router.post("/prescriptions/{prescription_id}/delete")
async def delete_prescription(
    prescription_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    return await _write(
        request, actor, service, lambda b: service.delete_prescription(actor, prescription_id, b)
    )


@router.get("/prescriptions/{prescription_id}/file")
async def prescription_file(prescription_id: str, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        content_type, content = await service.read_file(actor, prescription_id)
    except CareError as error:
        return failure(error)
    disposition = "attachment" if content_type == "application/pdf" else "inline"
    name = f"receita.{EXTENSIONS.get(content_type, 'bin')}"
    return Response(
        content,
        media_type=content_type,
        headers={
            "Content-Disposition": f'{disposition}; filename="{name}"',
            "Cache-Control": "private, no-store",
        },
    )


# Doses (US2) ----------------------------------------------------------------------------------
@router.get("/doses/{task_id}")
async def dose(task_id: str, actor: ActorDep, service: ServiceDep) -> Response:
    return await _run(lambda: service.dose(actor, task_id))


@router.post("/doses/{task_id}/record")
async def record(task_id: str, request: Request, actor: ActorDep, service: ServiceDep) -> Response:
    return await _run(lambda: service.record(actor, task_id, lambda: read_body(request)))


@router.post("/administrations/{administration_id}/correct")
async def correct(
    administration_id: str, request: Request, actor: ActorDep, service: ServiceDep
) -> Response:
    return await _run(lambda: service.correct(actor, administration_id, lambda: read_body(request)))


def install(application: FastAPI) -> None:
    application.include_router(router)
