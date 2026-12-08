import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResidentFormPage } from '../../src/features/residents/ResidentFormPage';
import { ResidentProfilePage } from '../../src/features/residents/ResidentProfilePage';
import type { FileView, HistoryEvent, ResidentView } from '../../src/features/residents/types';
import { mockFetch } from './access-helpers';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ID = '6f1c2d3e-0000-4000-8000-00000000a001';

function file(n: number, overrides: Partial<FileView> = {}): FileView {
  const id = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  return {
    id,
    category: 'admissionPhotos',
    name: `foto-${n}.jpg`,
    contentType: 'image/jpeg',
    size: 1024,
    uploadedAt: '2026-12-07T12:00:00+00:00',
    uploadedBy: { name: 'Ana' },
    url: `/api/residents/${ID}/files/${id}`,
    ...overrides,
  };
}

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

describe('remoção definitiva com alerta (D8, FR-014)', () => {
  it('cancelar não muda nada; confirmar remove e avisa', async () => {
    const rg = file(1, { category: 'documents', name: 'rg.pdf', contentType: 'application/pdf' });
    let current = resident({ files: { admissionPhotos: [], documents: [rg] } });
    const { calls } = mockFetch((_url, init) => {
      if (init?.method === 'DELETE') {
        current = resident({ files: { admissionPhotos: [], documents: [] } });
        return { status: 204 };
      }
      return { body: { resident: current } };
    });
    render(<ResidentProfilePage residentId={ID} go={() => undefined} />);
    // 008: anexos ficam na seção "Pertences e anexos", fechada ao abrir a tela.
    fireEvent.click(await screen.findByRole('button', { name: /Pertences e anexos/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remover rg.pdf' }));
    expect(screen.getByText('Remover rg.pdf?')).toBeTruthy();
    expect(screen.getByText(/A remoção é definitiva e não pode ser desfeita/)).toBeTruthy();

    fireEvent.click(screen.getByText('Cancelar'));
    expect(screen.queryByText('Remover rg.pdf?')).toBeNull();
    expect(calls.some((call) => call.init?.method === 'DELETE')).toBe(false);
    expect(screen.getByText('rg.pdf')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Remover rg.pdf' }));
    fireEvent.click(screen.getByText('Remover definitivamente'));
    expect(await screen.findByText('rg.pdf foi removido.')).toBeTruthy();
    const removal = calls.find((call) => call.init?.method === 'DELETE');
    expect(removal?.url).toMatch(new RegExp(`^${rg.url}\\?requestId=[0-9a-f-]{36}$`));
    await waitFor(() => expect(screen.queryByText('rg.pdf')).toBeNull());
  });

  it('sem permissão de edição não há botão de remover', async () => {
    const current = resident({
      files: { admissionPhotos: [file(1)] },
      permissions: { canEdit: false, canArchive: false, canViewHistory: false },
    });
    mockFetch(() => ({ body: { resident: current } }));
    render(<ResidentProfilePage residentId={ID} go={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /Pertences e anexos/ }));
    expect(await screen.findByText('foto-1.jpg')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Remover/ })).toBeNull();
  });
});

describe('limite de 20 por seção (FR-013)', () => {
  it('mostra "N de 20", aceita até o limite e recusa o excedente com aviso', async () => {
    const saved = Array.from({ length: 19 }, (_, n) => file(n + 1));
    mockFetch(() => ({ body: { resident: resident({ files: { admissionPhotos: saved } }) } }));
    render(<ResidentFormPage residentId={ID} go={() => undefined} />);
    fireEvent.click(await screen.findByRole('tab', { name: /Pertences e anexos/ }));
    const section = screen.getByRole('region', { name: 'Fotos do residente na entrada' });
    expect(within(section).getByText('19 de 20 arquivos')).toBeTruthy();

    const input = within(section).getByText(/Adicionar fotos/).querySelector('input') as HTMLInputElement;
    const photos = [new File(['a'], 'mala.jpg', { type: 'image/jpeg' }), new File(['b'], 'oculos.jpg', { type: 'image/jpeg' })];
    fireEvent.change(input, { target: { files: photos } });

    expect(within(section).getByText('20 de 20 arquivos')).toBeTruthy();
    expect(within(section).getByText('mala.jpg')).toBeTruthy();
    expect(within(section).queryByText('oculos.jpg')).toBeNull();
    expect(within(section).getByRole('alert').textContent).toBe(
      'Limite de 20 arquivos nesta seção. Remova um arquivo para adicionar outro.',
    );
  });
});

describe('histórico de alterações (FR-033/034, D7)', () => {
  it('mostra antes → depois e *********** para item oculto, sem o valor', async () => {
    const events: HistoryEvent[] = [
      {
        id: 3,
        at: '2026-12-07T14:00:00+00:00',
        type: 'file_added',
        actor: { name: 'Ana' },
        changes: { documents: 'hidden' },
      },
      {
        id: 2,
        at: '2026-12-07T13:00:00+00:00',
        type: 'resident_updated',
        actor: { name: 'Ana' },
        changes: { room: { before: '12', after: '15' }, cpf: 'hidden' },
      },
      {
        id: 1,
        at: '2026-12-07T12:00:00+00:00',
        type: 'resident_created',
        actor: { name: 'Ana' },
        changes: {},
      },
    ];
    const { calls } = mockFetch((url) =>
      url.includes('/history') ? { body: { events, next: null } } : { body: { resident: resident({ hidden: ['cpf', 'documents'] }) } },
    );
    render(<ResidentProfilePage residentId={ID} go={() => undefined} />);
    const summary = await screen.findByText('Histórico de alterações');
    expect(calls.some((call) => call.url.includes('/history'))).toBe(false);
    const details = summary.closest('details') as HTMLDetailsElement;
    details.open = true;
    fireEvent(details, new Event('toggle'));
    const list = await within(details).findByRole('list');
    const items = within(list).getAllByRole('listitem').map((li) => li.textContent ?? '');
    expect(items[0]).toContain('Anexou em Documentos digitalizados: ***********');
    expect(items[1]).toContain('12 → 15');
    expect(items[1]).toContain('CPF: ***********');
    expect(items[2]).toContain('Cadastrou o residente');
    expect(details.textContent).not.toMatch(/\d{3}\.\d{3}\.\d{3}-\d{2}|\d{11}/);
  });
});

describe('arquivar e reativar (FR-018, D6)', () => {
  it('arquiva com a versão atual e mostra a faixa; reativar desfaz', async () => {
    let current = resident();
    const { calls } = mockFetch((url, init) => {
      if (init?.method === 'POST') {
        current = resident({ archived: url.endsWith('/archive'), version: current.version + 1 });
      }
      return { body: { resident: current } };
    });
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    render(<ResidentProfilePage residentId={ID} go={() => undefined} />);
    // 008: arquivar e reativar ficam no menu ⋯; arquivar pede confirmação.
    fireEvent.click(await screen.findByRole('button', { name: 'Mais ações' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Arquivar residente' }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Residente arquivado.')).toBeTruthy();
    expect(screen.getByText('Este residente está arquivado.')).toBeTruthy();
    const sent = calls.find((call) => call.init?.method === 'POST');
    expect(JSON.parse(String(sent?.init?.body))).toMatchObject({ version: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reativar residente' }));
    expect(confirm).toHaveBeenCalledTimes(1); // reativar não pede confirmação
    expect(await screen.findByText('Residente reativado.')).toBeTruthy();
    expect(screen.queryByText('Este residente está arquivado.')).toBeNull();
  });
});
