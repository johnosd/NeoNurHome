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
