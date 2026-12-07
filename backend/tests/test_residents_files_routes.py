"""Anexos do residente (006, US4, T022): limite, troca de foto, órfãos, tipos e remoção.

Complementa o contrato `test_fr012_fr013_fr014_us4_…` e `test_anexos_tipos_limite_e_troca_de_foto`
(em `test_residents_routes.py`), que usa limite 2; aqui o limite real de 20 e as falhas.
"""

import uuid

import pytest
from fastapi.testclient import TestClient

from app.residents.catalog import MAX_FILES_PER_CATEGORY
from tests.test_residents_routes import JPEG, ORIGIN, PDF, PNG, WEBP, build, create, login


def rid() -> str:
    return str(uuid.uuid4())


def sender(client, resident_id):
    def send(category, body, name="arquivo", request_id=None):
        return client.post(
            f"/api/residents/{resident_id}/files",
            params={"category": category, "name": name, "requestId": request_id or rid()},
            content=body,
        )

    return send


def test_limite_de_20_por_categoria_e_independente_entre_categorias(tmp_path):
    assert MAX_FILES_PER_CATEGORY == 20
    app, _, files = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        client = login(app)
        resident_id = create(client, {"name": "Rita Souza"})["id"]
        send = sender(client, resident_id)
        for n in range(20):
            assert send("admissionPhotos", JPEG, f"foto-{n}.jpg").status_code == 201
        refused = send("admissionPhotos", WEBP, "foto-21.webp")
        assert refused.status_code == 409 and refused.json() == {"error": "file-limit"}
        assert len(files.objects) == 20
        assert send("documents", PDF, "rg.pdf").status_code == 201
        assert send("admissionContracts", PDF, "contrato.pdf").status_code == 201
        view = client.get(f"/api/residents/{resident_id}").json()["resident"]
        assert len(view["files"]["admissionPhotos"]) == 20


def test_tipos_pelos_bytes_e_tamanho(tmp_path):
    app, _, files = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        client = login(app)
        send = sender(client, create(client, {"name": "Rita Souza"})["id"])
        assert send("admissionPhotos", WEBP, "a.webp").status_code == 201
        assert send("admissionPhotos", JPEG, "b.jpg").status_code == 201
        assert send("documents", PNG, "c.png").status_code == 201
        # Extensão não importa: o tipo vem dos bytes.
        html = b"<html><script>alert(1)</script></html>"
        assert send("documents", html, "d.pdf").json() == {"error": "invalid-file-type"}
        assert send("admissionPhotos", PDF, "e.jpg").json() == {"error": "invalid-file-type"}
        assert send("photo", PDF, "f.png").json() == {"error": "invalid-file-type"}
        big_image = JPEG + b"\x00" * (8 * 1024 * 1024)
        assert send("admissionPhotos", big_image, "g.jpg").json() == {"error": "file-too-large"}
        huge = PDF + b"0" * (10 * 1024 * 1024)
        assert send("documents", huge, "h.pdf").json() == {"error": "file-too-large"}
        assert send("documentos", PDF, "i.pdf").status_code == 400
        assert len(files.objects) == 3


def test_troca_de_foto_apaga_o_objeto_antigo_e_reenvio_e_idempotente(tmp_path):
    app, _, files = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        client = login(app)
        resident_id = create(client, {"name": "Rita Souza"})["id"]
        send = sender(client, resident_id)
        first = send("photo", PNG, "foto.png").json()["file"]
        keys_before = set(files.objects)
        request_id = rid()
        second = send("photo", JPEG, "nova.jpg", request_id)
        assert second.status_code == 201
        assert set(files.objects).isdisjoint(keys_before) and len(files.objects) == 1
        assert client.get(first["url"]).status_code == 404
        # Reenvio do mesmo pedido (ex.: a resposta se perdeu na rede): 200 com o mesmo arquivo.
        replay = send("photo", JPEG, "nova.jpg", request_id)
        assert replay.status_code == 200
        assert replay.json()["file"]["id"] == second.json()["file"]["id"]
        assert len(files.objects) == 1


def test_falha_do_store_apaga_o_objeto_recem_gravado(tmp_path, monkeypatch):
    app, store, files = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        client = login(app)
        send = sender(client, create(client, {"name": "Rita Souza"})["id"])

        async def broken(*_args, **_kwargs):
            raise RuntimeError("banco indisponível")

        monkeypatch.setattr(store, "add_file", broken)
        with pytest.raises(RuntimeError):
            send("documents", PDF, "rg.pdf")
        assert files.objects == {}


def test_download_cabecalhos_e_visibilidade(tmp_path):
    app, _, _ = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        client = login(app)
        resident_id = create(client, {"name": "Rita Souza"})["id"]
        send = sender(client, resident_id)
        pdf = send("documents", PDF, "Contrato de admissão.pdf").json()["file"]
        photo = send("admissionPhotos", JPEG, "mala.jpg").json()["file"]

        download = client.get(pdf["url"])
        assert download.content == PDF
        assert download.headers["content-type"] == "application/pdf"
        assert download.headers["content-disposition"] == (
            "attachment; filename*=UTF-8''Contrato%20de%20admiss%C3%A3o.pdf"
        )
        assert download.headers["x-content-type-options"] == "nosniff"
        assert "no-store" in download.headers["cache-control"]
        image = client.get(photo["url"])
        assert image.headers["content-disposition"].startswith("inline")

        cuidadora = login(app, "cuidadora")
        # Documentos nascem ocultos para o cuidador; fotos da entrada não.
        assert cuidadora.get(pdf["url"]).json() == {"error": "field-hidden", "field": "documents"}
        assert cuidadora.get(photo["url"]).status_code == 200
        assert send("documents", PDF, "x.pdf").status_code == 201
        caregiver_send = sender(cuidadora, resident_id)
        assert caregiver_send("admissionPhotos", JPEG).status_code == 403
        assert cuidadora.delete(photo["url"]).status_code == 403
        anonymous = TestClient(app, headers={"Origin": ORIGIN})
        assert anonymous.get(photo["url"]).status_code == 401


def test_remocao_definitiva_apaga_metadado_e_objeto_e_registra_no_historico(tmp_path, monkeypatch):
    app, _, files = build(tmp_path)
    with TestClient(app, headers={"Origin": ORIGIN}):
        client = login(app)
        resident_id = create(client, {"name": "Rita Souza"})["id"]
        send = sender(client, resident_id)
        kept = send("admissionPhotos", JPEG, "mala.jpg").json()["file"]
        gone = send("documents", PDF, "rg.pdf").json()["file"]

        assert client.delete(gone["url"], params={"requestId": rid()}).status_code == 204
        assert client.get(gone["url"]).status_code == 404
        assert client.delete(gone["url"]).status_code == 404
        assert len(files.objects) == 1
        view = client.get(f"/api/residents/{resident_id}").json()["resident"]
        assert view["files"].get("documents", []) == []
        events = client.get(f"/api/residents/{resident_id}/history").json()["events"]
        removed = [e for e in events if e["type"] == "file_removed"]
        assert len(removed) == 1

        # Objeto que não sai do armazenamento: o metadado sai mesmo assim e ele nunca é servido.
        async def failing_delete(_key):
            raise OSError("armazenamento fora")

        monkeypatch.setattr(files, "delete", failing_delete)
        assert client.delete(kept["url"]).status_code == 204
        assert client.get(kept["url"]).status_code == 404
