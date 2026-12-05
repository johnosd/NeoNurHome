"""Contratos travados de 002-deploy-landing. Não editar: a implementação deve satisfazê-los."""

import hashlib
import json
import subprocess
import sys

import pytest
from fastapi.testclient import TestClient

from app import release_gate
from app.main import ROOT, create_app

COMMIT = "0123456789abcdef0123456789abcdef01234567"
DIGEST = "sha256:" + "a" * 64
PRIVATE = "PRIVATE_APPROVAL_SENTINEL"


def canonical_digest(site):
    raw = json.dumps(site, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


@pytest.fixture
def workspace(tmp_path):
    candidate = json.loads((ROOT / "content/belotti.preview.json").read_text("utf-8"))
    static = tmp_path / "dist"
    static.mkdir()
    (static / "index.html").write_text(
        '<title>__SITE_TITLE__</title><meta name="description" content="__SITE_DESCRIPTION__">',
        encoding="utf-8",
    )
    for path in [
        "brand/belotti-colorido.png",
        "brand/belotti-branco.png",
        "media/test.webp",
        "media/test.mp4",
    ]:
        file = static / path
        file.parent.mkdir(exist_ok=True)
        file.write_bytes(b"synthetic test asset")
    site = candidate["site"]
    site["institution"]["about"] = "Synthetic test text"
    site["institution"]["teamDescription"] = "Synthetic test team"
    site["contact"] = {
        "whatsappDigits": "5511987654321",
        "phoneLabel": "Synthetic phone",
        "address": "Synthetic address",
        "hours": "Synthetic hours",
    }
    image = {"src": "/media/test.webp", "alt": "Synthetic image"}
    site["teamImage"] = image
    site["hero"] = {"poster": image, "video": {"desktopSrc": "/media/test.mp4", "mobileSrc": None}}
    for space in site["spaces"]:
        space.update(description="Synthetic test space", image=image)
    candidate["approval"] = {"confirmed": True, "reference": "approval.md"}
    config = tmp_path / "private/site.json"
    config.parent.mkdir()

    def write(bound_site=None):
        config.write_text(json.dumps(candidate, ensure_ascii=False), encoding="utf-8")
        digest = canonical_digest(bound_site if bound_site is not None else candidate["site"])
        (config.parent / "approval.md").write_text(
            f"Conferência sintética {PRIVATE}\nsite-sha256: {digest}\n", encoding="utf-8"
        )
        return config

    return candidate, write, static


def test_us1_ac3_ac4_fr003_preview_noindex_and_production_indexable(workspace):
    candidate, write, static = workspace
    config = write()
    with TestClient(create_app(config_path=config, static_dir=static, stage="preview")) as client:
        for path in ["/", "/api/public/site", "/healthz", "/rota-inexistente"]:
            assert "noindex" in client.get(path).headers.get("x-robots-tag", "").lower(), path
    with TestClient(
        create_app(config_path=config, static_dir=static, stage="production")
    ) as client:
        for path in ["/", "/api/public/site"]:
            response = client.get(path)
            assert response.status_code == 200
            assert "noindex" not in response.headers.get("x-robots-tag", "").lower(), path


def test_us1_ac1_fr004_version_exposes_only_valid_identity(workspace, monkeypatch):
    _candidate, write, static = workspace
    config = write()
    monkeypatch.setenv("APP_COMMIT", COMMIT)
    monkeypatch.setenv("APP_IMAGE_DIGEST", DIGEST)
    with TestClient(create_app(config_path=config, static_dir=static, stage="preview")) as client:
        response = client.get("/api/public/version")
        assert response.status_code == 200
        assert response.json() == {"commit": COMMIT, "image": DIGEST}
        assert response.headers["cache-control"] == "no-store"
        assert PRIVATE not in response.text and "approval" not in response.text
    monkeypatch.setenv("APP_COMMIT", '<script>alert("x")</script>')
    monkeypatch.setenv("APP_IMAGE_DIGEST", "latest")
    with TestClient(create_app(config_path=config, static_dir=static, stage="preview")) as client:
        assert client.get("/api/public/version").json() == {"commit": None, "image": None}
    monkeypatch.delenv("APP_COMMIT")
    monkeypatch.delenv("APP_IMAGE_DIGEST")
    with TestClient(create_app(config_path=config, static_dir=static, stage="preview")) as client:
        assert client.get("/api/public/version").json() == {"commit": None, "image": None}


def test_fr006_release_gate_requires_approval_bound_to_site_content(workspace):
    candidate, write, static = workspace
    vector = {"b": [1, None, True], "a": "ção"}
    assert release_gate.site_digest(vector) == canonical_digest(vector)

    config = write()
    assert release_gate.production_issues(config, static) == []

    stale = json.loads(json.dumps(candidate["site"]))
    stale["institution"]["about"] = "Texto conferido anteriormente"
    config = write(bound_site=stale)
    assert "content-not-approved" in release_gate.production_issues(config, static)
    with pytest.raises(RuntimeError):
        with TestClient(create_app(config_path=config, static_dir=static, stage="production")):
            pass

    candidate["approval"] = {"confirmed": False, "reference": None}
    config = write()
    assert "content-not-approved" in release_gate.production_issues(config, static)


def test_constitution_i_release_gate_cli_reports_codes_without_private_content(workspace):
    candidate, write, static = workspace
    stale = json.loads(json.dumps(candidate["site"]))
    stale["contact"]["hours"] = "Outro horário"
    config = write(bound_site=stale)
    command = [sys.executable, "-m", "app.release_gate", "--config", str(config)]
    command += ["--static", str(static)]
    refused = subprocess.run(
        command, cwd=ROOT / "backend", capture_output=True, text=True, timeout=60
    )
    output = refused.stdout + refused.stderr
    assert refused.returncode == 1
    assert "content-not-approved" in output
    assert PRIVATE not in output and "Synthetic" not in output and "Traceback" not in output

    write()
    accepted = subprocess.run(
        command, cwd=ROOT / "backend", capture_output=True, text=True, timeout=60
    )
    assert accepted.returncode == 0, accepted.stdout + accepted.stderr
    assert PRIVATE not in accepted.stdout + accepted.stderr
