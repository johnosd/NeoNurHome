// Regras de agendamento (011) na tela: a MESMA fixture do servidor (schedule_cases_011.json).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  houseNow,
  nextOccurrences,
  overlaps,
  parseAssignmentInput,
  ScheduleError,
  type ScheduleState,
  status,
  summary,
} from '../../src/features/care/assignments/schedule';
import type { Schedule } from '../../src/features/care/assignments/types';

type Raw = Record<string, unknown>;
type Named = { name: string };
// Lida em tempo de execução: o build da imagem só copia frontend/ e não enxerga backend/.
const fixture = JSON.parse(
  readFileSync(resolve(__dirname, '../../../backend/tests/fixtures/schedule_cases_011.json'), 'utf8'),
) as {
  now: string;
  parse: Array<Named & { input: Raw; expected?: unknown; error?: { field: string; reason: string } }>;
  summary: Array<{ schedules: Raw[]; expected: string }>;
  status: Array<Named & { today: string; state: Raw; expected: string }>;
  next: Array<Named & { now?: string; state: Raw; expected: string[] }>;
  overlaps: Array<Named & { schedules: Raw[]; expected: string[] }>;
};

function expand(value: unknown): unknown {
  if (typeof value === 'string' && value.startsWith('@repeat:')) {
    const [, char, count] = value.split(':');
    return char.repeat(Number(count));
  }
  if (Array.isArray(value)) return value.map(expand);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, expand(v)]));
  }
  return value;
}

const full = (item: Raw): Schedule =>
  ({
    weekdays: [],
    monthDays: [],
    onDate: null,
    ...item,
  }) as unknown as Schedule;

function state(data: Raw): ScheduleState {
  return {
    startsOn: data.startsOn as string,
    endsOn: (data.endsOn as string | undefined) ?? null,
    ended: data.endedAt != null,
    pausedOn: (data.pausedOn as string | undefined) ?? null,
    resumeOn: (data.resumeOn as string | undefined) ?? null,
    schedules: ((data.schedules as Raw[] | undefined) ?? []).map(full),
  };
}

const today = fixture.now.slice(0, 10);

describe('agendamentos (fixture comum com o servidor)', () => {
  it.each(fixture.parse.map((c) => [c.name, c] as const))('parse: %s', (_name, c) => {
    const raw = expand(c.input) as Raw;
    if ('error' in c && c.error) {
      let caught: unknown;
      try {
        parseAssignmentInput(raw, today);
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(ScheduleError);
      const error = caught as ScheduleError;
      expect({ field: error.field, reason: error.reason }).toEqual(c.error);
      return;
    }
    expect(parseAssignmentInput(raw, today)).toEqual((c as { expected: unknown }).expected);
  });

  it.each(fixture.summary.map((c) => [c.expected, c] as const))('resumo: %s', (_t, c) => {
    expect(summary((c.schedules as Raw[]).map(full))).toBe(c.expected);
  });

  it.each(fixture.status.map((c) => [c.name, c] as const))('situação: %s', (_n, c) => {
    expect(status(state(c.state as Raw), c.today)).toBe(c.expected);
  });

  it.each(fixture.next.map((c) => [c.name, c] as const))('próximos: %s', (_n, c) => {
    const now = ('now' in c && c.now) || fixture.now;
    expect(nextOccurrences(state(c.state as Raw), now as string)).toEqual(c.expected);
  });

  it.each(fixture.overlaps.map((c) => [c.name, c] as const))('sobreposição: %s', (_n, c) => {
    expect(overlaps((c.schedules as Raw[]).map(full))).toEqual(c.expected);
  });

  it('a hora da casa vem do fuso de São Paulo, não do aparelho', () => {
    expect(houseNow(new Date('2026-12-07T12:00:00Z'))).toBe('2026-12-07T09:00');
    expect(houseNow(new Date('2026-12-08T02:30:00Z'))).toBe('2026-12-07T23:30');
  });
});
