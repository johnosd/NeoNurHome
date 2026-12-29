import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RoutinePage } from '../../src/features/care/routine/RoutinePage';
import type { DoseBlock, RoutineDay, TaskRow } from '../../src/features/care/routine/types';
import type { AdministrationView, DoseView } from '../../src/features/medication/types';
import { mockFetch } from './access-helpers';

// 017 (US2): linha de dose na Rotina (PC e celular), registrar Sim/Não, bloqueio por via,
// correção e reserva liberada ao fechar.

const block = (extra: Partial<DoseBlock> = {}): DoseBlock => ({
  id: 'm-1',
  name: 'Losartana potássica',
  strength: '50 mg',
  dose: '1 comprimido',
  route: 'oral',
  form: 'comprimido',
  nurseOnly: false,
  mayRecord: true,
  note: null,
  ...extra,
});

const row = (extra: Partial<TaskRow> = {}): TaskRow => ({
  id: 'd-1',
  date: '2026-12-09',
  time: '10:00',
  resident: { id: 'r-1', name: 'Maria Fictícia' },
  assignmentId: null,
  kind: 'medication',
  medication: block(),
  template: null,
  title: null,
  period: null,
  notes: null,
  taskNote: null,
  status: 'late',
  alert: false,
  lateRecord: false,
  holder: null,
  mine: false,
  canStart: true,
  addedBy: null,
  cancelReason: null,
  ...extra,
});

const day = (tasks: TaskRow[]): RoutineDay => ({
  date: '2026-12-09',
  today: '2026-12-09',
  forecast: false,
  tasks,
  counts: { pending: 0, late: 1, inProgress: 0, done: 0, skipped: 0, cancelled: 0 },
  pause: null,
  notGenerated: false,
  canPause: false,
  permissions: { canRelease: false, canAssign: false },
});

const PERMS = {
  mayRecord: true,
  canStart: true,
  canRecord: true,
  canCorrect: false,
  canRelease: false,
};

const dose = (extra: Partial<DoseView> = {}): DoseView => ({
  taskId: 'd-1',
  date: '2026-12-09',
  time: '10:00',
  status: 'late',
  version: 1,
  resident: { id: 'r-1', name: 'Maria Fictícia', photo: null, room: '8' },
  medication: {
    id: 'm-1',
    name: 'Losartana potássica',
    strength: '50 mg',
    form: 'comprimido',
    route: 'oral',
    dose: '1 comprimido',
    guidance: 'Aferir a pressão antes.',
    nurseOnly: false,
  },
  holder: null,
  mine: false,
  record: null,
  previous: [],
  permissions: PERMS,
  ...extra,
});

const reserved = () =>
  dose({ status: 'in_progress', mine: true, holder: { name: 'Ana', since: '2026-12-09T10:40' } });

const administration = (extra: Partial<AdministrationView> = {}): AdministrationView => ({
  id: 'a-1',
  medicationId: 'm-1',
  taskId: 'd-1',
  outcome: 'given',
  note: null,
  by: { name: 'Ana Cuidadora' },
  at: '2026-12-09T10:05',
  givenAt: '2026-12-09T10:05',
  scheduledAt: '2026-12-09T10:00',
  snapshot: {
    name: 'Losartana potássica',
    strength: '50 mg',
    form: 'comprimido',
    route: 'oral',
    dose: '1 comprimido',
  },
  corrected: false,
  ...extra,
});

/** A API da Rotina e da dose; `current` é o que o `GET` da dose devolve agora. */
function server(rows: TaskRow[], current: () => DoseView) {
  return mockFetch((url, init) => {
    if (url.startsWith('/api/care/routine')) return { body: day(rows) };
    if (url === '/api/care/tasks/d-1/start') return { body: { task: {} } };
    if (url === '/api/care/tasks/d-1/leave') return { body: { task: {} } };
    if (url === '/api/medication/doses/d-1') return { body: { dose: current() } };
    if (init?.method === 'POST' && url.endsWith('/record')) return { body: { dose: current() } };
    if (init?.method === 'POST' && url.endsWith('/correct')) {
      return { body: { administration: administration(), dose: current() } };
    }
    return { status: 404, body: { error: 'not-found' } };
  });
}

const sent = (calls: Array<{ url: string; init?: RequestInit }>, end: string) =>
  calls
    .filter((c) => c.init?.method === 'POST' && c.url.endsWith(end))
    .map((c) => JSON.parse(String(c.init?.body ?? '{}')));

const NAME = 'Losartana potássica 50 mg · Maria Fictícia · 10:00';
const mobileWidth = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: /max-width/.test(query),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('linha de dose na Rotina (FR-016)', () => {
  it('PC: nome, etiquetas, dose e via; "Administrou" reserva e registra o Sim', async () => {
    let current = dose();
    const { calls } = server([row({ medication: block({ nurseOnly: true }) })], () => current);
    render(<RoutinePage go={() => {}} />);
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Losartana potássica 50 mg')).toBeTruthy();
    expect(within(table).getByText('Medicamento')).toBeTruthy();
    expect(within(table).getByText('Enfermagem')).toBeTruthy();
    expect(within(table).getByText('1 comprimido · oral')).toBeTruthy();

    current = reserved();
    fireEvent.click(within(table).getByRole('button', { name: `Administrou · ${NAME}` }));
    const dialog = await screen.findByRole('dialog', { name: 'Registrar dose' });
    expect(within(dialog).getByText(/Acomodação 8/)).toBeTruthy();
    expect(within(dialog).getByText('Aferir a pressão antes.', { exact: false })).toBeTruthy();
    expect((within(dialog).getByRole('radio', { name: 'Sim' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sent(calls, '/record')).toMatchObject([{ administered: true, note: null }]);
    expect(screen.getByText('Dose registrada.')).toBeTruthy();
    expect(sent(calls, '/leave')).toEqual([]); // registrada: nada a liberar
  });

  it('o "Não" exige a observação', async () => {
    const { calls } = server([row()], reserved);
    render(<RoutinePage go={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: `Não administrou · ${NAME}` }));
    const dialog = await screen.findByRole('dialog', { name: 'Registrar dose' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(within(dialog).getByText('Escolha o motivo.')).toBeTruthy(); // 020
    fireEvent.click(within(dialog).getByRole('button', { name: 'Recusou' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(within(dialog).getByText('Conte por que a dose não foi dada.')).toBeTruthy();
    expect(sent(calls, '/record')).toEqual([]);
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: ' Recusou ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(sent(calls, '/record')).toHaveLength(1));
    expect(sent(calls, '/record')[0]).toMatchObject({ administered: false, reason: 'refused', note: 'Recusou' });
  });

  it('fechar sem registrar libera a reserva', async () => {
    const { calls } = server([row()], reserved);
    render(<RoutinePage go={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: `Administrou · ${NAME}` }));
    const dialog = await screen.findByRole('dialog', { name: 'Registrar dose' });
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(sent(calls, '/leave')).toHaveLength(1));
    expect(sent(calls, '/record')).toEqual([]);
  });

  it('via restrita: o cuidador vê o bloqueio no lugar das ações', async () => {
    const restricted = block({ route: 'subcutanea', nurseOnly: true, mayRecord: false });
    server([row({ medication: restricted, canStart: false })], () => dose());
    render(<RoutinePage go={() => {}} />);
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Só enfermagem ou gestor registram esta dose')).toBeTruthy();
    expect(within(table).queryByRole('button', { name: /Administrou/ })).toBeNull();
  });

  it('registrada: mostra o registro, os anteriores e corrige', async () => {
    const done = dose({
      status: 'done',
      record: administration({ note: 'Com suco', corrected: true }),
      previous: [administration({ id: 'a-0', outcome: 'not_given', note: 'Dormindo' })],
      permissions: { ...PERMS, canStart: false, canRecord: false, canCorrect: true },
    });
    const { calls } = server([row({ status: 'done', canStart: false })], () => done);
    render(<RoutinePage go={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: `Ver registro · ${NAME}` }));
    const dialog = await screen.findByRole('dialog', { name: 'Registro da dose' });
    expect(within(dialog).getByText('Administrado')).toBeTruthy();
    expect(within(dialog).getByText(/Não administrado · Motivo não informado \(registro anterior\) · Ana Cuidadora · Dormindo/)).toBeTruthy();
    expect(sent(calls, '/start')).toEqual([]); // ver não reserva
    fireEvent.click(within(dialog).getByRole('button', { name: 'Corrigir' }));
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Não' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ausente' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar correção' }));
    await waitFor(() => expect(sent(calls, '/correct')).toHaveLength(1));
    expect(sent(calls, '/correct')[0]).toMatchObject({ administered: false, note: 'Com suco' });
  });

  it('celular: expandir a linha mostra "Não administrou" e "Administrou"', async () => {
    mobileWidth();
    server([row()], reserved);
    render(<RoutinePage go={() => {}} />);
    const line = await screen.findByRole('button', { name: /Losartana potássica 50 mg/ });
    expect(line.getAttribute('aria-label')).toContain('Medicamento · 1 comprimido · oral');
    fireEvent.click(line);
    expect(screen.getByRole('button', { name: `Não administrou · ${NAME}` })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: `Administrou · ${NAME}` }));
    expect(await screen.findByRole('dialog', { name: 'Registrar dose' })).toBeTruthy();
  });
});
