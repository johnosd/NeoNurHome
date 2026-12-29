"""Small, provider-independent public configuration and publication rules."""

import re
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict


class PublicModel(BaseModel):
    model_config = ConfigDict(extra="ignore", frozen=True, strict=True)


class PublicImage(PublicModel):
    src: str
    alt: str


class Institution(PublicModel):
    id: str
    name: str
    summary: str
    about: str
    teamDescription: str


class Branding(PublicModel):
    logoLight: str
    logoDark: str


class Contact(PublicModel):
    whatsappDigits: str | None
    phoneLabel: str | None
    address: str | None
    hours: str | None
    whatsappMessage: str | None = None


class Space(PublicModel):
    id: str
    title: str
    description: str
    image: PublicImage | None


class Video(PublicModel):
    desktopSrc: str
    mobileSrc: str | None


class Hero(PublicModel):
    poster: PublicImage | None
    video: Video | None
    tagline: str | None = None


# 003-landing-seo-conversao: blocos opcionais, todos com padrão None (data-model.md).
class OpeningHours(PublicModel):
    dayOfWeek: list[str]
    opens: str
    closes: str


class LocalBusiness(PublicModel):
    streetAddress: str
    addressLocality: str
    addressRegion: str
    postalCode: str | None = None
    openingHours: list[OpeningHours] = []


class Seo(PublicModel):
    title: str
    description: str
    siteUrl: str
    shareImage: PublicImage | None = None
    localBusiness: LocalBusiness | None = None


class Measurement(PublicModel):
    ga4Id: str
    adsId: str
    adsConversionLabel: str


class Privacy(PublicModel):
    controller: str
    contact: str
    updatedOn: str
    paragraphs: list[str]


class PublicSite(PublicModel):
    schemaVersion: Literal[1]
    preview: bool
    institution: Institution
    branding: Branding
    contact: Contact
    spaces: list[Space]
    teamImage: PublicImage | None
    hero: Hero
    seo: Seo | None = None
    measurement: Measurement | None = None
    privacy: Privacy | None = None


class Approval(PublicModel):
    confirmed: bool
    reference: str | None


class ReportContent(PublicModel):
    logo: str | None = None  # PNG ou JPEG do build, só para o relatório em PDF (019)


class PublicationCandidate(PublicModel):
    site: PublicSite
    approval: Approval
    # Fora de `site`: não muda o hash de aprovação nem a resposta pública.
    report: ReportContent | None = None


def safe_media_path(value: str) -> bool:
    return bool(re.fullmatch(r"/(brand|media)/[A-Za-z0-9_./-]+", value)) and not any(
        part in ("", ".", "..") for part in value.split("/")[2:]
    )


def media_paths(candidate: PublicationCandidate) -> list[str]:
    site = candidate.site
    images = [site.hero.poster, site.teamImage, *(space.image for space in site.spaces)]
    paths = [site.branding.logoLight, site.branding.logoDark]
    paths.extend(image.src for image in images if image)
    if site.hero.video:
        paths.extend([site.hero.video.desktopSrc, site.hero.video.mobileSrc or ""])
    if site.seo and site.seo.shareImage:
        paths.append(site.seo.shareImage.src)
    return [path for path in paths if path]


def publication_issues(candidate: PublicationCandidate) -> list[str]:
    site = candidate.site
    issues = []
    if not candidate.approval.confirmed or not (candidate.approval.reference or "").strip():
        issues.append("content-not-approved")
    texts = list(site.institution.model_dump().values())
    texts.extend(
        value for space in site.spaces for value in (space.id, space.title, space.description)
    )
    if any(not text.strip() for text in texts):
        issues.append("missing-institution-content")
    contact = site.contact
    if not re.fullmatch(r"[1-9][0-9]{7,14}", contact.whatsappDigits or "") or not all(
        (value or "").strip() for value in (contact.phoneLabel, contact.address, contact.hours)
    ):
        issues.append("invalid-contact")
    if not site.branding.logoLight.strip() or not site.branding.logoDark.strip():
        issues.append("missing-branding")
    images = [site.hero.poster, *(space.image for space in site.spaces)]
    if site.teamImage:
        images.append(site.teamImage)
    if (
        not site.spaces
        or any(not image or not image.src.strip() or not image.alt.strip() for image in images)
        or not site.hero.video
        or not site.hero.video.desktopSrc.strip()
    ):
        issues.append("missing-public-media")
    share = site.seo.shareImage if site.seo else None
    if share and (not share.src.strip() or not share.alt.strip()):
        issues.append("missing-public-media")
    if any(not safe_media_path(path) for path in media_paths(candidate)):
        issues.append("unsafe-media-path")
    issues.extend(conversion_issues(site))
    return issues


_DAYS = {"Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"}
_SITE_URL = re.compile(r"https://[a-z0-9.-]+")
_TIME = re.compile(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]")
_DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")
_GA4 = re.compile(r"G-[A-Z0-9]{4,20}")
_ADS = re.compile(r"AW-[0-9]{6,15}")
_LABEL = re.compile(r"[A-Za-z0-9_-]{4,64}")


def _within(value: str | None, low: int, high: int) -> bool:
    return value is not None and low <= len(value.strip()) <= high


def _business_valid(business: LocalBusiness) -> bool:
    texts = (business.streetAddress, business.addressLocality, business.addressRegion)
    return all(_within(text, 1, 120) for text in texts) and all(
        hours.dayOfWeek
        and all(day in _DAYS for day in hours.dayOfWeek)
        and _TIME.fullmatch(hours.opens)
        and _TIME.fullmatch(hours.closes)
        for hours in business.openingHours
    )


def _seo_valid(seo: Seo) -> bool:
    return (
        _within(seo.title, 1, 70)
        and _within(seo.description, 1, 170)
        and bool(_SITE_URL.fullmatch(seo.siteUrl))
        and (seo.localBusiness is None or _business_valid(seo.localBusiness))
    )


def privacy_complete(privacy: Privacy | None) -> bool:
    return bool(
        privacy
        and _within(privacy.controller, 1, 300)
        and _within(privacy.contact, 1, 300)
        and _DATE.fullmatch(privacy.updatedOn)
        and 1 <= len(privacy.paragraphs) <= 30
        and all(_within(paragraph, 1, 1500) for paragraph in privacy.paragraphs)
    )


def conversion_issues(site: PublicSite) -> list[str]:
    """Regras novas da 003; não comparam nada com `contact`/mídia que os contratos da 002 trocam."""
    issues = []
    message, tagline = site.contact.whatsappMessage, site.hero.tagline
    if (
        (message is not None and not _within(message, 1, 300))
        or (tagline is not None and not _within(tagline, 1, 120))
        or (site.seo is not None and not _seo_valid(site.seo))
    ):
        issues.append("invalid-conversion-content")
    measurement = site.measurement
    if measurement:
        if not (
            _GA4.fullmatch(measurement.ga4Id)
            and _ADS.fullmatch(measurement.adsId)
            and _LABEL.fullmatch(measurement.adsConversionLabel)
        ):
            issues.append("invalid-measurement")
        if not privacy_complete(site.privacy):
            issues.append("missing-privacy-notice")
    elif site.privacy is not None and not privacy_complete(site.privacy):
        issues.append("invalid-conversion-content")
    return list(dict.fromkeys(issues))


def publication_warnings(candidate: PublicationCandidate) -> list[str]:
    """Alertas que não bloqueiam a produção (exit 0 no gate)."""
    site = candidate.site
    warnings = []
    if site.measurement is None:
        warnings.append("measurement-disabled")
    if site.seo is None or site.seo.localBusiness is None:
        warnings.append("seo-incomplete")
    else:
        address = (site.contact.address or "").casefold()
        business = site.seo.localBusiness
        if (
            business.streetAddress.strip().casefold() not in address
            or business.addressLocality.strip().casefold() not in address
        ):
            warnings.append("seo-address-mismatch")
    return warnings


def is_inside(root: Path, target: Path) -> bool:
    return target.resolve() != root.resolve() and target.resolve().is_relative_to(root.resolve())


def validate_files(candidate: PublicationCandidate, config: Path, static: Path) -> None:
    for url in media_paths(candidate):
        file = static / url.removeprefix("/")
        if not is_inside(static, file) or not file.is_file():
            raise RuntimeError("missing-public-media")
    approval = config.parent / (candidate.approval.reference or "")
    if (
        not is_inside(config.parent, approval)
        or is_inside(static, approval)
        or not approval.is_file()
        or not approval.read_text(encoding="utf-8").strip()
    ):
        raise RuntimeError("content-not-approved")
