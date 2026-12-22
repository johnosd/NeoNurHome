// Perfil do residente no PC (pedido de 2026-12-22, protótipo `perfil-residente-pc`): atalhos no
// cartão e histórico de alterações paginado.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResidentProfilePage } from '../../src/features/residents/ResidentProfilePage';
import type { HistoryEvent, ResidentView } from '../../src/features/residents/types';
import { mockFetch } from './access-helpers';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

const ID = '6f1c2d3e-0000-4000-8000-00000000a001';

function resident(overrides: Partial<ResidentView> = {}): ResidentView {
  return {
    id: ID,
    version: 1,
    archived: false,
    name: 'Maria da Silva',
    photo: null,
    data: { name: 'Maria da Silva' },
    hidden: [],
    files: { admissionPhotos: [] },
    qrUrl: `https://app.test/app/residentes/${ID}`,
    createdAt: '2026-12-07T12:00:00+00:00',
    createdBy: { name: 'Ana' },
    updatedAt: '2026-12-07T12:00:00+00:00',
    updatedBy: { name: 'Ana' },
    permissions: { canEdit: true, canArchive: true, canViewHistory: true },
    ...overrides,
  };
}

function serve(options: { archived?: boolean; careEdit?: boolean; medEdit?: boolean } = {}) {
  return mockFetch((url) => {
    if (url === `/api/residents/${ID}`) return { body: { resident: resident({ archived: options.archived }) } };
    if (url === `/api/care/residents/${ID}/assignments`) {
      return { body: { assignments: [], permissions: { canEdit: options.careEdit ?? true } } };
    }
    if (url === `/api/medication/residents/${ID}`) {
      return {
        body: {
          medications: [],
          prescriptions: [],
          resident: { archived: false },
          permissions: { canEdit: options.medEdit ?? true },
        },
      };
    }
    return { status: 404, body: { error: 'not-found' } };
  });
}

describe('atalhos do cartão (PC)', () => {
  it('editar, associar cuidado, cadastrar medicamento e registrar material, só com ícone e nome', async () => {
    serve();
    render(<ResidentProfilePage residentId={ID} go={() => undefined} careOn medicationOn suppliesOn />);
    const card = await screen.findByRole('region', { name: 'Identificação' });
    await waitFor(() => expect(within(card).getAllByRole('link', { name: 'Cadastrar medicamento' })).toHaveLength(1));
    const edit = within(card).getByRole('link', { name: 'Editar cadastro' });
    expect(edit.getAttribute('href')).toContain(`/app/residentes/${ID}/editar`);
    expect(within(card).getByRole('link', { name: 'Associar cuidado' }).getAttribute('href')).toBe(
      `/app/residentes/${ID}/cuidados/novo`,
    );
    expect(within(card).getByRole('link', { name: 'Cadastrar medicamento' }).getAttribute('href')).toBe(
      `/app/residentes/${ID}/medicamentos/novo`,
    );
    const material = within(card).getByRole('button', { name: 'Registrar material' });
    expect(material.textContent?.trim()).toBe(''); // só o ícone
  });

  it('só aparece o que o perfil pode fazer: sem permissão de criar, ficam o editar e o material', async () => {
    serve({ careEdit: false, medEdit: false });
    render(<ResidentProfilePage residentId={ID} go={() => undefined} careOn medicationOn suppliesOn />);
    const card = await screen.findByRole('region', { name: 'Identificação' });
    await waitFor(() => expect(within(card).getByRole('link', { name: 'Editar cadastro' })).toBeTruthy());
    expect(within(card).queryByRole('link', { name: 'Associar cuidado' })).toBeNull();
    expect(within(card).queryByRole('link', { name: 'Cadastrar medicamento' })).toBeNull();
    expect(within(card).getByRole('button', { name: 'Registrar material' })).toBeTruthy();
  });

  it('arquivado: só o editar; sem módulos nenhum dos outros', async () => {
    serve({ archived: true });
    render(<ResidentProfilePage residentId={ID} go={() => undefined} careOn medicationOn suppliesOn />);
    const card = await screen.findByRole('region', { name: 'Identificação' });
    expect(within(card).getByRole('link', { name: 'Editar cadastro' })).toBeTruthy();
    expect(within(card).queryByRole('link', { name: 'Associar cuidado' })).toBeNull();
    expect(within(card).queryByRole('button', { name: 'Registrar material' })).toBeNull();
  });

  it('no celular não há atalhos no cartão', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: /max-width/.test(query),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    serve();
    render(<ResidentProfilePage residentId={ID} go={() => undefined} careOn medicationOn suppliesOn />);
    const card = await screen.findByRole('region', { name: 'Identificação' });
    expect(within(card).queryByRole('link', { name: 'Editar cadastro' })).toBeNull();
    expect(within(card).queryByText('Atalhos')).toBeNull();
  });
});

describe('histórico de alterações paginado', () => {
  const event = (id: number): HistoryEvent => ({
    id,
    at: '2026-12-07T12:00:00+00:00',
    type: 'resident_updated',
    actor: { name: 'Ana' },
    changes: { room: { before: String(id), after: String(id + 1) } },
  });

  function serveHistory() {
    const { calls } = mockFetch((url) => {
      if (url.includes('/history')) {
        const query = new URL(url, 'http://x').searchParams;
        const before = Number(query.get('before') ?? 100);
        const limit = Number(query.get('limit'));
        const ids = Array.from({ length: limit }, (_, i) => before - 1 - i).filter((id) => id >= 1);
        const last = ids.at(-1) ?? 1;
        return { body: { events: ids.map(event), next: last > 1 ? last : null } };
      }
      return { body: { resident: resident() } };
    });
    return calls;
  }

  async function openHistory() {
    const summary = await screen.findByText('Histórico de alterações');
    const details = summary.closest('details') as HTMLDetailsElement;
    details.open = true;
    fireEvent(details, new Event('toggle'));
    await within(details).findByRole('list');
    return details;
  }

  it('lê só 10 eventos por vez e anda com Anterior/Próxima, sem acumular', async () => {
    const calls = serveHistory();
    render(<ResidentProfilePage residentId={ID} go={() => undefined} />);
    const details = await openHistory();
    const reads = () => calls.filter((call) => call.url.includes('/history')).map((call) => call.url);
    expect(reads()).toEqual([`/api/residents/${ID}/history?limit=10`]);
    expect(within(details).getAllByRole('listitem')).toHaveLength(10);
    expect(within(details).getByText('Página 1 · eventos 1 a 10')).toBeTruthy();
    expect((within(details).getByRole('button', { name: 'Anterior' }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(within(details).getByRole('button', { name: 'Próxima' }));
    await within(details).findByText('Página 2 · eventos 11 a 20');
    expect(reads().at(-1)).toBe(`/api/residents/${ID}/history?before=90&limit=10`);
    expect(within(details).getAllByRole('listitem')).toHaveLength(10); // a página, não 20
    expect(within(details).getAllByRole('listitem')[0].textContent).toContain('89 → 90');

    fireEvent.click(within(details).getByRole('button', { name: 'Anterior' }));
    await within(details).findByText('Página 1 · eventos 1 a 10');
    expect(reads().at(-1)).toBe(`/api/residents/${ID}/history?limit=10`);
  });

  it('trocar "Por página" volta à primeira página com o novo tamanho', async () => {
    const calls = serveHistory();
    render(<ResidentProfilePage residentId={ID} go={() => undefined} />);
    const details = await openHistory();
    fireEvent.change(within(details).getByLabelText('Por página'), { target: { value: '30' } });
    await within(details).findByText('Página 1 · eventos 1 a 30');
    expect(calls.filter((call) => call.url.includes('/history')).at(-1)?.url).toBe(
      `/api/residents/${ID}/history?limit=30`,
    );
    expect(within(details).getAllByRole('listitem')).toHaveLength(30);
  });
});
