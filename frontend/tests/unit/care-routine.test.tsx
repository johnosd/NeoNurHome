import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccessApp } from '../../src/features/access/AccessApp';
import { ENTRY_MARK } from '../../src/features/access/LoginPage';
import { currentKey, mainMenu } from '../../src/features/access/menu';
import * as navigation from '../../src/features/access/navigation';
import { ResidentCareSection } from '../../src/features/care/assignments/ResidentCareSection';
import { clearDrafts } from '../../src/features/care/routine/drafts';
import { RoutinePage } from '../../src/features/care/routine/RoutinePage';
import { TaskNoteBox } from '../../src/features/care/routine/TaskNoteBox';
import { describeLog } from '../../src/features/access/logText';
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
  taskNote: null,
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
  canEditNote: false,
};

const detail = (extra: Partial<TaskDetail> = {}): TaskDetail => ({
  ...row(),
  id: 'task-1',
  version: 1,
  fields: [TEMP],
  record: null,
  skip: null,
  corrections: [],
  noteVersion: 0,
  guidance: null,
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
      if (url.endsWith('/leave')) return { body: { task: detail() } };
      if (init?.method !== 'POST') return { body: { task: detail() } };
      return { body: {} };
    });
    const { container } = render(<RoutinePage go={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Iniciar ·/ }));
    fireEvent.change(await screen.findByLabelText(/Temperatura/), { target: { value: '36,7' } });
    fireEvent.click(container.querySelector('.care-scrim') as Element);
    await waitFor(() => expect(posts(calls, '/leave')).toHaveLength(1));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Iniciar ·/ }));
    const again = (await screen.findByLabelText(/Temperatura/)) as HTMLInputElement;
    expect(again.value).toBe('36,7');
  });

  it('reserva só com o popup aberto: X, Esc e sair da página liberam; concluir não', async () => {
    const { calls } = mockFetch((url, init) => {
      if (url.startsWith('/api/care/routine')) return { body: day([row()]) };
      if (url.endsWith('/start')) return { body: { task: reserved() } };
      if (url.endsWith('/leave')) return { body: { task: detail() } };
      if (url.endsWith('/complete')) {
        return { body: { task: detail({ status: 'done', permissions: PERMS }) } };
      }
      if (init?.method !== 'POST') return { body: { task: detail() } };
      return { body: {} };
    });
    render(<RoutinePage go={() => {}} />);
    const open = async () => {
      fireEvent.click(await screen.findByRole('button', { name: /^Iniciar ·/ }));
      return screen.findByRole('button', { name: 'Fechar (libera o horário)' });
    };
    fireEvent.click(await open()); // X
    await waitFor(() => expect(posts(calls, '/leave')).toHaveLength(1));
    expect(await screen.findByText('Horário liberado.')).toBeTruthy();
    await open();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(posts(calls, '/leave')).toHaveLength(2));
    await open();
    window.dispatchEvent(new Event('pagehide')); // fechar a aba com o popup aberto
    await waitFor(() => expect(posts(calls, '/leave')).toHaveLength(3));
    fireEvent.change(await screen.findByLabelText(/Temperatura/), { target: { value: '36,7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    await waitFor(() => expect(posts(calls, '/complete')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(posts(calls, '/leave')).toHaveLength(3); // concluído: nada a liberar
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
    expect(posts(calls, '/leave')).toHaveLength(1); // ninguém ficou com o popup aberto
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
});

describe('observações da associação na Rotina (ad-hoc 2026-12-10)', () => {
  it('marca na linha e quadro no popup só com texto; também na cancelada', async () => {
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
    expect((await screen.findByRole('note')).textContent).toContain(NOTE); // 013, T028
    expect(screen.getByText(/Atendimento cancelado/)).toBeTruthy();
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

/** Como no popup: o atendimento salvo volta para o quadro na mesma renderização. */
function NoteHarness({
  initial,
  onSaved,
}: {
  initial: TaskDetail;
  onSaved: (task: TaskDetail, notice: string) => void;
}) {
  const [task, setTask] = useState(initial);
  return (
    <TaskNoteBox
      task={task}
      onSaved={(next, text) => {
        onSaved(next, text);
        setTask(next);
      }}
    />
  );
}

describe('observação deste horário (013)', () => {
  const OWN = { by: { name: 'Carla Enfermeira' }, at: '2026-12-09T08:40', replaces: true };
  const editable = (extra: Partial<TaskDetail> = {}) =>
    detail({ permissions: { ...PERMS, canEditNote: true }, ...extra });
  const note = (calls: Array<{ url: string; init?: RequestInit }>) =>
    calls.filter((c) => c.init?.method === 'POST' && c.url.endsWith('/note'));

  it('quadro com autor e "substitui"; Editar só com canEditNote; cuidador só lê', () => {
    const view = render(
      <TaskNoteBox task={editable({ notes: 'Deitado.', taskNote: OWN })} onSaved={() => {}} />,
    );
    const box = screen.getByRole('note');
    expect(box.textContent).toContain('Observação deste horário');
    expect(box.textContent).toContain(
      'Só neste horário · Carla Enfermeira às 08:40 · substitui a observação do cuidado',
    );
    expect(screen.getByRole('button', { name: 'Editar a observação deste horário' })).toBeTruthy();
    view.rerender(
      <TaskNoteBox task={detail({ notes: 'Deitado.', taskNote: OWN })} onSaved={() => {}} />,
    );
    expect(screen.queryByRole('button', { name: /Editar/ })).toBeNull();
    view.rerender(<TaskNoteBox task={detail({ notes: null })} onSaved={() => {}} />);
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    // cancelada: só leitura (US2/AC2, T028)
    view.rerender(
      <TaskNoteBox
        task={detail({ notes: 'Deitado.', taskNote: OWN, status: 'cancelled', permissions: PERMS })}
        onSaved={() => {}}
      />,
    );
    expect(screen.getByRole('note').textContent).toContain('Observação deste horárioDeitado.');
    expect(screen.queryByRole('button')).toBeNull();
    view.rerender(
      <TaskNoteBox
        task={detail({ notes: null, status: 'cancelled', permissions: PERMS })}
        onSaved={() => {}}
      />,
    );
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('Adicionar: foco no campo, salva com a versão e devolve o foco', async () => {
    const saved = editable({
      notes: 'Levar os exames.',
      noteVersion: 1,
      taskNote: { ...OWN, replaces: false },
    });
    const { calls } = mockFetch(() => ({ body: { task: saved } }));
    const onSaved = vi.fn();
    render(<NoteHarness initial={editable({ notes: null })} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar observação para este horário' }));
    const field = screen.getByLabelText(/Observação só deste horário/);
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(screen.getByText(/continuam com nenhuma observação/)).toBeTruthy();
    fireEvent.change(field, { target: { value: '  Levar   os exames. ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar observação' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const body = JSON.parse(String(note(calls)[0].init?.body));
    expect(body).toMatchObject({ version: 0, text: 'Levar os exames.' });
    expect(typeof body.requestId).toBe('string');
    const edit = screen.getByRole('button', { name: 'Editar a observação deste horário' });
    await waitFor(() => expect(document.activeElement).toBe(edit));
    expect(screen.getByRole('status').textContent).toBe('Observação deste horário salva.');
  });

  it('limpar envia null; Esc fecha só o editor', async () => {
    const { calls } = mockFetch(() => ({ body: { task: editable({ notes: 'Sentado.' }) } }));
    const onSaved = vi.fn();
    render(<TaskNoteBox task={editable({ notes: 'Deitado.', taskNote: OWN })} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar a observação deste horário' }));
    const field = screen.getByLabelText(/Observação só deste horário/) as HTMLTextAreaElement;
    expect(field.value).toBe('Deitado.');
    expect(screen.getByText(/Deixe vazio para voltar à do cuidado/)).toBeTruthy();
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(screen.queryByLabelText(/Observação só deste horário/)).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Editar a observação deste horário' }),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Editar a observação deste horário' }));
    fireEvent.change(screen.getByLabelText(/Observação só deste horário/), {
      target: { value: '   ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar observação' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(JSON.parse(String(note(calls)[0].init?.body)).text).toBeNull();
  });

  it('versão velha: atualiza o que está por trás e mantém o que foi digitado', async () => {
    const current = editable({ notes: 'Mudou.', noteVersion: 2, taskNote: OWN });
    mockFetch((_url, init) =>
      init?.method === 'POST'
        ? { status: 409, body: { error: 'task-changed', noteVersion: 2 } }
        : { body: { task: current } },
    );
    const onSaved = vi.fn();
    render(<TaskNoteBox task={editable({ notes: 'Deitado.', taskNote: OWN })} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar a observação deste horário' }));
    fireEvent.change(screen.getByLabelText(/Observação só deste horário/), {
      target: { value: 'Meu texto' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar observação' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Outra pessoa mudou');
    expect(onSaved).toHaveBeenCalledWith(current, '');
    expect((screen.getByLabelText(/Observação só deste horário/) as HTMLTextAreaElement).value).toBe(
      'Meu texto',
    );
  });

  it('Logs: frase e o antes e depois', () => {
    const event = {
      id: 'c-9',
      kind: 'care' as const,
      type: 'task_note_changed',
      at: '2026-12-09T12:00:00Z',
      actor: { id: null, name: 'Carla', username: null },
      target: null,
      resident: { id: 'r-1', name: 'Rui' },
      detail: { before: null, after: 'Deitado.' },
      changes: {},
      template: { id: 't', name: 'Sinais vitais', version: 1 },
    };
    expect(describeLog(event as never)).toEqual({
      title: 'Alterou a observação deste horário do atendimento “Sinais vitais”',
      lines: ['Antes: nenhuma', 'Depois: “Deitado.”'],
    });
    // FR-007: com o dia e o horário do atendimento
    const task = { date: '2026-12-09', time: '20:00' };
    expect(describeLog({ ...event, task } as never).lines).toEqual([
      'Atendimento: quarta, 09/12/2026 às 20:00',
      'Antes: nenhuma',
      'Depois: “Deitado.”',
    ]);
  });
});

describe('Rotina no celular (protótipo rotina-celular, 2026-12-10)', () => {
  const asMobile = () =>
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: /max-width/.test(query),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  const tasks = () => [
    row({ time: '07:00', status: 'done', alert: true, canStart: false, notes: 'Sentado.' }),
    row({ id: 'task-2', time: '08:30', status: 'late', resident: { id: 'r-2', name: 'Rui' } }),
    row({ id: 'task-3', time: '14:00', kind: 'adhoc', assignmentId: null, title: 'Médico' }),
    row({ id: 'task-4', time: '20:00', resident: { id: 'r-2', name: 'Rui' } }),
  ];

  it('cartões por período, resumo, filtro ativo e ＋ sem tabela', async () => {
    asMobile();
    mockFetch(() => ({
      body: day(tasks(), {
        counts: { pending: 2, late: 1, inProgress: 0, done: 1, skipped: 0, cancelled: 0 },
      }),
    }));
    render(<RoutinePage go={() => {}} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Rotina do dia' })).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByLabelText('Data')).toBeTruthy();
    const summary = screen.getByLabelText('Resumo do dia');
    expect(summary.textContent).toContain('3Pendentes');
    expect(summary.textContent).toContain('1 em atraso');
    for (const period of ['Manhã', 'Tarde', 'Noite']) {
      expect(screen.getByRole('heading', { level: 2, name: period })).toBeTruthy();
    }
    // linha compacta: o toque abre as ações (protótipo rotina-celular-v2)
    const late = screen.getByRole('button', { name: /^Sinais vitais · Rui · 08:30 · Atrasado/ });
    expect(late.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: /^Iniciar ·/ })).toBeNull();
    fireEvent.click(late);
    expect(late.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: /^Iniciar · Sinais vitais · Rui · 08:30/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Não realizada · Sinais vitais · Rui/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /· 07:00 · Concluído/ }));
    expect(screen.queryByRole('button', { name: /^Iniciar ·/ })).toBeNull(); // uma aberta por vez
    expect(screen.getByRole('button', { name: /^Ver registro ·/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Registros do residente' })).toBeTruthy();
    expect(screen.getByText('Fora da faixa')).toBeTruthy();
    expect(screen.getByText('Pontual')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Incluir atividade' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Filtros/ }));
    const sheet = screen.getByRole('dialog', { name: 'Filtros' });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Em atraso' }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Ver 1 atendimento' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getAllByRole('listitem').filter((li) => li.className.includes('rtm-it'))).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Tirar o filtro Em atraso' }));
    expect(screen.getAllByRole('listitem').filter((li) => li.className.includes('rtm-it'))).toHaveLength(4);
  });

  it('registro: Situação, Salvar e concluir e a tela de concluído; Sair e liberar', async () => {
    asMobile();
    const { calls } = mockFetch((url, init) => {
      if (url.startsWith('/api/care/routine')) return { body: day([row({ time: '10:00' })]) };
      if (url.endsWith('/start')) return { body: { task: reserved() } };
      if (url.endsWith('/leave')) return { body: { task: detail() } };
      if (url.endsWith('/complete')) {
        return {
          body: {
            task: detail({
              status: 'done',
              permissions: PERMS,
              record: {
                values: { temperature: '36,5' },
                alerts: {},
                by: { name: 'Ana Cuidadora' },
                at: '2026-12-09T10:07',
                lateRecord: false,
              },
            }),
          },
        };
      }
      if (init?.method !== 'POST') return { body: { task: detail() } };
      return { body: {} };
    });
    const goRecords = vi.fn();
    render(<RoutinePage go={goRecords} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Sinais vitais · .* · 10:00/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Iniciar ·/ }));
    const realized = await screen.findByRole('button', { name: 'Realizada' });
    expect(realized.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Não realizada' }));
    expect(screen.getByRole('button', { name: 'Salvar como não realizada' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Realizada' }));
    fireEvent.change(screen.getByLabelText(/Temperatura/), { target: { value: '36,5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar e concluir' }));
    expect(await screen.findByText('Registro concluído')).toBeTruthy();
    expect(screen.getByText('Ana Cuidadora')).toBeTruthy();
    expect(screen.getByText('10:07')).toBeTruthy();
    expect(posts(calls, '/leave')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Voltar à rotina' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const again = await screen.findByRole('button', { name: /^Sinais vitais · .* · 10:00/ });
    if (again.getAttribute('aria-expanded') !== 'true') fireEvent.click(again);
    fireEvent.click(screen.getByRole('button', { name: /^Iniciar ·/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Sair e liberar' }));
    await waitFor(() => expect(posts(calls, '/leave')).toHaveLength(1));
  });

  it('"Não realizada" na linha abre o atendimento já em Não realizada; foto ou iniciais', async () => {
    asMobile();
    mockFetch((url) => {
      if (url.startsWith('/api/care/routine')) {
        return {
          body: day([
            row({ time: '10:00', resident: { id: 'r-1', name: 'Maria Fictícia Souza', photo: '/f.png' } }),
            row({ id: 'task-2', time: '11:00', resident: { id: 'r-2', name: 'Rui Moreira Alves' } }),
          ]),
        };
      }
      if (url.endsWith('/start')) return { body: { task: reserved() } };
      return { body: { task: detail() } };
    });
    const { container } = render(<RoutinePage go={() => {}} />);
    const first = await screen.findByRole('button', { name: /^Sinais vitais · Maria Fictícia Souza · 10:00/ });
    expect(first.textContent).toContain('Maria Fictícia'); // primeiro e segundo nome
    expect(first.textContent).not.toContain('Souza');
    expect(container.querySelector('.rtm-av img')?.getAttribute('src')).toBe('/f.png');
    expect(screen.getByRole('button', { name: /Rui Moreira Alves · 11:00/ }).textContent).toContain('RM');
    fireEvent.click(first);
    fireEvent.click(screen.getByRole('button', { name: /^Não realizada · / }));
    const skipped = await screen.findByRole('button', { name: 'Não realizada' });
    await waitFor(() => expect(skipped.getAttribute('aria-pressed')).toBe('true'));
    expect(screen.getByRole('button', { name: 'Salvar como não realizada' })).toBeTruthy();
  });
});

describe('correções da revisão de 2026-12-10 (.sdd/bugs/revisao-rotina-reserva-registro-leitura)', () => {
  const asMobile = () =>
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: /max-width/.test(query),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  const days = (calls: Array<{ url: string }>) =>
    calls.filter((c) => /\/api\/care\/routine(\?|$)/.test(c.url)).map((c) => c.url.split('?date=')[1] ?? 'hoje');
  const OPTIONS = {
    residents: [{ id: 'r-1', name: 'Maria Fictícia' }],
    templates: [{ id: 't-1', name: 'Sinais vitais', version: 1 }],
  };

  it('1: fechar pede "leave" (só a própria reserva); "Liberar a reserva" pede "release"', async () => {
    let current = detail();
    const { calls } = mockFetch((url, init) => {
      if (url.startsWith('/api/care/routine')) return { body: day([row()]) };
      if (url.endsWith('/start')) return { body: { task: reserved() } };
      if (init?.method !== 'POST') return { body: { task: current } };
      return { body: { task: detail() } };
    });
    render(<RoutinePage go={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Iniciar ·/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Liberar' }));
    await waitFor(() => expect(posts(calls, '/leave')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    current = detail({
      status: 'in_progress',
      holder: { name: 'Bia Cuidadora', since: '2026-12-09T09:20' },
      permissions: { ...PERMS, canRelease: true },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Iniciar ·/ }));
    expect(posts(calls, '/release')).toHaveLength(0);
    fireEvent.click(await screen.findByRole('button', { name: 'Liberar a reserva' }));
    await waitFor(() => expect(posts(calls, '/release')).toHaveLength(1));
    expect(posts(calls, '/leave')).toHaveLength(1);
  });

  it('2: fechar durante "Abrindo o atendimento…" libera quando a reserva chega', async () => {
    let answer: (value: { body: unknown }) => void = () => {};
    const { calls } = mockFetch((url, init) => {
      if (url.startsWith('/api/care/routine')) return { body: day([row()]) };
      if (url.endsWith('/start')) {
        return new Promise((resolve) => {
          answer = resolve;
        });
      }
      if (init?.method !== 'POST') return { body: { task: detail() } };
      return { body: { task: detail() } };
    });
    render(<RoutinePage go={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Iniciar ·/ }));
    await waitFor(() => expect(posts(calls, '/start')).toHaveLength(1));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(posts(calls, '/leave')).toHaveLength(0);
    answer({ body: { task: reserved() } });
    await waitFor(() => expect(posts(calls, '/leave')).toHaveLength(1));
    await waitFor(() => expect(days(calls)).toHaveLength(2)); // a lista recarrega depois
  });

  it('2: reaberto antes da resposta, o popup novo não perde a reserva', async () => {
    const answers: Array<(value: { body: unknown }) => void> = [];
    const { calls } = mockFetch((url) => {
      if (url.startsWith('/api/care/routine')) return { body: day([row()]) };
      if (url.endsWith('/start')) {
        return new Promise((resolve) => {
          answers.push(resolve);
        });
      }
      return { body: { task: detail() } };
    });
    render(<RoutinePage go={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Iniciar ·/ }));
    await waitFor(() => expect(answers).toHaveLength(1));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: /^Iniciar ·/ }));
    await waitFor(() => expect(answers).toHaveLength(2));
    for (const answer of answers) answer({ body: { task: reserved() } });
    expect(await screen.findByLabelText(/Temperatura/)).toBeTruthy();
    expect(posts(calls, '/leave')).toHaveLength(0);
  });

  it('3: "Não realizada" numa linha não contamina a atividade "Agora" seguinte', async () => {
    asMobile();
    mockFetch((url, init) => {
      if (url.startsWith('/api/care/routine/options')) return { body: OPTIONS };
      if (url.startsWith('/api/care/routine')) return { body: day([row()]) };
      if (url.endsWith('/start')) return { body: { task: reserved() } };
      if (init?.method === 'POST' && url.endsWith('/api/care/tasks')) {
        return { body: { task: reserved({ id: 'task-9', kind: 'adhoc' }) } };
      }
      return { body: { task: detail() } };
    });
    render(<RoutinePage go={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Sinais vitais · .* · 10:00/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Não realizada · / }));
    expect(await screen.findByRole('button', { name: 'Salvar como não realizada' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sair e liberar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Incluir atividade' }));
    const send = await screen.findByRole('button', { name: 'Incluir e registrar' });
    await waitFor(() => expect((send as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(send);
    const realized = await screen.findByRole('button', { name: 'Realizada' });
    expect(realized.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Salvar e concluir' })).toBeTruthy();
  });

  it('4: falha ao trocar a data avisa, mantém a lista e deixa tentar de novo', async () => {
    let online = true;
    const { calls } = mockFetch((url) => {
      if (!online) return new Error('offline');
      return { body: day([row()], url.includes('2026-12-08') ? { date: '2026-12-08' } : {}) };
    });
    render(<RoutinePage go={() => {}} />);
    const select = (await screen.findByLabelText('Data')) as HTMLSelectElement;
    online = false;
    fireEvent.change(select, { target: { value: '2026-12-08' } });
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Não foi possível carregar a Rotina de terça, 08/12/2026');
    expect(select.value).toBe('2026-12-09'); // a lista na tela ainda é a de hoje
    expect(screen.getByRole('table')).toBeTruthy();
    fireEvent.change(select, { target: { value: '2026-12-08' } }); // a mesma data tenta de novo
    await waitFor(() => expect(days(calls)).toEqual(['hoje', '2026-12-08', '2026-12-08']));
    online = true;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    await waitFor(() => expect(select.value).toBe('2026-12-08'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('4: sessão vencida ao recarregar leva à entrada', async () => {
    let signedIn = true;
    mockFetch(() =>
      signedIn ? { body: day([row()]) } : { status: 401, body: { error: 'unauthenticated' } },
    );
    render(<RoutinePage go={() => {}} />);
    const select = await screen.findByLabelText('Data');
    signedIn = false;
    fireEvent.change(select, { target: { value: '2026-12-08' } });
    await waitFor(() => expect(navigation.replaceTo).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('4: a resposta atrasada de outra data não troca a lista', async () => {
    const answers: Record<string, (value: { body: unknown }) => void> = {};
    mockFetch((url) => {
      const which = url.split('?date=')[1];
      if (!which) return { body: day([row()]) };
      return new Promise((resolve) => {
        answers[which] = resolve;
      });
    });
    render(<RoutinePage go={() => {}} />);
    const select = (await screen.findByLabelText('Data')) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: '2026-12-08' } });
    fireEvent.change(select, { target: { value: '2026-12-07' } });
    await waitFor(() => expect(Object.keys(answers)).toHaveLength(2));
    answers['2026-12-07']({ body: day([], { date: '2026-12-07' }) });
    await waitFor(() => expect(select.value).toBe('2026-12-07'));
    answers['2026-12-08']({ body: day([], { date: '2026-12-08' }) });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(select.value).toBe('2026-12-07');
  });

  it('6: a pontual futura cancelada mostra Cancelado e o motivo; só a pendente é Previsto', async () => {
    const tasks = [
      row({ id: null, date: '2026-12-10', canStart: false }),
      row({
        id: 'task-2',
        date: '2026-12-10',
        time: '11:00',
        kind: 'adhoc',
        template: null,
        title: 'Médico',
        status: 'cancelled',
        cancelReason: 'Residente arquivado',
        canStart: false,
      }),
    ];
    mockFetch(() => ({ body: day(tasks, { date: '2026-12-10', forecast: true }) }));
    render(<RoutinePage go={() => {}} />);
    const [, planned, cancelled] = within(await screen.findByRole('table')).getAllByRole('row');
    expect(within(planned).getByRole('img', { name: 'Previsto' })).toBeTruthy();
    expect(within(cancelled).getByRole('img', { name: 'Cancelado: Residente arquivado' })).toBeTruthy();
    expect(cancelled.textContent).not.toContain('Previsto');
    cleanup();

    asMobile();
    render(<RoutinePage go={() => {}} />);
    const title = await screen.findByText('Atividade livre: Médico');
    const item = title.closest('li') as HTMLElement;
    expect(item.className).toContain('is-cancelled');
    expect(item.textContent).toContain('Cancelado');
    expect(item.textContent).toContain('Residente arquivado');
    expect(item.textContent).not.toContain('Previsto');
    expect(screen.getAllByText('Previsto')).toHaveLength(1);
  });

  describe('5: pontual de dia futuro (protótipo rotina-cancelar-pontual)', () => {
    const future = (extra: Partial<TaskRow> = {}): TaskRow =>
      row({
        id: 'task-7',
        date: '2026-12-10',
        time: '09:00',
        kind: 'adhoc',
        assignmentId: null,
        period: null,
        template: null,
        title: 'Médico',
        addedBy: { name: 'Caio Cuidador' },
        canStart: false,
        ...extra,
      });
    // O servidor devolve canSkip também no dia futuro; a tela não pode oferecer "Não realizado".
    const serve = (canCancel: boolean) => {
      let state: Partial<TaskRow> = {};
      return mockFetch((url, init) => {
        if (url.startsWith('/api/care/routine')) {
          const scheduled = row({ id: null, date: '2026-12-10', time: '07:00', canStart: false });
          return { body: day([scheduled, future(state)], { date: '2026-12-10', forecast: true }) };
        }
        if (init?.method === 'POST') state = { status: 'cancelled', cancelReason: 'Remarcada' };
        const permissions = { ...PERMS, canSkip: !state.status, canCancel: canCancel && !state.status };
        return { body: { task: detail({ ...future(state), id: 'task-7', permissions }) } };
      });
    };

    it('no PC: só a pontual tem "Ver detalhes"; cancela com motivo, sem reservar', async () => {
      const { calls } = serve(true);
      render(<RoutinePage go={() => {}} />);
      const [, scheduled, adhoc] = within(await screen.findByRole('table')).getAllByRole('row');
      expect(within(scheduled).queryByRole('button')).toBeNull();
      expect(within(adhoc).getByRole('img', { name: 'Previsto' })).toBeTruthy();
      expect(
        within(adhoc).getByRole('img', { name: 'Pontual · incluída por Caio Cuidador' }),
      ).toBeTruthy();
      fireEvent.click(within(adhoc).getByRole('button', { name: /^Ver detalhes ·/ }));
      expect(await screen.findByText('O registro só abre no dia do atendimento.')).toBeTruthy();
      expect(screen.queryByText(/O prazo para registrar/)).toBeNull();
      expect(screen.queryByRole('button', { name: 'Não realizado' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar atividade' }));
      const dialog = screen.getByRole('dialog');
      expect(dialog.textContent).toContain('de Maria Fictícia');
      expect(dialog.textContent).toContain('quinta, 10/12/2026 às 09:00');
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar atividade' }));
      expect(await screen.findByText('Preencha este campo.')).toBeTruthy();
      fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: 'Remarcada' } });
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar atividade' }));
      expect(await screen.findByText('Atividade cancelada.')).toBeTruthy();
      expect(bodyOf(posts(calls, '/cancel')[0].init).reason).toBe('Remarcada');
      expect(await screen.findByRole('img', { name: 'Cancelado: Remarcada' })).toBeTruthy();
      for (const action of ['/start', '/leave', '/release']) expect(posts(calls, action)).toHaveLength(0);
      // a cancelada continua com os detalhes, e o motivo
      fireEvent.click(screen.getByRole('button', { name: /^Ver detalhes ·/ }));
      expect(await screen.findByText(/Motivo: Remarcada/)).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Cancelar atividade' })).toBeNull();
    });

    it('no celular: a linha abre "Ver detalhes"; quem não pode cancelar lê a orientação', async () => {
      asMobile();
      serve(false);
      render(<RoutinePage go={() => {}} />);
      const line = await screen.findByRole('button', { name: /Médico .* · 09:00 · Previsto · Pontual/ });
      expect(screen.queryByRole('button', { name: /07:00/ })).toBeNull(); // do agendamento: sem ação
      fireEvent.click(line);
      fireEvent.click(screen.getByRole('button', { name: /^Ver detalhes ·/ }));
      expect(
        await screen.findByText(/Para cancelar, fale com quem incluiu, com a enfermagem ou com a gestão/),
      ).toBeTruthy();
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).queryByRole('button', { name: 'Cancelar atividade' })).toBeNull();
      expect(within(dialog).queryByRole('button', { name: /Não realizad/ })).toBeNull();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Voltar à rotina' }));
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('7: retomar vendo ontem volta para hoje por inteiro', async () => {
    const pause = {
      active: true,
      since: '2026-12-08T09:00',
      by: { name: 'Gestora Fictícia' },
      reason: 'Manutenção',
      resumeOn: null,
    };
    const { calls } = mockFetch((url) => {
      if (url.endsWith('/resume')) return { body: day([row()], { canPause: true }) };
      if (url.startsWith('/api/care/routine')) {
        const which = url.split('?date=')[1] ?? '2026-12-09';
        return { body: day([row()], { date: which, canPause: true, pause }) };
      }
      return { body: { task: detail({ status: 'cancelled', permissions: PERMS }) } };
    });
    render(<RoutinePage go={() => {}} />);
    const select = (await screen.findByLabelText('Data')) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: '2026-12-08' } });
    await waitFor(() => expect(select.value).toBe('2026-12-08'));
    fireEvent.click(screen.getByRole('button', { name: 'Retomar a Rotina' }));
    await waitFor(() => expect(select.value).toBe('2026-12-09'));
    fireEvent.change(select, { target: { value: '2026-12-08' } }); // ontem de novo funciona
    await waitFor(() => expect(select.value).toBe('2026-12-08'));
    expect(days(calls)).toEqual(['hoje', '2026-12-08', '2026-12-08']);
  });

  it('8: o nome da linha no celular traz alerta, observações, Pontual e quem atende', async () => {
    asMobile();
    mockFetch(() => ({
      body: day([
        row({ status: 'done', alert: true, notes: 'Sentado.', canStart: false, lateRecord: true }),
        row({
          id: 'task-2',
          time: '11:00',
          kind: 'adhoc',
          status: 'in_progress',
          holder: { name: 'Bia Cuidadora', since: '2026-12-09T10:50' },
          canStart: false,
        }),
      ]),
    }));
    render(<RoutinePage go={() => {}} />);
    expect(
      await screen.findByRole('button', {
        name: 'Sinais vitais · Maria Fictícia · 10:00 · Concluído · registrado depois · Fora da faixa · Com observações',
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', {
        name: 'Sinais vitais · Maria Fictícia · 11:00 · Atendendo · com Bia · Pontual',
      }),
    ).toBeTruthy();
  });

  it('10: depois de salvar no celular, o foco volta para a linha (ou ao título, se ela saiu)', async () => {
    asMobile();
    let status: 'pending' | 'skipped' = 'pending';
    mockFetch((url) => {
      if (url.startsWith('/api/care/routine')) {
        return { body: day([row({ status, canStart: status === 'pending' })]) };
      }
      if (url.endsWith('/start')) return { body: { task: reserved() } };
      if (url.endsWith('/skip')) {
        status = 'skipped';
        return { body: { task: detail({ status: 'skipped', permissions: PERMS }) } };
      }
      return { body: { task: detail() } };
    });
    const skipFirst = async () => {
      const line = await screen.findByRole('button', { name: /· 10:00 · Pendente/ });
      if (line.getAttribute('aria-expanded') !== 'true') fireEvent.click(line);
      fireEvent.click(screen.getByRole('button', { name: /^Não realizada · / }));
      fireEvent.click(await screen.findByRole('button', { name: 'Salvar como não realizada' }));
    };
    render(<RoutinePage go={() => {}} />);
    await skipFirst();
    const line = await screen.findByRole('button', { name: /· 10:00 · Não feito/ });
    fireEvent.click(await screen.findByRole('button', { name: 'Voltar à rotina' }));
    await waitFor(() => expect(document.activeElement).toBe(line));
    cleanup();

    status = 'pending';
    render(<RoutinePage go={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: /Filtros/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Pendentes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver 1 atendimento' }));
    await skipFirst();
    expect(await screen.findByText('Nenhum atendimento neste filtro')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Voltar à rotina' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 })),
    );
  });
});

// 014 (P2): o painel da Visão geral abre a Rotina no dia e no filtro pedidos pela URL.
describe('Rotina aberta pela URL (014, US6)', () => {
  const opened = (search: string) => {
    window.history.replaceState(null, '', `/app/rotina${search}`);
    const { calls } = mockFetch((url) => ({
      body: day([row(), row({ id: 'task-2', time: '07:00', status: 'late' })], {
        date: url.includes('date=') ? (url.split('date=')[1] ?? '2026-12-09') : '2026-12-09',
      }),
    }));
    render(<RoutinePage go={() => {}} />);
    return calls;
  };
  const days = (calls: Array<{ url: string }>) =>
    calls.filter((c) => c.url.includes('/api/care/routine?') || c.url.endsWith('/api/care/routine'));

  it('data e filtro válidos: pede o dia e abre filtrada por Atrasados', async () => {
    const calls = opened('?data=2026-12-08&mostrar=late');
    await screen.findByRole('table');
    expect(days(calls)[0].url).toBe('/api/care/routine?date=2026-12-08');
    expect((screen.getByLabelText('Mostrar') as HTMLSelectElement).value).toBe('late');
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2);
  });

  it('valores inválidos são ignorados: hoje e "Todos"', async () => {
    const calls = opened('?data=2026-02-31&mostrar=bogus');
    await screen.findByRole('table');
    expect(days(calls)[0].url).toBe('/api/care/routine');
    expect((screen.getByLabelText('Mostrar') as HTMLSelectElement).value).toBe('all');
  });

  it('sem parâmetros abre como sempre', async () => {
    const calls = opened('');
    await screen.findByRole('table');
    expect(days(calls)[0].url).toBe('/api/care/routine');
    expect((screen.getByLabelText('Mostrar') as HTMLSelectElement).value).toBe('all');
  });
});

describe('atalho "Registrar material" (018, US5)', () => {
  const CHOICES = [
    { id: 'i1', name: 'Fralda geriátrica M', category: 'Fraldas', unit: 'unidade' },
    { id: 'i2', name: 'Fralda geriátrica G', category: 'Fraldas', unit: 'unidade' },
  ];
  const tab = (rid: string, suggested: string | null) => ({
    resident: { id: rid, name: rid === 'r-1' ? 'Maria Fictícia' : 'João Fictício', archived: false },
    month: '2026-12',
    choices: CHOICES,
    suggested,
    totals: [],
    uses: [],
    permissions: { canRecord: true, canSeeValues: false, canBackdate: false },
  });

  function serve() {
    return mockFetch((url, init) => {
      if (init?.method === 'POST') {
        const body = bodyOf(init);
        return {
          status: 201,
          body: {
            use: {
              id: 'u1',
              item: { name: body.itemId === 'i1' ? 'Fralda geriátrica M' : 'Fralda geriátrica G' },
              quantity: body.quantity,
            },
          },
        };
      }
      if (url.startsWith('/api/care/routine/options')) {
        return { body: { residents: [{ id: 'r-1', name: 'Maria Fictícia' }], templates: [] } };
      }
      if (url.startsWith('/api/care/routine')) return { body: day([row()]) };
      if (url === '/api/residents') {
        return {
          body: {
            residents: [
              { id: 'r-1', name: 'Maria Fictícia', archived: false, photo: null, room: '8' },
              { id: 'r-2', name: 'João Fictício', archived: false, photo: null },
            ],
            permissions: { canCreate: false },
            hidden: [],
          },
        };
      }
      if (url.startsWith('/api/supplies/residents/r-1')) return { body: tab('r-1', 'i2') };
      if (url.startsWith('/api/supplies/residents/r-2')) return { body: tab('r-2', 'i1') };
      return { status: 404, body: { error: 'not-found' } };
    });
  }

  it('sem os materiais, a Rotina não tem o atalho', async () => {
    serve();
    render(<RoutinePage go={() => {}} />);
    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: 'Registrar material' })).toBeNull();
  });

  it('escolhe o residente, a sugestão acompanha, grava e não relê nem muda a Rotina', async () => {
    const { calls } = serve();
    render(<RoutinePage go={() => {}} suppliesOn />);
    await screen.findByRole('table');
    const routineReads = () => calls.filter((c) => c.url.startsWith('/api/care/routine')).length;
    const before = routineReads();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar material' }));
    const dialog = screen.getByRole('dialog', { name: 'Registrar material' });
    const select = await within(dialog).findByRole('option', { name: 'Maria Fictícia · Acomodação 8' });
    expect(select).toBeTruthy();
    // Sem residente, pede a escolha antes de qualquer material.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(within(dialog).getByText('Escolha o residente.')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(/Residente/), { target: { value: 'r-1' } });
    expect(await within(dialog).findByRole('radio', { name: 'Fralda geriátrica G' })).toHaveProperty('checked', true);
    fireEvent.change(within(dialog).getByLabelText(/Residente/), { target: { value: 'r-2' } });
    await waitFor(() =>
      expect(within(dialog).getByRole('radio', { name: 'Fralda geriátrica M' })).toHaveProperty('checked', true),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Uso registrado: Fralda geriátrica M · 1.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    const post = calls.find((c) => c.init?.method === 'POST');
    expect(post?.url).toBe('/api/supplies/residents/r-2/uses');
    expect(bodyOf(post?.init)).toMatchObject({ itemId: 'i1', quantity: 1 });
    expect(routineReads()).toBe(before); // não cria tarefa nem relê a lista
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2);
  });

  describe('celular: uma bolinha "+" (2026-12-22, protótipo botao-flutuante)', () => {
    beforeEach(() => {
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: /max-width/.test(query),
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }));
    });

    it('com os materiais, a bolinha abre a folha com as duas ações; o botão do topo sai', async () => {
      serve();
      render(<RoutinePage go={() => {}} suppliesOn />);
      const fab = await screen.findByRole('button', { name: 'Registrar material ou incluir atividade' });
      expect(screen.queryByRole('button', { name: 'Registrar material' })).toBeNull();
      fireEvent.click(fab);
      const sheet = screen.getByRole('dialog', { name: 'Registrar' });
      expect(within(sheet).getByRole('button', { name: /Incluir atividade/ })).toBeTruthy();
      fireEvent.click(within(sheet).getByRole('button', { name: /Registrar material/ }));
      expect(screen.queryByRole('dialog', { name: 'Registrar' })).toBeNull();
      const dialog = screen.getByRole('dialog', { name: 'Registrar material' });
      expect(await within(dialog).findByRole('option', { name: 'Maria Fictícia · Acomodação 8' })).toBeTruthy();
    });

    it('a folha leva a "Incluir atividade"; sem os materiais a bolinha abre direto', async () => {
      serve();
      const { unmount } = render(<RoutinePage go={() => {}} suppliesOn />);
      fireEvent.click(await screen.findByRole('button', { name: 'Registrar material ou incluir atividade' }));
      fireEvent.click(within(screen.getByRole('dialog', { name: 'Registrar' })).getByRole('button', { name: /Incluir atividade/ }));
      expect(await screen.findByRole('dialog', { name: 'Incluir atividade' })).toBeTruthy();
      unmount();
      render(<RoutinePage go={() => {}} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Incluir atividade' }));
      expect(await screen.findByRole('dialog', { name: 'Incluir atividade' })).toBeTruthy();
    });
  });
});
