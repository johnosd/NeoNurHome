"""Sincronização das tarefas (012, D-004, R-003): gerar ANTES de mudar, reconciliar DEPOIS.

Pela API, com os mesmos fakes dos contratos. O relógio é o `FakeClock` da 004 (segunda 09:00 em
São Paulo); depois de avanços longos é preciso um novo login (a sessão da 004 expira, R-014).
"""

from tests.contracts.test_012_rotina_cuidados import (
    VALUES,
    act,
    assign,
    complete,
    login,
    new_resident,
    rid,
    routine,
    rows,
    started,
    template,
)


def edit(client, assignment_id: str, version: int, times: list[str]):
    response = client.put(
        f"/api/care/assignments/{assignment_id}",
        json={
            "requestId": rid(),
            "version": version,
            "startsOn": "2026-12-07",
            "endsOn": None,
            "notes": None,
            "schedules": [{"kind": "daily", "times": times}],
        },
    )
    assert response.status_code == 200, response.text
    return response.json()["assignment"]


def test_mudanca_com_dia_em_aberto_gera_o_dia_com_o_estado_antigo(tmp_path):
    """R-003: terça ainda não gerada; às 16:00 o horário muda de 14:00 para 15:00. A terça nasce
    com o 14:00 (estado antigo, já atrasado) e o 15:00 não nasce (passou antes da mudança)."""
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        ana = new_resident(enfermeira, "Ana Fictícia")
        item = assign(enfermeira, ana, template(enfermeira, "Sinais vitais")["id"], ["14:00"])
        clock.advance(days=1, hours=7)  # terça 16:00, ninguém abriu a Rotina
        enfermeira = login(app, "enfermeira")
        edit(enfermeira, item["id"], 1, ["15:00"])
        assert rows(routine(enfermeira)) == [("14:00", "late")]
        assert rows(routine(enfermeira, "2026-12-07")) == [("14:00", "late")]
        assert [t["time"] for t in routine(enfermeira, "2026-12-09")["tasks"]] == ["15:00"]


def test_associacao_nova_depois_do_dia_gerado_entra_so_daqui_para_frente(tmp_path):
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        joao = new_resident(enfermeira, "João Fictício")
        assert routine(enfermeira)["tasks"] == []  # segunda já gerada (vazia)
        assign(enfermeira, joao, template(enfermeira, "Glicemia")["id"], ["08:00", "10:00"])
        assert rows(routine(enfermeira)) == [("10:00", "pending")]


def test_excluir_a_associacao_cancela_so_as_pendentes_futuras(tmp_path):
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        lia = new_resident(enfermeira, "Lia Fictícia")
        item = assign(
            enfermeira,
            lia,
            template(enfermeira, "Sinais vitais")["id"],
            ["10:00", "12:00", "20:00"],
        )
        ten, noon, _night = (t["id"] for t in routine(cuidador)["tasks"])
        assert complete(cuidador, ten, VALUES).status_code == 200
        assert act(cuidador, noon, "start").status_code == 200
        gone = enfermeira.post(
            f"/api/care/assignments/{item['id']}/delete", json={"requestId": rid()}
        )
        assert gone.status_code == 200, gone.text
        assert rows(routine(cuidador)) == [
            ("10:00", "done"),
            ("12:00", "in_progress"),
            ("20:00", "cancelled"),
        ]
        assert routine(cuidador)["tasks"][0]["period"] is None  # associação excluída


def test_arquivar_e_reativar_no_mesmo_dia(tmp_path):
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        rui = new_resident(enfermeira, "Rui Fictício")
        assign(enfermeira, rui, template(enfermeira, "Sinais vitais")["id"], ["11:00", "18:00"])
        archived = enfermeira.post(
            f"/api/residents/{rui}/archive", json={"requestId": rid(), "version": 1}
        )
        assert archived.status_code == 200, archived.text
        assert rows(routine(enfermeira)) == [("11:00", "cancelled"), ("18:00", "cancelled")]
        assert routine(enfermeira, "2026-12-08")["tasks"] == []  # previsão sem arquivados
        clock.advance(hours=3)  # 12:00: o das 11:00 já passou
        enfermeira = login(app, "enfermeira")
        back = enfermeira.post(
            f"/api/residents/{rui}/reactivate", json={"requestId": rid(), "version": 2}
        )
        assert back.status_code == 200, back.text
        assert rows(routine(enfermeira)) == [("11:00", "cancelled"), ("18:00", "pending")]


def test_acao_sem_efeito_nao_mexe_nas_tarefas(tmp_path):
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        bia = new_resident(enfermeira, "Bia Fictícia")
        item = assign(enfermeira, bia, template(enfermeira, "Sinais vitais")["id"], ["15:00"])
        before = routine(enfermeira)["tasks"]
        same = enfermeira.post(
            f"/api/care/assignments/{item['id']}/resume", json={"requestId": rid(), "version": 1}
        )
        assert same.status_code == 200 and same.json()["assignment"]["version"] == 1
        assert routine(enfermeira)["tasks"] == before


def change(client, assignment_id: str, action: str, version: int, **extra):
    response = client.post(
        f"/api/care/assignments/{assignment_id}/{action}",
        json={"requestId": rid(), "version": version, **extra},
    )
    assert response.status_code == 200, response.text
    return response.json()["assignment"]


def test_encerrar_e_reabrir_no_mesmo_dia_com_uma_em_atendimento(tmp_path):
    """T030: encerrar cancela só as pendentes futuras; a em atendimento fica como está; reabrir
    devolve as futuras (FR-027)."""
    with started(tmp_path) as (app, _clock):
        enfermeira = login(app, "enfermeira")
        cuidador = login(app, "cuidador")
        eli = new_resident(enfermeira, "Eli Fictício")
        item = assign(
            enfermeira, eli, template(enfermeira, "Sinais vitais")["id"], ["10:00", "18:00"]
        )
        ten, night = (t["id"] for t in routine(cuidador)["tasks"])
        assert act(cuidador, ten, "start").status_code == 200
        ended = change(enfermeira, item["id"], "end", 1)
        assert rows(routine(cuidador)) == [("10:00", "in_progress"), ("18:00", "cancelled")]

        # FR-029: a cancelada abre sem nenhuma ação
        detail = cuidador.get(f"/api/care/tasks/{night}").json()["task"]
        assert detail["status"] == "cancelled" and detail["canStart"] is False
        assert not any(detail["permissions"].values()), detail["permissions"]
        refused = act(cuidador, night, "start")
        assert refused.status_code == 409 and refused.json() == {"error": "task-closed"}

        change(enfermeira, item["id"], "reopen", ended["version"])
        assert rows(routine(cuidador)) == [("10:00", "in_progress"), ("18:00", "pending")]


def test_pausar_retomar_e_atualizar_versao_so_mexem_nas_futuras(tmp_path):
    with started(tmp_path) as (app, clock):
        enfermeira = login(app, "enfermeira")
        gil = new_resident(enfermeira, "Gil Fictício")
        modelo = template(enfermeira, "Sinais vitais")
        item = assign(enfermeira, gil, modelo["id"], ["10:00", "12:00", "18:00"])
        assert rows(routine(enfermeira)) == [
            ("10:00", "pending"),
            ("12:00", "pending"),
            ("18:00", "pending"),
        ]
        paused = change(enfermeira, item["id"], "pause", 1, resumeOn=None)
        assert rows(routine(enfermeira)) == [
            ("10:00", "cancelled"),
            ("12:00", "cancelled"),
            ("18:00", "cancelled"),
        ]
        clock.advance(hours=4)  # 13:00: 10:00 e 12:00 passaram durante a pausa
        enfermeira = login(app, "enfermeira")
        resumed = change(enfermeira, item["id"], "resume", paused["version"])
        assert rows(routine(enfermeira)) == [
            ("10:00", "cancelled"),
            ("12:00", "cancelled"),
            ("18:00", "pending"),
        ]

        # nova versão do modelo: só a pendente futura passa para ela
        current = enfermeira.get(f"/api/care/templates/{modelo['id']}").json()["template"]
        definition = {
            "name": current["name"],
            "description": "Versão 2 fictícia",
            "fields": current["fields"],
        }
        saved = enfermeira.put(
            f"/api/care/templates/{modelo['id']}",
            json={"requestId": rid(), "version": current["version"], "definition": definition},
        )
        assert saved.status_code == 200, saved.text
        change(enfermeira, item["id"], "update-version", resumed["version"])
        versions = {t["time"]: t["template"]["version"] for t in routine(enfermeira)["tasks"]}
        assert versions == {"10:00": 1, "12:00": 1, "18:00": 2}
