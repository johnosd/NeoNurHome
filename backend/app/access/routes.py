"""Rotas HTTP do acesso da equipe (004): contrato em contracts/access-api.md.

Convenções que importam:

* erros SEMPRE por `JSONResponse` (`{"error": "<codigo>"}`); o handler global de `HTTPException`
  em `main.py` apagaria os códigos, então nada aqui levanta `HTTPException`;
* `POST` em `/api/access/*` exige `Origin` na lista `ACCESS_ALLOWED_ORIGINS`, verificado ANTES
  de qualquer outra regra (middleware), nunca por `Host`, que o Firebase Hosting reescreve;
* toda resposta de `/api/access/*` e das páginas internas sai com `no-store` e `noindex`;
* o cookie é o `__session` (o único que o Firebase Hosting repassa, ADR-009): `HttpOnly`,
  `SameSite=Lax`, sem `Max-Age` (cookie de sessão), `Secure` por configuração.
"""

import logging
from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Annotated, Any

import psycopg
from fastapi import APIRouter, Depends, FastAPI, Query, Request
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from psycopg_pool import PoolTimeout
from pydantic import BaseModel, Field

from app.access.models import Account, AuditRecord, public_detail
from app.access.registrations import InvalidRegistration, Registration, registration_json
from app.access.service import (
    AccessService,
    Forbidden,
    InvalidCredentials,
    Principal,
    RuleViolation,
    Unauthenticated,
)

logger = logging.getLogger("app.access")

COOKIE = "__session"
SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})
NO_STORE = {"Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow"}
# APIs internas com as mesmas regras: acesso (004), residentes (006) e logs (009).
INTERNAL_API = (
    "/api/access/",
    "/api/residents",
    "/api/logs",
    "/api/care",
    "/api/medication",
    "/api/supplies",
    "/api/reports",
)
STATUS_BY_CODE = {
    "invalid-username": 400,
    "invalid-role": 400,
    "invalid-name": 400,
    "password-too-short": 400,
    "password-too-long": 400,
    "password-username": 400,
    "password-sequence": 400,
    "password-common": 400,
    "password-unchanged": 400,
    "username-taken": 409,
    "last-manager": 409,
    "registration-changed": 409,
    "cannot-change-own-role": 403,
    "not-found": 404,
}


class ApiError(Exception):
    def __init__(self, status: int, code: str, *, clear_cookie: bool = False) -> None:
        super().__init__(code)
        self.status = status
        self.code = code
        self.clear_cookie = clear_cookie


def error_response(status: int, code: str) -> JSONResponse:
    return JSONResponse({"error": code}, status_code=status, headers=NO_STORE)


def _cookie_options(service: AccessService) -> dict[str, Any]:
    return {
        "key": COOKIE,
        "path": "/",
        "httponly": True,
        "samesite": "lax",
        "secure": service.settings.cookie_secure,
    }


def set_session_cookie(response: Response, service: AccessService, token: str) -> None:
    response.set_cookie(value=token, **_cookie_options(service))  # sem max_age/expires


def expire_session_cookie(response: Response, service: AccessService) -> None:
    response.delete_cookie(**_cookie_options(service))


def rule_error(violation: RuleViolation) -> JSONResponse:
    return error_response(STATUS_BY_CODE.get(violation.code, 400), violation.code)


# Corpos -----------------------------------------------------------------------------------------
class LoginBody(BaseModel):
    username: str = Field(max_length=200)
    password: str = Field(max_length=1024)


class PasswordBody(BaseModel):
    currentPassword: str = Field(max_length=1024)
    newPassword: str = Field(max_length=1024)


class AccountBody(BaseModel):
    username: str = Field(max_length=200)
    name: str = Field(max_length=400)
    role: str = Field(max_length=40)  # texto livre: perfil inválido vira 400, não 422
    temporaryPassword: str = Field(max_length=1024)
    registration: Any = None  # 020: opcional, validado pelo serviço


class TemporaryPasswordBody(BaseModel):
    temporaryPassword: str = Field(max_length=1024)


class RoleBody(BaseModel):
    role: str = Field(max_length=40)


# Dependências -----------------------------------------------------------------------------------
async def get_service(request: Request) -> AccessService:
    runtime = getattr(request.app.state, "access", None)
    service = await runtime.service() if runtime is not None else None
    if service is None:
        raise ApiError(503, "access-unavailable")
    return service


ServiceDep = Annotated[AccessService, Depends(get_service)]


async def any_principal(request: Request, service: ServiceDep) -> Principal:
    """Sessão válida; aceita quem ainda deve trocar a senha (me, password, logout)."""
    try:
        return await service.authenticate(request.cookies.get(COOKIE))
    except Unauthenticated:
        raise ApiError(401, "unauthenticated", clear_cookie=True) from None


async def ready_principal(principal: Annotated[Principal, Depends(any_principal)]) -> Principal:
    if principal.account.must_change_password:
        raise ApiError(403, "password-change-required")
    return principal


async def manager_principal(principal: Annotated[Principal, Depends(ready_principal)]) -> Principal:
    if principal.account.role != "gestor":
        raise ApiError(403, "forbidden")
    return principal


AnyPrincipal = Annotated[Principal, Depends(any_principal)]
ManagerPrincipal = Annotated[Principal, Depends(manager_principal)]


def me_view(account: Account) -> dict[str, Any]:
    return {
        "username": account.username,
        "name": account.full_name,
        "role": account.role,
        "mustChangePassword": account.must_change_password,
    }


def account_view(
    account: Account, service: AccessService, registrations: Mapping[str, Registration]
) -> dict[str, Any]:
    """Conta para o gestor: nunca inclui hash, tentativas nem qualquer segredo."""
    locked = account.locked_until is not None and account.locked_until > service.settings.clock()
    view = {
        "id": account.id,
        "username": account.username,
        "name": account.full_name,
        "role": account.role,
        "active": account.active,
        "locked": locked,
        "lockedUntil": account.locked_until.isoformat()
        if locked and account.locked_until
        else None,
        "mustChangePassword": account.must_change_password,
        "createdAt": account.created_at.isoformat(),
        "lastLoginAt": account.last_login_at.isoformat() if account.last_login_at else None,
    }
    if service.registrations_on:  # 020: desligado, a resposta é a de sempre (D-009)
        view["registration"] = registration_json(registrations.get(account.id))
    return view


def invalid_registration(error: InvalidRegistration) -> JSONResponse:
    return JSONResponse(
        {"error": "invalid-field", "field": error.field}, status_code=400, headers=NO_STORE
    )


# Rotas de sessão ----------------------------------------------------------------------------------
router = APIRouter(prefix="/api/access")


@router.post("/login")
async def login(body: LoginBody, service: ServiceDep) -> Response:
    try:
        logged_in = await service.login(body.username, body.password)
    except InvalidCredentials:
        return error_response(401, "invalid-credentials")  # única resposta de falha, sem cookie
    response = JSONResponse(me_view(logged_in.account))
    set_session_cookie(response, service, logged_in.token)
    return response


@router.post("/logout")
async def logout(request: Request, service: ServiceDep) -> Response:
    await service.logout(request.cookies.get(COOKIE))
    response = Response(status_code=204)
    expire_session_cookie(response, service)
    return response


@router.get("/me")
async def me(request: Request, principal: AnyPrincipal) -> Response:
    # 010: a tela decide o menu só por `modules` (D-003); o login continua com a forma da 004.
    care = getattr(request.app.state, "care", None)
    modules = {"care": care is not None and care.service is not None}
    # 017: a chave só aparece com a medicação LIGADA (o contrato 010 compara `modules` por
    # igualdade, R-002)
    medication = getattr(request.app.state, "medication", None)
    if medication is not None and medication.service is not None:
        modules["medication"] = True
    # 018: idem para os materiais (a chave só existe com o módulo ligado).
    supplies = getattr(request.app.state, "supplies", None)
    if supplies is not None and supplies.service is not None:
        modules["supplies"] = True
    reports = getattr(request.app.state, "reports", None)
    if reports is not None and reports.service is not None:
        modules["reports"] = True
    return JSONResponse({**me_view(principal.account), "modules": modules})


@router.post("/password")
async def change_password(
    body: PasswordBody, principal: AnyPrincipal, service: ServiceDep
) -> Response:
    try:
        await service.change_password(principal, body.currentPassword, body.newPassword)
    except InvalidCredentials:
        return error_response(401, "invalid-credentials")
    except RuleViolation as violation:
        return rule_error(violation)
    return Response(status_code=204)


# Gestão (somente gestor) --------------------------------------------------------------------------
@router.get("/accounts")
async def list_accounts(actor: ManagerPrincipal, service: ServiceDep) -> Response:
    accounts = await service.list_accounts(actor)
    found = await service.registrations()
    return JSONResponse({"accounts": [account_view(a, service, found) for a in accounts]})


@router.post("/accounts")
async def create_account(
    body: AccountBody, actor: ManagerPrincipal, service: ServiceDep
) -> Response:
    try:
        account = await service.create_account(
            actor,
            body.username,
            body.name,
            body.role,  # type: ignore[arg-type]  # validado pelo serviço (invalid-role)
            body.temporaryPassword,
            body.registration,
        )
    except RuleViolation as violation:
        return rule_error(violation)
    except InvalidRegistration as error:
        return invalid_registration(error)
    view = account_view(account, service, await service.registrations())
    return JSONResponse({"account": view}, status_code=201)


@router.put("/accounts/{account_id}/registration")
async def set_registration(
    account_id: str, request: Request, actor: ManagerPrincipal, service: ServiceDep
) -> Response:
    # O corpo só é lido depois da permissão (a dependência já recusou quem não é gestor).
    try:
        body = await request.json()
    except ValueError:
        body = None
    if not isinstance(body, dict) or "registration" not in body:
        return invalid_registration(InvalidRegistration("registration"))
    previous = body.get("previous")
    if previous is not None and not isinstance(previous, str):
        return invalid_registration(InvalidRegistration("previous"))
    try:
        account = await service.set_registration(
            actor,
            account_id,
            body["registration"],
            seen=(previous,) if "previous" in body else None,
        )
    except RuleViolation as violation:
        return rule_error(violation)
    except InvalidRegistration as error:
        return invalid_registration(error)
    view = account_view(account, service, await service.registrations())
    return JSONResponse({"account": view})


@router.post("/accounts/{account_id}/password")
async def reset_password(
    account_id: str, body: TemporaryPasswordBody, actor: ManagerPrincipal, service: ServiceDep
) -> Response:
    try:
        await service.reset_password(actor, account_id, body.temporaryPassword)
    except RuleViolation as violation:
        return rule_error(violation)
    return Response(status_code=204)


@router.post("/accounts/{account_id}/deactivate")
async def deactivate(account_id: str, actor: ManagerPrincipal, service: ServiceDep) -> Response:
    try:
        await service.set_active(actor, account_id, False)
    except RuleViolation as violation:
        return rule_error(violation)
    return Response(status_code=204)


@router.post("/accounts/{account_id}/activate")
async def activate(account_id: str, actor: ManagerPrincipal, service: ServiceDep) -> Response:
    try:
        await service.set_active(actor, account_id, True)
    except RuleViolation as violation:
        return rule_error(violation)
    return Response(status_code=204)


@router.post("/accounts/{account_id}/unlock")
async def unlock(account_id: str, actor: ManagerPrincipal, service: ServiceDep) -> Response:
    try:
        await service.unlock(actor, account_id)
    except RuleViolation as violation:
        return rule_error(violation)
    return Response(status_code=204)


@router.post("/accounts/{account_id}/role")
async def change_role(
    account_id: str, body: RoleBody, actor: ManagerPrincipal, service: ServiceDep
) -> Response:
    try:
        await service.set_role(actor, account_id, body.role)  # type: ignore[arg-type]
    except RuleViolation as violation:
        return rule_error(violation)
    return Response(status_code=204)


# Registro de acessos (somente gestor, só leitura) -----------------------------------------------
def _utc(value: datetime | None) -> datetime | None:
    if value is not None and value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value


def event_view(record: AuditRecord) -> dict[str, Any]:
    return {
        "id": record.id,
        "at": record.event.at.isoformat(),
        "type": record.event.type,
        "actor": {"username": record.actor_username} if record.actor_username else None,
        "target": {"username": record.target_username} if record.target_username else None,
        "detail": public_detail(record.event.detail),
    }


@router.get("/audit")
async def audit(
    actor: ManagerPrincipal,
    service: ServiceDep,
    username: str | None = None,
    since: datetime | None = None,
    until: datetime | None = None,
    before: Annotated[int | None, Query(ge=1)] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> Response:
    records = await service.list_audit(
        actor,
        since=_utc(since),
        until=_utc(until),
        username=(username or "").strip().lower() or None,
        before_id=before,
        limit=limit,
    )
    next_id = records[-1].id if len(records) == limit else None
    return JSONResponse({"events": [event_view(record) for record in records], "next": next_id})


# Instalação --------------------------------------------------------------------------------------
def install(application: FastAPI) -> None:
    """Registra rotas, tratadores de erro e o guarda de origem/cabeçalhos.

    Deve ser chamada ANTES do middleware de cabeçalhos de segurança de `create_app`, para que
    as respostas de recusa deste guarda também recebam CSP e `nosniff`.
    """

    @application.exception_handler(ApiError)
    async def api_error(request: Request, exc: ApiError) -> JSONResponse:
        response = error_response(exc.status, exc.code)
        if exc.clear_cookie:
            runtime = getattr(request.app.state, "access", None)
            service = await runtime.service() if runtime is not None else None
            if service is not None:
                expire_session_cookie(response, service)
        return response

    @application.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, exc: RequestValidationError) -> Response:
        if request.url.path.startswith(INTERNAL_API):
            # O 422 padrão devolve a entrada (inclusive senhas) no campo `input`: aqui não.
            return error_response(422, "invalid-request")
        return await request_validation_exception_handler(request, exc)

    @application.exception_handler(Forbidden)
    async def forbidden(_request: Request, _exc: Forbidden) -> JSONResponse:
        return error_response(403, "forbidden")

    @application.exception_handler(psycopg.Error)
    @application.exception_handler(PoolTimeout)
    async def database_down(_request: Request, exc: Exception) -> JSONResponse:
        logger.warning("acesso da equipe: falha de banco (%s)", type(exc).__name__)
        return error_response(503, "access-unavailable")

    @application.middleware("http")
    async def access_guard(request: Request, call_next):
        path = request.url.path
        is_api = path.startswith(INTERNAL_API)
        is_page = path == "/entrar" or path == "/app" or path.startswith("/app/")
        if not (is_api or is_page):
            return await call_next(request)
        if is_api and request.method not in SAFE_METHODS:
            runtime = getattr(request.app.state, "access", None)
            # Sem acesso configurado a rota responde 503; com acesso, a origem vem primeiro.
            if runtime is not None and runtime.configured:
                if request.headers.get("origin") not in runtime.allowed_origins:
                    return error_response(403, "origin-not-allowed")
        response = await call_next(request)
        for name, value in NO_STORE.items():
            response.headers[name] = value
        return response

    application.include_router(router)
