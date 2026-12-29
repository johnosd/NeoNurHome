import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmLeave } from '../../src/features/access/leaveGuard';
import { takeFlash } from '../../src/features/care/flash';
import { MedicationEditorPage } from '../../src/features/medication/MedicationEditorPage';
import type { MedicationTab as TabData, MedicationView } from '../../src/features/medication/types';
import { mockFetch } from './access-helpers';

// 017 (US1, T029): editor — horários fixos ou se necessário, agendamento na Rotina, trocar dose,
// erro do servidor no campo, `requestId` por intenção e aviso ao sair.

const RID = '33333333-3333-4333-8333-333333333333';

const MED: MedicationView = {
  id: 'm1',
  version: 4,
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
  guidance: null,
  prescriptionId: null,
  status: 'active',
  group: 'scheduled',
  tags: [],
  replaces: null,
  replacedBy: null,
  today: [],
  lastDose: null,
  dosesToday: null,
  createdBy: { name: 'Bruna' },
  createdAt: '2026-12-01T10:00',
  updatedBy: { name: 'Bruna' },
  updatedAt: '2026-12-01T10:00',
};

const TAB: TabData = {
  resident: { id: RID, name: 'Maria Fictícia Souza', archived: false },
  today: { recorded: 0, total: 0, late: 0 },
  medications: [MED],
  prescriptions: [],
  permissions: { canEdit: true, caregiverRoutes: ['oral', 'topica'] },
};

type Write = (url: string, body: Record<string, unknown>) => { status?: number; body?: unknown };

function serve(write?: Write) {
  return mockFetch((url, init) => {
    if ((init?.method ?? 'GET') === 'POST') {
      return write?.(url, JSON.parse(String(init?.body))) ?? { status: 201, body: { medication: MED } };
    }
    if (url === `/api/medication/residents/${RID}`) return { body: TAB };
    return { status: 404, body: { error: 'not-found' } };
  });
}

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

const posts = (calls: Array<{ url: string; init?: RequestInit }>) =>
  calls.filter((c) => c.init?.method === 'POST').map((c) => ({ url: c.url, body: JSON.parse(String(c.init?.body)) }));

describe('editor de medicamento (US1)', () => {
  it('cadastra com horários fixos, frase pronta e agendamento na Rotina', async () => {
    const { calls } = serve();
    const go = vi.fn();
    render(<MedicationEditorPage residentId={RID} mode="new" go={go} />);
    fireEvent.change(await screen.findByLabelText(/^Nome/), { target: { value: 'Metformina' } });
    fireEvent.change(screen.getByLabelText(/^Concentração/), { target: { value: '850 mg' } });
    fireEvent.change(screen.getByLabelText(/^Dose \*/), { target: { value: '1 comprimido' } });
    for (const time of ['19:00', '07:00']) {
      fireEvent.change(screen.getByLabelText('Novo horário'), { target: { value: time } });
      fireEvent.click(screen.getByRole('button', { name: /Adicionar horário/ }));
    }
    expect(screen.getAllByText('Todos os dias às 07:00 e 19:00').length).toBeGreaterThan(0);
    expect(screen.getByText(/cuidador, enfermagem e gestor registram a dose/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar medicamento' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith(`/app/residentes/${RID}?aba=medicamentos`));
    const [sent] = posts(calls);
    expect(sent.url).toBe(`/api/medication/residents/${RID}/medications`);
    expect(sent.body).toMatchObject({
      name: 'Metformina',
      kind: 'scheduled',
      schedule: { kind: 'daily', times: ['07:00', '19:00'], weekdays: [] },
      inRoutine: true,
      startsOn: '2026-12-07',
    });
    expect(takeFlash()).toBe('Metformina 850 mg: medicamento cadastrado.');
  });

  it('"Nova receita" abre o popup da receita sem sair do editor', async () => {
    serve();
    const go = vi.fn();
    render(<MedicationEditorPage residentId={RID} mode="new" go={go} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Nova receita' }));
    expect(await screen.findByRole('dialog', { name: 'Adicionar receita' })).toBeTruthy();
    expect(go).not.toHaveBeenCalled();
  });

  it('a receita nova sugere o dia da casa, mesmo com o aparelho já no dia seguinte', async () => {
    vi.stubEnv('TZ', 'UTC');
    vi.setSystemTime(new Date('2026-12-08T01:00:00Z')); // 07/12 às 22:00 em São Paulo
    serve();
    render(<MedicationEditorPage residentId={RID} mode="new" go={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Nova receita' }));
    const dialog = await screen.findByRole('dialog', { name: 'Adicionar receita' });
    expect(within(dialog).getByLabelText(/Data da receita/)).toHaveProperty('value', '2026-12-07');
    vi.unstubAllEnvs();
  });

  it('via restrita avisa; "se necessário" troca os campos e desliga a Rotina', async () => {
    const { calls } = serve();
    render(<MedicationEditorPage residentId={RID} mode="new" go={vi.fn()} />);
    fireEvent.change(await screen.findByLabelText(/^Via/), { target: { value: 'subcutanea' } });
    expect(screen.getByText(/só enfermagem e gestor registram a dose/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Se necessário/));
    expect(screen.queryByLabelText('Novo horário')).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Quando usar/), { target: { value: 'Dor' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar medicamento' }));
    await waitFor(() => expect(posts(calls)).toHaveLength(1));
    expect(posts(calls)[0].body).toMatchObject({ kind: 'prn', schedule: null, inRoutine: false, prnWhen: 'Dor' });
  });

  it('erro do servidor aparece no campo; reenviar o mesmo conteúdo reusa o requestId', async () => {
    let first = true;
    const { calls } = serve(() => {
      if (first) {
        first = false;
        return { status: 400, body: { error: 'invalid-field', field: 'schedule.times', reason: 'no-times' } };
      }
      return { status: 500, body: { error: 'request-failed' } };
    });
    render(<MedicationEditorPage residentId={RID} mode="new" go={vi.fn()} />);
    fireEvent.change(await screen.findByLabelText(/^Nome/), { target: { value: 'Metformina' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar medicamento' }));
    expect(await screen.findByText('Adicione pelo menos um horário.', { selector: '.care-error' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar medicamento' }));
    await waitFor(() => expect(posts(calls)).toHaveLength(2));
    const [a, b] = posts(calls);
    expect(a.body.requestId).toBe(b.body.requestId);
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('trocar dose: compara atual e novo, envia versão, data e motivo', async () => {
    const { calls } = serve((url) =>
      url.endsWith('/replace') ? { status: 201, body: { medication: MED, replaced: MED } } : { status: 404, body: {} },
    );
    const go = vi.fn();
    render(<MedicationEditorPage residentId={RID} medicationId="m1" mode="replace" go={go} />);
    const block = (await screen.findByRole('heading', { name: 'O que muda' })).closest('section') as HTMLElement;
    expect(within(block).getByText('Losartana potássica 50 mg')).toBeTruthy();
    expect((screen.getByLabelText(/^A partir de/) as HTMLInputElement).value).toBe('2026-12-08');
    fireEvent.change(screen.getByLabelText(/^Nova concentração/), { target: { value: '100 mg' } });
    fireEvent.change(screen.getByLabelText(/^Nova dose/), { target: { value: '1 comprimido' } });
    fireEvent.change(screen.getByLabelText(/^Motivo da troca/), { target: { value: 'Dose aumentada' } });
    expect(within(block).getByText('Losartana potássica 100 mg')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar dose' }));
    await waitFor(() => expect(go).toHaveBeenCalled());
    const [sent] = posts(calls);
    expect(sent.url).toBe('/api/medication/medications/m1/replace');
    expect(sent.body).toMatchObject({
      version: 4,
      from: '2026-12-08',
      strength: '100 mg',
      reason: 'Dose aumentada',
      schedule: { kind: 'daily', times: ['08:00', '20:00'] },
    });
  });

  it('editar sem mudar nada não pede confirmação ao sair; mudar pede', async () => {
    serve();
    render(<MedicationEditorPage residentId={RID} medicationId="m1" mode="edit" go={vi.fn()} />);
    const dose = (await screen.findByLabelText(/^Dose \*/)) as HTMLInputElement;
    expect(dose.value).toBe('1 comprimido');
    expect(confirmLeave()).toBe(true);
    fireEvent.change(dose, { target: { value: '2 comprimidos' } });
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(confirmLeave()).toBe(false);
    expect(ask).toHaveBeenCalled();
  });
});

describe('trocar dose como no print 07 (T057)', () => {
  it('mostra o último dia, a receita e o agendamento, e envia os dois', async () => {
    const { calls } = serve((url) =>
      url.endsWith('/replace') ? { status: 201, body: { medication: MED, replaced: MED } } : { status: 404, body: {} },
    );
    const go = vi.fn();
    render(<MedicationEditorPage residentId={RID} medicationId="m1" mode="replace" go={go} />);
    const block = (await screen.findByRole('heading', { name: 'O que muda' })).closest('section') as HTMLElement;
    expect(within(block).getByText('Último dia: 07/12/2026')).toBeTruthy();
    expect(within(block).getByLabelText(/^Receita/)).toBeTruthy();
    expect(within(block).getByRole('button', { name: 'Nova receita' })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /Agendamento na Rotina/ }));
    fireEvent.change(screen.getByLabelText(/^Nova concentração/), { target: { value: '100 mg' } });
    fireEvent.change(screen.getByLabelText(/^Nova dose/), { target: { value: '1 comprimido' } });
    fireEvent.click(screen.getByRole('button', { name: 'Trocar dose' }));
    await waitFor(() => expect(go).toHaveBeenCalled());
    expect(posts(calls)[0].body).toMatchObject({ prescriptionId: null, inRoutine: false });
  });
});
