"""Rotas HTTP dos residentes (006): `/api/residents/*`, contrato em contracts/residents-api.md.

Mesmas convenções da 004: erros SEMPRE por `JSONResponse`; `Origin` e `no-store` pelo
`access_guard` (que cobre `/api/residents`); sessão e conta pelas dependências do acesso.
"""

from typing import Annotated, Any
from urllib.parse import quote

from fastapi import APIRouter, Depends, FastAPI, Query, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

from app.access.routes import NO_STORE, ApiError, ready_principal
from app.access.service import Principal
from app.residents.assessment_service import AssessmentService
from app.residents.service import Actor, ResidentsError, ResidentsService

MAX_BODY = 10 * 1024 * 1024 + 1  # lê no máximo o maior limite + 1 byte (research R5)
STATUS = {
    "forbidden": 403,
    "field-hidden": 403,
    "not-found": 404,
    "invalid-field": 400,
    "invalid-role": 400,
    "invalid-item": 400,
    "invalid-file-type": 400,
    "file-too-large": 400,
    "cpf-taken": 409,
    "resident-changed": 409,
    "resident-archived": 409,
    "assessment-changed": 409,
    "file-limit": 409,
    "files-unavailable": 503,
    "cep-not-found": 404,
    "cep-unavailable": 503,
}


def failure(error: ResidentsError) -> JSONResponse:
    return JSONResponse(
        {"error": error.code, **error.extra},
        status_code=STATUS.get(error.code, 400),
        headers=NO_STORE,
    )


async def residents_service(request: Request) -> ResidentsService:
    runtime = getattr(request.app.state, "residents", None)
    service = runtime.service if runtime is not None else None
    if service is None:
        raise ApiError(503, "residents-unavailable")
    return service


ServiceDep = Annotated[ResidentsService, Depends(residents_service)]


def actor_of(principal: Annotated[Principal, Depends(ready_principal)]) -> Actor:
    return Actor.of(principal.account)


ActorDep = Annotated[Actor, Depends(actor_of)]


class CreateBody(BaseModel):
    requestId: str = Field(max_length=64)
    data: dict[str, Any]


class PatchBody(BaseModel):
    requestId: str = Field(max_length=64)
    version: int
    data: dict[str, Any]


class VersionBody(BaseModel):
    requestId: str = Field(max_length=64)
    version: int


class VisibilityBody(BaseModel):
    requestId: str = Field(max_length=64)
    role: str = Field(max_length=40)
    item: str = Field(max_length=60)
    visible: bool


class CepBody(BaseModel):
    cep: str = Field(max_length=16)
    target: str = Field(max_length=16)  # texto de propósito: valor errado é 400, não 422


router = APIRouter(prefix="/api/residents")


@router.get("")
async def list_residents(actor: ActorDep, service: ServiceDep, status: str = "active") -> Response:
    if status not in ("active", "archived"):
        return failure(ResidentsError("invalid-field", field="status"))
    return JSONResponse(await service.list_residents(actor, archived=status == "archived"))


@router.post("")
async def create(body: CreateBody, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        view, created = await service.create(actor, body.requestId, body.data)
    except ResidentsError as error:
        return failure(error)
    return JSONResponse({"resident": view}, status_code=201 if created else 200)


# Rotas fixas ANTES de `/{resident_id}` --------------------------------------------------------
@router.get("/visibility")
async def visibility(actor: ActorDep, service: ServiceDep) -> Response:
    try:
        return JSONResponse(await service.visibility(actor))
    except ResidentsError as error:
        return failure(error)


@router.put("/visibility")
async def set_visibility(body: VisibilityBody, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        result = await service.set_visibility(
            actor, body.requestId, body.role, body.item, body.visible
        )
    except ResidentsError as error:
        return failure(error)
    return JSONResponse(result)


# 007: POST para o CEP não ir na URL (nem no log de acesso).
@router.post("/cep-lookup")
async def cep_lookup(body: CepBody, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        return JSONResponse(await service.lookup_cep(actor, body.cep, body.target))
    except ResidentsError as error:
        return failure(error)


@router.get("/{resident_id}")
async def get_resident(resident_id: str, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        return JSONResponse({"resident": await service.get(actor, resident_id)})
    except ResidentsError as error:
        return failure(error)


@router.patch("/{resident_id}")
async def update(
    resident_id: str, body: PatchBody, actor: ActorDep, service: ServiceDep
) -> Response:
    try:
        view = await service.update(actor, resident_id, body.requestId, body.version, body.data)
    except ResidentsError as error:
        return failure(error)
    return JSONResponse({"resident": view})


async def _archive(resident_id, body, actor, service, archived: bool) -> Response:
    try:
        view = await service.set_archived(
            actor, resident_id, body.requestId, body.version, archived
        )
    except ResidentsError as error:
        return failure(error)
    return JSONResponse({"resident": view})


@router.post("/{resident_id}/archive")
async def archive(
    resident_id: str, body: VersionBody, actor: ActorDep, service: ServiceDep
) -> Response:
    return await _archive(resident_id, body, actor, service, True)


@router.post("/{resident_id}/reactivate")
async def reactivate(
    resident_id: str, body: VersionBody, actor: ActorDep, service: ServiceDep
) -> Response:
    return await _archive(resident_id, body, actor, service, False)


@router.get("/{resident_id}/history")
async def history(
    resident_id: str,
    actor: ActorDep,
    service: ServiceDep,
    before: Annotated[int | None, Query(ge=1)] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> Response:
    try:
        return JSONResponse(
            await service.history(actor, resident_id, before_id=before, limit=limit)
        )
    except ResidentsError as error:
        return failure(error)


# 020 (US3): avaliação de enfermagem -------------------------------------------------------------
async def assessment_service(request: Request, _residents: ServiceDep) -> AssessmentService:
    found = request.app.state.residents.assessments
    if found is None:
        raise ApiError(404, "not-found")
    return found


AssessmentDep = Annotated[AssessmentService, Depends(assessment_service)]


async def _body(request: Request) -> Any:
    try:
        return await request.json()
    except ValueError:
        return None


@router.get("/{resident_id}/assessments")
async def list_assessments(resident_id: str, actor: ActorDep, service: AssessmentDep) -> Response:
    try:
        return JSONResponse(await service.list(actor, resident_id))
    except ResidentsError as error:
        return failure(error)


# Sem modelo Pydantic: o corpo só é lido depois da permissão (cuidador recebe 403).
@router.post("/{resident_id}/assessments")
async def create_assessment(
    resident_id: str, request: Request, actor: ActorDep, service: AssessmentDep
) -> Response:
    try:
        if not actor.can_edit:
            raise ResidentsError("forbidden")
        view, created = await service.create(actor, resident_id, await _body(request))
    except ResidentsError as error:
        return failure(error)
    return JSONResponse({"assessment": view}, status_code=201 if created else 200)


@router.get("/{resident_id}/assessments/{assessment_id}")
async def get_assessment(
    resident_id: str, assessment_id: str, actor: ActorDep, service: AssessmentDep
) -> Response:
    try:
        view = await service.get(actor, resident_id, assessment_id)
    except ResidentsError as error:
        return failure(error)
    return JSONResponse({"assessment": view})


@router.post("/{resident_id}/assessments/{assessment_id}/correct")
async def correct_assessment(
    resident_id: str,
    assessment_id: str,
    request: Request,
    actor: ActorDep,
    service: AssessmentDep,
) -> Response:
    try:
        if not actor.can_edit:
            raise ResidentsError("forbidden")
        view = await service.correct(actor, resident_id, assessment_id, await _body(request))
    except ResidentsError as error:
        return failure(error)
    return JSONResponse({"assessment": view})


@router.get("/{resident_id}/qr.png")
async def qr(resident_id: str, actor: ActorDep, service: ServiceDep) -> Response:
    try:
        png = await service.qr_png(actor, resident_id)
    except ResidentsError as error:
        return failure(error)
    return Response(
        png,
        media_type="image/png",
        headers={"Content-Disposition": 'attachment; filename="qr-residente.png"'},
    )


async def _read_limited(request: Request) -> bytes | None:
    chunks: list[bytes] = []
    size = 0
    async for chunk in request.stream():
        size += len(chunk)
        if size > MAX_BODY:
            return None
        chunks.append(chunk)
    return b"".join(chunks)


@router.post("/{resident_id}/files")
async def upload(
    resident_id: str,
    request: Request,
    actor: ActorDep,
    service: ServiceDep,
    category: str = "",
    name: str = "",
    requestId: str = "",
) -> Response:
    body = await _read_limited(request)
    if body is None:
        return failure(ResidentsError("file-too-large"))
    try:
        view, created = await service.upload(
            actor, resident_id, category=category, name=name, request_id=requestId, body=body
        )
    except ResidentsError as error:
        return failure(error)
    return JSONResponse({"file": view}, status_code=201 if created else 200)


@router.get("/{resident_id}/files/{file_id}")
async def read_file(
    resident_id: str, file_id: str, actor: ActorDep, service: ServiceDep
) -> Response:
    try:
        file, content = await service.read_file(actor, resident_id, file_id)
    except ResidentsError as error:
        return failure(error)
    disposition = "attachment" if file.content_type == "application/pdf" else "inline"
    return Response(
        content,
        media_type=file.content_type,
        headers={
            "Content-Disposition": f"{disposition}; filename*=UTF-8''{quote(file.name)}",
            "Cache-Control": "private, no-store",
        },
    )


@router.delete("/{resident_id}/files/{file_id}")
async def delete_file(
    resident_id: str,
    file_id: str,
    actor: ActorDep,
    service: ServiceDep,
    requestId: str | None = None,
) -> Response:
    try:
        await service.delete_file(actor, resident_id, file_id, requestId)
    except ResidentsError as error:
        return failure(error)
    return Response(status_code=204)


def install(application: FastAPI) -> None:
    application.include_router(router)
