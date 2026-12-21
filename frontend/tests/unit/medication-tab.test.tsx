import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { takeFlash } from '../../src/features/care/flash';
import { MedicationTab } from '../../src/features/medication/MedicationTab';
import type { MedicationTab as TabData, MedicationView, PrescriptionView } from '../../src/features/medication/types';
import { ResidentProfilePage } from '../../src/features/residents/ResidentProfilePage';
import { mockFetch } from './access-helpers';

// 017 (US1, T029): aba Medicamentos — grupos, etiquetas que o servidor manda, "Hoje", receitas,
// ações só para quem edita, terceira aba no perfil só com a medicação ligada.

const RID = '22222222-2222-4222-8222-222222222222';

const med = (extra: Partial<MedicationView> = {}): MedicationView => ({
  id: 'm1',
  version: 1,
  residentId: RID,
  name: 'Losartana potássica',
  strength: '50 mg',
  form: 'comprimido',
  route: 'oral',
  dose: '1 comprimido',
  kind: 'scheduled',
  schedule: { kind: 'daily', times: ['08:00', '20:00'], weekdays: [] },
  summary: 'Todos os dias às 08:00 e 20:00',
  inRoutine: true,
  prnWhen: null,
  prnLimit: null,
  startsOn: '2026-12-01',
  endsOn: null,
  endedAt: null,
  endReason: null,
  guidance: 'Aferir a pressão antes.',
  prescriptionId: null,
  status: 'active',
  group: 'scheduled',
  tags: ['noPrescription'],
  replaces: null,
  replacedBy: null,
  today: [
    { time: '08:00', taskId: 't1', status: 'done' },
    { time: '20:00', taskId: 't2', status: 'pending' },
  ],
  lastDose: null,
  dosesToday: null,
  createdBy: { name: 'Bruna Lima' },
  createdAt: '2026-12-01T10:00',
  updatedBy: { name: 'Bruna Lima' },
  updatedAt: '2026-12-01T10:00',
  ...extra,
});

const RX: PrescriptionView = {
  id: 'rx1',
  version: 1,
  doctor: 'Dr. Paulo Mendes',
  crm: 'CRM-SP 123456',
  issuedOn: '2026-12-02',
  validUntil: '2026-12-10',
  notes: null,
  validity: { state: 'expiring', days: 3 },
  inUse: 1,
  deleted: false,
  fileId: 'f1',
  file: { contentType: 'image/jpeg', size: 10 },
  fileUrl: '/api/medication/prescriptions/rx1/file',
  createdBy: { name: 'Bruna Lima' },
  createdAt: '2026-12-02T15:40',
};

function tab(canEdit: boolean, medications: MedicationView[]): TabData {
  return {
    resident: { id: RID, name: 'Maria Fictícia Souza', archived: false },
    today: { recorded: 1, total: 2, late: 1 },
    medications,
    prescriptions: [RX],
    permissions: { canEdit, caregiverRoutes: ['oral', 'topica'] },
  };
}

const LIST = [
  med(),
  med({
    id: 'm2',
    name: 'Insulina NPH',
    strength: '100 UI/mL',
    form: 'injetavel',
    route: 'subcutanea',
    tags: ['nurseOnly'],
    prescriptionId: 'rx1',
  }),
  med({
    id: 'm3',
    name: 'Dipirona',
    strength: '500 mg',
    kind: 'prn',
    schedule: null,
    summary: null,
    inRoutine: false,
    prnWhen: 'Febre ou dor',
    group: 'prn',
    tags: ['prn'],
    today: null,
    lastDose: { at: '2026-12-07T06:10', by: { name: 'Ana Souza' }, note: 'Temperatura 38,1 °C.', outcome: 'given' },
    dosesToday: 1,
  }),
  med({
    id: 'm0',
    strength: '25 mg',
    status: 'replaced',
    group: 'ended',
    tags: ['replaced'],
    endsOn: '2026-11-30',
    replacedBy: { id: 'm1', name: 'Losartana potássica', strength: '50 mg', startsOn: '2026-12-01', endsOn: null },
    today: null,
  }),
];

function serve(data: TabData) {
  return mockFetch((url) => {
    if (url === `/api/medication/residents/${RID}`) return { body: data };
    return { status: 404, body: { error: 'not-found' } };
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-07T12:00:00Z'));
  takeFlash();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const open = async (name: string) => {
  const title = await screen.findByText(name, { selector: '.md-nm strong' });
  const row = title.closest('details') as HTMLDetailsElement;
  if (!row.open) fireEvent.click(row.querySelector('summary') as HTMLElement);
  return row;
};

describe('aba Medicamentos (US1)', () => {
  it('enfermeiro: grupos, "Hoje", etiquetas, ações e receitas', async () => {
    serve(tab(true, LIST));
    const onCount = vi.fn();
    render(<MedicationTab residentId={RID} go={vi.fn()} onCount={onCount} />);
    expect(await screen.findByRole('heading', { level: 2, name: 'Medicamentos' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Medicamentos em uso (3)' })).toBeTruthy();
    // sem os cabeçalhos de agrupamento: uma lista só, a etiqueta fica no item
    expect(screen.queryByText(/^Com horário/)).toBeNull();
    expect(screen.queryByText(/^Se necessário \(/)).toBeNull();
    expect(screen.getAllByRole('list').filter((list) => list.classList.contains('md-list'))).toHaveLength(2);
    expect(screen.getAllByText('Se necessário')).toHaveLength(1);
    expect(screen.getByText('Encerrados e substituídos (1)')).toBeTruthy();
    expect(screen.getByText('1 de 2 doses registradas')).toBeTruthy();
    expect(screen.getByText('1 em atraso')).toBeTruthy();
    expect(onCount).toHaveBeenCalledWith(3);
    expect(screen.getByRole('link', { name: /Cadastrar medicamento/ }).getAttribute('href')).toBe(
      `/app/residentes/${RID}/medicamentos/novo`,
    );

    const losartana = await open('Losartana potássica 50 mg');
    expect(within(losartana).getByText('Sem receita anexada')).toBeTruthy();
    expect(within(losartana).getByText('1 comprimido · oral · diário às 08:00 e 20:00')).toBeTruthy();
    expect(within(losartana).getByText('Administrado', { exact: false })).toBeTruthy();
    expect(within(losartana).getByRole('link', { name: /Trocar dose/ }).getAttribute('href')).toBe(
      `/app/residentes/${RID}/medicamentos/m1/trocar`,
    );

    const insulina = await open('Insulina NPH 100 UI/mL');
    expect(within(insulina).getByText('Só enfermagem')).toBeTruthy();
    expect(within(insulina).getByText(/registro só por enfermagem ou gestor/)).toBeTruthy();

    const dipirona = await open('Dipirona 500 mg');
    expect(within(dipirona).getByText(/hoje às 06:10 por Ana Souza/)).toBeTruthy();
    expect(within(dipirona).getByText(/Doses de hoje: 1/)).toBeTruthy();

    expect(screen.getByText('Vence em 3 dias')).toBeTruthy();
    expect(screen.getByText('1 medicamento em uso')).toBeTruthy();
  });

  it('a aba não tem botão para adicionar receita: ela nasce no cadastro do medicamento', async () => {
    serve(tab(true, LIST));
    render(<MedicationTab residentId={RID} go={vi.fn()} />);
    await screen.findByRole('heading', { level: 2, name: 'Medicamentos' });
    expect(screen.queryByRole('button', { name: /Adicionar receita/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Adicionar$/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Cadastrar medicamento/ })).toBeTruthy();
  });

  it('cuidador vê tudo, sem cadastrar, editar nem "Sem receita anexada"', async () => {
    serve(tab(false, LIST.map((m) => ({ ...m, tags: m.tags.filter((t) => t !== 'noPrescription') }))));
    render(<MedicationTab residentId={RID} go={vi.fn()} />);
    const row = await open('Losartana potássica 50 mg');
    expect(screen.queryByRole('link', { name: /Cadastrar medicamento/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Adicionar receita/ })).toBeNull();
    expect(within(row).queryByText('Sem receita anexada')).toBeNull();
    expect(within(row).queryByRole('link', { name: /Editar/ })).toBeNull();
    expect(within(row).getByRole('button', { name: /Histórico/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Ver receita de Dr. Paulo Mendes/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Receita · Dr. Paulo Mendes' });
    expect(within(dialog).getByRole('img', { name: 'Receita de Dr. Paulo Mendes' })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /Editar dados/ })).toBeNull();
  });

  it('o substituído leva ao que o substituiu', async () => {
    serve(tab(true, LIST));
    render(<MedicationTab residentId={RID} go={vi.fn()} />);
    const old = await open('Losartana potássica 25 mg');
    expect(within(old).getByText('Substituído')).toBeTruthy();
    fireEvent.click(within(old).getByRole('button', { name: 'Losartana potássica 50 mg' }));
    const target = document.querySelector('details[data-md="m1"]') as HTMLDetailsElement;
    expect(target.open).toBe(true);
  });

  it('fora da Rotina: mostra quem desativou e ativa com confirmação (US4)', async () => {
    const off = med({
      inRoutine: false,
      today: null,
      tags: ['outOfRoutine'],
      routineOff: { by: { name: 'Bruna Lima' }, at: '2026-12-02T15:52' },
    });
    const { calls } = mockFetch((url, init) => {
      if ((init?.method ?? 'GET') === 'POST') return { body: { medication: med() } };
      if (url === `/api/medication/residents/${RID}`) return { body: tab(true, [off]) };
      return { status: 404, body: { error: 'not-found' } };
    });
    render(<MedicationTab residentId={RID} go={vi.fn()} />);
    const row = await open('Losartana potássica 50 mg');
    expect(within(row).getByText('Desativado por Bruna Lima em 02/12/2026 15:52.')).toBeTruthy();
    fireEvent.click(within(row).getByRole('button', { name: 'Ativar agendamento' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ativar agendamento?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ativar' }));
    await waitFor(() => expect(screen.getByText('Agendamento ativado.')).toBeTruthy());
    const post = calls.find((c) => c.init?.method === 'POST');
    expect(post?.url).toBe('/api/medication/medications/m1/routine');
    expect(JSON.parse(String(post?.init?.body))).toMatchObject({ version: 1, enabled: true });
  });

  it('"se necessário": registra com motivo obrigatório e sem mandar o horário não mexido (US3)', async () => {
    const { calls } = mockFetch((url, init) => {
      if ((init?.method ?? 'GET') === 'POST') return { body: { administration: {} } };
      if (url === `/api/medication/residents/${RID}`) return { body: tab(false, LIST) };
      return { status: 404, body: { error: 'not-found' } };
    });
    render(<MedicationTab residentId={RID} go={vi.fn()} room="8" />);
    const row = await open('Dipirona 500 mg');
    fireEvent.click(within(row).getByRole('button', { name: 'Registrar dose' }));
    const dialog = await screen.findByRole('dialog', { name: 'Registrar dose (se necessário)' });
    expect(within(dialog).getByText('Acomodação 8')).toBeTruthy();
    expect(within(dialog).getByText(/Última dose hoje às 06:10 por Ana Souza \(há 2 h 50 min\)/)).toBeTruthy();
    expect((within(dialog).getByLabelText(/Horário em que deu/) as HTMLInputElement).value).toBe('09:00');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Registrar dose' }));
    expect(within(dialog).getByText('Conte o motivo ou o que observou.')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(/Motivo e observação/), { target: { value: 'Dor' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Registrar dose' }));
    await waitFor(() => expect(screen.getByText('Dose registrada.')).toBeTruthy());
    const post = calls.find((c) => c.init?.method === 'POST');
    expect(post?.url).toBe('/api/medication/medications/m3/prn');
    const body = JSON.parse(String(post?.init?.body));
    expect(body.note).toBe('Dor');
    expect(body.givenAt).toBeUndefined();
  });

  it('um horário depois de agora conta como ontem', async () => {
    const { calls } = mockFetch((url, init) => {
      if ((init?.method ?? 'GET') === 'POST') return { body: { administration: {} } };
      if (url === `/api/medication/residents/${RID}`) return { body: tab(true, LIST) };
      return { status: 404, body: { error: 'not-found' } };
    });
    render(<MedicationTab residentId={RID} go={vi.fn()} />);
    const row = await open('Dipirona 500 mg');
    fireEvent.click(within(row).getByRole('button', { name: 'Registrar dose' }));
    const dialog = await screen.findByRole('dialog', { name: 'Registrar dose (se necessário)' });
    fireEvent.change(within(dialog).getByLabelText(/Horário em que deu/), { target: { value: '23:30' } });
    expect(within(dialog).getByText('Conta como ontem, 06/12 às 23:30.')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(/Motivo e observação/), { target: { value: 'Dor' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Registrar dose' }));
    await waitFor(() => expect(screen.getByText('Dose registrada.')).toBeTruthy());
    const post = calls.find((c) => c.init?.method === 'POST');
    expect(JSON.parse(String(post?.init?.body)).givenAt).toBe('2026-12-06T23:30');
  });

  it('encerrar pede confirmação e envia versão e motivo', async () => {
    const { calls } = mockFetch((url, init) => {
      if ((init?.method ?? 'GET') === 'POST') return { body: { medication: med({ status: 'ended' }) } };
      if (url === `/api/medication/residents/${RID}`) return { body: tab(true, LIST) };
      return { status: 404, body: { error: 'not-found' } };
    });
    render(<MedicationTab residentId={RID} go={vi.fn()} />);
    const row = await open('Losartana potássica 50 mg');
    fireEvent.click(within(row).getByRole('button', { name: 'Mais ações de Losartana potássica 50 mg' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Encerrar medicamento' }));
    const dialog = await screen.findByRole('dialog', { name: 'Encerrar medicamento?' });
    fireEvent.change(within(dialog).getByLabelText(/Motivo/), { target: { value: 'Suspenso' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Encerrar' }));
    await waitFor(() => expect(screen.getByText('Medicamento encerrado.')).toBeTruthy());
    const post = calls.find((c) => c.init?.method === 'POST');
    expect(post?.url).toBe('/api/medication/medications/m1/end');
    expect(JSON.parse(String(post?.init?.body))).toMatchObject({ version: 1, reason: 'Suspenso' });
  });
});

describe('terceira aba no perfil', () => {
  const RESIDENT = {
    id: RID,
    version: 1,
    archived: false,
    name: 'Maria Fictícia Souza',
    photo: null,
    data: { name: 'Maria Fictícia Souza' },
    hidden: [],
    files: {},
    qrUrl: '',
    createdAt: '2026-12-01T12:00:00Z',
    createdBy: { name: 'X' },
    updatedAt: '2026-12-01T12:00:00Z',
    updatedBy: { name: 'X' },
    permissions: { canEdit: true, canArchive: true, canViewHistory: true },
  };
  const serveProfile = () =>
    mockFetch((url) => {
      if (url === `/api/residents/${RID}`) return { body: { resident: RESIDENT } };
      if (url === `/api/care/residents/${RID}/assignments`) {
        return { body: { assignments: [], permissions: { canEdit: true } } };
      }
      if (url === `/api/medication/residents/${RID}`) return { body: tab(true, LIST) };
      return { status: 404, body: { error: 'not-found' } };
    });

  it('sem a medicação ligada o perfil fica com duas abas', async () => {
    serveProfile();
    render(<ResidentProfilePage residentId={RID} go={vi.fn()} careOn />);
    await screen.findByRole('heading', { level: 1, name: 'Maria Fictícia Souza' });
    expect(screen.getAllByRole('tab').map((t) => t.textContent?.trim())).toEqual([
      'Cadastro',
      expect.stringMatching(/^Cuidados/),
    ]);
  });

  it('com a medicação, a aba Medicamentos mostra a contagem e abre por setas', async () => {
    serveProfile();
    window.history.replaceState(null, '', `/app/residentes/${RID}`);
    render(<ResidentProfilePage residentId={RID} go={vi.fn()} careOn medicationOn />);
    const tabs = await screen.findAllByRole('tab');
    expect(tabs).toHaveLength(3);
    const meds = screen.getByRole('tab', { name: /Medicamentos/ });
    await waitFor(() => expect(meds.textContent).toContain('3'));
    fireEvent.keyDown(screen.getByRole('tab', { name: /Cadastro/ }), { key: 'ArrowLeft' });
    expect(meds.getAttribute('aria-selected')).toBe('true');
    expect(window.location.search).toBe('?aba=medicamentos');
    expect(await screen.findByRole('heading', { level: 2, name: 'Medicamentos' })).toBeTruthy();
    window.history.replaceState(null, '', '/');
  });
});

describe('troca agendada: o antigo ainda em uso (T054 a T056)', () => {
  const NEXT = { id: 'm9', name: 'Losartana potássica', strength: '100 mg', startsOn: '2026-12-14', endsOn: null };
  const old = (extra: Partial<MedicationView> = {}) =>
    med({
      id: 'm8',
      status: 'replaced',
      group: 'ended',
      tags: ['replaced'],
      endsOn: '2026-12-13',
      inUseUntil: '2026-12-13',
      replacedBy: NEXT,
      ...extra,
    });

  it('fica junto dos ativos, com até quando vale, as doses de hoje e "Encerrar"', async () => {
    serve(tab(true, [old()]));
    const onCount = vi.fn();
    render(<MedicationTab residentId={RID} go={vi.fn()} onCount={onCount} />);
    const row = await open('Losartana potássica 50 mg');
    expect(screen.getByRole('heading', { name: 'Medicamentos em uso (1)' })).toBeTruthy();
    expect(screen.queryByText(/Encerrados e substituídos/)).toBeNull();
    expect(onCount).toHaveBeenCalledWith(1);
    expect(within(row).getByText('Vale até 13/12')).toBeTruthy();
    expect(within(row).getByText(/Continua valendo até 13\/12\/2026/)).toBeTruthy();
    expect(within(row).getByText('Administrado', { exact: false })).toBeTruthy();
    expect(within(row).queryByRole('link', { name: /Editar/ })).toBeNull();
    expect(within(row).queryByRole('link', { name: /Trocar dose/ })).toBeNull();
    fireEvent.click(within(row).getByRole('button', { name: /Encerrar medicamento/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Encerrar medicamento?' });
    expect(within(dialog).getByText(/Losartana potássica 100 mg começa em 14\/12\/2026/)).toBeTruthy();
  });

  it('o "se necessário" substituído a partir de amanhã ainda registra hoje', async () => {
    serve(
      tab(false, [
        old({
          kind: 'prn',
          schedule: null,
          summary: null,
          inRoutine: false,
          prnWhen: 'Febre ou dor',
          today: null,
          endsOn: '2026-12-07',
          inUseUntil: '2026-12-07',
        }),
      ]),
    );
    render(<MedicationTab residentId={RID} go={vi.fn()} />);
    const row = await open('Losartana potássica 50 mg');
    expect(screen.getByRole('heading', { name: 'Medicamentos em uso (1)' })).toBeTruthy();
    expect(within(row).getByText('Vale até hoje')).toBeTruthy();
    expect(within(row).getByRole('button', { name: /Registrar dose/ })).toBeTruthy();
    expect(within(row).queryByRole('button', { name: /Encerrar medicamento/ })).toBeNull();
  });

  it('o histórico sai em português, com datas brasileiras e os dias da semana', async () => {
    const changes = {
      schedule: {
        before: { kind: 'weekly', times: ['08:00'], weekdays: [1] },
        after: { kind: 'weekly', times: ['08:00'], weekdays: [6] },
      },
      route: { before: 'oral', after: 'subcutanea' },
      endsOn: { before: null, after: '2026-12-07' },
      endedAt: { before: null, after: '2026-12-07T10:05' },
      endReason: { before: null, after: 'suspenso' },
    };
    mockFetch((url) => {
      if (url === `/api/medication/residents/${RID}`) return { body: tab(true, [med()]) };
      if (url === '/api/medication/medications/m1/history') {
        return {
          body: {
            events: [
              {
                type: 'medication_ended',
                at: '2026-12-07T10:05',
                by: { name: 'Bruna Lima' },
                detail: 'suspenso',
                changes,
                administration: null,
              },
            ],
          },
        };
      }
      return { status: 404, body: { error: 'not-found' } };
    });
    render(<MedicationTab residentId={RID} go={vi.fn()} />);
    const row = await open('Losartana potássica 50 mg');
    fireEvent.click(within(row).getByRole('button', { name: /Mais ações/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Histórico' }));
    const dialog = await screen.findByRole('dialog', { name: /^Histórico/ });
    const line = await within(dialog).findByText(/Encerrado ·/);
    expect(line.textContent).toContain('Horários: Segunda às 08:00 → Sábado às 08:00');
    expect(line.textContent).toContain('Via: Oral → Subcutânea');
    expect(line.textContent).toContain('Término: — → 07/12/2026');
    expect(line.textContent).toContain('Encerrado em: — → 07/12/2026 10:05');
    expect(line.textContent).not.toMatch(/endedAt|endReason|subcutanea/);
    expect(line.textContent?.match(/suspenso/g)).toHaveLength(1);
  });
});

describe('celular: uma bolinha flutuante no lugar dos botões do topo', () => {
  const asMobile = () =>
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: /max-width/.test(query),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));

  it('quem edita vê uma bolinha para cadastrar e os botões do topo somem', async () => {
    asMobile();
    serve(tab(true, LIST));
    render(<MedicationTab residentId={RID} go={vi.fn()} />);
    await screen.findByRole('heading', { level: 2, name: 'Medicamentos' });
    expect(document.querySelectorAll('.md-fab')).toHaveLength(1);
    expect(document.querySelector('.md-phead-acts')).toBeNull(); // um DOM por largura
    expect(screen.getByRole('link', { name: 'Cadastrar medicamento' }).getAttribute('href')).toBe(
      `/app/residentes/${RID}/medicamentos/novo`,
    );
    expect(screen.queryByRole('button', { name: /Adicionar receita/ })).toBeNull(); // nasce no cadastro
  });

  it('o cuidador não vê bolinha nem botões', async () => {
    asMobile();
    serve(tab(false, LIST));
    render(<MedicationTab residentId={RID} go={vi.fn()} />);
    await screen.findByRole('heading', { level: 2, name: 'Medicamentos' });
    expect(document.querySelector('.md-fab')).toBeNull();
    expect(screen.queryByRole('link', { name: /Cadastrar medicamento/ })).toBeNull();
  });

  it('no PC continuam os botões no topo, sem bolinha', async () => {
    serve(tab(true, LIST));
    render(<MedicationTab residentId={RID} go={vi.fn()} />);
    await screen.findByRole('heading', { level: 2, name: 'Medicamentos' });
    expect(document.querySelector('.md-fab')).toBeNull();
    expect(document.querySelector('.md-phead-acts')).toBeTruthy();
  });
});
