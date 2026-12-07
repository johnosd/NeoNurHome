# ruff: noqa: E501  (literais de HTML e textos fixos do React mantidos em linha única para comparação)
"""Head, shell de conteúdo, JSON-LD, robots e sitemap renderizados no servidor (003, US3).

Módulo puro: recebe `PublicSite` e o estágio, devolve texto. `main.py` o chama uma vez no
lifespan. Regras em .sdd/specs/003-landing-seo-conversao/logic/server-rendered-page.md.
"""

import json
import re
from html import escape
from typing import Literal

from app.public_site import PublicSite

Page = Literal["home", "privacy", "login", "app"]
INTERNAL_PAGES = ("login", "app")  # 004: noindex, sem canônico, OG nem JSON-LD
PREVIEW_SUFFIX = " — Prévia de validação"
SYMBOL = "/brand/belotti-simbolo.png"

# Textos fixos do React (LandingPage.tsx/ResponsiblesSection.tsx). O teste test_seo.py compara
# estes literais com o código-fonte do React para detectar divergência (risco R-003).
ABOUT_TITLE = "Desde 2016, cuidado com carinho."
SPACES_TITLE = "Por dentro da casa."
TEAM_TITLE = "Cuidado que respeita cada pessoa."
RESPONSIBLES_TITLE = "Quem está à frente da casa."
CONTACT_TITLE = "Encontre a casa."
SERVICES_EYEBROW = "Serviços"
SERVICES_TITLE = "Como podemos cuidar."
SERVICES_INTRO = "Escolha o formato que combina com a rotina da sua família."
SERVICES_LINK = "Tirar dúvidas sobre os serviços"
SERVICES_LABEL = "O que oferecemos:"
# (título, abertura, itens, fechamentos) — mesmos textos de ServicesSection.tsx, comparados por test_seo.py.
SERVICES = (
    (
        "Moradia permanente",
        "Um novo lar com cuidado integral, conforto, segurança e qualidade de vida, oferecendo assistência individualizada conforme as necessidades de cada idoso.",
        (
            "Acompanhamento médico e nutricional;",
            "Enfermagem e cuidadores 24 horas;",
            "Fisioterapia, terapia ocupacional e musicoterapia;",
            "Seis refeições diárias;",
            "Administração de medicamentos e cuidados pessoais;",
            "Atividades recreativas e de socialização;",
            "Serviços de lavanderia e limpeza.",
        ),
        (
            "Mais do que uma moradia, um lar onde o cuidado, o respeito e o carinho estão presentes todos os dias.",
        ),
    ),
    (
        "Moradia temporária",
        "Cuidado e acolhimento por um período determinado, ideal para idosos que necessitam de reabilitação, recuperação pós-cirúrgica ou assistência durante viagens e compromissos familiares.",
        (
            "Acompanhamento médico e nutricional;",
            "Enfermagem e cuidadores 24 horas;",
            "Fisioterapia, terapia ocupacional e musicoterapia;",
            "Seis refeições diárias;",
            "Reabilitação física e funcional;",
            "Cuidados pessoais e administração de medicamentos;",
            "Atividades recreativas e de socialização;",
            "Serviços de lavanderia e limpeza.",
        ),
        (
            "O período de permanência é definido conforme as necessidades do idoso e mediante consulta à disponibilidade de vagas.",
            "Todo o cuidado da moradia permanente, pelo tempo que você precisar.",
        ),
    ),
    (
        "Day Use",
        "Cuidado, acolhimento e qualidade de vida durante o dia, proporcionando ao idoso momentos de convivência, socialização e bem-estar, enquanto a família realiza seus compromissos com tranquilidade.",
        (
            "Assistência de enfermagem e cuidadores;",
            "Administração de medicamentos;",
            "Fisioterapia, terapia ocupacional e musicoterapia;",
            "Seis refeições diárias;",
            "Atividades recreativas e de socialização;",
            "Estímulos físicos e cognitivos.",
        ),
        (
            "As atividades terapêuticas são realizadas conforme a programação semanal da instituição.",
            "Um dia de cuidado, carinho e novas experiências, com segurança e qualidade de vida.",
        ),
    ),
)
RESPONSIBLES = (
    (
        "Douglas Alexandre",
        "Cofundador e gestor da Belotti. Ao lado de Daiane, transformou o sonho da casa em realidade.",
    ),
    (
        "Daiane Belotti",
        "Enfermeira e cofundadora da Belotti. Sua experiência no cuidado de pessoas idosas deu origem à casa.",
    ),
)


def tel_e164(phone_label: str | None) -> str | None:
    """Mesma regra de `telHref` (frontend/src/features/landing/links.ts), sem o prefixo `tel:`."""
    digits = re.sub(r"\D", "", phone_label or "")
    if re.fullmatch(r"[1-9][0-9]{9,10}", digits):
        return f"+55{digits}"
    if re.fullmatch(r"55[1-9][0-9]{9,10}", digits):
        return f"+{digits}"
    return None


def _e(value: str | None) -> str:
    return escape(value or "", quote=True)


def about_blocks(about: str) -> list[str]:
    """Mesma regra de `aboutBlocks` (frontend/src/features/landing/aboutBlocks.ts)."""
    return [block.strip() for block in re.split(r"(?:\r?\n){2,}", about) if block.strip()]


def page_title(site: PublicSite, page: Page) -> str:
    base = {
        "privacy": f"Privacidade — {site.institution.name}",
        "login": f"Acesso da equipe — {site.institution.name}",
        "app": f"Área da equipe — {site.institution.name}",
    }.get(page)
    if base is None:
        base = site.seo.title if site.seo else site.institution.name
    return base + (PREVIEW_SUFFIX if site.preview else "")


def page_description(site: PublicSite, page: Page = "home") -> str:
    if page in INTERNAL_PAGES:
        return f"Acesso restrito à equipe da {site.institution.name}."
    return site.seo.description if site.seo else site.institution.summary


def _canonical(site: PublicSite, page: Page) -> str | None:
    if site.preview or not site.seo:
        return None
    return site.seo.siteUrl + ("/privacidade" if page == "privacy" else "/")


def _share_image(site: PublicSite) -> tuple[str, str] | None:
    image = (site.seo.shareImage if site.seo else None) or site.hero.poster
    if not image or not site.seo:
        return None
    return site.seo.siteUrl + image.src, image.alt


def local_business(site: PublicSite) -> dict | None:
    if site.preview or not site.seo or not site.seo.localBusiness:
        return None
    business = site.seo.localBusiness
    address = {
        "@type": "PostalAddress",
        "streetAddress": business.streetAddress,
        "addressLocality": business.addressLocality,
        "addressRegion": business.addressRegion,
        "addressCountry": "BR",
    }
    if business.postalCode:
        address["postalCode"] = business.postalCode
    data: dict = {
        "@context": "https://schema.org",
        "@type": "LocalBusiness",
        "name": site.institution.name,
        "url": site.seo.siteUrl + "/",
        "address": address,
    }
    image = _share_image(site)
    if image:
        data["image"] = image[0]
    phone = tel_e164(site.contact.phoneLabel)
    if phone:
        data["telephone"] = phone
    if business.openingHours:
        data["openingHoursSpecification"] = [
            {
                "@type": "OpeningHoursSpecification",
                "dayOfWeek": hours.dayOfWeek,
                "opens": hours.opens,
                "closes": hours.closes,
            }
            for hours in business.openingHours
        ]
    return data


def _json_ld(data: dict) -> str:
    raw = json.dumps(data, ensure_ascii=False)
    return raw.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")


def head_html(site: PublicSite, page: Page) -> str:
    parts = [f'<link rel="icon" type="image/png" href="{SYMBOL}">']
    if page in INTERNAL_PAGES:
        parts.append('<meta name="robots" content="noindex, nofollow">')
        return "\n    ".join(parts)
    canonical = _canonical(site, page)
    if canonical:  # só produção com `seo`; a prévia nunca emite canônico, OG ou JSON-LD
        title, description = _e(page_title(site, page)), _e(page_description(site))
        parts += [
            f'<link rel="canonical" href="{_e(canonical)}">',
            '<meta property="og:type" content="website">',
            '<meta property="og:locale" content="pt_BR">',
            f'<meta property="og:site_name" content="{_e(site.institution.name)}">',
            f'<meta property="og:title" content="{title}">',
            f'<meta property="og:description" content="{description}">',
            f'<meta property="og:url" content="{_e(canonical)}">',
        ]
        image = _share_image(site)
        if image:
            parts.append(f'<meta property="og:image" content="{_e(image[0])}">')
            parts.append(f'<meta property="og:image:alt" content="{_e(image[1])}">')
        data = local_business(site) if page == "home" else None
        if data:
            parts.append(f'<script type="application/ld+json">{_json_ld(data)}</script>')
    return "\n    ".join(parts)


def shell_html(site: PublicSite, page: Page) -> str:
    """Conteúdo semântico para quem não executa JavaScript; o React o substitui ao montar."""
    if page == "login":
        return (
            '<main id="conteudo"><h1>Acesso da equipe</h1>'
            "<p>Ative o JavaScript do navegador para entrar.</p></main>"
        )
    if page == "app":
        return '<main id="conteudo"><h1>Área da equipe</h1><p>Carregando…</p></main>'
    if page == "privacy" and site.privacy:
        privacy = site.privacy
        year, month, day = privacy.updatedOn.split("-")
        body = "".join(f'<p class="privacy-text">{_e(text)}</p>' for text in privacy.paragraphs)
        return (
            '<main id="conteudo" class="section privacy-page"><div class="container privacy-content">'
            '<h1 class="privacy-title">Privacidade</h1>'
            f'<p class="privacy-updated">Atualizado em {day}/{month}/{year}</p>'
            '<h2 class="privacy-heading">Quem é o controlador</h2>'
            f'<p class="privacy-text">{_e(privacy.controller)}</p>'
            '<h2 class="privacy-heading">Contato</h2>'
            f'<p class="privacy-text">{_e(privacy.contact)}</p>{body}</div></main>'
        )
    name = _e(site.institution.name)
    about_parts = about_blocks(site.institution.about) or [
        f"Estamos preparando uma apresentação que conte a história e o jeito da {site.institution.name}."
    ]
    about = "".join(
        f'<p class="{"about-kicker" if index == 0 and len(about_parts) > 1 else "lead"}">{_e(block)}</p>'
        for index, block in enumerate(about_parts)
    )
    team = site.institution.teamDescription or (
        f"Em breve, conheça as pessoas e o trabalho da equipe da {site.institution.name}."
    )
    tagline = (
        f'<p class="hero-tagline">{_e(site.hero.tagline.strip())}</p>'
        if site.hero.tagline and site.hero.tagline.strip()
        else ""
    )
    banner = (
        '<aside class="preview-banner" aria-label="Estado desta apresentação">'
        "<strong>Prévia de validação</strong>"
        "<span>Textos, contatos e mídias aguardam aprovação da casa.</span></aside>"
        if site.preview
        else ""
    )
    spaces = "".join(
        f'<article class="space"><h3>{_e(space.title)}</h3>'
        f"<p>{_e(space.description or 'Apresentação deste espaço aguardando validação.')}</p></article>"
        for space in site.spaces
    )
    services = "".join(
        f'<details class="service-item" name="servicos"{" open" if index == 0 else ""}>'
        f'<summary class="service-summary"><span class="service-number" aria-hidden="true">'
        f'{index + 1:02d}</span><h3>{_e(title)}</h3><span class="service-toggle" aria-hidden="true">'
        '<span class="service-toggle-open">Abrir</span><span class="service-toggle-close">Fechar</span>'
        '<span class="service-toggle-icon"></span></span></summary>'
        f'<div class="service-body"><p class="service-intro">{_e(intro)}</p>'
        f'<p class="service-label">{_e(SERVICES_LABEL)}</p><ul>'
        + "".join(f"<li>{_e(item)}</li>" for item in items)
        + "</ul>"
        + "".join(f'<p class="service-closing">{_e(text)}</p>' for text in closing)
        + "</div></details>"
        for index, (title, intro, items, closing) in enumerate(SERVICES)
    )
    responsibles = "".join(
        f'<article class="responsible-card"><div class="responsible-caption"><h3>{_e(title)}</h3>'
        f"<p>{_e(text)}</p></div></article>"
        for title, text in RESPONSIBLES
    )
    contact = site.contact
    phone = tel_e164(contact.phoneLabel)
    phone_html = (
        f'<a href="tel:{_e(phone)}">{_e(contact.phoneLabel)}</a>'
        if phone
        else _e(contact.phoneLabel or "Número oficial a confirmar")
    )
    return (
        f'{banner}<header class="site-header"><div class="container header-inner">'
        f'<a href="#inicio" class="brand-link"><img src="{_e(site.branding.logoLight)}" '
        f'alt="{name}" width="336" height="119"></a></div></header>'
        '<main id="conteudo">'
        '<section id="inicio" class="hero"><div class="container hero-layout"><div class="hero-copy">'
        f'<h1 id="hero-title">{name}</h1>{tagline}'
        f'<p class="hero-intro">{_e(site.institution.summary)}</p></div></div></section>'
        '<section id="a-casa" class="section about-section"><div class="container about-layout">'
        f'<h2 id="about-title">{_e(ABOUT_TITLE)}</h2><div>{about}</div></div></section>'
        '<section id="estrutura" class="section spaces-section"><div class="container">'
        f'<div class="section-intro"><h2 id="spaces-title">{_e(SPACES_TITLE)}</h2></div>'
        f'<div class="spaces-grid">{spaces}</div></div></section>'
        '<section id="responsaveis" class="section responsibles-section">'
        '<div class="container responsibles-content">'
        f'<h2 id="responsibles-title">{_e(RESPONSIBLES_TITLE)}</h2>'
        f'<div class="responsibles-grid">{responsibles}</div></div></section>'
        '<section id="equipe" class="section team-section"><div class="container team-layout">'
        f'<h2 id="team-title">{_e(TEAM_TITLE)}</h2><div><p class="lead">{_e(team)}</p></div></div></section>'
        '<section id="servicos" class="section services-section"><div class="container">'
        f'<p class="services-eyebrow">{_e(SERVICES_EYEBROW)}</p>'
        f'<h2 id="services-title">{_e(SERVICES_TITLE)}</h2>'
        f'<p class="services-intro">{_e(SERVICES_INTRO)}</p>'
        f'<div class="services-layout"><div class="services-list">{services}'
        f'<a class="text-link" href="#contato">{_e(SERVICES_LINK)}</a></div></div></div></section>'
        '<section id="contato" class="contact-section location-section section">'
        '<div id="localizacao" class="container location-content">'
        f'<h2 id="contact-title">{_e(CONTACT_TITLE)}</h2><dl class="contact-details">'
        f"<div><dt>Endereço</dt><dd>{_e(contact.address or 'Localização a confirmar')}</dd></div>"
        f"<div><dt>Horário</dt><dd>{_e(contact.hours or 'Horários de atendimento a confirmar')}</dd></div>"
        f"<div><dt>WhatsApp</dt><dd>{phone_html}</dd></div></dl></div></section></main>"
    )


def robots_txt(site: PublicSite) -> str:
    if site.preview:
        return "User-agent: *\nDisallow: /\n"
    sitemap = f"Sitemap: {site.seo.siteUrl}/sitemap.xml\n" if site.seo else ""
    return f"User-agent: *\nAllow: /\n{sitemap}"


def sitemap_xml(site: PublicSite) -> str | None:
    if site.preview or not site.seo:
        return None
    urls = [site.seo.siteUrl + "/"]
    if site.privacy:
        urls.append(site.seo.siteUrl + "/privacidade")
    entries = "".join(f"<url><loc>{_e(url)}</loc></url>" for url in urls)
    return (
        '<?xml version="1.0" encoding="UTF-8"?>'
        f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{entries}</urlset>'
    )


def render_index(template: str, site: PublicSite, page: Page) -> str:
    """Substitui título, descrição, `<!--app-head-->` e `<!--app-shell-->`; marcador ausente = nada."""
    return (
        template.replace("__SITE_TITLE__", _e(page_title(site, page)))
        .replace("__SITE_DESCRIPTION__", _e(page_description(site, page)))
        .replace("<!--app-head-->", head_html(site, page))
        .replace("<!--app-shell-->", shell_html(site, page))
    )
