import json

import pytest
from fastapi.testclient import TestClient

from app.main import ROOT, create_app
from app.public_site import PublicationCandidate, publication_issues
from app.release_gate import site_digest


@pytest.fixture
def profile(tmp_path):
    candidate = json.loads((ROOT / "content/belotti.preview.json").read_text("utf-8"))
    static = tmp_path / "dist"
    static.mkdir()
    (static / "index.html").write_text(
        '<title>__SITE_TITLE__</title><meta name="description" content="__SITE_DESCRIPTION__">',
        encoding="utf-8",
    )
    config = tmp_path / "private/site.json"
    config.parent.mkdir()
    return candidate, config, static


def write_config(candidate, config):
    config.write_text(json.dumps(candidate), encoding="utf-8")


def approve(candidate, config, static):
    site = candidate["site"]
    site["institution"]["about"] = "Synthetic test text"
    site["institution"]["teamDescription"] = "Synthetic test team"
    site["contact"] = dict(
        whatsappDigits="5511987654321",
        phoneLabel="Synthetic phone",
        address="Synthetic address",
        hours="Synthetic hours",
    )
    image = {"src": "/media/test.webp", "alt": "Synthetic image"}
    site["teamImage"] = image
    site["hero"] = {"poster": image, "video": {"desktopSrc": "/media/test.mp4", "mobileSrc": None}}
    for space in site["spaces"]:
        space.update(description="Synthetic test space", image=image)
    candidate["approval"] = {"confirmed": True, "reference": "approval.md"}
    # 002-deploy-landing (FR-006): o aceite precisa estar vinculado ao conteúdo conferido.
    (config.parent / "approval.md").write_text(
        f"Synthetic approval only\nsite-sha256: {site_digest(site)}\n", encoding="utf-8"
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
    write_config(candidate, config)


def test_public_projection_snapshot_stage_and_metadata_escape(profile):
    candidate, config, static = profile
    candidate["approval"]["reference"] = "PRIVATE_APPROVAL_SENTINEL"
    candidate["site"]["preview"] = False
    candidate["site"]["secret"] = "PRIVATE_SECRET_SENTINEL"
    candidate["site"]["institution"]["name"] = '<script>alert("test")</script>'
    candidate["site"]["institution"]["summary"] = 'Text " onload="bad'
    # 003: com seo o título/descrição vêm dele (coberto em test_seo.py); aqui, o caminho sem seo.
    candidate["site"]["seo"] = None
    write_config(candidate, config)
    with TestClient(create_app(config_path=config, static_dir=static)) as client:
        response = client.get("/api/public/site")
        assert response.status_code == 200
        assert response.json()["preview"] is True
        assert "PRIVATE_" not in response.text and "approval" not in response.text
        assert response.headers["cache-control"] == "no-store"
        config.write_text("invalid", encoding="utf-8")
        assert client.get("/api/public/site").json() == response.json()
        html = client.get("/")
        assert "<script>" not in html.text and "&lt;script&gt;" in html.text
        assert 'content="Text &quot;' in html.text
        assert "frame-ancestors 'none'" in html.headers["content-security-policy"]
        assert "frame-src https://www.google.com" in html.headers["content-security-policy"]


@pytest.mark.parametrize(
    "path",
    [
        "/api/unknown",
        "/login",
        "/assets/missing.js",
        "/media/missing.jpg",
        "/content/site.json",
        "/docs",
    ],
)
def test_missing_routes_are_404_not_spa(profile, path):
    candidate, config, static = profile
    write_config(candidate, config)
    with TestClient(create_app(config_path=config, static_dir=static)) as client:
        response = client.get(path)
        assert response.status_code == 404
        assert response.json() == {"error": "not-found"}


def test_missing_build_preview_is_api_ready_root_503(profile):
    candidate, config, static = profile
    write_config(candidate, config)
    (static / "index.html").unlink()
    with TestClient(create_app(config_path=config, static_dir=static)) as client:
        assert client.get("/healthz").json() == {"status": "ok"}
        assert client.get("/api/public/site").status_code == 200
        assert client.get("/").status_code == 503


def test_production_refuses_unapproved_and_invalid_stage(profile):
    candidate, config, static = profile
    write_config(candidate, config)
    with pytest.raises(RuntimeError, match="content-not-approved"):
        with TestClient(create_app(config_path=config, static_dir=static, stage="production")):
            pass
    with pytest.raises(RuntimeError, match="invalid-stage"):
        with TestClient(create_app(config_path=config, static_dir=static, stage="wrong")):
            pass


def test_valid_production_and_missing_build_media_approval(profile):
    candidate, config, static = profile
    approve(candidate, config, static)
    with TestClient(
        create_app(config_path=config, static_dir=static, stage="production")
    ) as client:
        assert client.get("/api/public/site").json()["preview"] is False
        assert client.get("/brand/belotti-colorido.png").status_code == 200
        assert "approval" not in client.get("/api/public/site").text
    (static / "index.html").unlink()
    with pytest.raises(RuntimeError, match="missing-build"):
        with TestClient(create_app(config_path=config, static_dir=static, stage="production")):
            pass
    (static / "media/test.webp").unlink()
    with pytest.raises(RuntimeError, match="missing-public-media"):
        with TestClient(create_app(config_path=config, static_dir=static, stage="production")):
            pass
    approve(candidate, config, static)
    (config.parent / "approval.md").unlink()
    with pytest.raises(RuntimeError, match="content-not-approved"):
        with TestClient(create_app(config_path=config, static_dir=static, stage="production")):
            pass


@pytest.mark.parametrize(
    "path",
    [
        "https://example.test/image.jpg",
        "/media/../secret",
        "/media/%2e%2e/secret",
        "/media/a.jpg?q=secret",
    ],
)
def test_unsafe_media_refused_even_in_preview(profile, path):
    candidate, config, static = profile
    candidate["site"]["branding"]["logoLight"] = path
    write_config(candidate, config)
    with pytest.raises(RuntimeError, match="unsafe-media-path"):
        with TestClient(create_app(config_path=config, static_dir=static)):
            pass


def test_config_cannot_live_in_public_static_directory(profile):
    candidate, _, static = profile
    config = static / "site.json"
    write_config(candidate, config)
    with pytest.raises(RuntimeError, match="unsafe-configuration-location"):
        with TestClient(create_app(config_path=config, static_dir=static)):
            pass


def test_structural_error_is_sanitized(profile):
    _, config, static = profile
    config.write_text('{"secret":"DO_NOT_LOG_THIS"}', encoding="utf-8")
    with pytest.raises(RuntimeError, match="^invalid-configuration$"):
        with TestClient(create_app(config_path=config, static_dir=static)):
            pass


def test_production_rule_codes(profile):
    candidate, config, static = profile
    approve(candidate, config, static)
    assert publication_issues(PublicationCandidate.model_validate(candidate)) == []
    candidate["site"]["contact"]["whatsappDigits"] = "12"
    candidate["site"]["hero"]["video"] = None
    candidate["site"]["institution"]["about"] = " "
    candidate["site"]["branding"]["logoLight"] = ""
    assert set(publication_issues(PublicationCandidate.model_validate(candidate))) == {
        "invalid-contact",
        "missing-public-media",
        "missing-institution-content",
        "missing-branding",
    }


def test_approval_encoding_failure_is_sanitized(profile):
    candidate, config, static = profile
    approve(candidate, config, static)
    (config.parent / "approval.md").write_bytes(b"PRIVATE_APPROVAL_CONTENT\xff")
    with pytest.raises(RuntimeError, match="^invalid-publication-files$"):
        with TestClient(create_app(config_path=config, static_dir=static, stage="production")):
            pass


def test_team_photo_is_optional_without_weakening_other_media_or_approval(profile):
    candidate, config, static = profile
    approve(candidate, config, static)
    candidate["site"]["teamImage"] = None
    assert publication_issues(PublicationCandidate.model_validate(candidate)) == []
    candidate["approval"]["confirmed"] = False
    assert "content-not-approved" in publication_issues(
        PublicationCandidate.model_validate(candidate)
    )
    candidate["site"]["spaces"][0]["image"] = None
    assert "missing-public-media" in publication_issues(
        PublicationCandidate.model_validate(candidate)
    )


# --- 003-landing-seo-conversao: CSP por estágio×medição, JSON da prévia e /privacidade ---
from app.csp import MEASUREMENT_CSP, csp_header  # noqa: E402

BASE_CSP = (
    "default-src 'self'; img-src 'self'; media-src 'self'; font-src 'self'; "
    "style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; "
    "frame-ancestors 'none'; form-action 'none'; frame-src https://www.google.com"
)
MEASUREMENT = {"ga4Id": "G-TEST1234", "adsId": "AW-123456789", "adsConversionLabel": "TestLabel_1"}
PRIVACY = {
    "controller": "Controlador sintético",
    "contact": "contato@example.test",
    "updatedOn": "2026-12-06",
    "paragraphs": ["Aviso sintético."],
}


def _client(profile, stage, **site_changes):
    candidate, config, static = profile
    approve(candidate, config, static)
    candidate["site"].update(site_changes)
    # O aceite está vinculado ao conteúdo; recalcula depois das mudanças.
    (config.parent / "approval.md").write_text(
        f"Synthetic approval only\nsite-sha256: {site_digest(candidate['site'])}\n",
        encoding="utf-8",
    )
    write_config(candidate, config)
    return TestClient(create_app(config_path=config, static_dir=static, stage=stage))


def test_csp_is_unchanged_without_measurement_in_preview_and_production(profile):
    assert csp_header(False) == BASE_CSP
    for stage in ("preview", "production"):
        with _client(profile, stage) as client:
            assert client.get("/").headers["content-security-policy"] == BASE_CSP


def test_csp_adds_only_google_origins_in_production_with_measurement(profile):
    with _client(profile, "production", measurement=MEASUREMENT, privacy=PRIVACY) as client:
        policy = client.get("/").headers["content-security-policy"]
    assert policy == csp_header(True)
    assert "'unsafe-inline'" not in policy and "'unsafe-eval'" not in policy
    assert "default-src 'self'" in policy and "base-uri 'none'" in policy
    assert "frame-ancestors 'none'" in policy and "form-action 'none'" in policy
    for directive, origins in MEASUREMENT_CSP.items():
        for origin in origins:
            assert origin in policy, (directive, origin)
    assert "https://www.google.com" in policy.split("frame-src ")[1]


def test_preview_never_exposes_measurement_ids(profile):
    with _client(profile, "preview", measurement=MEASUREMENT, privacy=PRIVACY) as client:
        body = client.get("/api/public/site").json()
        assert body["preview"] is True and body["measurement"] is None
        assert client.get("/").headers["content-security-policy"] == BASE_CSP
    with _client(profile, "production", measurement=MEASUREMENT, privacy=PRIVACY) as client:
        assert client.get("/api/public/site").json()["measurement"] == MEASUREMENT


def test_privacy_page_requires_approved_notice_and_preview_stays_noindex(profile):
    with _client(profile, "production", privacy=None) as client:
        missing = client.get("/privacidade")
        assert missing.status_code == 404 and missing.json() == {"error": "not-found"}
    with _client(profile, "production", privacy=PRIVACY) as client:
        assert client.get("/privacidade").status_code == 200
        assert "noindex" not in client.get("/privacidade").headers.get("x-robots-tag", "")
    with _client(profile, "preview", privacy=PRIVACY) as client:
        response = client.get("/privacidade")
        assert response.status_code == 200
        assert "noindex" in response.headers["x-robots-tag"]
    with _client(profile, "preview") as client:
        assert "noindex" in client.get("/privacidade").headers["x-robots-tag"]
