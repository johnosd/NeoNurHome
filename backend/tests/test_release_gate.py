"""Testes complementares (não travados) do gate de produção da 002-deploy-landing."""

import json

from app.main import ROOT
from app.release_gate import main, production_issues, site_digest

VECTOR = {"b": [1, None, True], "a": "ção"}
VECTOR_DIGEST = "201c5be5e50f8900e2786ff1f429199fb83f1a4ed06052729874bf089c11d51f"


def test_site_digest_parity_vector_matches_typescript_mirror():
    assert site_digest(VECTOR) == VECTOR_DIGEST


def test_missing_profile_is_invalid_configuration(tmp_path):
    assert production_issues(tmp_path / "absent.json", tmp_path) == ["invalid-configuration"]


def test_approval_without_binding_line_is_not_approved(tmp_path):
    from tests.test_public_site import approve

    candidate = json.loads((ROOT / "content/belotti.preview.json").read_text("utf-8"))
    static = tmp_path / "dist"
    static.mkdir()
    (static / "index.html").write_text("<title>__SITE_TITLE__</title>", encoding="utf-8")
    config = tmp_path / "private/site.json"
    config.parent.mkdir()
    approve(candidate, config, static)
    assert production_issues(config, static) == []
    (config.parent / "approval.md").write_text("Sem vínculo", encoding="utf-8")
    assert production_issues(config, static) == ["content-not-approved"]


def test_cli_rejects_unexpected_codes_and_prints_only_status(tmp_path, capsys):
    assert main(["--config", str(tmp_path / "absent.json"), "--static", str(tmp_path)]) == 1
    output = capsys.readouterr().out
    assert output == "release-gate: blocked: invalid-configuration\n"
    assert str(tmp_path) not in output


# --- 003-landing-seo-conversao: regras novas, alertas e compatibilidade com conteúdo antigo ---
import copy  # noqa: E402

import pytest  # noqa: E402

from app.public_site import PublicationCandidate, publication_issues, publication_warnings  # noqa: E402
from app.release_gate import production_warnings  # noqa: E402

PRIVACY = {
    "controller": "Controlador sintético",
    "contact": "contato@example.test",
    "updatedOn": "2026-12-06",
    "paragraphs": ["Aviso sintético."],
}
MEASUREMENT = {"ga4Id": "G-TEST1234", "adsId": "AW-123456789", "adsConversionLabel": "TestLabel_1"}


def _candidate(**changes):
    raw = json.loads((ROOT / "content/belotti.preview.json").read_text("utf-8"))
    raw["approval"] = {"confirmed": True, "reference": "approval.md"}
    site = raw["site"]
    for key, value in changes.items():
        if "." in key:
            block, field = key.split(".")
            site[block][field] = value
        else:
            site[key] = value
    return PublicationCandidate.model_validate(raw)


def test_content_without_new_fields_is_still_valid():
    raw = json.loads((ROOT / "content/belotti.preview.json").read_text("utf-8"))
    for key in ("seo", "measurement", "privacy"):
        raw["site"].pop(key, None)
    raw["site"]["contact"].pop("whatsappMessage", None)
    raw["site"]["hero"].pop("tagline", None)
    raw["approval"] = {"confirmed": True, "reference": "approval.md"}
    candidate = PublicationCandidate.model_validate(raw)
    assert "invalid-conversion-content" not in publication_issues(candidate)
    assert publication_warnings(candidate) == ["measurement-disabled", "seo-incomplete"]


@pytest.mark.parametrize(
    ("changes", "code"),
    [
        ({"contact.whatsappMessage": "x" * 301}, "invalid-conversion-content"),
        ({"contact.whatsappMessage": "   "}, "invalid-conversion-content"),
        ({"hero.tagline": "x" * 121}, "invalid-conversion-content"),
        (
            {"seo": {"title": "t", "description": "d", "siteUrl": "http://inseguro.test"}},
            "invalid-conversion-content",
        ),
        (
            {"measurement": {**MEASUREMENT, "ga4Id": "UA-1"}, "privacy": PRIVACY},
            "invalid-measurement",
        ),
        ({"measurement": MEASUREMENT, "privacy": None}, "missing-privacy-notice"),
        (
            {"measurement": MEASUREMENT, "privacy": {**PRIVACY, "paragraphs": []}},
            "missing-privacy-notice",
        ),
        ({"privacy": {**PRIVACY, "updatedOn": "ontem"}}, "invalid-conversion-content"),
    ],
)
def test_new_rules_block_with_stable_codes(changes, code):
    assert code in publication_issues(_candidate(**changes))


def test_valid_measurement_with_privacy_does_not_block():
    candidate = _candidate(measurement=MEASUREMENT, privacy=PRIVACY)
    issues = publication_issues(candidate)
    assert "invalid-measurement" not in issues and "missing-privacy-notice" not in issues
    assert "measurement-disabled" not in publication_warnings(candidate)


def test_address_divergence_is_only_a_warning():
    seo = {
        "title": "t",
        "description": "d",
        "siteUrl": "https://example.test",
        "localBusiness": {
            "streetAddress": "Rua Outra, 1",
            "addressLocality": "Cidade X",
            "addressRegion": "MG",
        },
    }
    candidate = _candidate(seo=seo)
    assert "invalid-conversion-content" not in publication_issues(candidate)
    assert publication_warnings(candidate) == ["measurement-disabled", "seo-address-mismatch"]


def test_cli_prints_warning_codes_and_exits_zero(tmp_path, capsys):
    from tests.test_public_site import approve

    raw = copy.deepcopy(json.loads((ROOT / "content/belotti.preview.json").read_text("utf-8")))
    static = tmp_path / "dist"
    static.mkdir()
    (static / "index.html").write_text("<title>__SITE_TITLE__</title>", encoding="utf-8")
    config = tmp_path / "private/site.json"
    config.parent.mkdir()
    approve(raw, config, static)
    assert main(["--config", str(config), "--static", str(static)]) == 0
    output = capsys.readouterr().out
    assert output.splitlines() == [
        "release-gate: warning: measurement-disabled, seo-address-mismatch, access-unconfigured",
        "release-gate: ok",
    ]
    assert production_warnings(tmp_path / "absent.json") == []
