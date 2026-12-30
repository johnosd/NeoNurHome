"""`ObjectBox` sobre o Cloud Storage: o único arquivo da cópia que conhece o fornecedor (D-005)."""

import json
import os
from collections.abc import Mapping
from typing import Any

from app.backup.archive import ObjectExists, ObjectMissing, StoredObject

TOKEN_VARIABLE = "BACKUP_ACCESS_TOKEN"


def credentials(env: Mapping[str, str] = os.environ) -> Any:
    """`None` = identidade do job. No computador do mantenedor, um token curto, só em memória.

    A biblioteca não usa o login do `gcloud`: sem o token ela pegaria a credencial padrão da
    máquina, que pode ser de outra conta.
    """
    token = env.get(TOKEN_VARIABLE, "").strip()
    if not token:
        return None
    from google.oauth2.credentials import Credentials

    return Credentials(token=token)


def client(env: Mapping[str, str] = os.environ) -> Any:
    from google.cloud import storage

    given = credentials(env)
    # Só operações sobre objetos, que não usam projeto; com o token não há de onde deduzi-lo.
    return storage.Client() if given is None else storage.Client(project="-", credentials=given)


class GcsBox:
    def __init__(self, bucket: str, client: Any) -> None:
        self._client = client
        self._bucket = client.bucket(bucket)

    def listing(self, prefix: str = "") -> list[StoredObject]:
        found = self._client.list_blobs(self._bucket, prefix=prefix or None)
        return [StoredObject(b.name, b.size, b.crc32c, b.time_created) for b in found]

    def copy_in(self, source: GcsBox, source_key: str, key: str) -> None:
        """Copia dentro do Google. Arquivo grande volta com `token` e continua de onde parou."""
        from google.api_core.exceptions import NotFound, PreconditionFailed

        origin = source._bucket.get_blob(source_key)
        if origin is None:
            raise ObjectMissing
        target = self._bucket.blob(key)
        target.content_type = origin.content_type
        token = None
        try:
            while True:
                token, _, _ = target.rewrite(origin, token=token, if_generation_match=0)
                if token is None:
                    return
        except NotFound:
            raise ObjectMissing from None
        except PreconditionFailed:
            raise ObjectExists from None

    def read_json(self, key: str) -> Any:
        from google.api_core.exceptions import NotFound

        try:
            return json.loads(self._bucket.blob(key).download_as_bytes())
        except NotFound:
            raise ObjectMissing from None

    def write_json(self, key: str, data: Any) -> None:
        from google.api_core.exceptions import PreconditionFailed

        body = json.dumps(data).encode()
        try:
            self._bucket.blob(key).upload_from_string(
                body, content_type="application/json", if_generation_match=0
            )
        except PreconditionFailed:
            # A biblioteca repete o envio quando a resposta se perde: o mesmo conteúdo já lá é
            # sucesso, e não outra execução.
            if self._bucket.blob(key).download_as_bytes() != body:
                raise ObjectExists from None

    def peek(self, key: str) -> tuple[str | None, bytes]:
        """Tipo gravado e primeiros bytes, para conferir se o arquivo abre."""
        blob = self._bucket.get_blob(key)
        if blob is None:
            raise ObjectMissing
        return blob.content_type, blob.download_as_bytes(start=0, end=15)

    def delete(self, key: str) -> None:
        from google.api_core.exceptions import NotFound

        try:
            self._bucket.blob(key).delete()
        except NotFound:
            return
