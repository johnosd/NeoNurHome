import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HomePage } from '../../src/features/access/HomePage';
import { mockFetch } from './access-helpers';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const list = (names: string[], canCreate = true) => ({
  body: {
    residents: names.map((name, i) => ({ id: `r${i}`, name, archived: false, photo: null })),
    permissions: { canCreate },
    hidden: [],
  },
});

const total = () => screen.getByText('Residentes ativos').parentElement?.textContent;

describe('Visão geral (009, US2)', () => {
  it('falha ao carregar o total: botões continuam e "Tentar novamente" recupera (FR-016)', async () => {
    let offline = true;
    mockFetch(() => (offline ? new TypeError('offline') : list(['José Almeida'])));
    render(<HomePage profile="gestor" go={vi.fn()} notice={null} />);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Não foi possível carregar o total de residentes.',
    );
    expect(screen.getByRole('link', { name: 'Cadastrar residente' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Localizar residente' })).toBeTruthy();
    offline = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    await waitFor(() => expect(total()).toBe('1 Residentes ativos'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('falha para o cuidador: não oferece o cadastro', async () => {
    mockFetch(() => ({ status: 500, body: {} }));
    render(<HomePage profile="cuidador" go={vi.fn()} notice={null} />);
    await screen.findByRole('alert');
    expect(screen.queryByRole('link', { name: 'Cadastrar residente' })).toBeNull();
  });

  it('nenhum residente: mostra 0 e mantém o cadastro', async () => {
    mockFetch(() => list([]));
    render(<HomePage profile="enfermeiro" go={vi.fn()} notice={null} />);
    await waitFor(() => expect(total()).toBe('0 Residentes ativos'));
    expect(screen.getByRole('link', { name: 'Cadastrar residente' })).toBeTruthy();
  });

  it('não mostra nome nem foto de residente (FR-013)', async () => {
    mockFetch(() => list(['José Almeida', 'Olga Batista']));
    render(<HomePage profile="gestor" go={vi.fn()} notice={null} />);
    await waitFor(() => expect(total()).toBe('2 Residentes ativos'));
    expect(document.body.textContent).not.toMatch(/José|Olga/);
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('mostra o aviso de senha alterada e navega pelos botões', async () => {
    mockFetch(() => list([]));
    const go = vi.fn();
    render(<HomePage profile="gestor" go={go} notice="Senha alterada com sucesso." />);
    expect(screen.getByText('Senha alterada com sucesso.')).toBeTruthy();
    fireEvent.click(await screen.findByRole('link', { name: 'Cadastrar residente' }));
    fireEvent.click(screen.getByRole('link', { name: 'Localizar residente' }));
    expect(go.mock.calls).toEqual([['/app/residentes/novo'], ['/app/residentes']]);
  });

  it('residentes desligados (503): avisa a moldura; sem consulta quando já se sabe', async () => {
    const onUnavailable = vi.fn();
    const { calls } = mockFetch(() => ({ status: 503, body: { error: 'residents-unavailable' } }));
    const view = render(
      <HomePage profile="gestor" go={vi.fn()} notice={null} onUnavailable={onUnavailable} />,
    );
    await waitFor(() => expect(onUnavailable).toHaveBeenCalled());
    view.rerender(
      <HomePage profile="gestor" go={vi.fn()} notice={null} residents={false} onUnavailable={onUnavailable} />,
    );
    expect(screen.getByText('Boas-vindas à área da equipe.')).toBeTruthy();
    expect(
      screen.getByText('O cadastro de residentes ainda não está disponível neste ambiente.'),
    ).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    expect(calls).toHaveLength(1);
  });
});
