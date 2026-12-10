// Regras do registro de atendimento (012): espelho de `backend/app/care/record.py` (logic/record.md).
// Os dois lados rodam `backend/tests/fixtures/record_cases_012.json`: mantenha-os em sincronia.
// A tela usa estas regras só para avisar antes de enviar; quem decide é o servidor.

import type { CareField } from '../types';

export const TEXT_MAX = 200;
export const TEXTAREA_MAX = 2000;
export const NOTE_MAX = 500;
export const REASON_MAX = 200;
export const TITLE_MAX = 100;
const INT_LIMIT = 99_999_999;
const INT_TEXT = /^-?\d{1,8}$/;
const DEC_TEXT = /^-?\d{1,8}(?:[.,]\d{1,2})?$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const SKIP_REASONS = ['refused', 'away', 'hospital', 'asleep', 'other'] as const;
export type SkipReason = (typeof SKIP_REASONS)[number];

export type RecordValue = string | number | boolean | string[] | null;

export class RecordError extends Error {
  constructor(
    readonly field: string,
    readonly reason: string,
  ) {
    super(`${field}: ${reason}`);
  }
}

/** Espaços internos reduzidos a um, sem bordas (`definitions.clean`). */
export const clean = (text: string) => text.split(/\s+/).filter(Boolean).join(' ');

function empty(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  return Array.isArray(value) && value.length === 0;
}

/** Texto canônico de um decimal: ponto, sem zeros à direita, sem zeros à esquerda. */
function canonical(text: string): string {
  const negative = text.startsWith('-');
  const [whole, fraction = ''] = (negative ? text.slice(1) : text).split('.');
  const integer = whole.replace(/^0+(?=\d)/, '') || '0';
  const frac = fraction.replace(/0+$/, '');
  const result = (negative ? '-' : '') + integer + (frac ? `.${frac}` : '');
  return result === '-0' ? '0' : result;
}

function integer(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isInteger(value) && Math.abs(value) <= INT_LIMIT ? value + 0 : null;
  }
  if (typeof value === 'string' && INT_TEXT.test(value.trim())) return Number(value.trim()) + 0;
  return null;
}

function decimal(value: unknown): string | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Math.abs(value) > INT_LIMIT) return null;
    if (Math.round(value * 100) / 100 !== value) return null;
    return canonical(value.toFixed(2));
  }
  if (typeof value === 'string' && DEC_TEXT.test(value.trim())) {
    return canonical(value.trim().replace(',', '.'));
  }
  return null;
}

function normalize(field: CareField, value: unknown): RecordValue | undefined {
  switch (field.type) {
    case 'integer':
      return integer(value) ?? undefined;
    case 'decimal':
      return decimal(value) ?? undefined;
    case 'text': {
      if (typeof value !== 'string') return undefined;
      const text = clean(value);
      return text.length <= TEXT_MAX ? text : undefined;
    }
    case 'textarea': {
      if (typeof value !== 'string') return undefined;
      const text = value.trim();
      return text.length <= TEXTAREA_MAX ? text : undefined;
    }
    case 'yesno':
      return typeof value === 'boolean' ? value : undefined;
    case 'single':
      return typeof value === 'string' && field.options.includes(value) ? value : undefined;
    case 'multiple': {
      if (!Array.isArray(value) || !value.every((v) => typeof v === 'string')) return undefined;
      if (new Set(value).size !== value.length) return undefined;
      if (value.some((v) => !field.options.includes(v))) return undefined;
      return field.options.filter((option) => value.includes(option));
    }
    case 'time':
      return typeof value === 'string' && TIME.test(value) ? value : undefined;
    default:
      return undefined;
  }
}

/** Valida e normaliza na ordem dos campos; ausente/vazio = null. Erro no primeiro inválido. */
export function parseValues(
  fields: ReadonlyArray<CareField>,
  raw: unknown,
): Record<string, RecordValue> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new RecordError('values', 'invalid');
  }
  const source = raw as Record<string, unknown>;
  const result: Record<string, RecordValue> = {};
  for (const field of fields) {
    const value = source[field.key];
    if (empty(value)) {
      if (field.required) throw new RecordError(`values.${field.key}`, 'required');
      result[field.key] = null;
      continue;
    }
    const normalized = normalize(field, value);
    if (normalized === undefined) throw new RecordError(`values.${field.key}`, 'invalid');
    result[field.key] = normalized;
  }
  return result;
}

/** Campos numéricos fora da faixa: `low` (< min) ou `high` (> max). O limite não alerta. */
export function alerts(
  fields: ReadonlyArray<CareField>,
  values: Record<string, RecordValue>,
): Record<string, 'low' | 'high'> {
  const found: Record<string, 'low' | 'high'> = {};
  for (const field of fields) {
    if (field.type !== 'integer' && field.type !== 'decimal') continue;
    const value = values[field.key];
    if (value === null || value === undefined) continue;
    const number = Number(value);
    if (field.min !== null && number < field.min) found[field.key] = 'low';
    else if (field.max !== null && number > field.max) found[field.key] = 'high';
  }
  return found;
}

function reasonText(raw: unknown, field: string, limit: number, required: boolean): string | null {
  if (raw === null || raw === undefined || (typeof raw === 'string' && !raw.trim())) {
    if (required) throw new RecordError(field, 'required');
    return null;
  }
  if (typeof raw !== 'string') throw new RecordError(field, 'invalid');
  const text = clean(raw);
  if (text.length > limit) throw new RecordError(field, 'too-long');
  return text;
}

/** Motivo da lista e observação; "other" exige observação. */
export function parseSkip(raw: Record<string, unknown>): [SkipReason, string | null] {
  const reason = raw.reason;
  if (typeof reason !== 'string' || !(SKIP_REASONS as ReadonlyArray<string>).includes(reason)) {
    throw new RecordError('reason', 'invalid');
  }
  return [reason as SkipReason, reasonText(raw.note, 'note', NOTE_MAX, reason === 'other')];
}

export const parseReason = (raw: unknown) => reasonText(raw, 'reason', REASON_MAX, true) as string;
export const parseTitle = (raw: unknown) => reasonText(raw, 'title', TITLE_MAX, true) as string;

/** Formulário fixo da Atividade livre (D-015): uma observação opcional, sem alertas. */
export const FREE_ACTIVITY: CareField[] = [
  {
    key: 'note',
    label: 'Observação',
    type: 'textarea',
    unit: null,
    group: null,
    required: false,
    min: null,
    max: null,
    options: [],
  },
];
