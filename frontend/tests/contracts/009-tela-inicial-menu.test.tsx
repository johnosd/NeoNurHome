import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AccessApp } from '../../src/features/access/AccessApp';
import * as navigation from '../../src/features/access/navigation';
import { approvedSiteFixture } from './fixtures/001-landing';

// Contratos travados de 009-tela-inicial-menu (tela). Não editar: a implementação deve satisfazê-los.
// Só o DOM, a rede e a largura da tela são observados (logic/navigation.md). PC = jsdom sem
// matchMedia (como na 008); celular = qualquer consulta de largura máxima responde verdadeiro.

const GESTORA = { username: 'ana.souza', name: 'Ana Souza', role: 'gestor', mustChangePassword: false };
const CUIDADOR = { username: 'caio.r', name: 'Caio Rocha', role: 'cuidador', mustChangePassword: false };
const ACTIVE = [
  { id: 'a', name: 'José Almeida', archived: false, photo: null },
  { id: 'b', name: 'Olga Batista', archived: false, photo: null },
];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function serve(session: object, residents: { canCreate: boolean } | 'off') {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/access/me')) return json(session);
      if (url.startsWith('/api/residents')) {
        if (residents === 'off') return json({ error: 'residents-unavailable' }, 503);
        const archived = url.includes('status=archived');
        return json({
          residents: archived ? [] : ACTIVE,
          permissions: { canCreate: residents.canCreate },
          hidden: [],
        });
      }
      return json({ error: 'not-found' }, 404);
    }),
  );
}

function open(path: string) {
  window.history.replaceState(null, '', path);
  return render(<AccessApp site={approvedSiteFixture()} />);
}

function asMobile() {
  const mobile = (query: string) => ({
    matches: /max-width/.test(query),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  });
  vi.stubGlobal('matchMedia', mobile);
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: mobile });
}

beforeEach(() => {
  vi.spyOn(navigation, 'replaceTo').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: undefined });
  window.history.replaceState(null, '', '/');
});

const link = (scope: HTMLElement, name: string) =>
  within(scope).getByRole('link', { name }) as HTMLAnchorElement;

it('US1/AC1 AC2 AC3 AC4 AC5 FR-001 FR-002 FR-003 FR-004 FR-011: barra lateral na ordem do wireframe, módulos futuros desabilitados e Configurações só do gestor', async () => {
  serve(GESTORA, { canCreate: true });
  open('/app/logs');
  const nav = await screen.findByRole('navigation', { name: 'Navegação principal' });
  const order = ['Visão geral', 'Residentes', 'Cuidados', 'Medicação', 'Materiais', 'Histórico', 'Configurações'];
  const text = nav.textContent ?? '';
  const positions = order.map((label) => text.indexOf(label));
  expect(positions.every((position) => position >= 0)).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);

  expect(link(nav, 'Visão geral').getAttribute('href')).toBe('/app');
  expect(link(nav, 'Residentes').getAttribute('href')).toBe('/app/residentes');
  for (const label of ['Cuidados', 'Medicação', 'Materiais', 'Histórico']) {
    expect(within(nav).queryByRole('link', { name: label })).toBeNull();
    const item = within(nav).getByText(label).closest('[aria-disabled="true"]');
    expect(item).not.toBeNull();
    expect(item?.getAttribute('href')).toBeNull();
  }
  // FR-004 e FR-002: dentro de Configurações, os três subitens; o atual marcado.
  expect(link(nav, 'Contas').getAttribute('href')).toBe('/app/equipe');
  expect(link(nav, 'Perfis de acesso').getAttribute('href')).toBe('/app/equipe/visibilidade');
  expect(link(nav, 'Logs').getAttribute('aria-current')).toBe('page');
  expect(screen.getAllByRole('button', { name: 'Sair' }).length).toBeGreaterThan(0); // FR-011
  expect(screen.getByRole('link', { name: 'Ver página institucional' }).getAttribute('href')).toBe('/');
  expect(screen.queryByRole('navigation', { name: 'Navegação no celular' })).toBeNull();

  cleanup();
  serve(CUIDADOR, { canCreate: false });
  open('/app/residentes');
  const other = await screen.findByRole('navigation', { name: 'Navegação principal' });
  expect(within(other).queryByText('Configurações')).toBeNull();
  expect(within(other).queryByRole('link', { name: 'Logs' })).toBeNull();
  expect(link(other, 'Residentes').getAttribute('aria-current')).toBe('page');
});

it('US2/AC1 AC2 AC4 AC5 FR-012 FR-013 FR-014 FR-015: Visão geral com ações e total de ativos, sem nenhum dado de residente', async () => {
  serve(GESTORA, { canCreate: true });
  open('/app');
  expect(await screen.findByRole('heading', { level: 1, name: 'Visão geral' })).toBeTruthy();
  const main = screen.getByRole('main');
  await waitFor(() => expect(main.textContent).toMatch(/2\s*Residentes ativos/));
  expect(link(main, 'Cadastrar residente').getAttribute('href')).toBe('/app/residentes/novo');
  expect(link(main, 'Localizar residente').getAttribute('href')).toBe('/app/residentes');
  for (const name of ['José Almeida', 'Olga Batista']) {
    expect(document.body.textContent).not.toContain(name); // FR-013: só a contagem
  }

  cleanup();
  serve(CUIDADOR, { canCreate: false });
  open('/app');
  const viewer = await screen.findByRole('main');
  await waitFor(() => expect(viewer.textContent).toMatch(/2\s*Residentes ativos/));
  expect(within(viewer).queryByRole('link', { name: 'Cadastrar residente' })).toBeNull();
  expect(link(viewer, 'Localizar residente')).toBeTruthy();

  cleanup();
  serve(GESTORA, 'off');
  open('/app');
  expect(await screen.findByRole('heading', { level: 1, name: 'Visão geral' })).toBeTruthy();
  await waitFor(() =>
    expect(
      within(screen.getByRole('navigation', { name: 'Navegação principal' })).queryByText('Residentes'),
    ).toBeNull(),
  );
  const off = screen.getByRole('main');
  expect(within(off).queryByRole('link', { name: 'Localizar residente' })).toBeNull();
  expect(within(off).queryByRole('link', { name: 'Cadastrar residente' })).toBeNull();
  expect(off.textContent).not.toMatch(/Residentes ativos/);
});

it('US3/AC1 AC2 AC3 AC4 FR-007 FR-008 FR-009 FR-011: no celular, barra inferior com Painel, Residentes e Mais; a folha Mais tem tudo e devolve o foco; some no cadastro', async () => {
  asMobile();
  serve(GESTORA, { canCreate: true });
  open('/app');
  const bar = await screen.findByRole('navigation', { name: 'Navegação no celular' });
  expect(screen.queryByRole('navigation', { name: 'Navegação principal' })).toBeNull();
  expect(link(bar, 'Painel').getAttribute('aria-current')).toBe('page');
  expect(link(bar, 'Residentes').getAttribute('href')).toBe('/app/residentes');
  expect(within(bar).getAllByRole('link')).toHaveLength(2);
  const more = within(bar).getByRole('button', { name: 'Mais' });

  fireEvent.click(more);
  const sheet = await screen.findByRole('dialog', { name: 'Mais opções' });
  expect(sheet.contains(document.activeElement)).toBe(true);
  for (const label of ['Cuidados', 'Medicação', 'Materiais', 'Histórico']) {
    expect(within(sheet).getByText(label).closest('[aria-disabled="true"]')).not.toBeNull();
  }
  expect(link(sheet, 'Contas').getAttribute('href')).toBe('/app/equipe');
  expect(link(sheet, 'Perfis de acesso').getAttribute('href')).toBe('/app/equipe/visibilidade');
  expect(link(sheet, 'Logs').getAttribute('href')).toBe('/app/logs');
  expect(link(sheet, 'Alterar senha').getAttribute('href')).toBe('/app/senha');
  expect(link(sheet, 'Ver página institucional').getAttribute('href')).toBe('/');
  expect(within(sheet).getByRole('button', { name: 'Sair' })).toBeTruthy();

  fireEvent.keyDown(sheet, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Mais opções' })).toBeNull());
  expect(document.activeElement).toBe(more);

  cleanup();
  serve(GESTORA, { canCreate: true });
  open('/app/residentes/novo');
  await screen.findByRole('heading', { level: 1 });
  expect(screen.queryByRole('navigation', { name: 'Navegação no celular' })).toBeNull();
});
