import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { ContactSection } from '../../src/features/landing/ContactSection';
import { approvedSiteFixture } from '../contracts/fixtures/001-landing';

afterEach(cleanup);

it('refuses malformed phone and still displays the independently configured label', () => {
  const contact = approvedSiteFixture().contact;
  contact.whatsappDigits = '+55 11 123';
  render(<ContactSection contact={contact} name="Instituição de teste" />);
  expect(
    screen.queryByRole('link', { name: 'Conversar pelo WhatsApp' }),
  ).toBeNull();
  expect(screen.getByText(contact.phoneLabel as string)).toBeTruthy();
});

it('explains external navigation without confirming a message or appointment', () => {
  const contact = approvedSiteFixture().contact;
  render(<ContactSection contact={contact} name="Instituição de teste" />);
  expect(screen.getByText(/Nenhuma mensagem é enviada/)).toBeTruthy();
  expect(screen.getByText(contact.phoneLabel as string)).toBeTruthy();
  expect(
    screen
      .getByRole('link', { name: 'Conversar pelo WhatsApp' })
      .getAttribute('rel'),
  ).toBe('noopener noreferrer');
});

it('shows the configured address and hours with an encoded fixed-origin map and independent directions link', () => {
  const contact = approvedSiteFixture().contact;
  contact.address =
    'Rua São Geraldo, 150 — Bairro Nossa Senhora do Carmo, Contagem — MG';
  contact.hours = 'Segunda a sexta, 8:00 às 18:00';
  render(<ContactSection contact={contact} name="Casa de Repouso Belotti" />);
  expect(
    screen.getByRole('heading', { name: 'Encontre a casa.' }),
  ).toBeTruthy();
  expect(screen.getByText(contact.address)).toBeTruthy();
  expect(screen.getByText(contact.hours)).toBeTruthy();
  const iframe = screen.getByTitle(
    'Localização da Casa de Repouso Belotti no Google Maps',
  );
  const embed = new URL(iframe.getAttribute('src') as string);
  expect(embed.origin).toBe('https://www.google.com');
  expect(embed.searchParams.get('q')).toBe(contact.address);
  expect(embed.searchParams.get('output')).toBe('embed');
  expect(iframe.getAttribute('loading')).toBe('lazy');
  const external = new URL(
    screen
      .getByRole('link', { name: 'Abrir no Google Maps' })
      .getAttribute('href') as string,
  );
  expect(external.pathname).toBe('/maps/search/');
  expect(external.searchParams.get('api')).toBe('1');
  expect(external.searchParams.get('query')).toBe(contact.address);
});

it('does not render an invented map or map link when the address is missing', () => {
  const contact = approvedSiteFixture().contact;
  contact.address = null;
  render(<ContactSection contact={contact} name="Casa de Repouso Belotti" />);
  expect(screen.queryByTitle(/Google Maps/)).toBeNull();
  expect(
    screen.queryByRole('link', { name: 'Abrir no Google Maps' }),
  ).toBeNull();
  expect(screen.getByText('Localização em preparação')).toBeTruthy();
});
