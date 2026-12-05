import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { LandingPage } from '../../src/features/landing/LandingPage';
import { getPublicationIssues } from '../../src/features/landing/publication';
import { approvedSiteFixture, publicationCandidateFixture } from './fixtures/001-landing';

afterEach(cleanup);

it('C01 US1/AC1+AC2+AC5 FR-001/003/009: apresenta instituição, navegação e contato sem login', () => {
  const site = approvedSiteFixture();
  render(<LandingPage site={site} />);

  expect(screen.getByRole('heading', { level: 1, name: site.institution.name })).toBeTruthy();
  expect(screen.getByRole('link', { name: /^Contato$/ }).getAttribute('href')).toBe('#contato');
  expect(screen.getByRole('link', { name: 'Conversar pelo WhatsApp' }).getAttribute('href'))
    .toBe(`https://wa.me/${site.contact.whatsappDigits}`);
  expect(screen.queryByLabelText(/senha/i)).toBeNull();
});

it('C02 FR-011/016: prévia sem contato informa pendência e não cria link fictício', () => {
  const site = approvedSiteFixture();
  site.preview = true;
  site.contact.whatsappDigits = null;
  render(<LandingPage site={site} />);

  expect(screen.getByText('Contato em preparação')).toBeTruthy();
  expect(screen.getByText('Prévia de validação')).toBeTruthy();
  expect(screen.queryByRole('link', { name: /whatsapp/i })).toBeNull();
});

it('C03 FR-017 Constitution I/III: conteúdo sem aprovação não pode ser publicado', () => {
  const candidate = publicationCandidateFixture();
  candidate.approval = { confirmed: false, reference: null };

  expect(getPublicationIssues(candidate)).toContain('content-not-approved');
});
