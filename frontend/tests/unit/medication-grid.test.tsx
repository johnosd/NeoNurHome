import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GridPage } from '../../src/features/medication/GridPage';
import type { GridCell, GridView } from '../../src/features/medication/types';
import { mockFetch } from './access-helpers';

// 017 (US5): grade do mês — marcas por célula, "se necessário", troca de mês e correção.

const RID = '22222222-2222-4222-8222-222222222222';
const cells = (marks: Record<number, Partial<GridCell>>): GridCell[] =>
  Array.from({ length: 31 }, (_, i) => ({ day: i + 1, mark: 'none', ...marks[i + 1] }));

const entry = {
  id: 'a1',
  medicationId: 'm2',
  taskId: null,
  outcome: 'given' as const,
  note: 'Febre',
  by: { name: 'Ana Souza' },
  at: '2026-12-08T09:00',
  givenAt: '2026-12-08T09:00',
  scheduledAt: null,
  snapshot: { name: 'Dipirona', strength: '500 mg', form: 'comprimido', route: 'oral', dose: '1 comprimido' },
  corrected: false,
  canCorrect: true,
};

const view = (month: string): GridView => ({
  month,
  days: 31,
  today: '2026-12-12',
  resident: { id: RID, name: 'Maria Fictícia Souza', photo: null, room: '8' },
  rows: [
    {
      medicationId: 'm1',
      name: 'Losartana potássica',
      strength: '50 mg',
      dose: '1 comprimido',
      kind: 'scheduled',
      time: '08:00',
      ended: false,
      endsOn: null,
      cells: cells({
        5: { mark: 'given', taskId: 't5' },
        6: { mark: 'not_given', taskId: 't6' },
        12: { mark: 'late', taskId: 't12' },
        13: { mark: 'pending' },
      }),
    },
    {
      medicationId: 'm2',
      name: 'Dipirona',
      strength: '500 mg',
      dose: '1 comprimido',
      kind: 'prn',
      time: null,
      ended: false,
      endsOn: null,
      cells: cells({ 8: { count: 1, entries: [entry] } }),
    },
  ],
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('grade do mês (US5)', () => {
  it('mostra as marcas, o "se necessário" e troca de mês', async () => {
    const { calls } = mockFetch((url) => ({
      body: view(url.endsWith('month=2026-11') ? '2026-11' : '2026-12'),
    }));
    render(<GridPage residentId={RID} go={vi.fn()} />);
    const row = 'Losartana potássica 50 mg, 08:00';
    expect((await screen.findByRole('button', { name: `${row}, 05/12: Administrado` })).textContent).toBe('✓');
    expect(screen.getByRole('button', { name: `${row}, 06/12: Não administrado` }).textContent).toBe('✗');
    expect(screen.getByRole('button', { name: `${row}, 12/12: Atrasado` }).textContent).toBe('!');
    expect(screen.queryByRole('button', { name: new RegExp(`${row}, 13/12`) })).toBeNull();
    expect(screen.getByRole('button', { name: 'Dipirona 500 mg, se necessário, 08/12: 1 dose' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Medicamentos de Maria/ }).getAttribute('href')).toBe(
      `/app/residentes/${RID}?aba=medicamentos`,
    );
    fireEvent.change(screen.getByLabelText('Mês'), { target: { value: '2026-11' } });
    await waitFor(() =>
      expect(calls.at(-1)?.url).toBe(`/api/medication/residents/${RID}/grid?month=2026-11`),
    );
  });

  it('o dia "se necessário" lista os registros e corrige', async () => {
    const { calls } = mockFetch((_url, init) => {
      if ((init?.method ?? 'GET') === 'POST') return { body: { administration: {}, dose: null } };
      return { body: view('2026-12') };
    });
    render(<GridPage residentId={RID} go={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /Dipirona 500 mg, se necessário, 08\/12/ }));
    const day = await screen.findByRole('dialog', { name: 'Dipirona 500 mg em 08/12/2026' });
    expect(within(day).getByText('Febre')).toBeTruthy();
    fireEvent.click(within(day).getByRole('button', { name: 'Corrigir' }));
    const dialog = await screen.findByRole('dialog', { name: 'Corrigir dose (se necessário)' });
    fireEvent.click(within(dialog).getByLabelText('Não'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Recusou' })); // 020
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar correção' }));
    await waitFor(() => expect(screen.getByText('Correção salva.')).toBeTruthy());
    const post = calls.find((c) => c.init?.method === 'POST');
    expect(post?.url).toBe('/api/medication/administrations/a1/correct');
    expect(JSON.parse(String(post?.init?.body))).toMatchObject({ administered: false, note: 'Febre' });
  });
});