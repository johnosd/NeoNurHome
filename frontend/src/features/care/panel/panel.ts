// Funções puras do painel de rotinas da Visão geral (014). Nenhuma regra de situação aqui (D-001):
// o servidor já mandou os números; este arquivo só escolhe alturas, posições e textos.

import type { DaySummary, HourColumn, SummaryStatus } from '../routine/types';

export const STATUS_ORDER: readonly SummaryStatus[] = ['done', 'open', 'late', 'skipped'];

export const STATUS_NAME: Record<SummaryStatus, string> = {
  done: 'Feitas',
  open: 'Abertas',
  late: 'Em atraso',
  skipped: 'Não realizadas',
};

export const columnTotal = (column: HourColumn): number =>
  column.done + column.open + column.late + column.skipped;

/** A maior coluna do eixo define a escala comum (mínimo 1, para não dividir por zero). */
export const maxColumn = (hours: readonly HourColumn[]): number =>
  Math.max(1, ...hours.map(columnTotal));

/** Altura de um pedaço da coluna, em % da área do gráfico. */
export const heightPercent = (count: number, max: number): number => (count / max) * 100;

export const hourLabel = (hour: number): string => `${hour}h`;

/** Posição horizontal da linha "agora" (0–100 %), ou `null` fora do eixo ou sem `nowAt`. */
export function nowPosition(nowAt: string | null, hours: readonly HourColumn[]): number | null {
  if (!nowAt || hours.length === 0) return null;
  const [hh, mm] = nowAt.split(':').map(Number);
  const index = hours.findIndex((column) => column.hour === hh);
  if (index < 0 || Number.isNaN(mm)) return null;
  return ((index + mm / 60) / hours.length) * 100;
}

export type Verdict =
  | { kind: 'none' }
  | { kind: 'ok'; text: string }
  | { kind: 'late'; text: string };

export function verdict(summary: Pick<DaySummary, 'total' | 'counts'>): Verdict {
  if (summary.total === 0) return { kind: 'none' };
  const late = summary.counts.late;
  return late > 0 ? { kind: 'late', text: `${late} em atraso` } : { kind: 'ok', text: 'Sem atrasos' };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "15h: 4 feitas, 3 abertas, 0 em atraso, 0 não realizadas" (nome acessível e linha de detalhe). */
export function detailText(column: HourColumn): string {
  return `${hourLabel(column.hour)}: ${[
    plural(column.done, 'feita', 'feitas'),
    plural(column.open, 'aberta', 'abertas'),
    `${column.late} em atraso`,
    plural(column.skipped, 'não realizada', 'não realizadas'),
  ].join(', ')}`;
}

/** Referência do dia no cabeçalho: "Hoje · 15:20" ou "Ontem · encerrado". */
export const dayReference = (summary: Pick<DaySummary, 'day' | 'nowAt'>): string =>
  summary.day === 'today' ? `Hoje · ${summary.nowAt ?? ''}`.trim() : 'Ontem · encerrado';

/** `/app/rotina` no dia mostrado; com atraso, já filtrada por "Atrasados" (P2, D-008). */
export function rotinaLink(summary: Pick<DaySummary, 'date' | 'counts'>): string {
  const filter = summary.counts.late > 0 ? '&mostrar=late' : '';
  return `/app/rotina?data=${summary.date}${filter}`;
}

/** "HH:MM" de um instante "AAAA-MM-DDTHH:MM" (como o servidor manda as pausas). */
export const clockOf = (moment: string): string => moment.slice(11, 16);
