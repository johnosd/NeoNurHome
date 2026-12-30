import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { describeLog } from '../../src/features/access/logText';
import { currentKey, mainMenu, REPORTS_PATH } from '../../src/features/access/menu';
import type { LogEventView } from '../../src/features/access/types';
import { periodProblem, rangeOf } from '../../src/features/reports/period';
import { ReportPanel } from '../../src/features/reports/ReportPanel';
import { ReportsPage } from '../../src/features/reports/ReportsPage';
import type { ReportDoc, ReportOptions } from '../../src/features/reports/types';
import { mockFetch } from './access-helpers';

// 019: atalhos de período, menu por perfil e módulo, prévia, geração do PDF e Logs.

const OPTIONS: ReportOptions = {
  today: '2026-12-23',
  blocks: [
    { key: 'highlights', label: 'Destaques' },
    { key: 'measures', label: 'Medições' },
    { key: 'care', label: 'Cuidados' },
  ],
  shifts: [
    { key: 'diurno', name: 'Diurno', start: '07:00', end: '19:00' },
    { key: 'noturno', name: 'Noturno', start: '19:00', end: '07:00' },
  ],
};
const RESIDENT = { id: 'r1', name: 'Maria Fictícia', recordNumber: 17, archived: false };
const DOC: ReportDoc = {
  resident: RESIDENT,
  period: { from: '2026-12-17', to: '2026-12-23', label: '17/12/2026 a 23/12/2026' },
  generatedAt: '2026-12-23T15:10',
  empty: false,
  blocks: [
    {
      key: 'care',
      title: 'Cuidados',
      units: [
        {
          type: 'table',
          key: 'care-grid',
          title: 'Grade de cuidados · 17/12 a 23/12',
          columns: ['Horário e item', '17/12'],
          rows: [[{ text: '10:00 · Sinais vitais' }, { text: 'R*', sub: 'AL', note: '* corrigido' }]],
        },
      ],
    },
  ],
};

function serve(doc: ReportDoc = DOC, pdfStatus = 200) {
  const asked: URL[] = [];
  const posted: Array<Record<string, unknown>> = [];
  mockFetch((url, init) => {
    const found = new URL(url, 'http://local');
    if (found.pathname.endsWith('/options')) return { status: 200, body: OPTIONS };
    if (found.pathname.endsWith('/pdf')) {
      posted.push(JSON.parse(String(init?.body)));
      return { status: pdfStatus, body: pdfStatus === 200 ? {} : { error: 'request-failed' } };
    }
    if (found.pathname === '/api/reports/residents') {
      return { status: 200, body: { residents: [RESIDENT] } };
    }
    asked.push(found);
    return { status: 200, body: doc };
  });
  return { asked, posted };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('atalhos de período', () => {
  it('viram o mês e o ano', () => {
    expect(rangeOf('week', '2027-01-03')).toEqual(['2026-12-28', '2027-01-03']);
    expect(rangeOf('month', '2027-01-03')).toEqual(['2027-01-01', '2027-01-03']);
    expect(rangeOf('lastMonth', '2027-01-03')).toEqual(['2026-12-01', '2026-12-31']);
    expect(rangeOf('yesterday', '2027-01-01')).toEqual(['2026-12-31', '2026-12-31']);
  });

  it('até 93 dias, em ordem e sem futuro', () => {
    expect(periodProblem('2026-09-22', '2026-12-23', '2026-12-23')).toBeNull();
    expect(periodProblem('2026-09-21', '2026-12-23', '2026-12-23')?.[1]).toContain('são 94 dias');
    expect(periodProblem('2026-12-02', '2026-12-01', '2026-12-23')).not.toBeNull();
    expect(periodProblem('2026-12-23', '2026-12-24', '2026-12-23')).not.toBeNull();
  });
});

describe('menu', () => {
  const item = (role: 'gestor' | 'cuidador', on: boolean) =>
    mainMenu(role, true, true, false, on).find((entry) => entry.key === 'history');

  it('desligado fica "Histórico"; ligado vira "Relatórios", indisponível para o cuidador', () => {
    expect(item('gestor', false)).toEqual({ key: 'history', label: 'Histórico', disabled: true });
    expect(item('gestor', true)).toEqual({ key: 'history', label: 'Relatórios', to: REPORTS_PATH });
    expect(item('cuidador', true)).toEqual({ key: 'history', label: 'Relatórios', disabled: true });
    expect(currentKey(REPORTS_PATH)).toBe('history');
  });
});

describe('painel do relatório', () => {
  it('abre nos últimos 7 dias, mostra a prévia e pede o plantão noturno de ontem', async () => {
    const { asked } = serve();
    render(<ReportPanel residentId="r1" residentName="Maria Fictícia" />);
    const table = await screen.findByRole('table');
    expect(within(table).getByText('R*')).toBeTruthy();
    expect(screen.getByText(/registros até 23\/12 às 15:10/)).toBeTruthy();
    expect(asked[0].searchParams.get('from')).toBe('2026-12-17');
    expect(asked[0].searchParams.get('to')).toBe('2026-12-23');
    fireEvent.click(screen.getByRole('button', { name: 'Plantão' }));
    await waitFor(() => expect(asked.at(-1)?.searchParams.get('shift')).toBe('noturno'));
    expect(asked.at(-1)?.searchParams.get('from')).toBe('2026-12-22');
  });

  it('período recusado mantém a prévia e trava o PDF; um bloco de conteúdo é obrigatório', async () => {
    const { asked } = serve();
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
    render(<ReportPanel residentId="r1" />);
    await screen.findByRole('table');
    const calls = asked.length;
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-09-01' } });
    expect(screen.getByRole('alert').textContent).toContain('no máximo 93 dias');
    expect(screen.getByRole('button', { name: 'Baixar PDF' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('table')).toBeTruthy();
    expect(asked).toHaveLength(calls);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Medições' }));
    await waitFor(() => expect(asked.at(-1)?.searchParams.get('blocks')).toBe('highlights,care'));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Cuidados' }));
    expect(alert).toHaveBeenCalledWith('Escolha ao menos um bloco.');
  });

  it('no plantão, dia futuro ou vazio avisa e trava o PDF, sem pedir outra prévia', async () => {
    const { asked } = serve();
    render(<ReportPanel residentId="r1" />);
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: 'Plantão' }));
    await waitFor(() => expect(asked.at(-1)?.searchParams.get('shift')).toBe('noturno'));
    const calls = asked.length;
    const day = screen.getByLabelText('Dia em que começa');
    for (const [value, message] of [
      ['2026-12-24', 'não pode começar depois de hoje'],
      ['', 'Informe o dia do plantão'],
      ['0002-12-20', 'Informe o dia do plantão'],
    ]) {
      fireEvent.change(day, { target: { value } });
      expect(screen.getByRole('alert').textContent).toContain(message);
      expect(screen.getByRole('button', { name: 'Baixar PDF' }).hasAttribute('disabled')).toBe(true);
    }
    expect(asked).toHaveLength(calls);
    fireEvent.change(day, { target: { value: '2026-12-20' } });
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() => expect(asked.at(-1)?.searchParams.get('from')).toBe('2026-12-20'));
  });

  it('o endereço do PDF continua válido logo depois do clique', async () => {
    serve();
    const revoke = vi.fn();
    class FakeUrl extends URL {
      static createObjectURL = () => 'blob:x';
      static revokeObjectURL = revoke;
    }
    vi.stubGlobal('URL', FakeUrl);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const later = vi.spyOn(window, 'setTimeout');
    render(<ReportPanel residentId="r1" />);
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: 'Baixar PDF' }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(revoke).not.toHaveBeenCalled();
    const index = later.mock.calls.findIndex(([, delay]) => delay === 60_000);
    window.clearTimeout(later.mock.results[index].value); // o Vitest roda sem isolamento
    (later.mock.calls[index][0] as () => void)();
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });

  it('erro no PDF avisa e "Tentar de novo" repete o mesmo pedido', async () => {
    const { posted } = serve(DOC, 500);
    render(<ReportPanel residentId="r1" />);
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: 'Baixar PDF' }));
    await screen.findByText('Não foi possível gerar o PDF.');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(posted).toHaveLength(2));
    expect(posted[1].requestId).toBe(posted[0].requestId);
  });

  it('período sem registros', async () => {
    serve({ ...DOC, empty: true, blocks: [] });
    render(<ReportPanel residentId="r1" />);
    expect(await screen.findByText('Nenhum registro neste período.')).toBeTruthy();
  });
});

describe('página Relatórios e Logs', () => {
  it('busca, escolhe o residente e guarda no endereço', async () => {
    serve();
    render(<ReportsPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Maria Fictícia/ }));
    await screen.findByRole('table');
    expect(window.location.search).toBe('?residente=r1');
    fireEvent.click(screen.getByRole('button', { name: 'Trocar' }));
    expect(screen.getByLabelText('Residente')).toBeTruthy();
  });

  it('descreve a geração do PDF', () => {
    const event = {
      kind: 'reports',
      type: 'report_generated',
      detail: { period: '17/12/2026 a 23/12/2026', blocks: 'Todos' },
      changes: {},
    } as unknown as LogEventView;
    expect(describeLog(event)).toEqual({
      title: 'Gerou o relatório em PDF',
      lines: ['17/12/2026 a 23/12/2026 · Blocos: todos'],
    });
  });
});
