import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccessApp } from '../../src/features/access/AccessApp';
import { ENTRY_MARK } from '../../src/features/access/LoginPage';
import { currentKey, mainMenu } from '../../src/features/access/menu';
import * as navigation from '../../src/features/access/navigation';
import { ResidentCareSection } from '../../src/features/care/assignments/ResidentCareSection';
import { clearDrafts } from '../../src/features/care/routine/drafts';
import { RoutinePage } from '../../src/features/care/routine/RoutinePage';
import type { RoutineDay, TaskDetail, TaskRow } from '../../src/features/care/routine/types';
import type { CareField } from '../../src/features/care/types';
import { approvedSiteFixture } from '../contracts/fixtures/001-landing';
import { mockFetch } from './access-helpers';

// 012 (telas): menu e entrada, lista e filtros, iniciar/concluir com alerta, recusa por reserva,
// clicar fora guarda o rascunho, Não realizado "Outro", correção e registros na aba.

const TEMP: CareField = {
  key: 'temperature',
  label: 'Temperatura',
  type: 'decimal',
  unit: '°C',
  group: null,
  required: true,
  min: 35,
  max: 36.9,
  options: [],
};

const row = (extra: Partial<TaskRow> = {}): TaskRow => ({
  id: 'task-1',
  date: '2026-12-09',
  time: '10:00',
  resident: { id: 'r-1', name: 'Maria Fictícia' },
  assignmentId: 'a-1',
  kind: 'scheduled',
  template: { id: 't-1', name: 'Sinais vitais', version: 1 },
  title: null,
  period: 'Todos os dias às 10:00',
  notes: null,
  status: 'pending',
  alert: false,
  lateRecord: false,
  holder: null,
  mine: false,
  canStart: true,
  addedBy: null,
  cancelReason: null,
  ...extra,
});

const PERMS = {
  canStart: false,
  canComplete: false,
  canSkip: false,
  canRelease: false,
  canCorrect: false,
  canUndoSkip: false,
  canCancel: false,
};

const detail = (extra: Partial<TaskDetail> = {}): TaskDetail => ({
  ...row(),
  id: 'task-1',
  version: 1,
  fields: [TEMP],
  record: null,
  skip: null,
  corrections: [],
  permissions: { ...PERMS, canStart: true, canComplete: true, canSkip: true },
  ...extra,
});

const reserved = (extra: Partial<TaskDetail> = {}) =>
  detail({
    status: 'in_progress',
    mine: true,
    holder: { name: 'Ana Cuidadora', since: '2026-12-09T09:00' },
    permissions: { ...PERMS, canStart: true, canComplete: true, canSkip: true },
    ...extra,
  });

const day = (tasks: TaskRow[], extra: Partial<RoutineDay> = {}): RoutineDay => ({
  date: '2026-12-09',
  today: '2026-12-09',
  forecast: false,
  tasks,
  counts: { pending: 1, late: 1, inProgress: 0, done: 1, skipped: 0, cancelled: 0 },
  pause: null,
  notGenerated: false,
  canPause: false,
  permissions: { canRelease: false, canAssign: false },
  ...extra,
});

const bodyOf = (init?: RequestInit) => JSON.parse(String(init?.body ?? '{}'));
const posts = (calls: Array<{ url: string; init?: RequestInit }>, end: string) =>
  calls.filter((c) => c.init?.method === 'POST' && c.url.endsWith(end));

beforeEach(() => {
  clearDrafts();
  vi.spyOn(navigation, 'replaceTo').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('menu e entrada (D-010)', () => {
  it('Rotina só com o módulo ligado, logo depois de Visão geral', () => {
    const on = mainMenu('cuidador', true, true).map((i) => i.label);
    expect(on.slice(0, 3)).toEqual(['Visão geral', 'Rotina', 'Residentes']);
    expect(mainMenu('cuidador', true, false).map((i) => i.label)).not.toContain('Rotina');
    expect(currentKey('/app/rotina')).toBe('routine');
  });

  it('o cuidador vindo do login vai para a Rotina uma vez; sem a marca fica na Visão geral', async () => {
    const session = {
      username: 'ana',
      name: 'Ana Cuidadora',
      role: 'cuidador',
      mustChangePassword: false,
      modules: { care: true },
    };
    mockFetch((url) => {
      if (url === '/api/access/me') return { body: session };
      if (url.startsWith('/api/care/routine')) return { body: day([]) };
      return { body: { residents: [], active: 0 } };
    });
    window.sessionStorage.setItem(ENTRY_MARK, '1');
    window.history.replaceState(null, '', '/app');
    render(<AccessApp site={approvedSiteFixture()} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Rotina' })).toBeTruthy();
    expect(window.location.pathname).toBe('/app/rotina');
    expect(window.sessionStorage.getItem(ENTRY_MARK)).toBeNull();
    cleanup();

    window.history.replaceState(null, '', '/app');
    render(<AccessApp site={approvedSiteFixture()} />);
    await waitFor(() => expect(screen.getAllByText(/Visão geral/).length).toBeGreaterThan(0));
    expect(window.location.pathname).toBe('/app');
  });
});

describe('Rotina', () => {
  it('lista, contadores, filtro e estado vazio só com atalho para quem associa', async () => {
    const tasks = [
      row(),
      row({ id: 'task-2', time: '07:00', status: 'late', resident: { id: 'r-2', name: 'João' } }),
      row({ id: 'task-3', time: '08:00', status: 'done', alert: true, canStart: false }),
    ];
    mockFetch(() => ({ body: day(tasks) }));
    render(<RoutinePage go={() => {}} />);
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    expect(screen.getByLabelText('Resumo do dia').textContent).toContain('1 atrasados');
    expect(screen.getByRole('button', { name: 'Ver registro · Sinais vitais · Maria Fictícia · 08:00' }));
    fireEvent.change(screen.getByLabelText('Mostrar'), { target: { value: 'alert' } });
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2);
    fireEvent.change(screen.getByLabelText('Mostrar'), { target: { value: 'cancelled' } });
    expect(screen.getByText('Nenhum atendimento neste filtro')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Programar cuidado' })).toBeNull();
  });

  it('iniciar reserva, mostra o alerta da faixa e conclui', async () => {
    const { calls } = mockFetch((url, init) => {
      if (url.startsWith('/api/care/routine')) return { body: day([row()]) };
      if (url.endsWith('/start')) return { body: { task: reserved() } };
      if (url.endsWith('/complete')) {
        return { body: { task: detail({ status: 'done', permissions: PERMS }) } };
      }
      if (init?.method !== 'POST') return { body: { task: detail() } };
      return { body: {} };
    });
    render(<RoutinePage go={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Iniciar ·/ }));
    const input = await screen.findByLabelText(/Temperatura/);
    fireEvent.change(input, { target: { value: '38,2' } });
    expect(screen.getByText(/Acima da faixa/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    await waitFor(() => expect(posts(calls, '/complete')).toHaveLength(1));
    expect(bodyOf(posts(calls, '/complete')[0].init).values).toEqual({ temperature: '38,2' });
    expect(await screen.findByText('Atendimento concluído.')).toBeTruthy();
  });

  it('recusa por reserva de outra pessoa não perde o que foi digitado', async () => {
    mockFetch((url, init) => {
      if (url.startsWith('/api/care/routine')) return { body: day([row()]) };
      if (url.endsWith('/start')) return { body: { task: reserved() } };
      if (url.endsWith('/complete')) {
        return {
          status: 409,
          body: { error: 'task-taken', holder: { name: 'Bruno' }, since: '2026-12-09T09:01' },
        };
      }
      if (init?.method !== 'POST') return { body: { task: detail() } };
      return { body: {} };
    });
    render(<RoutinePage go={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Iniciar ·/ }));
    fireEvent.change(await screen.findByLabelText(/Temperatura/), { target: { value: '36,5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    expect(await screen.findByText(/Em atendimento por Bruno/)).toBeTruthy();
    expect((screen.getByLabelText(/Temperatura/) as HTMLInputElement).value).toBe('36,5');
  });

  it('clicar fora libera e guarda o rascunho; ao voltar, o valor está lá', async () => {
    const { calls } = mockFetch((url, init) => {
      if (url.startsWith('/api/care/routine')) return { body: day([row()]) };
      if (url.endsWith('/start')) return { body: { task: reserved() } };
      if (url.endsWith('/release')) return { body: { task: detail() } };
      if (init?.method !== 'POST') return { body: { task: detail() } };
      return { body: {} };
    });
    const { container } = render(<RoutinePage go={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Iniciar ·/ }));
    fireEvent.change(await screen.findByLabelText(/Temperatura/), { target: { value: '36,7' } });
    fireEvent.click(container.querySelector('.care-scrim') as Element);
    await waitFor(() => expect(posts(calls, '/release')).toHaveLength(1));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Iniciar ·/ }));
    const again = (await screen.findByLabelText(/Temperatura/)) as HTMLInputElement;
    expect(again.value).toBe('36,7');
  });

  it('Não realizado "Outro" exige a observação antes de enviar', async () => {
    const { calls } = mockFetch((url, init) => {
      if (url.startsWith('/api/care/routine')) return { body: day([row()]) };
      if (url.endsWith('/start')) return { body: { task: reserved() } };
      if (init?.method !== 'POST') return { body: { task: detail() } };
      return { body: { task: detail({ status: 'skipped' }) } };
    });
    render(<RoutinePage go={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Iniciar ·/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Não realizado' }));
    fireEvent.click(screen.getByLabelText('Outro'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar não realizado' }));
    expect(await screen.findByText('Em "Outro", descreva o motivo.')).toBeTruthy();
    expect(posts(calls, '/skip')).toHaveLength(0);
  });

  it('correção envia a versão e os valores novos', async () => {
    const done = detail({
      status: 'done',
      version: 4,
      record: {
        values: { temperature: '38.2' },
        alerts: { temperature: 'high' },
        by: { name: 'Ana Cuidadora' },
        at: '2026-12-09T10:03',
        lateRecord: false,
      },
      permissions: { ...PERMS, canCorrect: true },
    });
    const { calls } = mockFetch((url, init) => {
      if (url.startsWith('/api/care/routine')) {
        return { body: day([row({ status: 'done', canStart: false, alert: true })]) };
      }
      if (url.endsWith('/correct')) return { body: { task: done } };
      if (init?.method !== 'POST') return { body: { task: done } };
      return { body: {} };
    });
    render(<RoutinePage go={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Ver registro ·/ }));
    expect(await screen.findByText(/1 parâmetro fora da faixa/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Corrigir' }));
    const input = (await screen.findByLabelText(/Temperatura/)) as HTMLInputElement;
    expect(input.value).toBe('38,2');
    fireEvent.change(input, { target: { value: '36,2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar correção' }));
    await waitFor(() => expect(posts(calls, '/correct')).toHaveLength(1));
    const body = bodyOf(posts(calls, '/correct')[0].init);
    expect(body.version).toBe(4);
    expect(body.values).toEqual({ temperature: '36,2' });
  });

  it('"Incluir e registrar" fechado antes da resposta: inclui, avisa e não abre o registro', async () => {
    let answer: (value: { body: unknown }) => void = () => {};
    const { calls } = mockFetch((url, init) => {
      if (url.startsWith('/api/care/routine/options')) {
        return {
          body: {
            residents: [{ id: 'r-1', name: 'Maria Fictícia' }],
            templates: [{ id: 't-1', name: 'Sinais vitais', version: 1 }],
          },
        };
      }
      if (url.startsWith('/api/care/routine')) return { body: day([]) };
      if (init?.method === 'POST' && url.endsWith('/api/care/tasks')) {
        return new Promise((resolve) => {
          answer = resolve;
        });
      }
      return { body: { task: reserved() } };
    });
    render(<RoutinePage go={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Incluir atividade' }));
    const add = await screen.findByRole('dialog', { name: 'Incluir atividade' });
    const send = within(add).getByRole('button', { name: 'Incluir e registrar' });
    await waitFor(() => expect((send as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(send);
    await waitFor(() => expect(posts(calls, '/api/care/tasks')).toHaveLength(1));
    fireEvent.keyDown(add, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    answer({ body: { task: reserved({ kind: 'adhoc', date: '2026-12-09', time: '09:00' }) } });
    expect(await screen.findByText('Atividade incluída: quarta, 09/12/2026 às 09:00.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('o gestor vê "Pausar"; com a pausa ativa, a faixa e "Retomar"', async () => {
    const pause = {
      active: true,
      since: '2026-12-09T09:00',
      by: { name: 'Gestora Fictícia' },
      reason: 'Manutenção',
      resumeOn: null,
    };
    mockFetch(() => ({ body: day([], { canPause: true, pause }) }));
    render(<RoutinePage go={() => {}} />);
    expect(await screen.findByText(/Rotina pausada desde 09:00 por Gestora Fictícia/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retomar a Rotina' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pausar a Rotina' })).toBeNull();
  });
});

describe('Rotina compacta (ad-hoc 2026-12-10, protótipo rotina-compacta)', () => {
  const tasks = () => [
    row({ status: 'done', alert: true, lateRecord: true, canStart: false }),
    row({
      id: 'task-2',
      time: '11:00',
      status: 'in_progress',
      holder: { name: 'Bia Cuidadora', since: '2026-12-09T10:50' },
      canStart: false,
    }),
    row({
      id: 'task-3',
      time: '12:00',
      kind: 'adhoc',
      assignmentId: null,
      period: null,
      addedBy: { name: 'Carla Enfermeira' },
    }),
  ];

  it('no PC: coluna Situação com bolinhas que têm o texto completo; sem a coluna Período', async () => {
    mockFetch(() => ({ body: day(tasks()) }));
    render(<RoutinePage go={() => {}} />);
    const table = await screen.findByRole('table');
    const heads = within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent);
    expect(heads).toEqual(['Horário', 'Residente', 'Cuidado', 'Situação', 'Ação']);
    expect(within(table).queryByText('Todos os dias às 10:00')).toBeNull();
    for (const name of [
      'Concluído: registrado depois',
      'Com alerta: valor fora da faixa',
      /^Em atendimento: por Bia Cuidadora desde/,
      'Pendente',
      'Pontual · incluída por Carla Enfermeira',
    ]) {
      const dot = within(table).getByRole('img', { name });
      expect(dot.getAttribute('tabindex')).toBe('0'); // Tab ou toque mostram a dica
    }
    expect(screen.getByRole('list', { name: 'Legenda das situações' }).textContent).toContain(
      'Fora da faixa',
    );
  });

  it('no celular: bolinhas embaixo do horário e sem a coluna Situação', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: /max-width/.test(query),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    mockFetch(() => ({ body: day(tasks()) }));
    render(<RoutinePage go={() => {}} />);
    const table = await screen.findByRole('table');
    expect(within(table).queryByRole('columnheader', { name: 'Situação' })).toBeNull();
    const first = within(table).getAllByRole('row')[1];
    const time = first.querySelector('td');
    expect(time?.textContent).toContain('10:00');
    expect(within(time as HTMLElement).getByRole('img', { name: 'Concluído: registrado depois' }));
  });
});

describe('observações da associação na Rotina (ad-hoc 2026-12-10)', () => {
  it('marca na linha e quadro no popup só com texto; nunca na cancelada', async () => {
    const NOTE = 'Aferir sentado, depois de 5 min de repouso.';
    const held = { name: 'Bia Cuidadora', since: '2026-12-09T09:00' };
    const tasks = [
      row({ status: 'in_progress', holder: held, canStart: false, notes: NOTE }),
      row({ id: 'task-2', time: '11:00', resident: { id: 'r-2', name: 'João' } }),
      row({ id: 'task-3', time: '12:00', status: 'cancelled', canStart: false, notes: NOTE }),
    ];
    mockFetch((url) => {
      if (url.startsWith('/api/care/routine')) return { body: day(tasks) };
      if (url.endsWith('/task-3')) return { body: { task: detail({ ...tasks[2], id: 'task-3', permissions: PERMS }) } };
      return { body: { task: detail({ ...tasks[0], id: 'task-1', permissions: PERMS }) } };
    });
    render(<RoutinePage go={() => {}} />);
    const table = await screen.findByRole('table');
    expect(within(table).getAllByText('Observações')).toHaveLength(2); // a linha sem texto não tem marca
    fireEvent.click(screen.getByRole('button', { name: /^Ver reserva ·.*10:00/ }));
    const note = await screen.findByRole('note');
    expect(note.textContent).toContain('Observações do cuidado');
    expect(note.textContent).toContain(NOTE);
    expect(screen.getByText(/Em atendimento por Bia Cuidadora/)).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: /^Ver detalhes ·.*12:00/ }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.queryByRole('note')).toBeNull();
  });
});

describe('registros na aba Cuidados (US7)', () => {
  it('mostra os registros e pagina com "Ver mais registros"', async () => {
    const record = (taskId: string, extra = {}) => ({
      taskId,
      date: '2026-12-09',
      time: '07:00',
      kind: 'scheduled',
      template: { id: 't-1', name: 'Sinais vitais', version: 1 },
      title: null,
      status: 'done',
      alert: false,
      alerts: {},
      by: { name: 'Ana Cuidadora' },
      at: '2026-12-09T07:06',
      lateRecord: false,
      skip: null,
      ...extra,
    });
    const { calls } = mockFetch((url) => {
      if (url.includes('/records?before=c1')) {
        return {
          body: {
            records: [record('x2', { status: 'skipped', skip: { reason: 'asleep', note: null } })],
            next: null,
          },
        };
      }
      if (url.includes('/records')) return { body: { records: [record('x1')], next: 'c1' } };
      return { body: { assignments: [], permissions: { canEdit: false } } };
    });
    render(
      <ResidentCareSection residentId="r-1" residentName="Maria Fictícia" archived={false} go={() => {}} />,
    );
    expect(await screen.findByText('Concluído')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver mais registros' }));
    expect(await screen.findByText(/Dormindo/)).toBeTruthy();
    expect(calls.some((c) => c.url.includes('before=c1'))).toBe(true);
    expect(screen.queryByRole('button', { name: 'Ver mais registros' })).toBeNull();
  });
});
