"""Teste de capacidade (021, FR-015 e FR-016): 10 pessoas usando o sistema ao mesmo tempo.

    CAPACITY_PASSWORD=… python scripts/dev/capacity_test.py --url https://… [--minutes 10]

Usa os dados de `capacity_seed.py`. Cada pessoa alterna as seis ações do FR-016, com pausas. Uma
ação é o que a pessoa espera na tela: a soma de todas as chamadas que ela dispara. Saída 0 =
aprovado, 1 = reprovado, 2 = configuração inválida.

Como o teste GRAVA registros, só aceita o próprio computador ou o serviço temporário do teste.
"""

import argparse
import asyncio
import json
import math
import os
import random
import sys
import time
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

import httpx

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from capacity_seed import ACCOUNTS, HOUSE, sample_value

TEMPORARY = "neonurhome-capacity-"
ACTIONS = ("entrar", "rotina", "cuidado", "dose", "perfil", "pdf")
WEIGHTS = {"entrar": 5, "rotina": 25, "cuidado": 25, "dose": 20, "perfil": 20, "pdf": 5}
LIMIT, PDF_LIMIT = 2.0, 10.0  # SC-004
PAUSE = (3.0, 12.0)


@dataclass(frozen=True, slots=True)
class Sample:
    action: str
    seconds: float
    error: str | None = None  # código, nunca o corpo da resposta


def percentile(values: Sequence[float], share: float) -> float:
    """Posto mais próximo: sempre um tempo que aconteceu de verdade."""
    ordered = sorted(values)
    return ordered[max(0, math.ceil(share * len(ordered)) - 1)]


def verdict(samples: Sequence[Sample]) -> dict:
    """Aprovado só com as seis ações medidas, dentro dos limites e sem nenhuma falha."""
    reasons = []
    actions = {}
    for action in ACTIONS:
        times = [s.seconds for s in samples if s.action == action and s.error is None]
        failed = sum(s.action == action and s.error is not None for s in samples)
        actions[action] = {"amostras": len(times), "falhas": failed}
        if times:
            actions[action] |= {
                "p50": round(percentile(times, 0.5), 3),
                "p95": round(percentile(times, 0.95), 3),
                "max": round(max(times), 3),
            }
        else:
            reasons.append(f"sem amostra: {action}")
    errors: dict[str, int] = {}
    for sample in samples:
        if sample.error is not None:
            errors[sample.error] = errors.get(sample.error, 0) + 1
    if errors:
        reasons.append(f"falhas: {sum(errors.values())}")
    common = [s.seconds for s in samples if s.action != "pdf" and s.error is None]
    p95 = percentile(common, 0.95) if common else None
    if p95 is not None and p95 > LIMIT:
        reasons.append(f"95% das ações em {p95:.2f} s (limite {LIMIT:.0f} s)")
    slowest = max(
        (s.seconds for s in samples if s.action == "pdf" and s.error is None),
        default=None,
    )
    if slowest is not None and slowest > PDF_LIMIT:
        reasons.append(f"PDF em {slowest:.2f} s (limite {PDF_LIMIT:.0f} s)")
    return {
        "aprovado": not reasons,
        "motivos": reasons,
        "p95": None if p95 is None else round(p95, 3),
        "pdfMax": None if slowest is None else round(slowest, 3),
        "acoes": actions,
        "erros": errors,
    }


def allowed(url: str) -> bool:
    parts = urlsplit(url)
    host = parts.hostname or ""
    if host in ("127.0.0.1", "localhost"):
        return True
    return (
        parts.scheme == "https"
        and host.startswith(TEMPORARY)
        and host.endswith(".run.app")
    )


class Unexpected(Exception):
    """A mensagem é um código curto, sem corpo de resposta."""


class Person:
    def __init__(self, url: str, origin: str, index: int, password: str) -> None:
        self.index = index
        self.username, self.role = ACCOUNTS[index]
        self.password = password
        self.random = random.Random(index)
        # O servidor fecha conexões paradas há 5 s. Reaproveitar uma nesse instante falha aqui, mas
        # não na vida real: o navegador refaz a chamada sozinho.
        limits = httpx.Limits(keepalive_expiry=2)
        headers = {"Origin": origin}
        self.http = httpx.AsyncClient(
            base_url=url, headers=headers, timeout=30, limits=limits
        )
        self.cares: list[str] = []
        self.doses: list[str] = []
        self.people: list[str] = []

    async def call(
        self, method: str, path: str, body: dict | None = None
    ) -> httpx.Response:
        answer = await self.http.request(method, path, json=body)
        if answer.status_code >= 400:
            raise Unexpected(f"{method} {path.split('/')[2]} {answer.status_code}")
        return answer

    async def post(self, path: str, **body: object) -> httpx.Response:
        return await self.call("POST", path, {"requestId": str(uuid.uuid4()), **body})

    async def entrar(self) -> None:
        self.http.cookies.clear()
        login = {"username": self.username, "password": self.password}
        await self.call("POST", "/api/access/login", login)
        await asyncio.gather(
            self.call("GET", "/api/access/me"),
            self.call("GET", "/api/residents"),
            self.call("GET", "/api/care/routine/summary?day=today"),
        )

    async def rotina(self) -> None:
        await self.call("GET", "/api/care/routine")

    async def cuidado(self) -> None:
        task = self.cares.pop()
        view = (await self.call("GET", f"/api/care/tasks/{task}")).json()["task"]
        await self.post(f"/api/care/tasks/{task}/start")
        values = {f["key"]: sample_value(f) for f in view["fields"]}
        await self.post(f"/api/care/tasks/{task}/complete", values=values)
        await self.rotina()

    async def dose(self) -> None:
        task = self.doses.pop()
        await self.call("GET", f"/api/medication/doses/{task}")
        await self.post(f"/api/care/tasks/{task}/start")
        await self.post(f"/api/medication/doses/{task}/record", administered=True)
        await self.rotina()

    async def perfil(self) -> None:
        person = self.random.choice(self.people)
        await asyncio.gather(
            self.call("GET", f"/api/residents/{person}"),
            self.call("GET", f"/api/care/residents/{person}/assignments"),
            self.call("GET", f"/api/care/residents/{person}/records"),
            self.call("GET", f"/api/medication/residents/{person}"),
            self.call("GET", f"/api/supplies/residents/{person}"),
        )

    async def pdf(self) -> None:
        today = datetime.now(HOUSE).date()
        period = {"from": str(today - timedelta(days=30)), "to": str(today)}
        person = self.random.choice(self.people)
        answer = await self.call(
            "POST",
            f"/api/reports/residents/{person}/pdf",
            {"requestId": str(uuid.uuid4()), **period},
        )
        if not answer.content.startswith(b"%PDF"):
            raise Unexpected("pdf-invalido")

    async def prepare(self) -> None:
        """Separa para esta pessoa tarefas que ninguém mais vai tocar."""
        await self.entrar()
        now = datetime.now(HOUSE)
        for day in (now.date(), now.date() - timedelta(days=1)):
            rows = (await self.call("GET", f"/api/care/routine?date={day}")).json()[
                "tasks"
            ]
            for position, row in enumerate(sorted(rows, key=lambda r: r["id"])):
                if position % len(ACCOUNTS) != self.index or row["status"] != "late":
                    continue
                (self.doses if row["kind"] == "medication" else self.cares).append(
                    row["id"]
                )
        listed = (await self.call("GET", "/api/residents")).json()["residents"]
        self.people = [r["id"] for r in listed]

    def choose(self) -> str:
        options = {
            name: weight
            for name, weight in WEIGHTS.items()
            if not (name == "pdf" and self.role == "cuidador")
            and not (name == "cuidado" and not self.cares)
            and not (name == "dose" and not self.doses)
        }
        return self.random.choices(list(options), list(options.values()))[0]

    async def work(
        self, measure_from: float, until: float, samples: list[Sample]
    ) -> None:
        # Cada pessoa começa por uma ação diferente: nenhuma fica sem amostra em um teste curto.
        first = ACTIONS[self.index % len(ACTIONS)]
        while time.monotonic() < until:
            measuring = time.monotonic() >= measure_from
            action = first if measuring and first else self.choose()
            if action == "pdf" and self.role == "cuidador":
                action = "rotina"
            if measuring:
                first = ""
            began = time.monotonic()
            error = None
            try:
                await getattr(self, action)()
            except Unexpected as unexpected:
                error = str(unexpected)
            except httpx.TimeoutException:
                error = "tempo-esgotado"
            except httpx.HTTPError as failure:
                error = f"conexao {type(failure).__name__}"
            if measuring:
                samples.append(Sample(action, time.monotonic() - began, error))
            await asyncio.sleep(self.random.uniform(*PAUSE))


async def run(
    url: str, origin: str, password: str, warmup: float, minutes: float
) -> dict:
    people = [Person(url, origin, index, password) for index in range(len(ACCOUNTS))]
    # A primeira abertura gera as tarefas de ontem e de hoje.
    await people[0].entrar()
    await people[0].rotina()
    await asyncio.gather(*(person.prepare() for person in people))
    began = datetime.now(ZoneInfo("UTC"))
    measure_from = time.monotonic() + warmup * 60
    samples: list[Sample] = []
    try:
        await asyncio.gather(
            *(
                p.work(measure_from, measure_from + minutes * 60, samples)
                for p in people
            )
        )
    finally:
        for person in people:
            await person.http.aclose()
    return {
        "inicio": began.isoformat(timespec="seconds"),
        "fim": datetime.now(ZoneInfo("UTC")).isoformat(timespec="seconds"),
        "pessoas": len(people),
        "minutosMedidos": minutes,
        **verdict(samples),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Teste de capacidade do NeoNurHome")
    parser.add_argument("--url", required=True)
    parser.add_argument("--origin", help="origem autorizada; padrão: a própria URL")
    parser.add_argument("--warmup", type=float, default=1, help="minutos sem medir")
    parser.add_argument("--minutes", type=float, default=10, help="minutos medidos")
    args = parser.parse_args()
    url = args.url.rstrip("/")
    if not allowed(url):
        print(
            "Recusado: só o próprio computador ou o serviço temporário do teste.",
            file=sys.stderr,
        )
        return 2
    password = os.environ.get("CAPACITY_PASSWORD", "")
    if not password:
        print("Defina CAPACITY_PASSWORD.", file=sys.stderr)
        return 2
    report = asyncio.run(
        run(url, args.origin or url, password, args.warmup, args.minutes)
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["aprovado"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
