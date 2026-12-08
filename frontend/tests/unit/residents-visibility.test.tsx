import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccessApp } from '../../src/features/access/AccessApp';
import * as navigation from '../../src/features/access/navigation';
import { VisibilityPage } from '../../src/features/residents/VisibilityPage';
import type { VisibilityState } from '../../src/features/residents/types';
import { approvedSiteFixture } from '../contracts/fixtures/001-landing';
import { ENFERMEIRA, mockFetch } from './access-helpers';

beforeEach(() => {
  vi.spyOn(navigation, 'replaceTo').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

function state(cuidador: string[] = ['cpf'], changes: VisibilityState['changes'] = []): VisibilityState {
  return {
    items: [
      { key: 'room', label: 'Quarto / leito', section: 'personal' },
      { key: 'cpf', label: 'CPF', section: 'personal' },
    ],
    hidden: { enfermeiro: ['cpf'], cuidador },
    changes,
  };
}

describe('visibilidade dos campos (FR-025, FR-031, D5)', () => {
  it('gestor oculta um campo: PUT com perfil, item e requestId; caixa e histórico atualizados', async () => {
    const after = state(['cpf', 'room'], [
      { at: '2026-12-07T15:00:00+00:00', actor: { name: 'Dr Gestor' }, role: 'cuidador', item: 'room', visible: false },
    ]);
    const { calls } = mockFetch((_url, init) => ({ body: init?.method === 'PUT' ? after : state() }));
    render(<VisibilityPage go={() => undefined} />);
    expect(await screen.findByText('Nenhuma alteração ainda.')).toBeTruthy();
    // 009: a tela passa a ser "Perfis de acesso", com as abas de Configurações.
    expect(screen.getByRole('heading', { level: 1, name: 'Perfis de acesso' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Visibilidade dos campos' })).toBeTruthy();
    const tabs = screen.getByRole('navigation', { name: 'Configurações' });
    expect(within(tabs).getByRole('link', { name: 'Perfis de acesso' }).getAttribute('aria-current')).toBe('page');
    expect(screen.queryByRole('link', { name: /Gestão da equipe/ })).toBeNull();
    expect((screen.getByLabelText('CPF (residente e responsáveis) — Cuidador') as HTMLInputElement).checked).toBe(false);
    const room = screen.getByLabelText('Quarto / leito — Cuidador') as HTMLInputElement;
    expect(room.checked).toBe(true);
    expect((screen.getByLabelText('Quarto / leito — Enfermeiro') as HTMLInputElement).checked).toBe(true);

    fireEvent.click(room);
    await waitFor(() => expect((screen.getByLabelText('Quarto / leito — Cuidador') as HTMLInputElement).checked).toBe(false));
    const put = calls.find((call) => call.init?.method === 'PUT');
    const body = JSON.parse(String(put?.init?.body));
    expect(body).toMatchObject({ role: 'cuidador', item: 'room', visible: false });
    expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(screen.getByText('Salvo: Quarto / leito oculto para Cuidador.')).toBeTruthy();
    const history = screen.getByRole('region', { name: 'Últimas alterações' });
    expect(within(history).getByText(/Quarto \/ leito ficou oculto para/)).toBeTruthy();
    expect(within(history).getByText('Dr Gestor')).toBeTruthy();
  });

  it('erro de rede ao salvar: alerta e a caixa volta ao estado real (sem estado falso)', async () => {
    mockFetch((_url, init) => (init?.method === 'PUT' ? new TypeError('offline') : { body: state() }));
    render(<VisibilityPage go={() => undefined} />);
    const room = (await screen.findByLabelText('Quarto / leito — Cuidador')) as HTMLInputElement;
    fireEvent.click(room);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Não foi possível salvar. Nada foi alterado; tente de novo.',
    );
    expect((screen.getByLabelText('Quarto / leito — Cuidador') as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByText(/^Salvo:/)).toBeNull();
  });

  it('falha ao carregar: alerta, sem tabela', async () => {
    mockFetch(() => ({ status: 503, body: { error: 'access-unavailable' } }));
    render(<VisibilityPage go={() => undefined} />);
    expect((await screen.findByRole('alert')).textContent).toBe('Não foi possível carregar a configuração.');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('só o gestor: enfermeiro em /app/equipe/visibilidade vê "Página não encontrada" e nada é consultado', async () => {
    const { calls } = mockFetch(() => ({ body: ENFERMEIRA }));
    window.history.replaceState(null, '', '/app/equipe/visibilidade');
    render(<AccessApp site={approvedSiteFixture()} />);
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeTruthy();
    expect(calls.some((call) => call.url.includes('/api/residents/visibility'))).toBe(false);
  });
});
