// Espelho de backend/app/care/schedule.py (011): validação, resumo, situação, próximos horários e
// sobreposição. Os dois rodam backend/tests/fixtures/schedule_cases_011.json: MANTENHA EM SINCRONIA.
// Regras em .sdd/specs/011-associacao-cuidados/logic/schedule.md. Datas são texto "YYYY-MM-DD" e
// horários "HH:MM" no fuso da casa; a conta de dias é feita em UTC só para não depender do aparelho.

import type { AssignmentInput, AssignmentStatus, Schedule, ScheduleKind } from './types';

export const HOUSE_TIME_ZONE = 'America/Sao_Paulo';
export const MAX_SCHEDULES = 10;
export const MAX_TIMES = 12;
export const MAX_NOTES = 500;
const KINDS: readonly ScheduleKind[] = ['daily', 'weekly', 'monthly', 'once'];
export const WEEKDAY_NAMES = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
export const WEEKDAY_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

export class ScheduleError extends Error {
  readonly field: string;
  readonly reason: string;
  constructor(field: string, reason: string) {
    super(`${field}: ${reason}`);
    this.field = field;
    this.reason = reason;
  }
}

// Tempo ------------------------------------------------------------------------------------------
/** "YYYY-MM-DDTHH:MM" da casa para um instante (o relógio do aparelho, nunca o fuso dele). */
export function houseNow(at: Date = new Date()): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: HOUSE_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);
export const addDays = (day: string, count: number) => {
  const date = utc(day);
  date.setUTCDate(date.getUTCDate() + count);
  return iso(date);
};
export const isoWeekday = (day: string) => {
  const weekday = utc(day).getUTCDay();
  return weekday === 0 ? 7 : weekday;
};
const lastDayOfMonth = (day: string) => {
  const date = utc(day);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
};
/** "24/12/2026". */
export const brDate = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;

// Entrada ----------------------------------------------------------------------------------------
export function isDate(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const date = utc(raw);
  return !Number.isNaN(date.getTime()) && iso(date) === raw;
}

function parseDate(raw: unknown, field: string): string {
  if (!isDate(raw)) throw new ScheduleError(field, 'invalid');
  return raw;
}

function parseNotes(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') throw new ScheduleError('notes', 'invalid');
  const text = raw.split(/\s+/).filter(Boolean).join(' ');
  if (!text) return null;
  if (Array.from(text).length > MAX_NOTES) throw new ScheduleError('notes', 'too-long');
  return text;
}

function parseDays(raw: unknown, field: string, high: number): number[] {
  if (!Array.isArray(raw)) throw new ScheduleError(field, 'invalid');
  for (const value of raw) {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > high) {
      throw new ScheduleError(field, 'invalid');
    }
  }
  if (raw.length === 0) throw new ScheduleError(field, 'no-days');
  return [...new Set(raw as number[])].sort((a, b) => a - b);
}

/** "7:00" → "07:00"; `null` se não for hora exata de 00:00 a 23:59. */
export function normalizeTime(raw: unknown): string | null {
  const match = typeof raw === 'string' ? /^(\d{1,2}):(\d{2})$/.exec(raw) : null;
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, '0')}:${match[2]}`;
}

function parseTimes(raw: unknown, field: string): string[] {
  if (!Array.isArray(raw)) throw new ScheduleError(field, 'invalid');
  if (raw.length === 0) throw new ScheduleError(field, 'no-times');
  if (raw.length > MAX_TIMES) throw new ScheduleError(field, 'too-many-times');
  const seen = new Set<string>();
  raw.forEach((value, index) => {
    const time = normalizeTime(value);
    if (time === null) throw new ScheduleError(`${field}.${index}`, 'invalid-time');
    if (seen.has(time)) throw new ScheduleError(`${field}.${index}`, 'duplicate-time');
    seen.add(time);
  });
  return [...seen].sort();
}

export function parseSchedule(raw: unknown, index: number, today: string): Schedule {
  const path = `schedules.${index}`;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new ScheduleError(path, 'invalid');
  const item = raw as Record<string, unknown>;
  const kind = item.kind as ScheduleKind;
  if (!KINDS.includes(kind)) throw new ScheduleError(`${path}.kind`, 'invalid');
  let weekdays: number[] = [];
  let monthDays: number[] = [];
  let onDate: string | null = null;
  if (kind === 'weekly') weekdays = parseDays(item.weekdays, `${path}.weekdays`, 7);
  else if (kind === 'monthly') monthDays = parseDays(item.monthDays, `${path}.monthDays`, 31);
  else if (kind === 'once') {
    if (item.onDate === null || item.onDate === undefined) {
      throw new ScheduleError(`${path}.onDate`, 'required');
    }
    onDate = parseDate(item.onDate, `${path}.onDate`);
    if (onDate < today) throw new ScheduleError(`${path}.onDate`, 'past-date');
  }
  const times = parseTimes(item.times, `${path}.times`);
  return { kind, times, weekdays, monthDays, onDate };
}

/** Vigência, observações e agendamentos (sem `templateId`). Lança `ScheduleError`. */
export function parseAssignmentInput(raw: Record<string, unknown>, today: string): AssignmentInput {
  const startsOn =
    raw.startsOn === null || raw.startsOn === undefined
      ? today
      : parseDate(raw.startsOn, 'startsOn');
  const endsOn =
    raw.endsOn === null || raw.endsOn === undefined ? null : parseDate(raw.endsOn, 'endsOn');
  if (endsOn !== null && endsOn < startsOn) throw new ScheduleError('endsOn', 'before-start');
  const notes = parseNotes(raw.notes);
  const schedules = raw.schedules;
  if (!Array.isArray(schedules)) throw new ScheduleError('schedules', 'invalid');
  if (schedules.length === 0) throw new ScheduleError('schedules', 'no-schedules');
  if (schedules.length > MAX_SCHEDULES) throw new ScheduleError('schedules', 'too-many-schedules');
  return {
    startsOn,
    endsOn,
    notes,
    schedules: schedules.map((item, index) => parseSchedule(item, index, today)),
  };
}

// Resumo -----------------------------------------------------------------------------------------
function join(parts: string[]): string {
  if (parts.length < 2) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`;
}

export function summarizeSchedule(schedule: Schedule): string {
  const times = join(schedule.times);
  if (schedule.kind === 'daily' || (schedule.kind === 'weekly' && schedule.weekdays.length === 7)) {
    return `Todos os dias às ${times}`;
  }
  if (schedule.kind === 'weekly') {
    const days = join(schedule.weekdays.map((day) => WEEKDAY_NAMES[day - 1]));
    return `${days.charAt(0).toUpperCase()}${days.slice(1)} às ${times}`;
  }
  if (schedule.kind === 'monthly') {
    return `Todo dia ${join(schedule.monthDays.map(String))} do mês às ${times}`;
  }
  return `Em ${brDate(schedule.onDate ?? '')} às ${times}`;
}

export const summary = (schedules: Schedule[]) => schedules.map(summarizeSchedule).join(' · ');

// Situação e próximos ----------------------------------------------------------------------------
export interface ScheduleState {
  startsOn: string;
  endsOn: string | null;
  ended: boolean;
  pausedOn: string | null;
  resumeOn: string | null;
  schedules: Schedule[];
}

const pausedOnDay = (state: ScheduleState, day: string) =>
  state.pausedOn !== null &&
  state.pausedOn <= day &&
  (state.resumeOn === null || day < state.resumeOn);

export function status(state: ScheduleState, today: string): AssignmentStatus {
  if (state.ended || (state.endsOn !== null && state.endsOn < today)) return 'ended';
  if (state.startsOn > today) return 'future';
  if (pausedOnDay(state, today)) return 'paused';
  return 'active';
}

export function applies(schedule: Schedule, day: string): boolean {
  if (schedule.kind === 'daily') return true;
  if (schedule.kind === 'weekly') return schedule.weekdays.includes(isoWeekday(day));
  if (schedule.kind === 'monthly') {
    const date = Number(day.slice(8, 10));
    const last = lastDayOfMonth(day);
    return (
      schedule.monthDays.includes(date) ||
      (date === last && schedule.monthDays.some((value) => value > last))
    );
  }
  return schedule.onDate === day;
}

/** Próximos `count` horários a partir de `now` ("YYYY-MM-DDTHH:MM" da casa). */
export function nextOccurrences(state: ScheduleState, now: string, count = 5): string[] {
  if (state.ended) return [];
  const today = now.slice(0, 10);
  const current = now.slice(11, 16);
  const found: string[] = [];
  // Começa hoje ou no início, o que vier depois (datas ISO comparam como texto).
  let day = [state.startsOn, today].sort()[1];
  for (let step = 0; step < 400 && found.length < count; step += 1, day = addDays(day, 1)) {
    if (state.endsOn !== null && day > state.endsOn) break;
    if (pausedOnDay(state, day)) continue;
    const times = [
      ...new Set(state.schedules.filter((s) => applies(s, day)).flatMap((s) => s.times)),
    ].sort();
    for (const time of times) {
      if (day === today && time <= current) continue;
      found.push(`${day}T${time}`);
      if (found.length === count) break;
    }
  }
  return found;
}

// Sobreposição (FR-011) --------------------------------------------------------------------------
function canMeet(a: Schedule, b: Schedule): boolean {
  if (a.kind === 'once' && b.kind === 'once') return a.onDate === b.onDate;
  if (a.kind === 'once') return a.onDate !== null && applies(b, a.onDate);
  if (b.kind === 'once') return b.onDate !== null && applies(a, b.onDate);
  if (a.kind === 'daily' || b.kind === 'daily') return true;
  if (a.kind === 'weekly' && b.kind === 'weekly') {
    return a.weekdays.some((day) => b.weekdays.includes(day));
  }
  if (a.kind === 'monthly' && b.kind === 'monthly') {
    return a.monthDays.some((day) => b.monthDays.includes(day));
  }
  return true; // semanal × mensal sempre podem cair no mesmo dia
}

export function overlaps(schedules: Schedule[]): string[] {
  const found = new Set<string>();
  schedules.forEach((first, index) => {
    for (const second of schedules.slice(index + 1)) {
      if (!canMeet(first, second)) continue;
      for (const time of first.times) if (second.times.includes(time)) found.add(time);
    }
  });
  return [...found].sort();
}

/** "Qua 09/12 · 14:00" para um próximo horário. */
export function nextLabel(value: string): { day: string; time: string } {
  const day = value.slice(0, 10);
  return {
    day: `${WEEKDAY_SHORT[isoWeekday(day) - 1]} ${day.slice(8, 10)}/${day.slice(5, 7)}`,
    time: value.slice(11, 16),
  };
}
