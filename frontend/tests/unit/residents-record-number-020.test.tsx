import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResidentsListPage } from '../../src/features/residents/ResidentsListPage';
import { mockFetch } from './access-helpers';

// 020 (US2): prontuário nos cards, na lista e na busca (número exato).

const list = {
  residents: [
    { id: 'a', recordNumber: 17, name: 'Maria Fictícia', archived: false, photo: null },
    { id: 'b', recordNumber: 1, name: 'Joaquim Fictício', archived: false, photo: null },
    { id: 'c', recordNumber: 23, name: 'Helena Fictícia', archived: false, photo: null },
  ],
  permissions: { canCreate: false },
  hidden: [],
};

const shown = () => screen.queryAllByRole('heading', { level: 2 }).map((h) => h.textContent);

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('020 · prontuário', () => {
  it('aparece no card e a busca por número acha só o exato', async () => {
    mockFetch(() => ({ body: list }));
    render(<ResidentsListPage go={() => undefined} />);
    expect(await screen.findByText('Prontuário 17')).toBeTruthy();
    const search = screen.getByLabelText('Buscar por nome ou prontuário');
    fireEvent.change(search, { target: { value: '17' } });
    expect(shown()).toEqual(['Maria Fictícia']);
    fireEvent.change(search, { target: { value: '1' } });
    expect(shown()).toEqual(['Joaquim Fictício']);
    fireEvent.change(search, { target: { value: 'helena' } });
    expect(shown()).toEqual(['Helena Fictícia']);
  });

  it('a lista tem a coluna "Nº"', async () => {
    window.localStorage.setItem('neonur.residentes.exibicao', 'list');
    mockFetch(() => ({ body: list }));
    render(<ResidentsListPage go={() => undefined} />);
    expect(await screen.findByRole('columnheader', { name: 'Nº' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: '23' })).toBeTruthy();
  });

  it('no celular o número abre a linha de dados', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: /max-width/.test(query),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    mockFetch(() => ({ body: list }));
    render(<ResidentsListPage go={() => undefined} />);
    expect(await screen.findByText('Prontuário 23')).toBeTruthy();
  });
});
