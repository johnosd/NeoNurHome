import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { LandingPage } from '../../src/features/landing/LandingPage';
import { approvedSiteFixture } from '../contracts/fixtures/001-landing';

afterEach(cleanup);

it('lists the three services as an accordion with the first one open and only an internal link', () => {
  render(<LandingPage site={approvedSiteFixture()} />);
  const section = document.getElementById('servicos');
  expect(section).not.toBeNull();
  const scope = within(section as HTMLElement);
  expect(
    scope.getByRole('heading', { level: 2, name: 'Como podemos cuidar.' }),
  ).toBeTruthy();
  const titles = scope.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
  expect(titles).toEqual([
    'Moradia permanente',
    'Moradia temporária',
    'Day Use',
  ]);
  const items = Array.from((section as HTMLElement).querySelectorAll('details'));
  expect(items).toHaveLength(3);
  expect(items.map((d) => d.open)).toEqual([true, false, false]);
  expect(new Set(items.map((d) => d.getAttribute('name')))).toEqual(new Set(['servicos']));
  expect(scope.getAllByText('Seis refeições diárias;')).toHaveLength(3);
  expect(scope.getAllByText('O que oferecemos:')).toHaveLength(3);
  const links = scope.getAllByRole('link');
  expect(links).toHaveLength(1);
  expect(links[0]?.getAttribute('href')).toBe('#contato');
});

it('places the services right before the contact section, after the care section, with no standalone day use section', () => {
  render(<LandingPage site={approvedSiteFixture()} />);
  const ids = Array.from(document.querySelectorAll('main > section')).map((s) => s.id);
  expect(ids.slice(-3)).toEqual(['equipe', 'servicos', 'contato']);
  expect(ids).not.toContain('day-use');
});

it('puts the login link first in the menu, with the services in page order, and keeps the team button only in the footer', () => {
  render(<LandingPage site={approvedSiteFixture()} />);
  const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
  const labels = within(nav)
    .getAllByRole('link')
    .map((l) => l.textContent);
  expect(labels[0]).toBe('Entrar');
  expect(labels.indexOf('Cuidados')).toBeLessThan(labels.indexOf('Serviços'));
  expect(labels.indexOf('Serviços')).toBeLessThan(labels.indexOf('Contato'));
  expect(within(nav).getAllByRole('link')[0]?.getAttribute('href')).toBe('/entrar');
  expect(
    within(screen.getByRole('banner')).queryByRole('button', {
      name: 'Acesso da equipe',
    }),
  ).toBeNull();
  expect(
    within(screen.getByRole('contentinfo')).getByRole('button', {
      name: 'Acesso da equipe',
    }),
  ).toBeTruthy();
});
