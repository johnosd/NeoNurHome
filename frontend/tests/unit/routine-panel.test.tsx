import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoutinePanel } from '../../src/features/care/panel/RoutinePanel';
import type { DaySummary } from '../../src/features/care/routine/types';
import { mockFetch } from './access-helpers';

const hours = (filled: Record<number, Partial<DaySummary['hours'][number]>> = {}) =>
  Array.from({ length: 17 }, (_, i) => ({
    hour: 6 + i,
    done: 0,
    open: 0,
    late: 0,
    skipped: 0,
    ...filled[6 + i],
  }));

const summary = (over: Partial<DaySummary> = {}): DaySummary => ({
  day: 'today',
  date: '2026-12-08',
  today: '2026-12-08',
  nowAt: '12:00',
  total: 6,
  counts: { done: 1, open: 3, late: 1, skipped: 1, cancelled: 1 },
  hours: hours({
    8: { done: 1 },
    10: { skipped: 1 },
    11: { late: 1 },
    15: { open: 2 },
    22: { open: 1 },
  }),
  pause: null,
  previousLate: 0,
  ...over,
});

const yesterday = (over: Partial<DaySummary> = {}) =>
  summary({
    day: 'yesterday',
    date: '2026-12-07',
    nowAt: null,
    previousLate: null,
    counts: { done: 0, open: 0, late: 5, skipped: 0, cancelled: 0 },
    total: 5,
    hours: hours({ 10: { late: 1 }, 14: { late: 2 }, 22: { late: 1 } }),
    ...over,
  });

const asked = (calls: Array<{ url: string }>) =>
  calls.filter((c) => c.url.includes('/routine/summary')).map((c) => c.url.split('day=')[1]);

let visibility = 'visible';
function show(state: 'visible' | 'hidden') {
  visibility = state;
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'visibilityState');
});

const go = vi.fn();
const open = () => render(<RoutinePanel go={go} />);

describe('painel de rotinas (014, US1)', () => {
  it('mostra os quatro números, o veredito, a referência e o rodapé', async () => {
    mockFetch(() => ({ body: summary() }));
    open();
    expect(await screen.findByText('Hoje · 12:00')).toBeTruthy();
    const nums = screen.getByRole('group', { name: /Totais/ });
    expect(within(nums).getByRole('button', { name: /Feitas/ }).textContent).toBe('1Feitas');
    expect(within(nums).getByRole('button', { name: /Abertas/ }).textContent).toBe('3Abertas');
    expect(within(nums).getByRole('button', { name: /Em atraso/ }).textContent).toBe('1Em atraso');
    expect(within(nums).getByRole('button', { name: /Não realizadas/ }).textContent).toBe(
      '1Não realizadas',
    );
    expect(screen.getByText('1 em atraso')).toBeTruthy();
    expect(screen.getByText('Canceladas ficam fora da conta: 1')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Abrir a Rotina' }).getAttribute('href')).toBe(
      '/app/rotina?data=2026-12-08&mostrar=late',
    );
  });

  it('sem atraso diz "Sem atrasos" e o link vai à Rotina sem filtro', async () => {
    mockFetch(() =>
      ({
        body: summary({ counts: { done: 2, open: 3, late: 0, skipped: 0, cancelled: 0 } }),
      }),
    );
    open();
    expect(await screen.findByText('Sem atrasos')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Abrir a Rotina' }).getAttribute('href')).toBe(
      '/app/rotina?data=2026-12-08',
    );
  });

  it('dia sem tarefas: zeros, sem veredito e a mensagem de vazio', async () => {
    mockFetch(() => ({
      body: summary({
        total: 0,
        counts: { done: 0, open: 0, late: 0, skipped: 0, cancelled: 0 },
        hours: hours(),
      }),
    }));
    open();
    expect(await screen.findByText('Nenhuma rotina agendada.')).toBeTruthy();
    expect(screen.queryByText('Sem atrasos')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Rotinas por hora' })).toBeNull();
  });

  it('primeira falha: erro com "Tentar novamente", que recarrega', async () => {
    let offline = true;
    const { calls } = mockFetch(() => (offline ? { status: 500, body: {} } : { body: summary() }));
    open();
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Não foi possível carregar as rotinas.',
    );
    offline = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Hoje · 12:00')).toBeTruthy();
    expect(asked(calls)).toEqual(['today', 'today']);
  });

  it('pausa geral ativa avisa desde que horas', async () => {
    mockFetch(() => ({ body: summary({ pause: { since: '2026-12-08T10:30' } }) }));
    open();
    expect((await screen.findByText(/Rotina pausada desde 10:30/)).textContent).toContain(
      'refletem só o que existe',
    );
  });

  it('só contagens: nenhum nome, foto ou imagem de residente no painel', async () => {
    mockFetch(() => ({ body: summary() }));
    open();
    await screen.findByText('Hoje · 12:00');
    expect(screen.queryByRole('img')).toBeNull();
    expect(document.querySelector('img')).toBeNull();
  });
});

describe('painel de rotinas (014, US3: atualização automática)', () => {
  it('busca de novo a cada 60 s e para com a aba escondida; ao voltar, busca na hora', async () => {
    vi.useFakeTimers();
    const { calls } = mockFetch(() => ({ body: summary() }));
    open();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(asked(calls)).toEqual(['today']);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(asked(calls)).toEqual(['today', 'today']);

    show('hidden');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(180_000);
    });
    expect(asked(calls)).toHaveLength(2);

    show('visible');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(asked(calls)).toHaveLength(3);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(asked(calls)).toHaveLength(4);
  });

  it('atualização que falha mantém os números e avisa; a seguinte recupera', async () => {
    vi.useFakeTimers();
    let broken = false;
    mockFetch(() =>
      broken ? { status: 500, body: {} } : { body: summary() },
    );
    open();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText('Hoje · 12:00')).toBeTruthy();
    broken = true;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByText(/Não foi possível atualizar/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Feitas/ }).textContent).toBe('1Feitas');
    expect(screen.queryByRole('alert')).toBeNull();
    broken = false;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.queryByText(/Não foi possível atualizar/)).toBeNull();
  });

  it('desmontar para o ciclo', async () => {
    vi.useFakeTimers();
    const { calls } = mockFetch(() => ({ body: summary() }));
    const view = open();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    view.unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300_000);
    });
    expect(asked(calls)).toEqual(['today']);
  });
});

describe('painel de rotinas (014, US4: Ontem)', () => {
  it('Ontem pede o dia anterior, mostra "encerrado", sem linha "agora", e a atualização continua nele', async () => {
    vi.useFakeTimers();
    const { calls } = mockFetch((url) => ({
      body: url.includes('day=yesterday') ? yesterday() : summary(),
    }));
    open();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(document.querySelector('.rp-now')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ontem' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText('Ontem · encerrado')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ontem' }).getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('.rp-now')).toBeNull();
    expect(screen.getByRole('link', { name: 'Abrir a Rotina' }).getAttribute('href')).toBe(
      '/app/rotina?data=2026-12-07&mostrar=late',
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(asked(calls).at(-1)).toBe('yesterday');
  });

  it('resposta atrasada de Hoje não sobrescreve Ontem', async () => {
    let releaseToday: (() => void) | undefined;
    const slowToday = new Promise<void>((resolve) => {
      releaseToday = resolve;
    });
    mockFetch(async (url) => {
      if (url.includes('day=today')) await slowToday;
      return { body: url.includes('day=yesterday') ? yesterday() : summary() };
    });
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Ontem' }));
    expect(await screen.findByText('Ontem · encerrado')).toBeTruthy();
    releaseToday?.();
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText('Ontem · encerrado')).toBeTruthy();
    expect(screen.queryByText('Hoje · 12:00')).toBeNull();
  });

  it('aviso de ontem: aparece só em Hoje com atrasos de ontem, não muda os números e leva a Ontem', async () => {
    const { calls } = mockFetch((url) => ({
      body: url.includes('day=yesterday') ? yesterday() : summary({ previousLate: 2 }),
    }));
    open();
    const warning = await screen.findByRole('button', { name: '2 de ontem ainda em atraso' });
    expect(screen.getByRole('button', { name: /Em atraso/ }).textContent).toBe('1Em atraso');
    fireEvent.click(warning);
    expect(await screen.findByText('Ontem · encerrado')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /de ontem ainda em atraso/ })).toBeNull();
    expect(asked(calls)).toEqual(['today', 'yesterday']);
  });

  it('sem atrasos de ontem não há aviso', async () => {
    mockFetch(() => ({ body: summary({ previousLate: 0 }) }));
    open();
    await screen.findByText('Hoje · 12:00');
    expect(screen.queryByRole('button', { name: /de ontem ainda em atraso/ })).toBeNull();
  });
});

describe('painel de rotinas (014, US5: destaque e detalhe)', () => {
  it('tocar no número destaca a situação no gráfico e tocar de novo limpa', async () => {
    mockFetch(() => ({ body: summary() }));
    open();
    const late = await screen.findByRole('button', { name: /Em atraso/ });
    const chart = screen.getByRole('group', { name: 'Rotinas por hora' });
    expect(chart.getAttribute('data-focus')).toBe('');
    fireEvent.click(late);
    expect(late.getAttribute('aria-pressed')).toBe('true');
    expect(chart.getAttribute('data-focus')).toBe('late');
    fireEvent.click(late);
    expect(late.getAttribute('aria-pressed')).toBe('false');
    expect(chart.getAttribute('data-focus')).toBe('');
  });

  it('tocar numa coluna mostra o detalhe da hora; de novo limpa; trocar o dia limpa', async () => {
    mockFetch((url) => ({ body: url.includes('day=yesterday') ? yesterday() : summary() }));
    open();
    const column = await screen.findByRole('button', {
      name: '15h: 0 feitas, 2 abertas, 0 em atraso, 0 não realizadas',
    });
    fireEvent.click(column);
    expect(column.getAttribute('aria-pressed')).toBe('true');
    expect(
      screen.getAllByRole('status').some((node) =>
        node.textContent === '15h: 0 feitas, 2 abertas, 0 em atraso, 0 não realizadas',
      ),
    ).toBe(true);
    fireEvent.click(column);
    expect(column.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(column);
    fireEvent.click(screen.getByRole('button', { name: 'Ontem' }));
    await screen.findByText('Ontem · encerrado');
    expect(
      screen.getAllByRole('status').some((node) => /^\d+h: /.test(node.textContent ?? '')),
    ).toBe(false);
  });

  it('virada do dia com a tela aberta: a atualização traz outra data e limpa a seleção', async () => {
    vi.useFakeTimers();
    let next = false;
    mockFetch(() => ({
      body: next ? summary({ date: '2026-12-09', today: '2026-12-09' }) : summary(),
    }));
    open();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    const name = '15h: 0 feitas, 2 abertas, 0 em atraso, 0 não realizadas';
    fireEvent.click(screen.getByRole('button', { name }));
    fireEvent.click(screen.getByRole('button', { name: /Em atraso/ }));
    expect(screen.getByRole('button', { name }).getAttribute('aria-pressed')).toBe('true');
    // mesma data na atualização: a seleção continua
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByRole('button', { name }).getAttribute('aria-pressed')).toBe('true');
    next = true;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByRole('button', { name }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: /Em atraso/ }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('uma só parada de Tab: setas, Home e End movem o foco', async () => {
    mockFetch(() => ({ body: summary() }));
    open();
    const chart = await screen.findByRole('group', { name: 'Rotinas por hora' });
    const columns = within(chart).getAllByRole('button');
    expect(columns).toHaveLength(17);
    const stops = () => columns.filter((c) => c.tabIndex === 0);
    expect(stops()).toHaveLength(1);
    expect(stops()[0]).toBe(columns[6]); // abre na hora de "agora" (12h)

    fireEvent.keyDown(columns[6], { key: 'ArrowRight' });
    expect(document.activeElement).toBe(columns[7]);
    expect(stops()).toEqual([columns[7]]);
    fireEvent.keyDown(columns[7], { key: 'Home' });
    expect(document.activeElement).toBe(columns[0]);
    fireEvent.keyDown(columns[0], { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(columns[0]);
    fireEvent.keyDown(columns[0], { key: 'End' });
    expect(document.activeElement).toBe(columns[16]);
    await waitFor(() => expect(stops()).toEqual([columns[16]]));
  });
});
