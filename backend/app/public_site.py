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


class PublicSite(PublicModel):
    schemaVersion: Literal[1]
    preview: bool
    institution: Institution
    branding: Branding
    contact: Contact
    spaces: list[Space]
    teamImage: PublicImage | None
    hero: Hero


class Approval(PublicModel):
    confirmed: bool
    reference: str | None


class PublicationCandidate(PublicModel):
    site: PublicSite
    approval: Approval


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
    images = [site.hero.poster, site.teamImage, *(space.image for space in site.spaces)]
    if (
        not site.spaces
        or any(not image or not image.src.strip() or not image.alt.strip() for image in images)
        or not site.hero.video
        or not site.hero.video.desktopSrc.strip()
    ):
        issues.append("missing-public-media")
    if any(not safe_media_path(path) for path in media_paths(candidate)):
        issues.append("unsafe-media-path")
    return issues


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
