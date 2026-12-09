import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmLeave } from '../../src/features/access/leaveGuard';
import { AssignmentEditorPage } from '../../src/features/care/assignments/AssignmentEditorPage';
import { ResidentCareSection } from '../../src/features/care/assignments/ResidentCareSection';
import { ResidentProfilePage } from '../../src/features/residents/ResidentProfilePage';
import type { Assignment } from '../../src/features/care/assignments/types';
import { takeFlash } from '../../src/features/care/flash';
import type { CareField, Template } from '../../src/features/care/types';
import { mockFetch } from './access-helpers';

// 011 (telas): seção Cuidados no perfil (cuidador só consulta), editor com vários agendamentos,
// sobreposição, erro com foco, `requestId` por intenção, aviso ao sair, conflito e ações.

const RID = '11111111-1111-4111-8111-111111111111';

const field = (label: string): CareField => ({
  key: `k-${label.replace(/\W/g, '')}`,
  label,
  type: 'text',
  unit: null,
  group: null,
  required: false,
  min: null,
  max: null,
  options: [],
});

const template = (id: string, name: string, extra: Partial<Template> = {}): Template => ({
  id,
  name,
  description: null,
  fields: [field('Valor'), field('Observações')],
  active: true,
  version: 1,
  builtIn: true,
  used: false,
  usedBy: 0,
  canDelete: true,
  updatedAt: '2026-12-07T12:00:00Z',
  updatedBy: 'Sistema',
  ...extra,
});

const VITALS = template('t-vitais', 'Sinais vitais', { version: 2 });
const GLICEMIA = template('t-glicemia', 'Glicemia');
const CURATIVO = template('t-curativo', 'Curativo', { active: false });

const assignment = (extra: Partial<Assignment> = {}): Assignment => ({
  id: 'a-1',
  residentId: RID,
  template: { id: 't-vitais', name: 'Sinais vitais', version: 1, latestVersion: 2, active: true },
  startsOn: '2026-12-01',
  endsOn: null,
  notes: 'Aferir sentada.',
  pausedOn: null,
  resumeOn: null,
  ended: false,
  status: 'active',
  schedules: [
    { kind: 'daily', times: ['07:00', '14:00'], weekdays: [], monthDays: [], onDate: null },
  ],
  summary: 'Todos os dias às 07:00 e 14:00',
  next: ['2026-12-07T14:00', '2026-12-08T07:00'],
  version: 3,
  updatedAt: '2026-12-07T12:00:00Z',
  updatedBy: 'Bruna Lima',
  ...extra,
});

const RESIDENT = {
  id: RID,
  version: 1,
  archived: false,
  name: 'Maria Fictícia Souza',
  photo: null,
  data: { name: 'Maria Fictícia Souza', room: 'Quarto 8' },
  hidden: [],
  files: {},
  qrUrl: '',
  createdAt: '2026-12-01T12:00:00Z',
  createdBy: { name: 'X' },
  updatedAt: '2026-12-01T12:00:00Z',
  updatedBy: { name: 'X' },
  permissions: { canEdit: true, canArchive: true, canViewHistory: true },
};

type Write = (url: string, init: RequestInit | undefined) => { status?: number; body?: unknown };

function serve(
  list: Assignment[],
  { canEdit = true, write }: { canEdit?: boolean; write?: Write } = {},
) {
  return mockFetch((url, init) => {
    const method = init?.method ?? 'GET';
    if (method !== 'GET') {
      return write?.(url, init) ?? { status: 201, body: { assignment: assignment() } };
    }
    if (url === `/api/residents/${RID}`) return { body: { resident: RESIDENT } };
    if (url === `/api/care/residents/${RID}/assignments`) {
      return { body: { assignments: list, permissions: { canEdit } } };
    }
    if (url === '/api/care/templates') {
      return {
        body: { templates: [VITALS, GLICEMIA, CURATIVO], permissions: { canEdit } },
      };
    }
    if (url.startsWith('/api/care/templates/t-vitais/versions')) {
      return {
        body: {
          versions: [
            {
              number: 2,
              at: '2026-12-07T12:00:00Z',
              actorName: 'Ana',
              summary: {
                added: [],
                removed: [],
                changed: ['Valor'],
                reordered: false,
                renamed: false,
                description: false,
              },
            },
            {
              number: 1,
              at: '2026-12-01T12:00:00Z',
              actorName: 'Sistema',
              summary: { created: true },
            },
          ],
        },
      };
    }
    return { status: 404, body: { error: 'not-found' } };
  });
}

type Calls = Array<{ url: string; init?: RequestInit }>;
const sent = (calls: Calls, method: string) => {
  const call = calls.filter((item) => item.init?.method === method).at(-1);
  return call ? { url: call.url, body: JSON.parse(String(call.init?.body)) } : null;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-07T12:00:00Z')); // segunda, 09:00 em São Paulo
  takeFlash();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function section(archived = false) {
  const go = vi.fn();
  render(
    <ResidentCareSection
      residentId={RID}
      residentName="Maria Fictícia Souza"
      archived={archived}
      go={go}
    />,
  );
  return go;
}

const openRow = async (name: string) => {
  const title = await screen.findByText(name, { selector: '.care-ra-title' });
  const row = title.closest('details') as HTMLDetailsElement;
  if (!row.open) fireEvent.click(row.querySelector('summary') as HTMLElement);
  return row;
};

describe('seção Cuidados no perfil (US1, US3, US5)', () => {
  it('enfermeiro: lista com situação e resumo, aviso de versão nova e as ações', async () => {
    serve([assignment()]);
    section();
    const row = await openRow('Sinais vitais');
    expect(screen.getByRole('heading', { level: 2, name: 'Cuidados' })).toBeTruthy();
    expect(within(row).getByText('Ativo')).toBeTruthy();
    expect(within(row).getAllByText('Todos os dias às 07:00 e 14:00').length).toBeGreaterThan(0);
    expect(within(row).getByText(/Há uma versão mais nova do modelo \(2\)/)).toBeTruthy();
    expect(within(row).getByRole('button', { name: 'Atualizar para a versão 2' })).toBeTruthy();
    expect(
      within(row).getByRole('link', { name: 'Editar Sinais vitais' }).getAttribute('href'),
    ).toBe(`/app/residentes/${RID}/cuidados/a-1`);
    expect(
      screen
        .getByRole('link', { name: 'Associar cuidado a Maria Fictícia Souza' })
        .getAttribute('href'),
    ).toBe(`/app/residentes/${RID}/cuidados/novo`);
    expect(within(row).getByText('Seg 07/12')).toBeTruthy();
  });

  it('cuidador: vê tudo, inclusive o aviso de versão, sem nenhuma ação de alteração', async () => {
    serve([assignment()], { canEdit: false });
    section();
    const row = await openRow('Sinais vitais');
    expect(within(row).getByText('Versão nova')).toBeTruthy();
    // FR-020: o resumo do que mudou aparece no aviso também para quem não pode atualizar.
    expect(await within(row).findByText('O que mudou: Versão 2: Campos alterados: Valor')).toBeTruthy();
    expect(within(row).queryByRole('button', { name: /Atualizar/ })).toBeNull();
    expect(within(row).queryByRole('link', { name: /Editar/ })).toBeNull();
    expect(within(row).queryByRole('button', { name: /Mais ações/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Associar/ })).toBeNull();
    expect(within(row).getByRole('button', { name: 'Prévia de Sinais vitais' })).toBeTruthy();
  });

  it('residente arquivado: consulta sem ações, mesmo para quem pode editar', async () => {
    serve([assignment()]);
    section(true);
    const row = await openRow('Sinais vitais');
    expect(within(row).queryByRole('button', { name: /Mais ações/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Associar/ })).toBeNull();
  });

  it('sem cuidados: estado vazio com "Associar cuidado"; encerrados ficam no fim', async () => {
    serve([]);
    section();
    expect(await screen.findByText('Nenhum cuidado associado')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Associar cuidado' })).toBeTruthy();
    cleanup();
    serve([
      assignment({ id: 'a-2', status: 'ended', ended: true, next: [] }),
      assignment({
        id: 'a-3',
        template: { ...assignment().template, id: 't-g', name: 'Glicemia' },
      }),
    ]);
    section();
    expect(await screen.findByRole('heading', { name: 'Encerrados (1)' })).toBeTruthy();
    expect(screen.getAllByText('Sinais vitais', { selector: '.care-ra-title' })).toHaveLength(1);
  });

  it('pausar: janela com retomada opcional, envia versão e requestId; o resumo é anunciado', async () => {
    const { calls } = serve([assignment()], {
      write: () => ({ body: { assignment: assignment({ status: 'paused' }) } }),
    });
    section();
    const row = await openRow('Sinais vitais');
    fireEvent.click(within(row).getByRole('button', { name: 'Mais ações de Sinais vitais' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    const dialog = screen.getByRole('dialog', { name: 'Pausar Sinais vitais' });
    const date = within(dialog).getByLabelText(/Retomar em/) as HTMLInputElement;
    expect(document.activeElement).toBe(date);
    expect(date.min).toBe('2026-12-08');
    fireEvent.change(date, { target: { value: '2026-12-10' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pausar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const post = sent(calls, 'POST');
    expect(post?.url).toBe('/api/care/assignments/a-1/pause');
    expect(post?.body).toMatchObject({ version: 3, resumeOn: '2026-12-10' });
    expect(post?.body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(screen.getByText('Sinais vitais: pausado, retoma em 10/12/2026.')).toBeTruthy();
  });

  it('atualizar versão: mostra o que mudou e envia update-version', async () => {
    const { calls } = serve([assignment()], {
      write: () => ({ body: { assignment: assignment() } }),
    });
    section();
    const row = await openRow('Sinais vitais');
    fireEvent.click(within(row).getByRole('button', { name: 'Atualizar para a versão 2' }));
    const dialog = screen.getByRole('dialog', { name: 'Atualizar para a versão 2?' });
    expect(await within(dialog).findByText('Versão 2: Campos alterados: Valor')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Atualizar' }));
    await waitFor(() =>
      expect(sent(calls, 'POST')?.url).toBe('/api/care/assignments/a-1/update-version'),
    );
  });

  it('conflito ao agir fica dentro da janela, recarrega a lista e oferece Recarregar', async () => {
    const { calls } = serve([assignment()], {
      write: () => ({ status: 409, body: { error: 'assignment-changed', version: 4 } }),
    });
    section();
    const row = await openRow('Sinais vitais');
    fireEvent.click(within(row).getByRole('button', { name: 'Mais ações de Sinais vitais' }));
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar' }));
    const dialog = screen.getByRole('dialog', { name: 'Encerrar Sinais vitais?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Encerrar hoje' }));
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(within(dialog).getByRole('alert').textContent).toContain('Outra pessoa alterou');
    // FR-025: a lista foi recarregada e a janela oferece "Recarregar", que a fecha.
    const lists = calls.filter((call) => call.url === `/api/care/residents/${RID}/assignments`);
    expect(lists.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Recarregar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

function editor(assignmentId?: string) {
  const go = vi.fn();
  render(<AssignmentEditorPage residentId={RID} assignmentId={assignmentId} go={go} />);
  return go;
}

const addTime = (index: number, time: string) => {
  const box = document.getElementById(
    (screen.getAllByLabelText('Novo horário')[index] as HTMLInputElement).id,
  ) as HTMLInputElement;
  fireEvent.change(box, { target: { value: time } });
  fireEvent.click(screen.getAllByRole('button', { name: 'Adicionar horário' })[index]);
};

describe('editor de associação (US1, US2, FR-026)', () => {
  it('escolha mostra só modelos disponíveis que o residente ainda não tem', async () => {
    serve([assignment()]); // já tem Sinais vitais
    editor();
    expect(await screen.findByRole('heading', { level: 1, name: 'Associar cuidado' })).toBeTruthy();
    expect(screen.getByText('Maria Fictícia Souza · Quarto 8')).toBeTruthy();
    const options = screen
      .getAllByRole('radio')
      .map((radio) => radio.closest('label')?.textContent);
    expect(options.some((text) => text?.includes('Glicemia'))).toBe(true);
    expect(options.some((text) => text?.includes('Sinais vitais'))).toBe(false);
    expect(options.some((text) => text?.includes('Curativo'))).toBe(false); // desativado
    fireEvent.change(screen.getByLabelText('Buscar cuidado'), { target: { value: 'xyz' } });
    expect(screen.getByText('Nenhum cuidado encontrado para “xyz”.')).toBeTruthy();
  });

  it('vários agendamentos: resumo ao vivo, sobreposição e envio normalizado', async () => {
    const { calls } = serve([]);
    const go = editor();
    fireEvent.click(await screen.findByRole('radio', { name: /Sinais vitais/ }));
    addTime(0, '14:00');
    addTime(0, '07:00');
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar agendamento' }));
    const second = screen
      .getAllByRole('group')
      .find((g) => g.textContent?.includes('Agendamento 2'));
    expect(second).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Segunda' })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Terça' })[0]);
    addTime(1, '07:00');
    addTime(1, '08:00');
    const check = screen.getByRole('complementary', { name: 'Conferir antes de salvar' });
    expect(
      within(check).getByText('Todos os dias às 07:00 e 14:00 · Segunda e terça às 07:00 e 08:00'),
    ).toBeTruthy();
    expect(
      within(check).getByText('O horário 07:00 aparece em dois agendamentos; ele conta uma vez.'),
    ).toBeTruthy();
    expect(within(check).getByText('Seg 07/12')).toBeTruthy(); // 14:00 de hoje
    expect(screen.getAllByRole('complementary')).toHaveLength(1); // uma versão no DOM
    fireEvent.click(screen.getByRole('button', { name: 'Associar cuidado' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith(`/app/residentes/${RID}?aba=cuidados`));
    const post = sent(calls, 'POST');
    expect(post?.url).toBe(`/api/care/residents/${RID}/assignments`);
    expect(post?.body).toMatchObject({
      templateId: 't-vitais',
      startsOn: '2026-12-07',
      endsOn: null,
      notes: null,
      schedules: [
        { kind: 'daily', times: ['07:00', '14:00'], weekdays: [], monthDays: [], onDate: null },
        {
          kind: 'weekly',
          times: ['07:00', '08:00'],
          weekdays: [1, 2],
          monthDays: [],
          onDate: null,
        },
      ],
    });
    expect(takeFlash()).toBe('Sinais vitais: cuidado associado a Maria Fictícia Souza.');
  });

  it('horário repetido no mesmo agendamento não entra e o aviso fica junto ao campo', async () => {
    serve([]);
    editor();
    fireEvent.click(await screen.findByRole('radio', { name: /Glicemia/ }));
    addTime(0, '07:00');
    addTime(0, '07:00');
    const input = screen.getByLabelText('Novo horário') as HTMLInputElement;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Esse horário já está neste agendamento.')).toBeTruthy();
    expect(screen.getAllByRole('listitem').filter((li) => li.textContent === '07:00')).toHaveLength(
      1,
    );
  });

  it('erro na tela antes de enviar: semanal sem dias leva o foco ao primeiro dia', async () => {
    const { calls } = serve([]);
    editor();
    fireEvent.click(await screen.findByRole('radio', { name: /Glicemia/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Dias da semana' }));
    addTime(0, '08:00');
    fireEvent.click(screen.getByRole('button', { name: 'Associar cuidado' }));
    expect(await screen.findByText('Agendamento 1: Escolha pelo menos um dia.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Segunda'));
    expect(sent(calls, 'POST')).toBeNull();
  });

  it('erro do servidor: foco no campo; o mesmo envio repete o requestId, outro conteúdo não', async () => {
    let reply: { status?: number; body?: unknown } = {
      status: 400,
      body: { error: 'invalid-field', field: 'schedules.0.times', reason: 'no-times' },
    };
    const { calls } = serve([], { write: () => reply });
    editor();
    fireEvent.click(await screen.findByRole('radio', { name: /Glicemia/ }));
    addTime(0, '07:00');
    fireEvent.click(screen.getByRole('button', { name: 'Associar cuidado' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Novo horário')));
    const first = sent(calls, 'POST')?.body.requestId;
    reply = { status: 503, body: { error: 'care-unavailable' } };
    fireEvent.click(screen.getByRole('button', { name: 'Associar cuidado' }));
    expect(
      await screen.findByText(/não está disponível agora\. O que você digitou continua aqui\./),
    ).toBeTruthy();
    expect(sent(calls, 'POST')?.body.requestId).toBe(first);
    addTime(0, '09:00');
    fireEvent.click(screen.getByRole('button', { name: 'Associar cuidado' }));
    await waitFor(() => expect(sent(calls, 'POST')?.body.requestId).not.toBe(first));
  });

  it('alterações não salvas pedem confirmação antes de sair', async () => {
    serve([]);
    editor();
    fireEvent.click(await screen.findByRole('radio', { name: /Glicemia/ }));
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(confirmLeave()).toBe(false);
    expect(ask).toHaveBeenCalled();
  });

  it('editar: carrega os agendamentos, envia PUT com a versão e trata o conflito', async () => {
    const { calls } = serve([assignment()], {
      write: () => ({ status: 409, body: { error: 'assignment-changed', version: 4 } }),
    });
    editor('a-1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Editar cuidado' })).toBeTruthy();
    expect(screen.getByText('07:00')).toBeTruthy();
    expect(
      screen.getByText('As mudanças valem a partir de agora. O que já passou não muda.'),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Observações/), { target: { value: 'Sentada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    const reload = await screen.findByRole('button', { name: 'Recarregar' });
    await waitFor(() => expect(document.activeElement).toBe(reload));
    const put = sent(calls, 'PUT');
    expect(put?.url).toBe('/api/care/assignments/a-1');
    expect(put?.body).toMatchObject({ version: 3, notes: 'Sentada' });
  });
});

describe('moldura e Logs (D-009, T020)', () => {
  it('editor de associação sem barra inferior; títulos e frases dos Logs', async () => {
    const { showBottomBar } = await import('../../src/features/access/menu');
    const { titleFor } = await import('../../src/features/access/routes');
    const { describeLog } = await import('../../src/features/access/logText');
    expect(showBottomBar(`/app/residentes/${RID}`, false)).toBe(true);
    expect(showBottomBar(`/app/residentes/${RID}/cuidados/novo`, false)).toBe(false);
    expect(showBottomBar(`/app/residentes/${RID}/cuidados/a-1`, false)).toBe(false);
    expect(titleFor(`/app/residentes/${RID}/cuidados/novo`)).toBe('Associar cuidado');
    expect(titleFor(`/app/residentes/${RID}/cuidados/a-1`)).toBe('Editar cuidado do residente');
    const base = {
      id: 'c-1',
      kind: 'care' as const,
      at: '2026-12-07T12:00:00Z',
      actor: { id: null, name: 'Ana', username: null },
      target: null,
      resident: { id: RID, name: 'Maria' },
      detail: {},
      changes: {},
      template: { id: 't', name: 'Glicemia', version: 2 },
    };
    const title = (type: string) => describeLog({ ...base, type } as never).title;
    expect(title('assignment_created')).toBe('Associou o cuidado “Glicemia”');
    expect(title('assignment_paused')).toBe('Pausou o cuidado “Glicemia”');
    expect(title('assignment_version_updated')).toBe(
      'Atualizou para a versão 2 o cuidado “Glicemia”',
    );
    expect(title('assignment_deleted')).toBe('Excluiu a associação do cuidado “Glicemia”');
  });
});

describe('abas Cadastro | Cuidados no perfil (ajuste aprovado em 2026-12-09)', () => {
  function profile(search = '') {
    window.history.replaceState(null, '', `/app/residentes/${RID}${search}`);
    render(<ResidentProfilePage residentId={RID} go={vi.fn()} careOn />);
  }

  it('abre em Cadastro com o contador da aba Cuidados; trocar de aba muda o endereço', async () => {
    serve([assignment(), assignment({ id: 'a-2', status: 'ended', ended: true })]);
    profile();
    const cadastro = await screen.findByRole('tab', { name: 'Cadastro' });
    expect(cadastro.getAttribute('aria-selected')).toBe('true');
    const cuidados = await screen.findByRole('tab', { name: 'Cuidados, 1 ativos' });
    expect(screen.getByRole('link', { name: 'Editar' })).toBeTruthy(); // Editar do cadastro
    expect(screen.queryByText('Sinais vitais', { selector: '.care-ra-title' })).toBeNull();
    fireEvent.click(cuidados);
    expect(
      await screen.findAllByText('Sinais vitais', { selector: '.care-ra-title' }),
    ).toHaveLength(2); // ativo e encerrado
    expect(window.location.search).toBe('?aba=cuidados');
    expect(screen.queryByRole('link', { name: 'Editar' })).toBeNull(); // só na aba Cadastro
    expect(screen.getByRole('tabpanel', { name: /Cuidados/ })).toBeTruthy();
    // Setas trocam de aba e levam o foco.
    fireEvent.keyDown(screen.getByRole('tab', { name: /Cuidados/ }), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Cadastro' }));
    expect(window.location.search).toBe('');
  });

  it('?aba=cuidados (volta do editor) abre direto em Cuidados', async () => {
    serve([assignment()]);
    profile('?aba=cuidados');
    expect(await screen.findByText('Sinais vitais', { selector: '.care-ra-title' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Cuidados/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });

  it('sem o módulo de cuidados, o perfil fica sem abas', async () => {
    serve([]);
    window.history.replaceState(null, '', `/app/residentes/${RID}`);
    render(<ResidentProfilePage residentId={RID} go={vi.fn()} />);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Maria Fictícia Souza' }),
    ).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
  });
});
