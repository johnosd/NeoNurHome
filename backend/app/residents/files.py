"""Armazenamento privado de arquivos dos residentes (006, ADR-011).

Contrato pequeno: só as operações usadas. O domínio guarda a CHAVE lógica do objeto
(`residents/<resident_id>/<file_id>`), nunca URL, bucket ou identificador do fornecedor
(ADR-004). O navegador nunca fala com o bucket: o FastAPI entrega o conteúdo após conferir
sessão, perfil e visibilidade (Constitution I).

Implementações (research.md R1/R2):

* `LocalFileStorage`: pasta local FORA do diretório estático; desenvolvimento e E2E;
* `GcsFileStorage`: Cloud Storage com a identidade do Cloud Run (credenciais padrão do
  ambiente, sem chave em arquivo); chamadas bloqueantes em `asyncio.to_thread`.
"""

import asyncio
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any, Protocol


class StoredFileMissing(Exception):
    pass


class FileStorage(Protocol):
    async def put(self, key: str, data: bytes, content_type: str) -> None:
        """Cria o objeto; falha se a chave já existe (nunca sobrescreve)."""
        ...

    async def get(self, key: str) -> bytes:
        """Levanta `StoredFileMissing`."""
        ...

    async def delete(self, key: str) -> None:
        """Idempotente: chave inexistente não é erro."""
        ...


def object_key(resident_id: str, file_id: str) -> str:
    return f"residents/{resident_id}/{file_id}"


_KEY = re.compile(r"residents/[0-9a-f-]{36}/[0-9a-f-]{36}")


def _checked(key: str) -> str:
    """Só chaves no formato de `object_key`: nada de `..`, barras extras ou caminho absoluto."""
    if not _KEY.fullmatch(key):
        raise ValueError("invalid-object-key")
    return key


class LocalFileStorage:
    """Pasta local (desenvolvimento e E2E). A raiz nunca pode ficar dentro do estático."""

    def __init__(self, root: Path) -> None:
        self.root = root.resolve()

    def _path(self, key: str) -> Path:
        path = (self.root / _checked(key)).resolve()
        if not path.is_relative_to(self.root):
            raise ValueError("invalid-object-key")
        return path

    async def put(self, key: str, data: bytes, content_type: str) -> None:
        path = self._path(key)

        def write() -> None:
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open("xb") as handle:  # "x": falha se já existe (nunca sobrescreve)
                handle.write(data)

        await asyncio.to_thread(write)

    async def get(self, key: str) -> bytes:
        path = self._path(key)
        try:
            return await asyncio.to_thread(path.read_bytes)
        except FileNotFoundError:
            raise StoredFileMissing from None

    async def delete(self, key: str) -> None:
        path = self._path(key)
        await asyncio.to_thread(path.unlink, missing_ok=True)


class GcsFileStorage:
    """Cloud Storage com as credenciais padrão do ambiente (identidade do Cloud Run).

    O cliente é criado na primeira chamada (a partida não fala com a nuvem). `client_factory`
    existe para os testes injetarem um cliente falso.
    """

    def __init__(self, bucket: str, client_factory: Callable[[], Any] | None = None) -> None:
        self.bucket = bucket
        self._factory = client_factory
        self._bucket: Any = None

    def _blob(self, key: str) -> Any:
        if self._bucket is None:
            if self._factory is None:
                from google.cloud import storage  # import tardio: pesado e só na nuvem

                self._factory = storage.Client
            self._bucket = self._factory().bucket(self.bucket)
        return self._bucket.blob(_checked(key))

    async def put(self, key: str, data: bytes, content_type: str) -> None:
        def upload() -> None:
            self._blob(key).upload_from_string(
                data, content_type=content_type, if_generation_match=0
            )

        await asyncio.to_thread(upload)

    async def get(self, key: str) -> bytes:
        from google.api_core.exceptions import NotFound

        try:
            return await asyncio.to_thread(lambda: self._blob(key).download_as_bytes())
        except NotFound:
            raise StoredFileMissing from None

    async def delete(self, key: str) -> None:
        from google.api_core.exceptions import NotFound

        try:
            await asyncio.to_thread(lambda: self._blob(key).delete())
        except NotFound:
            return
