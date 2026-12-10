"""Rotas da Rotina (012): casos complementares aos contratos travados.

Leitura (Phase 3, T017): data inválida, sessão/origem/módulos desligados, dia sem tarefas,
residente arquivado com as tarefas passadas visíveis e associação excluída com `period: null`.
O relógio é o `FakeClock` da 004: 2026-12-07 12:00 UTC = segunda 09:00 em São Paulo.
"""

import uuid
from contextlib import contextmanager

from fastapi.testclient import TestClient

from app.access import AccessSettings
from app.care import CareSettings
from app.main import create_app
from app.residents import ResidentsSettings
from tests.contracts.access_fakes_004 import FakeClock, InMemoryAccessStore
from tests.contracts.assignment_fakes_011 import InMemoryAssignmentStore
from tests.contracts.care_fakes_010 import InMemoryCareStore
from tests.contracts.residents_fakes_006 import InMemoryFileStorage, InMemoryResidentsStore
from tests.contracts.task_fakes_012 import InMemoryTaskStore

ORIGIN = "https://app.test"
PASSWORD = "senha-de-teste-1"
EMPTY = {"pending": 0, "late": 0, "inProgress": 0, "done": 0, "skipped": 0, "cancelled": 0}


@contextmanager
def started(tmp_path, *, residents_enabled: bool = True, care_enabled: bool = True):
    accounts = InMemoryAccessStore()
    for username, role in (
        ("gestora", "gestor"),
        ("enfermeira", "enfermeiro"),
        ("cuidador", "cuidador"),
        ("cuidador2", "cuidador"),
    ):
        accounts.seed_account(
            username, PASSWORD, full_name=f"{username} Fictício", role=role, must_change=False
        )
    care = InMemoryCareStore()
    clock = FakeClock()
    static = tmp_path / "dist"
    static.mkdir(exist_ok=True)
    app = create_app(
        stage="preview",
        static_dir=static,
        access=AccessSettings(
            store=accounts,
            clock=clock,
            password_log_n=4,
            cookie_secure=False,
            allowed_origins=(ORIGIN,),
        ),
        residents=ResidentsSettings(
            store=InMemoryResidentsStore(), files=InMemoryFileStorage(), enabled=residents_enabled
        ),
        care=CareSettings(
            store=care,
            enabled=care_enabled,
            assignments=InMemoryAssignmentStore(care),
            tasks=InMemoryTaskStore(care),
        ),
    )
    with TestClient(app, headers={"Origin": ORIGIN}):
        yield app, clock


def login(app, username: str) -> TestClient:
    client = TestClient(app, headers={"Origin": ORIGIN})
    response = client.post("/api/access/login", json={"username": username, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return client


def rid() -> str:
    return str(uuid.uuid4())


def new_resident(client: TestClient, name: str) -> dict:
    response = client.post("/api/residents", json={"requestId": rid(), "data": {"name": name}})
    assert response.status_code == 201, response.text
    return response.json()["resident"]


def template_id(client: TestClient, name: str) -> str:
    templates = client.get("/api/care/templates").json()["templates"]
    return next(t["id"] for t in templates if t["name"] == name)


def assign(
    client: TestClient,
    resident_id: str,
    times: list[str],
    name="Sinais vitais",
    notes: str | None = None,
) -> dict:
    body = {
        "requestId": rid(),
        "templateId": template_id(client, name),
        "schedules": [{"kind": "daily", "times": times}],
    }
    if notes is not None:
        body["notes"] = notes
    response = client.post(f"/api/care/residents/{resident_id}/assignments", json=body)
    assert response.status_code == 201, response.text
    return response.json()["assignment"]


def routine(client: TestClient, day: str | None = None) -> dict:
    response = client.get("/api/care/routine" + (f"?date={day}" if day else ""))
    assert response.status_code == 200, response.text
    assert response.headers["Cache-Control"] == "no-store"
    return response.json()


def invalid(response, field: str, reason: str) -> None:
    assert response.status_code == 400, response.text
    assert response.json() == {"error": "invalid-field", "field": field, "reason": reason}


def test_data_invalida_e_recusada(tmp_path):
    with started(tmp_path) as (app, _clock):
        client = login(app, "cuidador")
        for raw in ("ontem", "2026-13-01", "2026-02-30", "07/12/2026"):
            invalid(client.get(f"/api/care/routine?date={raw}"), "date", "invalid")
        missing = client.get(f"/api/care/tasks/{uuid.uuid4()}")
        assert missing.status_code == 404 and missing.json() == {"error": "not-found"}
        assert client.get("/api/care/tasks/nao-e-uuid").status_code == 404


def test_sessao_origem_e_modulos_desligados(tmp_path):
    with started(tmp_path) as (app, _clock):
        anonymous = TestClient(app, headers={"Origin": ORIGIN})
        assert anonymous.get("/api/care/routine").status_code == 401
        client = login(app, "cuidador")
        foreign = client.post(
            f"/api/care/tasks/{uuid.uuid4()}/start", headers={"Origin": "https://outra.test"}
        )
        assert foreign.status_code == 403
        assert foreign.json() == {"error": "origin-not-allowed"}

    with started(tmp_path, care_enabled=False) as (app, _clock):
        off = login(app, "cuidador").get("/api/care/routine")
        assert off.status_code == 503 and off.json() == {"error": "care-unavailable"}

    with started(tmp_path, residents_enabled=False) as (app, _clock):
        client = login(app, "cuidador")
        off = client.get("/api/care/routine")
        assert off.status_code == 503 and off.json() == {"error": "residents-unavailable"}
        task = client.get(f"/api/care/tasks/{uuid.uuid4()}")
        assert task.status_code == 503 and task.json() == {"error": "residents-unavailable"}


def test_dia_sem_tarefas_e_permissoes_por_perfil(tmp_path):
    with started(tmp_path) as (app, _clock):
        for username, senior in (("cuidador", False), ("enfermeira", True), ("gestora", True)):
            day = routine(login(app, username))
            assert day["date"] == day["today"] == "2026-12-07"
            assert day["forecast"] is False and day["tasks"] == [] and day["counts"] == EMPTY
            assert day["permissions"]["canRelease"] is senior
            assert day["permissions"]["canAssign"] is senior
        past = routine(login(app, "cuidador"), "2026-01-01")
        assert past["tasks"] == [] and past["forecast"] is False
        future = routine(login(app, "cuidador"), "2026-12-20")
        assert future["tasks"] == [] and future["forecast"] is True


def test_previsao_nao_grava_e_ignora_arquivados(tmp_path):
    with started(tmp_path) as (app, _clock):
        nurse = login(app, "enfermeira")
        maria = new_resident(nurse, "Maria Fictícia")
        eva = new_resident(nurse, "Eva Fictícia")
        assign(nurse, maria["id"], ["10:00"])
        assign(nurse, eva["id"], ["10:00"])
        archived = nurse.post(
            f"/api/residents/{eva['id']}/archive",
            json={"requestId": rid(), "version": eva["version"]},
        )
        assert archived.status_code == 200, archived.text
        tomorrow = routine(nurse, "2026-12-08")
        assert tomorrow["forecast"] is True
        assert [(t["resident"]["name"], t["id"], t["canStart"]) for t in tomorrow["tasks"]] == [
            ("Maria Fictícia", None, False)
        ]
        assert tomorrow["counts"]["pending"] == 1
        # hoje: a pendente futura da arquivada fica Cancelada (FR-028), sem sumir do registro;
        # mesmo horário desempata pelo id (contracts/routine-api.md), então a ordem não é por nome
        assert sorted((t["resident"]["name"], t["status"]) for t in routine(nurse)["tasks"]) == [
            ("Eva Fictícia", "cancelled"),
            ("Maria Fictícia", "pending"),
        ]


def test_arquivado_mantem_tarefas_passadas_e_associacao_excluida_fica_sem_periodo(tmp_path):
    with started(tmp_path) as (app, clock):
        nurse = login(app, "enfermeira")
        maria = new_resident(nurse, "Maria Fictícia")
        eva = new_resident(nurse, "Eva Fictícia")
        assign(nurse, maria["id"], ["10:00"])
        gone = assign(nurse, eva["id"], ["11:00"])
        today = routine(nurse)
        assert [(t["time"], t["period"] is not None) for t in today["tasks"]] == [
            ("10:00", True),
            ("11:00", True),
        ]

        clock.advance(hours=4)  # 13:00: as duas já passaram, continuam gravadas
        nurse = login(app, "enfermeira")
        deleted = nurse.post(
            f"/api/care/assignments/{gone['id']}/delete", json={"requestId": rid()}
        )
        assert deleted.status_code == 200, deleted.text
        current = nurse.get(f"/api/residents/{maria['id']}").json()["resident"]
        archived = nurse.post(
            f"/api/residents/{maria['id']}/archive",
            json={"requestId": rid(), "version": current["version"]},
        )
        assert archived.status_code == 200, archived.text

        day = routine(nurse, "2026-12-07")
        assert [
            (t["time"], t["resident"]["name"], t["status"], t["period"]) for t in day["tasks"]
        ] == [
            ("10:00", "Maria Fictícia", "late", "Todos os dias às 10:00"),
            ("11:00", "Eva Fictícia", "late", None),
        ]
        assert day["counts"] == {**EMPTY, "late": 2}
        detail = nurse.get(f"/api/care/tasks/{day['tasks'][1]['id']}")
        assert detail.status_code == 200 and detail.json()["task"]["period"] is None

        clock.advance(days=1)
        nurse = login(app, "enfermeira")
        assert routine(nurse)["tasks"] == []  # dia seguinte: nem arquivado nem excluída geram
        assert len(routine(nurse, "2026-12-07")["tasks"]) == 2


# Ações (Phase 4, T022) -------------------------------------------------------------------------
VITALS = {
    "temperature": "36.5",
    "heartRate": 72,
    "respiratoryRate": 16,
    "saturation": 97,
    "systolic": "120",
    "diastolic": "80",
}
ALL_TYPES = {
    "name": "Todos os tipos",
    "fields": [
        {"key": "txt", "label": "Texto", "type": "text"},
        {"key": "area", "label": "Área", "type": "textarea"},
        {"key": "int", "label": "Inteiro", "type": "integer", "min": 1, "max": 10},
        {"key": "dec", "label": "Decimal", "type": "decimal", "min": 1, "max": 10},
        {"key": "one", "label": "Uma", "type": "single", "options": ["A", "B"]},
        {"key": "many", "label": "Várias", "type": "multiple", "options": ["X", "Y", "Z"]},
        {"key": "yes", "label": "Sim/não", "type": "yesno"},
        {"key": "hour", "label": "Hora", "type": "time"},
    ],
}


def one_task(client: TestClient, name="Sinais vitais") -> str:
    resident = new_resident(client, "Maria Fictícia")
    assign(client, resident["id"], ["10:00"], name)
    (task,) = routine(client)["tasks"]
    return task["id"]


def act(client: TestClient, task_id: str, action: str, **body):
    return client.post(f"/api/care/tasks/{task_id}/{action}", json=body)


def raw(client: TestClient, task_id: str, action: str, content: bytes):
    return client.post(
        f"/api/care/tasks/{task_id}/{action}",
        content=content,
        headers={"Content-Type": "application/json"},
    )


def test_corpo_malformado_sem_eco_e_403_antes_do_corpo(tmp_path):
    with started(tmp_path) as (app, _clock):
        nurse = login(app, "enfermeira")
        task = one_task(nurse)
        caregiver = login(app, "cuidador")
        secret = "segredo-que-nao-volta"
        for content in (b"{" + secret.encode(), b'["lista"]', b""):
            response = raw(caregiver, task, "complete", content)
            invalid(response, "body", "invalid")
            assert secret not in response.text
            assert response.headers["Cache-Control"] == "no-store"
        # reserva ativa da enfermeira: o cuidador não libera, nem com corpo quebrado
        assert act(nurse, task, "start").status_code == 200
        refused = raw(caregiver, task, "release", b"{quebrado")
        assert refused.status_code == 403 and refused.json() == {"error": "forbidden"}
        # concluída pela enfermeira: o cuidador não corrige nem desfaz, antes de ler o corpo
        done = act(nurse, task, "complete", requestId=rid(), values=VITALS)
        assert done.status_code == 200, done.text
        refused = raw(caregiver, task, "correct", b"{quebrado")
        assert refused.status_code == 403 and refused.json() == {"error": "forbidden"}
        unknown = act(caregiver, task, "arquivar")
        assert unknown.status_code == 404 and unknown.json() == {"error": "not-found"}


def test_values_nao_objeto_obrigatorio_e_request_id(tmp_path):
    with started(tmp_path) as (app, _clock):
        client = login(app, "enfermeira")
        task = one_task(client)
        for values in (None, [], "texto", 3):
            invalid(
                act(client, task, "complete", requestId=rid(), values=values), "values", "invalid"
            )
        missing = {k: v for k, v in VITALS.items() if k != "temperature"}
        invalid(
            act(client, task, "complete", requestId=rid(), values=missing),
            "values.temperature",
            "required",
        )
        invalid(
            act(client, task, "complete", requestId=rid(), values={**VITALS, "heartRate": "x"}),
            "values.heartRate",
            "invalid",
        )
        invalid(
            act(client, task, "complete", requestId="abc", values=VITALS), "requestId", "invalid"
        )
        detail = client.get(f"/api/care/tasks/{task}").json()["task"]
        assert detail["status"] == "pending" and detail["record"] is None


def test_campos_de_todos_os_tipos(tmp_path):
    with started(tmp_path) as (app, _clock):
        client = login(app, "enfermeira")
        made = client.post(
            "/api/care/templates", json={"requestId": rid(), "definition": ALL_TYPES}
        )
        assert made.status_code == 201, made.text
        task = one_task(client, "Todos os tipos")
        bad = {
            "txt": 5,
            "area": ["x"],
            "int": "1.5",
            "dec": "1.234",
            "one": "C",
            "many": ["X", "X"],
            "yes": "sim",
            "hour": "25:00",
        }
        for key, value in bad.items():
            invalid(
                act(client, task, "complete", requestId=rid(), values={key: value}),
                f"values.{key}",
                "invalid",
            )
        values = {
            "txt": "  Olá  ",
            "area": "linha 1\nlinha 2",
            "int": "7",
            "dec": "11,50",
            "one": "B",
            "many": ["Z", "X"],
            "yes": False,
            "hour": "07:30",
        }
        done = act(client, task, "complete", requestId=rid(), values=values)
        assert done.status_code == 200, done.text
        record = done.json()["task"]["record"]
        assert record["values"] == {
            "txt": "Olá",
            "area": "linha 1\nlinha 2",
            "int": 7,
            "dec": "11.5",
            "one": "B",
            "many": ["X", "Z"],
            "yes": False,
            "hour": "07:30",
        }
        assert record["alerts"] == {"dec": "high"}
        assert done.json()["task"]["alert"] is True and done.json()["task"]["status"] == "done"


def test_reenvio_devolve_o_estado_sem_gravar_de_novo(tmp_path):
    with started(tmp_path) as (app, clock):
        client = login(app, "enfermeira")
        task = one_task(client)
        request_id = rid()
        first = act(client, task, "complete", requestId=request_id, values=VITALS)
        assert first.status_code == 200, first.text
        clock.advance(minutes=5)
        again = act(
            client, task, "complete", requestId=request_id, values={**VITALS, "heartRate": 99}
        )
        assert again.status_code == 200, again.text
        assert again.json()["task"]["record"] == first.json()["task"]["record"]
        other = act(client, task, "complete", requestId=rid(), values=VITALS)
        assert other.status_code == 409 and other.json() == {"error": "task-closed"}


def test_concluir_sem_iniciar_e_com_reserva_expirada_de_outra_pessoa(tmp_path):
    with started(tmp_path) as (app, clock):
        nurse = login(app, "enfermeira")
        resident = new_resident(nurse, "Maria Fictícia")
        assign(nurse, resident["id"], ["10:00", "11:00"])
        first, second = (t["id"] for t in routine(nurse)["tasks"])

        ana = login(app, "cuidador")
        direct = act(ana, first, "complete", requestId=rid(), values=VITALS)
        assert direct.status_code == 200, direct.text
        assert direct.json()["task"]["record"]["by"] == {"name": "cuidador Fictício"}

        assert act(ana, second, "start").status_code == 200
        bruno = login(app, "cuidador2")
        taken = act(bruno, second, "complete", requestId=rid(), values=VITALS)
        assert taken.status_code == 409 and taken.json()["error"] == "task-taken"
        assert taken.json()["holder"] == {"name": "cuidador Fictício"}

        clock.advance(minutes=16)  # a reserva de 15 min expira
        bruno = login(app, "cuidador2")
        accepted = act(bruno, second, "complete", requestId=rid(), values=VITALS)
        assert accepted.status_code == 200, accepted.text
        task = accepted.json()["task"]
        assert task["record"]["by"] == {"name": "cuidador2 Fictício"}
        assert task["holder"] is None and task["record"]["at"] == "2026-12-07T09:16"


def test_fechar_o_popup_so_libera_a_propria_reserva(tmp_path):
    # Bug 2026-12-10: a enfermeira fechava um popup com a reserva vencida e soltava a do cuidador.
    with started(tmp_path) as (app, clock):
        nurse = login(app, "enfermeira")
        task = one_task(nurse)
        assert act(nurse, task, "start").status_code == 200
        left = act(nurse, task, "leave")
        assert left.status_code == 200, left.text
        assert left.json()["task"]["status"] == "pending" and left.json()["task"]["holder"] is None

        assert act(nurse, task, "start").status_code == 200
        clock.advance(minutes=16)  # a reserva de 15 min expira com o popup dela aberto
        ana = login(app, "cuidador")
        assert act(ana, task, "start").status_code == 200
        nurse = login(app, "enfermeira")
        left = act(nurse, task, "leave")
        assert left.status_code == 200, left.text
        assert left.json()["task"]["status"] == "in_progress"
        assert left.json()["task"]["holder"] == {
            "name": "cuidador Fictício",
            "since": "2026-12-07T09:16",
        }
        # "Liberar a reserva" (release) continua valendo para a de qualquer pessoa (FR-016)
        assert act(nurse, task, "release").json()["task"]["status"] == "pending"

        records = app.state.care.tasks.care.events
        released = [r.event.actor_name for r in records if r.event.type == "task_released"]
        assert released == ["enfermeira Fictício"] * 2  # o "leave" alheio não grava evento


# Não realizado, correção e registros (Phase 5, T027) -------------------------------------------
def test_observacao_longa_e_desfazer_com_a_janela_fechada(tmp_path):
    with started(tmp_path) as (app, clock):
        nurse = login(app, "enfermeira")
        task = one_task(nurse)
        invalid(act(nurse, task, "skip", requestId=rid(), reason="other"), "note", "required")
        long_note = "x" * 501
        invalid(
            act(nurse, task, "skip", requestId=rid(), reason="other", note=long_note),
            "note",
            "too-long",
        )
        invalid(act(nurse, task, "skip", requestId=rid(), reason="cansado"), "reason", "invalid")
        skipped = act(nurse, task, "skip", requestId=rid(), reason="asleep", note="x" * 500)
        assert skipped.status_code == 200, skipped.text
        version = skipped.json()["task"]["version"]

        clock.advance(days=2)  # quarta 09:00: a janela da segunda fechou no fim da terça
        nurse = login(app, "enfermeira")
        closed = act(nurse, task, "undo-skip", requestId=rid(), version=version)
        assert closed.status_code == 409 and closed.json() == {"error": "window-closed"}
        detail = nurse.get(f"/api/care/tasks/{task}").json()["task"]
        assert detail["status"] == "skipped" and detail["skip"]["reason"] == "asleep"


def test_correcao_sem_mudanca_e_de_tarefa_nao_concluida(tmp_path):
    with started(tmp_path) as (app, _clock):
        nurse = login(app, "enfermeira")
        task = one_task(nurse)
        pending = act(nurse, task, "correct", requestId=rid(), version=1, values=VITALS)
        assert pending.status_code == 409 and pending.json() == {"error": "task-closed"}

        done = act(nurse, task, "complete", requestId=rid(), values=VITALS).json()["task"]
        same = act(nurse, task, "correct", requestId=rid(), version=done["version"], values=VITALS)
        assert same.status_code == 200, same.text
        assert same.json()["task"]["version"] == done["version"]
        assert same.json()["task"]["corrections"] == []

        changed = {**VITALS, "temperature": "38.5"}
        fixed = act(
            nurse, task, "correct", requestId=rid(), version=done["version"], values=changed
        )
        assert fixed.status_code == 200, fixed.text
        corrected = fixed.json()["task"]
        assert corrected["version"] > done["version"]
        assert corrected["record"]["alerts"] == {"temperature": "high"}
        assert len(corrected["corrections"]) == 1
        stale = act(nurse, task, "correct", requestId=rid(), version=done["version"], values=VITALS)
        assert stale.status_code == 409
        assert stale.json() == {"error": "task-changed", "version": corrected["version"]}


def test_registros_paginados_e_residente_inexistente(tmp_path):
    with started(tmp_path) as (app, clock):
        nurse = login(app, "enfermeira")
        maria = new_resident(nurse, "Maria Fictícia")
        assign(nurse, maria["id"], ["10:00", "11:00", "12:00"])
        ids = [t["id"] for t in routine(nurse)["tasks"]]
        for task in ids[:2]:
            assert act(nurse, task, "complete", requestId=rid(), values=VITALS).status_code == 200
            clock.advance(minutes=1)
        assert act(nurse, ids[2], "skip", requestId=rid(), reason="refused").status_code == 200

        url = f"/api/care/residents/{maria['id']}/records"
        seen, cursor = [], None
        while True:
            response = nurse.get(url, params={"limit": 1, **({"before": cursor} if cursor else {})})
            assert response.status_code == 200, response.text
            assert response.headers["Cache-Control"] == "no-store"
            page = response.json()
            assert len(page["records"]) <= 1
            seen += [(r["taskId"], r["status"]) for r in page["records"]]
            cursor = page["next"]
            if cursor is None:
                break
        # mais recente primeiro (momento do registro)
        assert seen == [(ids[2], "skipped"), (ids[1], "done"), (ids[0], "done")]
        assert len(nurse.get(url).json()["records"]) == 3

        for limit in ("0", "51", "abc"):
            invalid(nurse.get(url, params={"limit": limit}), "limit", "invalid")
        for missing in (str(uuid.uuid4()), "nao-e-uuid"):
            gone = nurse.get(f"/api/care/residents/{missing}/records")
            assert gone.status_code == 404 and gone.json() == {"error": "not-found"}


def test_observacoes_da_associacao_na_linha_no_detalhe_e_na_previsao(tmp_path):
    # Ad-hoc 2026-12-10 (protótipo rotina-observacao): a Rotina mostra as observações da 011;
    # vazias ou só espaços = sem observação (null), e a tela esconde o quadro e a marca.
    with started(tmp_path) as (app, _clock):
        nurse = login(app, "enfermeira")
        maria = new_resident(nurse, "Maria Fictícia")
        eva = new_resident(nurse, "Eva Fictícia")
        assign(nurse, maria["id"], ["10:00"], notes="  Aferir sentado. Manguito grande.  ")
        assign(nurse, eva["id"], ["11:00"], notes="   ")
        rows = {t["resident"]["name"]: t for t in routine(nurse)["tasks"]}
        assert rows["Maria Fictícia"]["notes"] == "Aferir sentado. Manguito grande."
        assert rows["Eva Fictícia"]["notes"] is None
        detail = nurse.get(f"/api/care/tasks/{rows['Maria Fictícia']['id']}")
        assert detail.status_code == 200, detail.text
        assert detail.json()["task"]["notes"] == "Aferir sentado. Manguito grande."
        tomorrow = routine(nurse, "2026-12-08")["tasks"]
        forecast = {t["resident"]["name"]: t["notes"] for t in tomorrow}
        assert forecast == {
            "Maria Fictícia": "Aferir sentado. Manguito grande.",
            "Eva Fictícia": None,
        }


def test_foto_do_residente_na_linha_e_na_previsao(tmp_path):
    # Rotina no celular (protótipo rotina-celular-v2, 2026-12-10): a linha traz a foto (006)
    from tests.test_residents_routes import PNG

    with started(tmp_path) as (app, _clock):
        nurse = login(app, "enfermeira")
        maria = new_resident(nurse, "Maria Fictícia")
        eva = new_resident(nurse, "Eva Fictícia")
        sent = nurse.post(
            f"/api/residents/{maria['id']}/files",
            params={"category": "photo", "name": "foto.png", "requestId": rid()},
            content=PNG,
        )
        assert sent.status_code == 201, sent.text
        photo = sent.json()["file"]["id"]
        assign(nurse, maria["id"], ["10:00"])
        assign(nurse, eva["id"], ["11:00"])
        expected = f"/api/residents/{maria['id']}/files/{photo}"
        rows = {t["resident"]["name"]: t["resident"] for t in routine(nurse)["tasks"]}
        assert rows["Maria Fictícia"]["photo"] == expected
        assert rows["Eva Fictícia"]["photo"] is None
        forecast = {
            t["resident"]["name"]: t["resident"] for t in routine(nurse, "2026-12-08")["tasks"]
        }
        assert forecast["Maria Fictícia"]["photo"] == expected
        assert nurse.get(expected).status_code == 200  # a mesma URL da lista de residentes
