import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { describeLog } from '../../src/features/access/logText';
import type { LogEventView } from '../../src/features/access/types';
import { DoseSheet } from '../../src/features/medication/DoseSheet';
import { appliedText, outcomeText, parseAmount } from '../../src/features/medication/format';
import { HistoryDialog } from '../../src/features/medication/HistoryDialog';
import { MedicationEditorPage } from '../../src/features/medication/MedicationEditorPage';
import { PrnDialog } from '../../src/features/medication/PrnDialog';
import { medLine } from '../../src/features/medication/RowMeds';
import type { AdministrationView, DoseView, MedicationTab, MedicationView } from '../../src/features/medication/types';
import { mockFetch } from './access-helpers';

// 020 (US1): dose variável no editor, dose aplicada e motivo na folha da dose, no "se necessário" e
// no histórico. A folha é a mesma no celular (só o CSS muda).

const MED = {
  id: 'm-1',
  version: 1,
  residentId: 'r-1',
  name: 'Insulina regular',
  strength: '100 UI/mL',
  form: 'injetavel',
  route: 'subcutanea',
  dose: 'Dose variável (UI)',
  doseVariable: true,
  doseUnit: 'UI',
  doseRule: 'Conforme glicemia',
  kind: 'prn',
  prnWhen: 'Glicemia acima de 300',
  prnLimit: null,
  lastDose: null,
  dosesToday: 0,
  group: 'prn',
} as unknown as MedicationView;

const dose = (variable: boolean): DoseView => ({
  taskId: 'd-1',
  date: '2026-12-09',
  time: '10:00',
  status: 'late',
  version: 1,
  resident: { id: 'r-1', name: 'Maria Fictícia', photo: null, room: null },
  medication: {
    id: 'm-1',
    name: 'Insulina regular',
    strength: '100 UI/mL',
    form: 'injetavel',
    route: 'subcutanea',
    dose: variable ? 'Dose variável (UI)' : '10 UI',
    ...(variable ? { doseVariable: true, doseUnit: 'UI', doseRule: 'Conforme glicemia' } : {}),
    guidance: null,
    nurseOnly: false,
  },
  holder: null,
  mine: false,
  record: null,
  previous: [],
  permissions: { mayRecord: true, canStart: false, canRecord: true, canCorrect: false, canRelease: false },
});

const posted = (calls: Array<{ url: string; init?: RequestInit }>, end: string) =>
  calls
    .filter((c) => c.init?.method === 'POST' && c.url.endsWith(end))
    .map((c) => JSON.parse(String(c.init?.body)));

function openSheet(variable: boolean) {
  const fetch = mockFetch((url) =>
    url === '/api/medication/doses/d-1' || url.endsWith('/record')
      ? { body: { dose: dose(variable) } }
      : { status: 404, body: { error: 'not-found' } },
  );
  render(<DoseSheet taskId="d-1" onClose={() => undefined} onChanged={() => undefined} />);
  return fetch;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('020 · dose variável', () => {
  it('formata e lê a dose aplicada', () => {
    expect(appliedText({ amount: '2.5', unit: 'UI' })).toBe('2,5 UI');
    expect(parseAmount(' 2,50 ')).toBe('2.50');
    for (const wrong of ['', '0', '-1', 'abc', '10000', '1,234']) expect(parseAmount(wrong)).toBeNull();
    expect(outcomeText({ outcome: 'not_given' })).toBe(
      'Não administrado · Motivo não informado (registro anterior)',
    );
  });

  it('pede a dose aplicada no "Sim" e envia com ponto', async () => {
    const fetch = openSheet(true);
    fireEvent.click(await screen.findByRole('radio', { name: 'Sim' }));
    expect(screen.getByText('Regra da dose:').parentElement?.textContent).toContain('Conforme glicemia');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByText('Informe a dose aplicada, em UI.')).toBeTruthy();
    expect(posted(fetch.calls, '/record')).toHaveLength(0);
    fireEvent.change(screen.getByRole('textbox', { name: /Dose aplicada/ }), { target: { value: '4,5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(posted(fetch.calls, '/record')).toHaveLength(1));
    expect(posted(fetch.calls, '/record')[0]).toMatchObject({ administered: true, appliedDose: '4.5' });
  });

  it('no "Não" exige um dos 7 motivos e a observação; dose fixa não pede dose aplicada', async () => {
    const fetch = openSheet(false);
    fireEvent.click(await screen.findByRole('radio', { name: 'Sim' }));
    expect(screen.queryByRole('textbox', { name: /Dose aplicada/ })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Não' }));
    const reasons = screen.getByRole('group', { name: /Motivo/ });
    expect(within(reasons).getAllByRole('button')).toHaveLength(7);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByText('Escolha o motivo.')).toBeTruthy();
    fireEvent.click(within(reasons).getByRole('button', { name: 'Em hospital' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByText('Conte por que a dose não foi dada.')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: /Observação/ }), { target: { value: 'Internada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(posted(fetch.calls, '/record')).toHaveLength(1));
    expect(posted(fetch.calls, '/record')[0]).toMatchObject({
      administered: false,
      reason: 'hospital',
      note: 'Internada',
    });
  });

  it('no "se necessário" pede a dose aplicada', async () => {
    const fetch = mockFetch(() => ({ status: 201, body: { administration: {} } }));
    render(
      <PrnDialog
        med={MED}
        resident={{ name: 'Maria', photo: null, room: null }}
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: /Motivo e observação/ }), { target: { value: '320' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar dose' }));
    expect(screen.getByText('Informe a dose aplicada, em UI.')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: /Dose aplicada/ }), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar dose' }));
    await waitFor(() => expect(posted(fetch.calls, '/prn')).toHaveLength(1));
    expect(posted(fetch.calls, '/prn')[0]).toMatchObject({ appliedDose: '6', note: '320' });
  });

  it('o editor troca "Dose" por unidade e regra e envia os dois', async () => {
    const tab = {
      resident: { id: 'r-1', name: 'Maria Fictícia', archived: false },
      today: { recorded: 0, total: 0, late: 0 },
      medications: [],
      prescriptions: [],
      permissions: { canEdit: true, caregiverRoutes: ['oral'] },
    } satisfies MedicationTab;
    const fetch = mockFetch((_url, init) =>
      init?.method === 'POST' ? { status: 201, body: { medication: MED } } : { body: tab },
    );
    render(<MedicationEditorPage residentId="r-1" mode="new" go={() => undefined} />);
    fireEvent.click(await screen.findByRole('checkbox', { name: /Dose variável/ }));
    expect(screen.queryByRole('textbox', { name: /^Dose \*/ })).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: /Unidade da dose/ }), { target: { value: 'UI' } });
    fireEvent.change(screen.getByRole('textbox', { name: /Regra da dose/ }), { target: { value: 'Tabela' } });
    expect(screen.getByText('Dose variável (UI)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar medicamento' }));
    await waitFor(() => expect(fetch.calls.some((c) => c.init?.method === 'POST')).toBe(true));
    const body = JSON.parse(String(fetch.calls.find((c) => c.init?.method === 'POST')?.init?.body));
    expect(body).toMatchObject({ doseVariable: true, doseUnit: 'UI', doseRule: 'Tabela' });
    expect(body).not.toHaveProperty('dose');
  });

  it('histórico e linha da Rotina mostram a dose aplicada e o motivo', async () => {
    const admin = (extra: Partial<AdministrationView>): AdministrationView =>
      ({
        id: 'a-1',
        outcome: 'given',
        note: null,
        scheduledAt: '2026-12-09T07:00',
        by: { name: 'Ana' },
        ...extra,
      }) as AdministrationView;
    const entry = (record: AdministrationView, at: string) => ({
      type: 'dose_recorded',
      at,
      by: { name: 'Ana' },
      detail: null,
      changes: null,
      administration: record,
    });
    mockFetch(() => ({
      body: {
        events: [
          entry(admin({ applied: { amount: '4', unit: 'UI' } }), '2026-12-09T07:05'),
          entry(admin({ id: 'a-2', outcome: 'not_given', reason: 'held' }), '2026-12-08T07:05'),
          entry(admin({ id: 'a-3', outcome: 'not_given', note: 'dormia' }), '2026-12-07T07:05'),
        ],
      },
    }));
    render(<HistoryDialog med={MED} prescriptions={[]} onClose={() => undefined} />);
    expect(await screen.findByText(/Administrado · 4 UI/)).toBeTruthy();
    expect(screen.getByText(/Retida por orientação/)).toBeTruthy();
    expect(screen.getByText(/Motivo não informado \(registro anterior\)/)).toBeTruthy();

    const block = { dose: '1 comprimido', route: 'oral', note: null } as Parameters<typeof medLine>[0];
    expect(medLine(block, { status: 'done', doseRecord: { applied: { amount: '4', unit: 'UI' } } })).toBe(
      '4 UI · oral',
    );
    expect(medLine(block, { status: 'skipped', doseRecord: { reason: 'away' } })).toBe(
      '1 comprimido · oral · Ausente',
    );
    expect(medLine(block, { status: 'late' })).toBe('1 comprimido · oral');
  });
});

describe('020 · dose aplicada e motivo nos Logs', () => {
  const lines = (type: string, reason?: string) =>
    describeLog({
      id: 'c-1',
      at: '2026-12-29T10:00:00Z',
      kind: 'care',
      type,
      actor: { name: 'Ana', username: 'ana' },
      target: null,
      resident: null,
      template: { id: null, name: 'Insulina regular', version: null },
      detail: reason ? { reason } : {},
      changes: {},
    } as unknown as LogEventView).lines;

  it('traduz o motivo, mostra a quantidade e não inventa linha na dose fixa', () => {
    expect(lines('dose_recorded', '4 UI')).toEqual(['Dose aplicada: 4 UI']);
    expect(lines('dose_corrected', 'hospital')).toEqual(['Não administrado · Em hospital']);
    expect(lines('prn_recorded', '2,5 mL')).toEqual(['Dose aplicada: 2,5 mL']);
    expect(lines('dose_recorded')).toEqual([]);
  });
});
