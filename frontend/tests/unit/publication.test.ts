import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import {
  getPublicationIssues,
  isPublicationCandidate,
  isSafeMediaPath,
  isValidPhone,
  getMediaPaths,
} from '../../src/features/landing/publication';
import { siteDigest } from '../../scripts/approval-binding';
import { publicationCandidateFixture } from '../contracts/fixtures/001-landing';

it('accepts complete configuration and rejects wrong structure', () => {
  expect(getPublicationIssues(publicationCandidateFixture())).toEqual([]);
  expect(isPublicationCandidate({ site: {} })).toBe(false);
  expect(isPublicationCandidate(null)).toBe(false);
});

it('reports missing text, contact, branding and media independently', () => {
  const candidate = publicationCandidateFixture();
  candidate.site.institution.about = ' ';
  candidate.site.contact.whatsappDigits = '12';
  candidate.site.branding.logoLight = '';
  candidate.site.hero.video = null;
  expect(getPublicationIssues(candidate)).toEqual(
    expect.arrayContaining([
      'missing-institution-content',
      'invalid-contact',
      'missing-branding',
      'missing-public-media',
    ]),
  );
});

it('only allows local public media paths and international digits', () => {
  for (const path of [
    'https://example.test/a.jpg',
    '/media/../secret',
    '/media/%2e%2e/secret',
    '/media/a.jpg?x=1',
    '/media//a.jpg',
  ]) {
    expect(isSafeMediaPath(path)).toBe(false);
  }
  expect(isSafeMediaPath('/media/facade-01.webp')).toBe(true);
  expect(isValidPhone('+5511987654321')).toBe(false);
  expect(isValidPhone('00000000')).toBe(false);
});

it('CLI refuses missing, malformed, unapproved and incomplete files; accepts a complete synthetic package', () => {
  const folder = mkdtempSync(resolve(tmpdir(), 'belotti-publication-'));
  const config = resolve(folder, 'private', 'site.json');
  const assets = resolve(folder, 'dist');
  mkdirSync(dirname(config));
  mkdirSync(assets);
  const run = () =>
    spawnSync(
      process.execPath,
      [
        '--experimental-strip-types',
        'scripts/check-publication.mjs',
        config,
        assets,
      ],
      { cwd: process.cwd(), encoding: 'utf8' },
    );
  try {
    expect(run().status).toBe(1);
    writeFileSync(config, '{}');
    expect(run().status).toBe(1);
    const preview = readFileSync(
      resolve('..', 'content/belotti.preview.json'),
      'utf8',
    );
    writeFileSync(config, preview);
    expect(run().status).toBe(1);
    const candidate = publicationCandidateFixture();
    candidate.approval.reference = 'approval.md';
    writeFileSync(config, JSON.stringify(candidate));
    expect(run().status).toBe(1);
    for (const url of getMediaPaths(candidate)) {
      const file = resolve(assets, url.slice(1));
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, 'synthetic test asset');
    }
    writeFileSync(
      resolve(dirname(config), 'approval.md'),
      'Synthetic test approval only',
    );
    // 002-deploy-landing (FR-006): aceite sem vínculo ao conteúdo é recusado.
    expect(run().status).toBe(1);
    writeFileSync(
      resolve(dirname(config), 'approval.md'),
      `Synthetic test approval only\nsite-sha256: ${siteDigest(candidate.site)}\n`,
    );
    expect(run().status).toBe(0);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
