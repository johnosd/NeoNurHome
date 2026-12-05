import type { PublicationCandidate } from './types';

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
  return (
    site.hero.video === null ||
    (record(site.hero.video) &&
      typeof site.hero.video.desktopSrc === 'string' &&
      stringOrNull(site.hero.video.mobileSrc))
  );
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
    site.teamImage,
    ...site.spaces.map((space) => space.image),
  ];
  if (
    !site.spaces.length ||
    images.some((item) => !item || !filled(item.src) || !filled(item.alt)) ||
    !filled(site.hero.video?.desktopSrc ?? null)
  )
    issues.push('missing-public-media');
  if (getMediaPaths(candidate).some((path) => !isSafeMediaPath(path)))
    issues.push('unsafe-media-path');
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
  ].filter(
    (path): path is string => typeof path === 'string' && path.length > 0,
  );
}
