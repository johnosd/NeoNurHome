import type { PublicationCandidate, PublicSiteConfiguration } from './types';

export const isValidPhone = (value: unknown): value is string =>
  typeof value === 'string' && /^[1-9]\d{7,14}$/.test(value);

export function isSafeMediaPath(value: string): boolean {
  return (
    /^\/(brand|media)\/[A-Za-z0-9_./-]+$/.test(value) &&
    !value
      .split('/')
      .slice(2)
      .some((part) => ['', '.', '..'].includes(part))
  );
}

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const stringOrNull = (value: unknown) =>
  value === null || typeof value === 'string';
const image = (value: unknown) =>
  value === null ||
  (record(value) &&
    typeof value.src === 'string' &&
    typeof value.alt === 'string');

export function isPublicationCandidate(
  value: unknown,
): value is PublicationCandidate {
  if (!record(value) || !record(value.site) || !record(value.approval))
    return false;
  const { site, approval } = value;
  const { institution, branding, contact } = site;
  if (
    typeof approval.confirmed !== 'boolean' ||
    !stringOrNull(approval.reference)
  )
    return false;
  if (site.schemaVersion !== 1 || typeof site.preview !== 'boolean')
    return false;
  if (
    !record(institution) ||
    !['id', 'name', 'summary', 'about', 'teamDescription'].every(
      (key) => typeof institution[key] === 'string',
    )
  )
    return false;
  if (
    !record(branding) ||
    !['logoLight', 'logoDark'].every((key) => typeof branding[key] === 'string')
  )
    return false;
  if (
    !record(contact) ||
    !['whatsappDigits', 'phoneLabel', 'address', 'hours'].every((key) =>
      stringOrNull(contact[key]),
    )
  )
    return false;
  if (
    !Array.isArray(site.spaces) ||
    !site.spaces.every(
      (space) =>
        record(space) &&
        ['id', 'title', 'description'].every(
          (key) => typeof space[key] === 'string',
        ) &&
        image(space.image),
    )
  )
    return false;
  if (!image(site.teamImage) || !record(site.hero) || !image(site.hero.poster))
    return false;
  // 003: campos opcionais; quando presentes (não nulos) precisam ter a forma esperada.
  if (!absentOr(site.hero.tagline, (v) => typeof v === 'string')) return false;
  if (!absentOr(contact.whatsappMessage, (v) => typeof v === 'string'))
    return false;
  if (
    !absentOr(
      site.seo,
      (seo) =>
        record(seo) &&
        ['title', 'description', 'siteUrl'].every(
          (key) => typeof seo[key] === 'string',
        ) &&
        absentOr(seo.shareImage, image) &&
        absentOr(seo.localBusiness, isLocalBusiness),
    )
  )
    return false;
  if (
    !absentOr(
      site.measurement,
      (m) =>
        record(m) &&
        ['ga4Id', 'adsId', 'adsConversionLabel'].every(
          (key) => typeof m[key] === 'string',
        ),
    )
  )
    return false;
  if (
    !absentOr(
      site.privacy,
      (p) =>
        record(p) &&
        ['controller', 'contact', 'updatedOn'].every(
          (key) => typeof p[key] === 'string',
        ) &&
        Array.isArray(p.paragraphs) &&
        p.paragraphs.every((paragraph) => typeof paragraph === 'string'),
    )
  )
    return false;
  return (
    site.hero.video === null ||
    (record(site.hero.video) &&
      typeof site.hero.video.desktopSrc === 'string' &&
      stringOrNull(site.hero.video.mobileSrc))
  );
}

const absentOr = (value: unknown, check: (value: unknown) => boolean) =>
  value === undefined || value === null || check(value);

function isLocalBusiness(value: unknown): boolean {
  return (
    record(value) &&
    ['streetAddress', 'addressLocality', 'addressRegion'].every(
      (key) => typeof value[key] === 'string',
    ) &&
    absentOr(value.postalCode, (v) => typeof v === 'string') &&
    (value.openingHours === undefined ||
      (Array.isArray(value.openingHours) &&
        value.openingHours.every(
          (hours) =>
            record(hours) &&
            Array.isArray(hours.dayOfWeek) &&
            hours.dayOfWeek.every((day) => typeof day === 'string') &&
            typeof hours.opens === 'string' &&
            typeof hours.closes === 'string',
        )))
  );
}

const DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
const within = (value: string | null | undefined, low: number, high: number) =>
  typeof value === 'string' &&
  value.trim().length >= low &&
  value.trim().length <= high;

function privacyComplete(privacy: PublicSiteConfiguration['privacy']) {
  return Boolean(
    privacy &&
      within(privacy.controller, 1, 300) &&
      within(privacy.contact, 1, 300) &&
      /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(privacy.updatedOn) &&
      privacy.paragraphs.length >= 1 &&
      privacy.paragraphs.length <= 30 &&
      privacy.paragraphs.every((paragraph) => within(paragraph, 1, 1500)),
  );
}

function seoValid(seo: NonNullable<PublicSiteConfiguration['seo']>) {
  const business = seo.localBusiness;
  return (
    within(seo.title, 1, 70) &&
    within(seo.description, 1, 170) &&
    /^https:\/\/[a-z0-9.-]+$/.test(seo.siteUrl) &&
    (!business ||
      ([business.streetAddress, business.addressLocality, business.addressRegion].every(
        (text) => within(text, 1, 120),
      ) &&
        (business.openingHours ?? []).every(
          (hours) =>
            hours.dayOfWeek.length > 0 &&
            hours.dayOfWeek.every((day) => DAYS.includes(day)) &&
            /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(hours.opens) &&
            /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(hours.closes),
        )))
  );
}

/** Espelho de `conversion_issues` (backend/app/public_site.py). */
function getConversionIssues(site: PublicSiteConfiguration): string[] {
  const issues: string[] = [];
  const message = site.contact.whatsappMessage;
  const tagline = site.hero.tagline;
  if (
    (typeof message === 'string' && !within(message, 1, 300)) ||
    (typeof tagline === 'string' && !within(tagline, 1, 120)) ||
    (site.seo && !seoValid(site.seo))
  )
    issues.push('invalid-conversion-content');
  if (site.measurement) {
    const m = site.measurement;
    if (
      !/^G-[A-Z0-9]{4,20}$/.test(m.ga4Id) ||
      !/^AW-[0-9]{6,15}$/.test(m.adsId) ||
      !/^[A-Za-z0-9_-]{4,64}$/.test(m.adsConversionLabel)
    )
      issues.push('invalid-measurement');
    if (!privacyComplete(site.privacy)) issues.push('missing-privacy-notice');
  } else if (site.privacy && !privacyComplete(site.privacy)) {
    issues.push('invalid-conversion-content');
  }
  return [...new Set(issues)];
}

export function getPublicationIssues(
  candidate: PublicationCandidate,
): string[] {
  if (!isPublicationCandidate(candidate)) return ['invalid-configuration'];
  const { site, approval } = candidate;
  const issues: string[] = [];
  const filled = (value: string | null) => Boolean(value?.trim());
  if (!approval.confirmed || !filled(approval.reference))
    issues.push('content-not-approved');
  if (
    Object.values(site.institution).some((value) => !filled(value)) ||
    site.spaces.some(
      (space) =>
        !filled(space.id) || !filled(space.title) || !filled(space.description),
    )
  ) {
    issues.push('missing-institution-content');
  }
  if (
    !isValidPhone(site.contact.whatsappDigits) ||
    ![site.contact.phoneLabel, site.contact.address, site.contact.hours].every(
      filled,
    )
  )
    issues.push('invalid-contact');
  if (!filled(site.branding.logoLight) || !filled(site.branding.logoDark))
    issues.push('missing-branding');
  const images = [
    site.hero.poster,
    ...(site.teamImage ? [site.teamImage] : []),
    ...site.spaces.map((space) => space.image),
  ];
  if (
    !site.spaces.length ||
    images.some((item) => !item || !filled(item.src) || !filled(item.alt)) ||
    !filled(site.hero.video?.desktopSrc ?? null)
  )
    issues.push('missing-public-media');
  const share = site.seo?.shareImage;
  if (share && (!filled(share.src) || !filled(share.alt)))
    issues.push('missing-public-media');
  if (getMediaPaths(candidate).some((path) => !isSafeMediaPath(path)))
    issues.push('unsafe-media-path');
  issues.push(...getConversionIssues(site));
  return issues;
}

export function getMediaPaths({ site }: PublicationCandidate): string[] {
  return [
    site.branding.logoLight,
    site.branding.logoDark,
    site.hero.poster?.src,
    site.teamImage?.src,
    ...site.spaces.map((space) => space.image?.src),
    site.hero.video?.desktopSrc,
    site.hero.video?.mobileSrc,
    site.seo?.shareImage?.src,
  ].filter(
    (path): path is string => typeof path === 'string' && path.length > 0,
  );
}
