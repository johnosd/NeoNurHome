// Validação dos plantões (020): espelho de `care/shifts.py:parse_shifts` (os dois rodam
// `backend/tests/fixtures/shift_cases_020.json`) e a cobertura das 24 h desenhada na tela.

export interface ShiftDraft {
  name: string;
  start: string; // HH:MM
  end: string;
}

export interface Shift extends ShiftDraft {
  key: string;
}

export interface ShiftConfig {
  shifts: Shift[];
  version: number;
}

export type ShiftError = 'count' | 'name' | 'time' | 'empty' | 'gap' | 'overlap';

export const MAX_SHIFTS = 4;
export const NAME_MAX = 30;
const DAY = 1440;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const minute = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
export const clock = (value: number) =>
  `${String(Math.floor(value / 60) % 24).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;

const nameKey = (name: string) =>
  name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

export const wraps = (shift: ShiftDraft) => shift.end <= shift.start;

/** [início, fim) em minutos; o que vira a meia-noite passa de 1440. */
function span(shift: ShiftDraft): [number, number] {
  const first = minute(shift.start);
  const last = minute(shift.end);
  return [first, last <= first ? last + DAY : last];
}

export const hours = (shift: ShiftDraft) => {
  const [first, last] = span(shift);
  return `${String((last - first) / 60).replace('.', ',')} h`;
};

export interface Run {
  from: number;
  to: number; // passa de 1440 quando o trecho atravessa a meia-noite
  shifts: number[]; // vazio = sem plantão; 2+ = sobreposição
}

/** Trechos sem plantão ou com mais de um (só os plantões com as duas horas). */
export function problems(list: ShiftDraft[]): Run[] {
  const marks: number[][] = Array.from({ length: DAY }, () => []);
  list.forEach((shift, index) => {
    if (!HHMM.test(shift.start) || !HHMM.test(shift.end)) return;
    const [first, last] = span(shift);
    for (let at = first; at < last; at += 1) marks[at % DAY].push(index);
  });
  const runs: Run[] = [];
  marks.forEach((shifts, at) => {
    const previous = runs.at(-1);
    if (previous && previous.shifts.join() === shifts.join()) previous.to = at + 1;
    else runs.push({ from: at, to: at + 1, shifts });
  });
  const first = runs[0];
  const last = runs.at(-1);
  if (runs.length > 1 && last && first.shifts.join() === last.shifts.join()) {
    runs.pop();
    runs[0] = { from: last.from, to: first.to + DAY, shifts: first.shifts };
  }
  return runs.filter((run) => run.shifts.length !== 1);
}

export type Parsed = { ok: Shift[] } | { error: ShiftError; at?: string };

export function parseShifts(list: ShiftDraft[]): Parsed {
  if (list.length > MAX_SHIFTS) return { error: 'count' };
  const clean = list.map((s) => ({ ...s, name: s.name.replace(/\s+/g, ' ').trim() }));
  for (const shift of clean) {
    if (!shift.name || shift.name.length > NAME_MAX) return { error: 'name' };
    if (!HHMM.test(shift.start) || !HHMM.test(shift.end)) return { error: 'time' };
    if (shift.start === shift.end && clean.length > 1) return { error: 'empty' };
  }
  if (new Set(clean.map((s) => nameKey(s.name))).size !== clean.length) return { error: 'name' };
  const sorted = [...clean].sort((a, b) => a.start.localeCompare(b.start));
  if (sorted.length) {
    // Como no servidor: a primeira hora a partir de 00:00, e a sobreposição antes do buraco.
    const marks: number[] = Array.from({ length: DAY }, () => 0);
    for (const shift of sorted) {
      const [first, last] = span(shift);
      for (let at = first; at < last; at += 1) marks[at % DAY] += 1;
    }
    const over = marks.findIndex((count) => count > 1);
    if (over >= 0) return { error: 'overlap', at: clock(over) };
    const gap = marks.indexOf(0);
    if (gap >= 0) return { error: 'gap', at: clock(gap) };
  }
  return { ok: sorted.map((s, i) => ({ ...s, key: `s${i + 1}` })) };
}

/** As frases do bloqueio, como no protótipo (todas, não só a primeira). */
export function messages(list: ShiftDraft[]): string[] {
  const found: string[] = [];
  const names = list.map((s) => nameKey(s.name));
  if (names.some((name) => !name)) found.push('Dê um nome a cada plantão.');
  if (list.some((s) => !HHMM.test(s.start) || !HHMM.test(s.end))) {
    found.push('Informe o início e o fim de cada plantão.');
  }
  if (list.length > 1) {
    for (const shift of list) {
      if (shift.start && shift.start === shift.end) {
        found.push(`${shift.name} começa e termina na mesma hora.`);
      }
    }
  }
  if (list.length) {
    for (const run of problems(list)) {
      const range = `das ${clock(run.from)} às ${clock(run.to)}`;
      found.push(
        run.shifts.length === 0
          ? `D${range.slice(1)}, nenhum plantão cobre o horário.`
          : `${run.shifts.map((i) => list[i].name).join(' e ')} se sobrepõem ${range}.`,
      );
    }
  }
  if (names.some((name, i) => name && names.indexOf(name) !== i)) {
    found.push('Dois plantões têm o mesmo nome.');
  }
  return found;
}
