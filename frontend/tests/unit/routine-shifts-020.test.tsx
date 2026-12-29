import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RoutinePage } from '../../src/features/care/routine/RoutinePage';
import type { RoutineDay, TaskRow } from '../../src/features/care/routine/types';
import { mockFetch } from './access-helpers';

// 020 (US4): a Rotina agrupada por plantão no PC e no celular; sem plantões, como antes.

const row = (id: string, time: string, shift?: TaskRow['shift']) =>
  ({
    id,
    date: '2026-12-23',
    time,
    kind: 'scheduled',
    status: 'pending',
    resident: { id: 'r1', name: 'Maria Fictícia', photo: null },
    template: { id: 't1', name: `Banho ${id}`, version: 1 },
    alert: false,
    lateRecord: false,
    holder: null,
    mine: false,
    canStart: true,
    ...(shift ? { shift } : {}),
  }) as unknown as TaskRow;

const day = (grouped: boolean) =>
  ({
    date: '2026-12-23',
    today: '2026-12-23',
    forecast: false,
    tasks: [
      row('1', '02:00', grouped ? { key: 's2', day: '2026-12-22' } : undefined),
      row('2', '08:00', grouped ? { key: 's1', day: '2026-12-23' } : undefined),
    ],
    counts: { pending: 2, late: 0, inProgress: 0, done: 0, skipped: 0, cancelled: 0 },
    pause: null,
    notGenerated: false,
    canPause: false,
    permissions: { canRelease: true, canAssign: true },
    shifts: grouped
      ? [
          { key: 's1', name: 'Diurno', start: '07:00', end: '19:00' },
          { key: 's2', name: 'Noturno', start: '19:00', end: '07:00' },
        ]
      : [],
  }) as RoutineDay;

const narrow = (matches: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matches && query.includes('max-width'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('020 · Rotina por plantão', () => {
  it('no PC, linhas de título na tabela, o noturno de ontem primeiro', async () => {
    mockFetch(() => ({ body: day(true) }));
    render(<RoutinePage go={vi.fn()} />);
    const table = await screen.findByRole('table');
    const titles = within(table)
      .getAllByRole('rowheader')
      .concat(within(table).queryAllByRole('columnheader'))
      .map((cell) => cell.textContent ?? '')
      .filter((text) => text.includes('atendimento'));
    expect(titles).toEqual([
      'Noturno de 22/12 · até 07:001 atendimento',
      'Diurno · 07:00–19:001 atendimento',
    ]);
    expect(screen.getByText(/Grupos pelos plantões/)).toBeTruthy();
  });

  it('no celular, as seções são os plantões', async () => {
    narrow(true);
    mockFetch(() => ({ body: day(true) }));
    render(<RoutinePage go={vi.fn()} />);
    const headings = await screen.findAllByRole('heading', { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual([
      'Noturno de 22/12 · até 07:00',
      'Diurno · 07:00–19:00',
    ]);
  });

  it('sem plantões, Manhã/Tarde/Noite no celular e nenhuma linha de título no PC', async () => {
    narrow(true);
    mockFetch(() => ({ body: day(false) }));
    const first = render(<RoutinePage go={vi.fn()} />);
    const headings = await screen.findAllByRole('heading', { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual(['Manhã']);
    first.unmount();
    narrow(false);
    render(<RoutinePage go={vi.fn()} />);
    const table = await screen.findByRole('table');
    expect(table.querySelector('.rt-group')).toBeNull();
    expect(table.querySelectorAll('tbody')).toHaveLength(1);
  });
});
