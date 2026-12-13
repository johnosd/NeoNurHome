import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { describeLog } from '../../src/features/access/logText';
import type { LogEventView } from '../../src/features/access/types';
import { readTypeFilter } from '../../src/features/care/routine/query';
import { RoutinePage } from '../../src/features/care/routine/RoutinePage';
import type { RoutineDay, TaskRow } from '../../src/features/care/routine/types';
import { mockFetch } from './access-helpers';

// 017 (US6): filtro "Tipo" da Rotina (só com a medicação ligada) e textos dos Logs.

const row = (id: string, extra: Partial<TaskRow> = {}): TaskRow => ({
  id,
  date: '2026-12-07',
  time: '08:00',
  kind: 'scheduled',
  status: 'pending',
  resident: { id: 'r1', name: 'Maria Fictícia', photo: null, room: null },
  template: { id: 't1', name: 'Banho', version: 1 },
  alert: false,
  lateRecord: false,
  holder: null,
  mine: false,
  canStart: true,
  ...extra,
} as TaskRow);

const DOSE = row('2', {
  kind: 'medication',
  status: 'late',
  template: null as unknown as TaskRow['template'],
  medication: {
    id: 'm1',
    name: 'Losartana potássica',
    strength: '50 mg',
    dose: '1 comprimido',
    route: 'oral',
    form: 'comprimido',
    nurseOnly: false,
    mayRecord: true,
    note: null,
  },
});

const DAY: RoutineDay = {
  date: '2026-12-07',
  today: '2026-12-07',
  forecast: false,
  tasks: [row('1'), DOSE],
  counts: { pending: 1, late: 1, inProgress: 0, done: 0, skipped: 0, cancelled: 0 },
  pause: null,
  notGenerated: false,
  canPause: false,
  permissions: { canRelease: true, canAssign: true },
} as RoutineDay;

beforeEach(() => {
  mockFetch(() => ({ body: DAY }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

const summary = () => screen.getByRole('list', { name: 'Resumo do dia' }).textContent;

describe('filtro Tipo (US6)', () => {
  it('lê ?tipo= válido e ignora o resto', () => {
    expect(readTypeFilter('?tipo=medicamentos')).toBe('medication');
    expect(readTypeFilter('?tipo=cuidados')).toBe('care');
    expect(readTypeFilter('?tipo=outro')).toBe('all');
  });

  it('filtra a lista e o resumo', async () => {
    render(<RoutinePage go={vi.fn()} medicationOn />);
    const select = await screen.findByLabelText('Tipo');
    expect(summary()).toContain('1 pendentes');
    fireEvent.change(select, { target: { value: 'medication' } });
    expect(summary()).toContain('0 pendentes');
    expect(summary()).toContain('1 atrasados');
    const table = screen.getByRole('table');
    expect(within(table).getByText(/Losartana potássica 50 mg/)).toBeTruthy();
    expect(within(table).queryByText('Banho')).toBeNull();
    fireEvent.change(select, { target: { value: 'care' } });
    expect(within(screen.getByRole('table')).queryByText(/Losartana/)).toBeNull();
  });

  it('abre já filtrada pela URL e, sem a medicação, não há filtro', async () => {
    window.history.replaceState(null, '', '/app/rotina?tipo=medicamentos');
    const first = render(<RoutinePage go={vi.fn()} medicationOn />);
    expect(((await screen.findByLabelText('Tipo')) as HTMLSelectElement).value).toBe('medication');
    first.unmount();
    render(<RoutinePage go={vi.fn()} />);
    await screen.findByRole('table');
    expect(screen.queryByLabelText('Tipo')).toBeNull();
    expect(within(screen.getByRole('table')).getByText('Banho')).toBeTruthy();
  });

  it('os Logs dão texto aos 12 eventos da medicação', () => {
    const types = [
      'medication_created',
      'medication_updated',
      'medication_replaced',
      'medication_ended',
      'medication_routine_on',
      'medication_routine_off',
      'prescription_added',
      'prescription_updated',
      'prescription_deleted',
      'dose_recorded',
      'dose_corrected',
      'prn_recorded',
    ];
    const titles = types.map(
      (type) =>
        describeLog({ kind: 'care', type, template: { name: 'X' }, detail: {} } as unknown as LogEventView)
          .title,
    );
    expect(titles.filter((t) => t.startsWith('Alterou o cuidado'))).toEqual([]);
    expect(new Set(titles).size).toBe(12);
  });
});