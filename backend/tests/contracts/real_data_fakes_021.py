"""Fakes da 021 (acesso com senha forte e armazenamento de arquivos). TRAVADO: não editar."""

import json
import zlib
from collections.abc import Callable
from dataclasses import replace
from datetime import datetime, timedelta
from typing import Any

from app.backup.archive import ObjectExists, ObjectMissing, StoredObject
from tests.contracts.access_fakes_004 import InMemoryAccessStore


class StrongAccessStore(InMemoryAccessStore):
    async def require_password_change(self, account_id: str, *, seen_hash: str) -> bool:
        account = self.accounts[account_id]
        if account.password_hash != seen_hash:
            return False
        self.accounts[account_id] = replace(account, must_change_password=True)
        return True


class MemoryBox:
    """Um bucket: não sobrescreve e, com `hold_days`, recusa apagar o que é recente."""

    def __init__(self, clock: Callable[[], datetime], *, hold_days: int = 0) -> None:
        self._clock = clock
        self._hold = timedelta(days=hold_days)
        self.data: dict[str, tuple[bytes, datetime]] = {}
        self.corrupt_copies = 0  # quantas das próximas cópias chegam estragadas

    def put(self, key: str, content: bytes) -> None:
        if key in self.data:
            raise ObjectExists(key)
        self.data[key] = (content, self._clock())

    def content(self, key: str) -> bytes:
        return self.data[key][0]

    # ObjectBox ----------------------------------------------------------------------------------
    def listing(self, prefix: str = "") -> list[StoredObject]:
        return [
            StoredObject(key, len(content), f"{zlib.crc32(content):08x}", created)
            for key, (content, created) in sorted(self.data.items())
            if key.startswith(prefix)
        ]

    def copy_in(self, source: MemoryBox, source_key: str, key: str) -> None:
        if source_key not in source.data:
            raise ObjectMissing(source_key)
        content = source.content(source_key)
        if self.corrupt_copies:
            self.corrupt_copies -= 1
            content = b"?" + content[1:]
        self.put(key, content)

    def read_json(self, key: str) -> Any:
        return json.loads(self.content(key))

    def write_json(self, key: str, data: Any) -> None:
        self.put(key, json.dumps(data).encode())

    def delete(self, key: str) -> None:
        if self._clock() - self.data[key][1] < self._hold:
            raise PermissionError("retention-policy")
        del self.data[key]
