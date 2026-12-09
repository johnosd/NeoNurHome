import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { summaryText } from '../../src/features/care/format';
import { TemplateHistoryPage } from '../../src/features/care/TemplateHistoryPage';
import type { CareField, Definition, Template, VersionView } from '../../src/features/care/types';
import { mockFetch } from './access-helpers';

// 010, US3: histórico de versões (FR-031): lista da mais recente à mais antiga e os campos de uma
// versão antiga, buscados sob demanda.

const field = (label: string, extra: Partial<CareField> = {}): CareField => ({
  key: `k-${label.length}`,
  label,
  type: 'integer',
  unit: null,
  group: null,
  required: false,
  min: null,
  max: null,
  options: [],
  ...extra,
});

const OLD: Definition = {
  name: 'Sinais vitais',
  description: null,
  fields: [field('Saturação', { unit: '%', min: 91, max: 100 })],
};
const CURRENT: Template = {
  id: 't1',
  ...OLD,
  fields: [field('Saturação', { unit: '%', min: 92, max: 100 }), field('Pulso')],
  active: true,
  version: 2,
  builtIn: true,
  used: false,
  usedBy: 0,
  canDelete: true,
  updatedAt: '2026-12-08T19:05:00Z',
  updatedBy: 'Ana Souza',
};
const VERSIONS: VersionView[] = [
  {
    number: 2,
    at: '2026-12-08T19:05:00Z',
    actorName: 'Ana Souza',
    summary: {
      added: ['Pulso'],
      removed: [],
      changed: ['Saturação'],
      reordered: true,
      renamed: false,
      description: false,
    },
  },
  { number: 1, at: '2026-12-08T12:00:00Z', actorName: 'Sistema', summary: { created: true } },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function serve(overrides: Record<string, { status?: number; body?: unknown }> = {}) {
  return mockFetch((url) => {
    if (overrides[url]) return overrides[url];
    if (url === '/api/care/templates/t1') return { body: { template: CURRENT } };
    if (url === '/api/care/templates/t1/versions') return { body: { versions: VERSIONS } };
    if (url === '/api/care/templates/t1/versions/1') {
      return { body: { version: { ...VERSIONS[1], definition: OLD } } };
    }
    return { status: 404, body: { error: 'not-found' } };
  });
}

describe('histórico de versões (US3)', () => {
  it('lista da mais recente à mais antiga, com autor, data e o que mudou', async () => {
    serve();
    render(<TemplateHistoryPage id="t1" go={vi.fn()} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Histórico' })).toBeTruthy();
    expect(screen.getByText(/Sinais vitais · versões guardadas/)).toBeTruthy();
    const items = screen.getAllByRole('listitem').filter((item) => item.querySelector('h2'));
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByRole('heading', { name: /Versão 2/ }).textContent).toContain('atual');
    expect(within(items[0]).getByText(/Ana Souza · 08\/12\/2026/)).toBeTruthy();
    expect(within(items[0]).getByText('Campos adicionados: Pulso · Campos alterados: Saturação · ordem alterada')).toBeTruthy();
    expect(within(items[1]).getByRole('heading', { name: 'Versão 1' })).toBeTruthy();
    expect(within(items[1]).getByText(/Sistema ·/)).toBeTruthy();
    expect(within(items[1]).getByText('Criado')).toBeTruthy();
  });

  it('"Ver campos desta versão" busca a versão antiga e mostra a faixa daquela época', async () => {
    const { calls } = serve();
    render(<TemplateHistoryPage id="t1" go={vi.fn()} />);
    await screen.findByRole('heading', { name: /Versão 1/ });
    expect(calls.some((call) => call.url.endsWith('/versions/1'))).toBe(false);
    const details = screen.getAllByText('Ver campos desta versão')[1].closest('details') as HTMLDetailsElement;
    details.open = true;
    fireEvent(details, new Event('toggle'));
    expect(await within(details).findByText('Saturação (%)')).toBeTruthy();
    expect(within(details).getByText('Número inteiro · faixa 91 a 100')).toBeTruthy();
    expect(calls.filter((call) => call.url.endsWith('/versions/1'))).toHaveLength(1);
    // Só leitura: nada foi escrito.
    expect(calls.every((call) => (call.init?.method ?? 'GET') === 'GET')).toBe(true);
  });

  it('falha ao buscar uma versão: avisa e deixa tentar de novo', async () => {
    serve({ '/api/care/templates/t1/versions/1': { status: 500, body: { error: 'x' } } });
    render(<TemplateHistoryPage id="t1" go={vi.fn()} />);
    await screen.findByRole('heading', { name: /Versão 1/ });
    const details = screen.getAllByText('Ver campos desta versão')[1].closest('details') as HTMLDetailsElement;
    details.open = true;
    fireEvent(details, new Event('toggle'));
    await waitFor(() =>
      expect(within(details).getByRole('alert').textContent).toBe(
        'Não foi possível carregar os campos desta versão.',
      ),
    );
  });

  it('modelo inexistente: mensagem e caminho de volta', async () => {
    mockFetch(() => ({ status: 404, body: { error: 'not-found' } }));
    render(<TemplateHistoryPage id="nada" go={vi.fn()} />);
    expect((await screen.findByRole('alert')).textContent).toBe('Este cuidado não existe mais.');
    expect(screen.getByRole('link', { name: 'Cuidados' }).getAttribute('href')).toBe(
      '/app/cuidados/catalogo',
    );
  });
});

describe('frase do histórico', () => {
  it('cada tipo de mudança, na ordem do protótipo', () => {
    const base = { added: [], removed: [], changed: [], reordered: false, renamed: false, description: false };
    expect(summaryText({ created: true })).toBe('Criado');
    expect(summaryText(base)).toBe('Sem alterações de conteúdo');
    expect(summaryText({ ...base, renamed: true, description: true })).toBe(
      'Nome alterado · Descrição alterada',
    );
    expect(summaryText({ ...base, removed: ['A', 'B'] })).toBe('Campos removidos: A, B');
  });
});
