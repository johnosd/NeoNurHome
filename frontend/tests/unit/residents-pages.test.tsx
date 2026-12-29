import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResidentFormPage } from '../../src/features/residents/ResidentFormPage';
import { ResidentProfilePage } from '../../src/features/residents/ResidentProfilePage';
import { ResidentsListPage } from '../../src/features/residents/ResidentsListPage';
import { ageFrom, feeToApi, normalizeSearch } from '../../src/features/residents/format';
import type { ResidentView } from '../../src/features/residents/types';
import { mockFetch } from './access-helpers';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const HIDDEN = ['admissionContracts', 'cpf', 'documents', 'monthlyFee', 'monthlyFeeStart', 'paymentDay', 'rg'];

function resident(overrides: Partial<ResidentView> = {}): ResidentView {
  return {
    id: '6f1c2d3e-0000-4000-8000-00000000a001',
    version: 1,
    archived: false,
    name: 'Maria da Silva',
    photo: null,
    data: { name: 'Maria da Silva', room: '12', birthDate: '1938-03-12', medicalNotes: 'Hipertensão' },
    hidden: HIDDEN,
    files: { admissionPhotos: [] },
    qrUrl: 'https://app.test/app/residentes/6f1c2d3e-0000-4000-8000-00000000a001',
    createdAt: '2026-12-07T12:00:00+00:00',
    createdBy: { name: 'Ana' },
    updatedAt: '2026-12-07T12:00:00+00:00',
    updatedBy: { name: 'Ana' },
    permissions: { canEdit: true, canArchive: true, canViewHistory: true },
    ...overrides,
  };
}

describe('formatação', () => {
  it('busca ignora acento e caixa; idade e mensalidade', () => {
    expect(normalizeSearch('José ALMEIDA')).toBe('jose almeida');
    expect(ageFrom('1938-03-12', new Date('2026-12-07T12:00:00Z'))).toBe(88);
    expect(ageFrom('1938-12-08', new Date('2026-12-07T12:00:00Z'))).toBe(87);
    expect(feeToApi('2.500,00')).toBe('2500.00');
    expect(feeToApi('2500')).toBe('2500.00');
    expect(feeToApi('dois mil')).toBeNull();
  });
});

describe('lista de residentes (FR-016/017)', () => {
  const list = (canCreate: boolean) => ({
    residents: [
      { id: 'a', name: 'José Almeida', archived: false, photo: null },
      { id: 'b', name: 'Maria da Silva', archived: false, photo: null },
    ],
    permissions: { canCreate },
    hidden: [],
  });

  it('busca sem acento, conta e limpa; cuidador não vê "Cadastrar residente"', async () => {
    mockFetch(() => ({ body: list(false) }));
    render(<ResidentsListPage go={() => undefined} />);
    expect(await screen.findByText('José Almeida')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Cadastrar residente/ })).toBeNull();
    fireEvent.change(screen.getByLabelText('Buscar por nome ou prontuário'), { target: { value: 'jose' } });
    expect(screen.getByRole('status').textContent).toBe('1 residente');
    expect(screen.queryByText('Maria da Silva')).toBeNull();
    fireEvent.change(screen.getByLabelText('Buscar por nome ou prontuário'), { target: { value: 'zzz' } });
    expect(screen.getByText('Nenhum residente encontrado para “zzz”.')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Limpar busca' })[0]);
    expect(screen.getByRole('status').textContent).toBe('2 residentes');
  });

  it('gestor/enfermeiro vê "Cadastrar residente"; filtro de arquivados pede status=archived', async () => {
    const { calls } = mockFetch(() => ({ body: list(true) }));
    render(<ResidentsListPage go={() => undefined} />);
    expect(await screen.findByRole('link', { name: /Cadastrar residente/ })).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Arquivados'));
    await waitFor(() => expect(calls.some((c) => c.url.includes('status=archived'))).toBe(true));
  });
});

describe('perfil do residente (FR-019, FR-028)', () => {
  it('cuidador: sem editar/arquivar/histórico; ocultos como ***********; idade', async () => {
    const view = resident({
      data: { name: 'Maria da Silva', birthDate: '1938-03-12', medicalNotes: 'Hipertensão' },
      permissions: { canEdit: false, canArchive: false, canViewHistory: false },
    });
    mockFetch(() => ({ body: { resident: view } }));
    render(<ResidentProfilePage residentId={view.id} go={() => undefined} />);
    // 008: o título da tela é o nome do residente; "Editar" e o menu ⋯ só para quem pode.
    expect(await screen.findByRole('heading', { level: 1, name: 'Maria da Silva' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /^Editar/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mais ações' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Arquivar/ })).toBeNull();
    expect(screen.queryByText('Histórico de alterações')).toBeNull();
    const cpf = screen.getByText('CPF').parentElement as HTMLElement;
    expect(within(cpf).getByText('***********')).toBeTruthy();
    expect(screen.getByText(/\(\d+ anos\)/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Ver QR/ }).getAttribute('href')).toBe(`/app/residentes/${view.id}/qr`);
  });

  it('id desconhecido mostra mensagem e caminho para a lista (FR-024)', async () => {
    mockFetch(() => ({ status: 404, body: { error: 'not-found' } }));
    render(<ResidentProfilePage residentId="nao-existe" go={() => undefined} />);
    expect(await screen.findByRole('heading', { name: 'Residente não encontrado' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Buscar na lista de residentes' })).toBeTruthy();
  });
});

describe('cadastro (FR-001/009/029/035/036)', () => {
  it('nome obrigatório com a mensagem do wireframe; CPF oculto fica travado', async () => {
    const { calls } = mockFetch(() => ({
      body: { residents: [], permissions: { canCreate: true }, hidden: HIDDEN },
    }));
    render(<ResidentFormPage go={() => undefined} />);
    await waitFor(() => expect(screen.getByText('CPF')).toBeTruthy());
    expect(screen.queryByRole('textbox', { name: 'CPF' })).toBeNull(); // sem campo editável
    expect(screen.getAllByText('Oculto para o seu perfil').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cadastro' }));
    expect(await screen.findByText('Informe o nome completo para salvar o cadastro.')).toBeTruthy();
    expect(calls.some((c) => c.init?.method === 'POST')).toBe(false);
  });

  it('cria só com o nome, sem mandar itens ocultos, e abre o perfil', async () => {
    const go = vi.fn();
    const { calls } = mockFetch((_url, init) =>
      init?.method === 'POST'
        ? { status: 201, body: { resident: resident() } }
        : { body: { residents: [], permissions: { canCreate: true }, hidden: HIDDEN } },
    );
    render(<ResidentFormPage go={go} />);
    fireEvent.change(await screen.findByLabelText(/Nome completo/), { target: { value: 'Maria da Silva' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cadastro' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith(`/app/residentes/${resident().id}`));
    const post = calls.find((c) => c.init?.method === 'POST');
    const sent = JSON.parse(String(post?.init?.body));
    expect(sent.data.name).toBe('Maria da Silva');
    for (const key of ['cpf', 'rg', 'monthlyFee', 'paymentDay', 'monthlyFeeStart']) {
      expect(key in sent.data).toBe(false);
    }
    expect(typeof sent.requestId).toBe('string');
  });

  it('edição simultânea: avisa, mostra o campo alterado e oferece recarregar', async () => {
    const current = resident();
    const latest = resident({ version: 2, data: { ...current.data, room: '15' } });
    mockFetch((_url, init) =>
      init?.method === 'PATCH'
        ? { status: 409, body: { error: 'resident-changed', resident: latest } }
        : { body: { resident: current } },
    );
    render(<ResidentFormPage residentId={current.id} go={() => undefined} />);
    fireEvent.change(await screen.findByLabelText(/Nome completo/), { target: { value: 'Maria S.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cadastro' }));
    const alert = await screen.findByText(/alterado por outra pessoa/);
    expect(alert).toBeTruthy();
    expect(screen.getByText(/Campos alterados: Acomodação/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Recarregar' }));
    expect((screen.getByLabelText(/Nome completo/) as HTMLInputElement).value).toBe('Maria da Silva');
  });

  it('CPF repetido mostra o cadastro existente (gestor)', async () => {
    const current = resident({ hidden: [] });
    mockFetch((_url, init) =>
      init?.method === 'PATCH'
        ? {
            status: 409,
            body: { error: 'cpf-taken', existing: { id: 'x', name: 'José Almeida', archived: true } },
          }
        : { body: { resident: current } },
    );
    render(<ResidentFormPage residentId={current.id} go={() => undefined} />);
    fireEvent.change(await screen.findByLabelText('CPF'), { target: { value: '529.982.247-25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cadastro' }));
    expect(await screen.findByText('José Almeida')).toBeTruthy();
    expect(screen.getByText(/\(arquivado\)/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Abrir cadastro' })).toBeTruthy();
  });
});
