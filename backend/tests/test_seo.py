"""Testes complementares (não travados) de 003-landing-seo-conversao, US3: SEO no servidor."""

import json
import re

import pytest
from fastapi.testclient import TestClient

from app import seo
from app.main import ROOT, create_app
from app.public_site import PublicationCandidate
from app.release_gate import site_digest

LANDING = ROOT / "frontend/src/features/landing"
TEMPLATE = (
    "<!doctype html><html><head><title>__SITE_TITLE__</title>"
    '<meta name="description" content="__SITE_DESCRIPTION__"><!--app-head--></head>'
    '<body><div id="root"><!--app-shell--></div></body></html>'
)
PRIVACY = {
    "controller": "Controlador sintético",
    "contact": "contato@example.test",
    "updatedOn": "2026-12-06",
    "paragraphs": ["Aviso sintético."],
}


def _site(preview=False, **changes):
    raw = json.loads((ROOT / "content/belotti.preview.json").read_text("utf-8"))
    raw["site"]["preview"] = preview
    raw["site"].update(changes)
    return PublicationCandidate.model_validate(raw).site


def _client(tmp_path, preview, **changes):
    raw = json.loads((ROOT / "content/belotti.preview.json").read_text("utf-8"))
    site = raw["site"]
    site["institution"]["about"] = 'Texto <script>alert(1)</script> & "aspas"'
    site.update(changes)
    static = tmp_path / "dist"
    static.mkdir(parents=True, exist_ok=True)
    (static / "index.html").write_text(TEMPLATE, encoding="utf-8")
    for path in [
        "brand/belotti-colorido.png",
        "brand/belotti-branco.png",
        "media/test.webp",
        "media/test.mp4",
    ]:
        file = static / path
        file.parent.mkdir(exist_ok=True)
        file.write_bytes(b"synthetic")
    image = {"src": "/media/test.webp", "alt": "Synthetic image"}
    site["teamImage"] = image
    site["hero"] = {
        "poster": image,
        "video": {"desktopSrc": "/media/test.mp4", "mobileSrc": None},
        "tagline": site["hero"].get("tagline"),
    }
    for space in site["spaces"]:
        space.update(description="Synthetic test space", image=image)
    raw["approval"] = {"confirmed": True, "reference": "approval.md"}
    config = tmp_path / "private/site.json"
    config.parent.mkdir(parents=True, exist_ok=True)
    config.write_text(json.dumps(raw, ensure_ascii=False), encoding="utf-8")
    (config.parent / "approval.md").write_text(
        f"Synthetic\nsite-sha256: {site_digest(site)}\n", encoding="utf-8"
    )
    stage = "preview" if preview else "production"
    return TestClient(create_app(config_path=config, static_dir=static, stage=stage))


def _h2s_from_react() -> list[str]:
    found = []
    for name in ("LandingPage.tsx", "ContactSection.tsx", "ResponsiblesSection.tsx"):
        for match in re.finditer(r"<h2[^>]*>(.*?)</h2>", (LANDING / name).read_text("utf-8"), re.S):
            text = re.sub(r"<br\s*/?>", " ", match.group(1))
            found.append(re.sub(r"\s+", " ", text).strip())
    return found


def test_shell_titles_match_the_react_source_to_detect_divergence():
    shell = [
        re.sub(r"\s+", " ", t).strip()
        for t in re.findall(r"<h2[^>]*>(.*?)</h2>", seo.shell_html(_site(), "home"))
    ]
    assert sorted(shell) == sorted(_h2s_from_react())
    source = (LANDING / "ResponsiblesSection.tsx").read_text("utf-8")
    for title, text in seo.RESPONSIBLES:
        assert title in source and text in source


def test_shell_contains_the_main_content_without_javascript():
    site = _site(preview=True)
    shell = seo.shell_html(site, "home")
    for text in [
        site.institution.name,
        site.hero.tagline,
        site.institution.summary,
        site.institution.about,
        site.institution.teamDescription,
        site.contact.address,
        site.contact.hours,
        site.contact.phoneLabel,
        site.spaces[0].title,
        "Prévia de validação",
    ]:
        assert text.replace("&", "&amp;") in shell or text in shell, text
    assert "<script" not in shell and "<iframe" not in shell
    assert 'href="tel:+5531984616431"' in shell
    assert "wa.me" not in shell


def test_tel_rule_matches_the_typescript_mirror():
    assert seo.tel_e164("(11) 99999-9999 — dado sintético") == "+5511999999999"
    assert seo.tel_e164("(31) 3333-4444") == "+553133334444"
    assert seo.tel_e164("+55 31 98461-6431") == "+5531984616431"
    assert seo.tel_e164("12345") is None and seo.tel_e164(None) is None


def test_preview_has_no_canonical_og_or_json_ld_and_keeps_suffix():
    site = _site(preview=True)
    head = seo.head_html(site, "home")
    assert 'rel="icon"' in head
    assert "canonical" not in head and "og:" not in head and "ld+json" not in head
    assert seo.page_title(site, "home").endswith(" — Prévia de validação")
    assert seo.robots_txt(site) == "User-agent: *\nDisallow: /\n"
    assert seo.sitemap_xml(site) is None


def test_production_head_has_canonical_open_graph_and_valid_json_ld():
    site = _site(preview=False, privacy=PRIVACY)
    head = seo.head_html(site, "home")
    assert '<link rel="canonical" href="https://casaderepousobelotti.com.br/">' in head
    assert '<meta property="og:title" content="Casa de Repouso Belotti' in head
    assert 'og:image" content="https://casaderepousobelotti.com.br/media/hero-capa.webp"' in head
    data = json.loads(re.search(r'ld\+json">(.*?)</script>', head, re.S).group(1))
    assert data["@type"] == "LocalBusiness" and data["telephone"] == "+5531984616431"
    assert data["address"]["addressLocality"] == "Contagem" and data["url"].endswith("/")
    assert data["openingHoursSpecification"][0]["opens"] == "08:00"
    privacy_head = seo.head_html(site, "privacy")
    assert 'href="https://casaderepousobelotti.com.br/privacidade"' in privacy_head
    assert "ld+json" not in privacy_head


def test_robots_and_sitemap_by_stage():
    site = _site(preview=False, privacy=PRIVACY)
    assert seo.robots_txt(site) == (
        "User-agent: *\nAllow: /\nSitemap: https://casaderepousobelotti.com.br/sitemap.xml\n"
    )
    sitemap = seo.sitemap_xml(site)
    assert "<loc>https://casaderepousobelotti.com.br/</loc>" in sitemap
    assert "<loc>https://casaderepousobelotti.com.br/privacidade</loc>" in sitemap
    assert "privacidade" not in seo.sitemap_xml(_site(preview=False, privacy=None))
    assert seo.sitemap_xml(_site(preview=False, seo=None)) is None
    assert seo.robots_txt(_site(preview=False, seo=None)) == "User-agent: *\nAllow: /\n"


def test_content_is_escaped_in_html_and_json_ld():
    site = _site(preview=False)
    hostile = '<script>alert("x")</script>'
    site = site.model_copy(
        update={"institution": site.institution.model_copy(update={"name": hostile})}
    )
    out = seo.render_index(TEMPLATE, site, "home")
    assert "<script>alert" not in out
    ld = re.search(r'ld\+json">(.*?)</script>', out, re.S).group(1)
    assert "<" not in ld and ">" not in ld and json.loads(ld)["name"] == hostile


def test_template_without_markers_is_rendered_unchanged_except_title(tmp_path):
    plain = "<title>__SITE_TITLE__</title>"
    out = seo.render_index(plain, _site(preview=True), "home")
    assert (
        out == "<title>Casa de Repouso Belotti — casa de repouso em Contagem, MG"
        " — Prévia de validação</title>"
    )


def test_routes_serve_shell_robots_sitemap_and_keep_noindex_in_preview(tmp_path):
    with _client(tmp_path / "p", True) as client:
        home = client.get("/")
        assert "Casa de Repouso Belotti" in home.text and "<h1" in home.text
        assert "alert(1)" not in home.text or "&lt;script&gt;" in home.text
        robots = client.get("/robots.txt")
        assert robots.status_code == 200 and "Disallow: /" in robots.text
        for response in (home, robots, client.get("/sitemap.xml")):
            assert "noindex" in response.headers["x-robots-tag"]
        assert client.get("/sitemap.xml").status_code == 404
        assert "canonical" not in home.text
    with _client(tmp_path / "q", False, privacy=PRIVACY) as client:
        home = client.get("/")
        assert 'rel="canonical"' in home.text and "application/ld+json" in home.text
        assert "noindex" not in home.headers.get("x-robots-tag", "")
        assert "Allow: /" in client.get("/robots.txt").text
        sitemap = client.get("/sitemap.xml")
        assert sitemap.status_code == 200 and "xml" in sitemap.headers["content-type"]
        page = client.get("/privacidade")
        assert page.status_code == 200 and "Controlador sintético" in page.text
        assert "Privacidade — Casa de Repouso Belotti" in page.text


@pytest.mark.parametrize("path", ["/robots.txt", "/sitemap.xml", "/privacidade"])
def test_new_routes_never_break_healthz_or_404_contract(tmp_path, path):
    with _client(tmp_path, True) as client:
        assert client.get("/healthz").json() == {"status": "ok"}
        assert client.get("/rota-inexistente").json() == {"error": "not-found"}
        assert client.get(path).status_code in (200, 404)
