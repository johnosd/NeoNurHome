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

it('does not require a collective team photo and still requires the other media and approval', () => {
  const candidate = publicationCandidateFixture();
  candidate.site.teamImage = null;
  expect(getPublicationIssues(candidate)).toEqual([]);
  candidate.approval.confirmed = false;
  expect(getPublicationIssues(candidate)).toContain('content-not-approved');
  candidate.site.spaces[0].image = null;
  expect(getPublicationIssues(candidate)).toContain('missing-public-media');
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
}, 30_000); // abre vários processos Node: com a suíte inteira em paralelo passava de 5 s

// --- 003-landing-seo-conversao: espelho das regras novas de publicação ---
const privacy = {
  controller: 'Controlador sintético',
  contact: 'contato@example.test',
  updatedOn: '2026-12-06',
  paragraphs: ['Aviso sintético.'],
};
const measurement = {
  ga4Id: 'G-TEST1234',
  adsId: 'AW-123456789',
  adsConversionLabel: 'TestLabel_1',
};

it('003: fixtures without the new optional fields stay valid', () => {
  expect(getPublicationIssues(publicationCandidateFixture())).toEqual([]);
});

it('003: reports the same blocking codes as the backend', () => {
  const issues = (change: (c: ReturnType<typeof publicationCandidateFixture>) => void) => {
    const candidate = publicationCandidateFixture();
    change(candidate);
    return getPublicationIssues(candidate);
  };
  expect(issues((c) => { c.site.contact.whatsappMessage = 'x'.repeat(301); })).toContain(
    'invalid-conversion-content',
  );
  expect(issues((c) => { c.site.hero.tagline = 'x'.repeat(121); })).toContain(
    'invalid-conversion-content',
  );
  expect(
    issues((c) => {
      c.site.seo = { title: 't', description: 'd', siteUrl: 'http://x.test', shareImage: null, localBusiness: null };
    }),
  ).toContain('invalid-conversion-content');
  expect(
    issues((c) => { c.site.measurement = { ...measurement, ga4Id: 'UA-1' }; c.site.privacy = privacy; }),
  ).toContain('invalid-measurement');
  expect(issues((c) => { c.site.measurement = measurement; })).toContain('missing-privacy-notice');
  expect(
    issues((c) => { c.site.measurement = measurement; c.site.privacy = privacy; }),
  ).toEqual([]);
});

it('003: wrong shapes in the optional blocks are rejected', () => {
  const candidate = publicationCandidateFixture() as unknown as {
    site: Record<string, unknown>;
  };
  candidate.site.measurement = { ga4Id: 1 };
  expect(isPublicationCandidate(candidate)).toBe(false);
});
