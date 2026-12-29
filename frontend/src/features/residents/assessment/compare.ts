// Regras puras da avaliação (020): valor de um campo, texto de uma linha, o que mudou.

import { type Field, FLAT, ROWS, type Row, SECTIONS } from './schema';

export type Data = Record<string, unknown>;

export const fieldOf = (section: string, key: string): Field =>
  SECTIONS[section].fields.find((field) => field.key === key) as Field;

export function get(data: Data, section: string, key: string): unknown {
  if (FLAT.includes(section)) return data[section];
  return (data[section] as Data | undefined)?.[key];
}

export function set(data: Data, section: string, key: string, value: unknown): Data {
  if (FLAT.includes(section)) return { ...data, [section]: value };
  return { ...data, [section]: { ...(data[section] as Data | undefined), [key]: value } };
}

/** Subcampo condicional: só vale quando o campo da seção tem um dos valores. */
export function shows(data: Data, section: string, field: Field): boolean {
  if (!field.when) return true;
  const chosen = get(data, section, field.when[0]);
  const values = Array.isArray(chosen) ? chosen : [chosen];
  return field.when[1].some((value) => values.includes(value));
}

const filled = (value: unknown) =>
  Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && value !== '';

const day = (iso: string) => iso.split('-').reverse().join('/');

export const formatDay = day;

function fieldText(field: Field, value: unknown): string {
  if (!filled(value)) return '';
  switch (field.type) {
    case 'num':
      return String(value).replace('.', ',');
    case 'level':
      return field.options?.[value as number] ?? '';
    case 'side': {
      const sides = value as string[];
      return sides.length === 2 ? 'D e E' : sides[0] === 'Direito' ? 'D' : 'E';
    }
    case 'many':
      return (value as string[]).join(', ');
    case 'date':
      return day(String(value));
    case 'list':
      return (value as Data[])
        .map((item) =>
          (field.columns ?? [])
            .map(([key]) => item[key])
            .filter(Boolean)
            .join(' · '),
        )
        .filter(Boolean)
        .join('; ');
    default:
      return String(value).trim();
  }
}

/** O texto de uma linha da tela ('' = não avaliado). */
export function rowText(section: string, row: Row, data: Data, units: Record<string, string>) {
  const [first, ...rest] = row.keys;
  const parts: string[] = [];
  if (first === 'systolic') {
    const high = fieldText(fieldOf(section, first), get(data, section, first));
    const low = fieldText(fieldOf(section, rest[0]), get(data, section, rest[0]));
    return high || low ? `${high || '?'}/${low || '?'} mmHg` : '';
  }
  for (const key of row.keys) {
    const field = fieldOf(section, key);
    if (!shows(data, section, field)) continue;
    let text = fieldText(field, get(data, section, key));
    if (!text) continue;
    if (units[key] && field.type === 'num') text = `${text} ${units[key]}`;
    parts.push(field.type === 'date' ? `${field.label}: ${text}` : text);
  }
  return parts.join(' · ');
}

export interface Change {
  section: string;
  label: string;
  before: string;
  after: string;
}

/** As linhas diferentes entre duas avaliações (ou duas versões). */
export function changes(before: Data, after: Data, units: Record<string, string>): Change[] {
  const found: Change[] = [];
  for (const [section, rows] of Object.entries(ROWS)) {
    for (const row of rows) {
      const old = rowText(section, row, before, units);
      const now = rowText(section, row, after, units);
      if (old !== now) found.push({ section, label: row.label, before: old, after: now });
    }
  }
  return found;
}

/** Do servidor para o formulário: decimais com vírgula. */
export function toForm(data: Data): Data {
  const vitals = data.vitals as Record<string, string> | undefined;
  if (!vitals) return structuredClone(data);
  return {
    ...structuredClone(data),
    vitals: Object.fromEntries(
      Object.entries(vitals).map(([key, value]) => [key, value.replace('.', ',')]),
    ),
  };
}

/** Do formulário para o servidor: sem vazios; decimais com ponto. */
export function toApi(data: Data): Data {
  const out: Data = {};
  for (const [section, value] of Object.entries(data)) {
    if (FLAT.includes(section)) {
      const kept = Array.isArray(value)
        ? value.filter((item) => Object.values(item as Data).some(filled))
        : value;
      if (filled(typeof kept === 'string' ? kept.trim() : kept)) out[section] = kept;
      continue;
    }
    const entries = Object.entries(value as Data)
      .filter(([, item]) => filled(typeof item === 'string' ? item.trim() : item))
      .map(([key, item]) =>
        section === 'vitals' ? [key, String(item).trim().replace(',', '.')] : [key, item],
      );
    if (entries.length) out[section] = Object.fromEntries(entries);
  }
  return out;
}
