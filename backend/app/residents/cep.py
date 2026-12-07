"""Consulta de endereço pelo CEP (007): fronteira com o fornecedor (Constitution II, ADR-004/005).

O produto só conhece `CepAddress` e `CepProvider`; nomes de campos, endereço e erros do serviço
externo ficam no adaptador. A consulta é síncrona de propósito (a pessoa espera a resposta no
formulário), sem fila nem cache. Somente o CEP sai do sistema (FR-013) e ele nunca vai para log:
os erros daqui não carregam o CEP, a URL nem a resposta.

Contrato em .sdd/specs/007-busca-cep/contracts/cep-api.md.
"""

import asyncio
import json
import urllib.request
from collections.abc import Sequence
from dataclasses import dataclass
from http.client import HTTPException
from typing import Any, Protocol

from app.residents.catalog import UFS

VIACEP_BASE_URL = "https://viacep.com.br/ws"
PROVIDER_TIMEOUT_SECONDS = 3.0
MAX_RESPONSE_BYTES = 16 * 1024
MAX_TEXT = 120
USER_AGENT = "neonur-cep"  # genérico: sem contato nem identificação da instituição


@dataclass(frozen=True, slots=True)
class CepAddress:
    street: str | None = None
    neighborhood: str | None = None
    city: str | None = None
    state: str | None = None


class CepProviderError(Exception):
    """O serviço não respondeu como esperado (a reserva pode ser tentada)."""


class CepUnavailable(Exception):
    """Nenhum serviço respondeu."""


class CepProvider(Protocol):
    async def lookup(self, cep: str) -> CepAddress | None:
        """`cep` tem 8 dígitos. `None` = CEP inexistente; falha = `CepProviderError`."""
        ...


class CepLookup:
    """Tenta os provedores na ordem; a reserva só entra quando o anterior falha ou demora."""

    def __init__(
        self, providers: Sequence[CepProvider], *, timeout: float = PROVIDER_TIMEOUT_SECONDS
    ) -> None:
        self._providers = tuple(providers)
        self._timeout = timeout

    async def lookup(self, cep: str) -> CepAddress | None:
        for provider in self._providers:
            try:
                # `None` (CEP inexistente) é resposta válida: encerra sem chamar a reserva.
                return await asyncio.wait_for(provider.lookup(cep), self._timeout)
            except CepProviderError, TimeoutError:
                continue
        raise CepUnavailable


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Um redirecionamento levaria o CEP a outro endereço: vale como falha."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


_OPENER = urllib.request.build_opener(_NoRedirect)


def _text(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    return value.strip()[:MAX_TEXT].strip() or None


class ViaCepProvider:
    """Adaptador do ViaCEP (gratuito, sem cadastro): research.md, R2 e R3."""

    def __init__(
        self, base_url: str = VIACEP_BASE_URL, *, timeout: float = PROVIDER_TIMEOUT_SECONDS
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout

    async def lookup(self, cep: str) -> CepAddress | None:
        # O prazo do `CepLookup` não interrompe a thread; o `timeout` do socket a encerra.
        return await asyncio.to_thread(self._fetch, cep)

    def _fetch(self, cep: str) -> CepAddress | None:
        request = urllib.request.Request(
            f"{self.base_url}/{cep}/json/",
            headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
        )
        try:
            with _OPENER.open(request, timeout=self.timeout) as response:
                raw = response.read(MAX_RESPONSE_BYTES + 1)
            if len(raw) > MAX_RESPONSE_BYTES:
                raise CepProviderError("resposta grande demais")
            body = json.loads(raw.decode("utf-8"))
        except OSError, HTTPException, ValueError, RecursionError:
            raise CepProviderError("sem resposta utilizável") from None
        if not isinstance(body, dict):
            raise CepProviderError("formato inesperado")
        if str(body.get("erro", "")).strip().lower() == "true":  # booleano ou texto
            return None
        state = _text(body.get("uf"))
        address = CepAddress(
            street=_text(body.get("logradouro")),
            neighborhood=_text(body.get("bairro")),
            city=_text(body.get("localidade")),
            state=state if state in UFS else None,
        )
        if address == CepAddress():
            raise CepProviderError("formato inesperado")
        return address
