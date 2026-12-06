import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { LandingPage } from '../../src/features/landing/LandingPage';
import {
  SYNTHETIC_MEASUREMENT,
  SYNTHETIC_MESSAGE,
  SYNTHETIC_TAGLINE,
  conversionSiteFixture,
} from './fixtures/003-conversao';

// Contratos travados de 003-landing-seo-conversao. Não editar: a implementação deve satisfazê-los.
type MeasurementWindow = Window & { dataLayer?: ArrayLike<unknown>[] };
const measurementWindow = window as MeasurementWindow;
const DIGITS = '5511999999999';
const BARE = `https://wa.me/${DIGITS}`;
const WITH_MESSAGE = `${BARE}?text=${encodeURIComponent(SYNTHETIC_MESSAGE)}`;
const SEND_TO = `${SYNTHETIC_MEASUREMENT.adsId}/${SYNTHETIC_MEASUREMENT.adsConversionLabel}`;

const googleScripts = () =>
  Array.from(document.querySelectorAll('script')).filter((script) =>
    (script.getAttribute('src') ?? '').includes('googletagmanager.com'),
  );
const pushed = () =>
  Array.from(measurementWindow.dataLayer ?? []).map((entry) => Array.from(entry));
const conversions = () =>
  pushed().filter(
    (entry) =>
      entry[0] === 'event' &&
      entry[1] === 'conversion' &&
      (entry[2] as { send_to?: string } | undefined)?.send_to === SEND_TO,
  ).length;
const ga4Clicks = () =>
  pushed().filter((entry) => entry[0] === 'event' && entry[1] === 'whatsapp_click').length;
const whatsappLinks = (root: HTMLElement) =>
  within(root)
    .queryAllByRole('link')
    .filter((link) => (link.getAttribute('href') ?? '').startsWith('https://wa.me/'));
const consentRegion = () => screen.queryByRole('region', { name: 'Aviso de cookies' });
const hero = () => document.getElementById('inicio') as HTMLElement;

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  for (const script of googleScripts()) script.remove();
  measurementWindow.dataLayer = undefined;
});

it('C01 US1/AC1+AC6 FR-001/002/003/004: CTAs do topo, do cabeçalho e flutuante levam a mensagem; contato e H1 preservados', () => {
  const site = conversionSiteFixture();
  render(<LandingPage site={site} />);

  expect(screen.getByRole('heading', { level: 1, name: site.institution.name })).toBeTruthy();
  const header = whatsappLinks(screen.getByRole('banner'));
  const top = whatsappLinks(hero());
  expect(header.length).toBeGreaterThan(0);
  expect(top.length).toBeGreaterThan(0);
  for (const link of [...header, ...top]) expect(link.getAttribute('href')).toBe(WITH_MESSAGE);
  expect(
    screen.getByRole('link', { name: 'Abrir conversa no WhatsApp' }).getAttribute('href'),
  ).toBe(WITH_MESSAGE);
  expect(screen.getByRole('link', { name: 'Conversar pelo WhatsApp' }).getAttribute('href')).toBe(
    BARE,
  );
  for (const link of whatsappLinks(document.body)) {
    if (link.textContent?.includes('Conversar pelo WhatsApp')) continue;
    expect(link.getAttribute('href')).toBe(WITH_MESSAGE);
  }
});

it('C02 US1/AC4+AC5+AC6+AC7 FR-005/006/007/008: telefone liga, proposta no topo, equipe só no rodapé e nada de WhatsApp sem número', () => {
  const site = conversionSiteFixture();
  render(<LandingPage site={site} />);

  const phones = screen.getAllByRole('link', { name: /\(11\) 99999-9999/ });
  expect(phones.length).toBeGreaterThan(0);
  for (const phone of phones) expect(phone.getAttribute('href')).toBe('tel:+5511999999999');
  expect(within(hero()).getByText(SYNTHETIC_TAGLINE)).toBeTruthy();
  expect(
    within(screen.getByRole('banner')).queryByRole('button', { name: 'Acesso da equipe' }),
  ).toBeNull();
  expect(
    within(screen.getByRole('contentinfo')).getByRole('button', { name: 'Acesso da equipe' }),
  ).toBeTruthy();

  cleanup();
  const withoutNumber = conversionSiteFixture();
  withoutNumber.contact.whatsappDigits = null;
  render(<LandingPage site={withoutNumber} />);
  expect(screen.queryAllByRole('link', { name: /whatsapp/i })).toHaveLength(0);
  expect(whatsappLinks(document.body)).toHaveLength(0);
  const fallback = within(hero())
    .getAllByRole('link')
    .find((link) => link.getAttribute('href') === '#contato');
  expect(fallback).toBeTruthy();
});

it('C03 US2/AC1+AC2+AC5+AC6 FR-010/011/013 Constitution I: nada do Google antes do aceite nem após recusa', () => {
  render(<LandingPage site={conversionSiteFixture({ measurement: true })} />);

  const region = consentRegion() as HTMLElement;
  expect(region).toBeTruthy();
  expect(within(region).getByRole('link', { name: /privacidade/i }).getAttribute('href')).toBe(
    '/privacidade',
  );
  expect(googleScripts()).toHaveLength(0);
  fireEvent.click(screen.getByRole('link', { name: 'Conversar pelo WhatsApp' }));
  expect(pushed()).toHaveLength(0);

  fireEvent.click(within(region).getByRole('button', { name: 'Recusar' }));
  expect(consentRegion()).toBeNull();
  expect(googleScripts()).toHaveLength(0);

  cleanup();
  render(<LandingPage site={conversionSiteFixture({ measurement: true })} />);
  expect(consentRegion()).toBeNull();
  fireEvent.click(screen.getByRole('link', { name: 'Abrir conversa no WhatsApp' }));
  expect(googleScripts()).toHaveLength(0);
  expect(pushed()).toHaveLength(0);
  fireEvent.click(
    within(screen.getByRole('contentinfo')).getByRole('button', { name: 'Preferências de cookies' }),
  );
  expect(consentRegion()).toBeTruthy();
});

it('C04 US2/AC3+AC4 FR-014/015: aceite carrega a tag uma vez e cada clique no WhatsApp gera exatamente uma conversão', () => {
  render(<LandingPage site={conversionSiteFixture({ measurement: true })} />);
  fireEvent.click(
    within(consentRegion() as HTMLElement).getByRole('button', { name: 'Aceitar' }),
  );
  expect(consentRegion()).toBeNull();

  cleanup();
  render(<LandingPage site={conversionSiteFixture({ measurement: true })} />);
  expect(consentRegion()).toBeNull();
  const scripts = googleScripts();
  expect(scripts).toHaveLength(1);
  expect(scripts[0].getAttribute('src')).toContain(`id=${SYNTHETIC_MEASUREMENT.ga4Id}`);

  const contact = screen.getByRole('link', { name: 'Conversar pelo WhatsApp' });
  expect(fireEvent.click(contact)).toBe(true);
  expect(conversions()).toBe(1);
  expect(ga4Clicks()).toBe(1);
  expect(fireEvent.click(screen.getByRole('link', { name: 'Abrir conversa no WhatsApp' }))).toBe(
    true,
  );
  expect(conversions()).toBe(2);
  expect(ga4Clicks()).toBe(2);
});

it('C05 US2/AC7 FR-009 Constitution I: prévia e produção sem IDs ignoram aceite salvo e não medem', () => {
  render(<LandingPage site={conversionSiteFixture({ measurement: true })} />);
  fireEvent.click(
    within(consentRegion() as HTMLElement).getByRole('button', { name: 'Aceitar' }),
  );
  cleanup();
  for (const script of googleScripts()) script.remove();
  measurementWindow.dataLayer = undefined;

  for (const site of [
    conversionSiteFixture({ measurement: true, preview: true }),
    conversionSiteFixture({ measurement: false }),
  ]) {
    render(<LandingPage site={site} />);
    expect(consentRegion()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Preferências de cookies' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Conversar pelo WhatsApp' }));
    expect(googleScripts()).toHaveLength(0);
    expect(pushed()).toHaveLength(0);
    cleanup();
  }
});
