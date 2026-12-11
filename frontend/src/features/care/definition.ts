// Regras de um modelo de cuidado na tela (010). Espelho de backend/app/care/definitions.py: mantenha
// os dois em sincronia. Os dois lados rodam backend/tests/fixtures/care_definition_cases_010.json.
// O servidor continua sendo quem decide; aqui só se avisa cedo e com a mesma mensagem.

import type { CareField, Definition, FieldType } from './types';

export const MAX_NAME = 100;
export const MAX_DESCRIPTION = 500;
export const MAX_FIELDS = 40;
export const MAX_LABEL = 100;
export const MAX_UNIT = 30;
export const MAX_GROUP = 80;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 30;
export const MAX_OPTION = 80;
const MAX_MAGNITUDE = 99999999.99; // decimal(10,2)

const KEY_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,47}$/;
const TYPES: ReadonlySet<string> = new Set([
  'text',
  'textarea',
  'integer',
  'decimal',
  'single',
  'multiple',
  'yesno',
  'time',
]);

export type ValidationResult =
  | { ok: true; definition: Definition }
  | { ok: false; field: string; reason: string };

class Invalid extends Error {
  constructor(
    readonly field: string,
    readonly reason: string,
  ) {
    super(`${field}: ${reason}`);
  }
}

const length = (text: string) => Array.from(text).length; // por caractere, como o servidor

/** Espaços internos reduzidos a um, sem bordas. */
export function clean(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Sem acentos, minúsculo, espaços únicos: a mesma chave do servidor, usada na busca. */
export function normalize(text: string): string {
  const bare = text.normalize('NFKD').replace(/\p{M}/gu, '');
  return clean(bare.toLowerCase().replace(/ß/g, 'ss'));
}

function text(
  raw: unknown,
  path: string,
  limit: number,
  required: boolean,
  collapse = true,
): string | null {
  if (raw === null || raw === undefined) {
    if (required) throw new Invalid(path, 'required');
    return null;
  }
  if (typeof raw !== 'string') throw new Invalid(path, 'invalid');
  const value = collapse ? clean(raw) : raw.trim();
  if (!value) {
    if (required) throw new Invalid(path, 'required');
    return null;
  }
  if (length(value) > limit) throw new Invalid(path, 'too-long');
  return value;
}

/** Texto decimal sem expoente: o que a pessoa digita (vírgula ou ponto) ou um número do JSON. */
function decimalText(raw: number | string): string | null {
  let value: string;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    value = raw.toFixed(10);
  } else {
    value = raw.trim().replace(',', '.');
  }
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(value)) return null;
  return value;
}

function number(raw: unknown, path: string, type: FieldType): number | null {
  if (raw === null || raw === undefined || (typeof raw === 'string' && !raw.trim())) return null;
  if (typeof raw !== 'string' && typeof raw !== 'number') throw new Invalid(path, 'invalid');
  const value = decimalText(raw);
  if (value === null) throw new Invalid(path, 'invalid');
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || Math.abs(parsed) > MAX_MAGNITUDE) {
    throw new Invalid(path, 'invalid');
  }
  const fraction = value.includes('.') ? value.split('.')[1].replace(/0+$/, '') : '';
  if (type === 'integer' && fraction) throw new Invalid(path, 'not-integer');
  if (fraction.length > 2) throw new Invalid(path, 'decimal-places');
  return parsed;
}

function options(raw: unknown, path: string): string[] {
  const list = raw === null || raw === undefined ? [] : raw;
  if (!Array.isArray(list)) throw new Invalid(path, 'invalid');
  const found: string[] = [];
  const keys = new Set<string>();
  for (const item of list) {
    if (typeof item !== 'string') throw new Invalid(path, 'invalid');
    const value = clean(item);
    if (!value) throw new Invalid(path, 'option-empty');
    if (length(value) > MAX_OPTION) throw new Invalid(path, 'too-long');
    const key = normalize(value);
    if (keys.has(key)) throw new Invalid(path, 'option-duplicate');
    keys.add(key);
    found.push(value);
  }
  if (found.length < MIN_OPTIONS || found.length > MAX_OPTIONS) {
    throw new Invalid(path, 'options-count');
  }
  return found;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function field(raw: unknown, index: number): CareField {
  const base = `fields.${index}`;
  if (!isRecord(raw)) throw new Invalid(base, 'invalid');
  // 015: nome, tipo, faixa e alternativas são da variável (o servidor os repõe): aqui só se conferem
  // a chave, o grupo e a obrigatoriedade. Um inteiro ligado a uma variável decimal pode ter faixa 40,5.
  const variable = typeof raw.variable === 'string' && raw.variable ? raw.variable : null;
  const key = raw.key;
  if (typeof key !== 'string' || !KEY_PATTERN.test(key)) {
    throw new Invalid(`${base}.key`, 'invalid-key');
  }
  const label = text(raw.label, `${base}.label`, MAX_LABEL, true) as string;
  const type = raw.type;
  if (typeof type !== 'string' || !TYPES.has(type)) {
    throw new Invalid(`${base}.type`, 'invalid-type');
  }
  const kind = type as FieldType;
  const unit = text(raw.unit, `${base}.unit`, MAX_UNIT, false);
  const group = text(raw.group, `${base}.group`, MAX_GROUP, false);
  const required = raw.required ?? false;
  if (typeof required !== 'boolean') throw new Invalid(`${base}.required`, 'invalid');
  let low: number | null = null;
  let high: number | null = null;
  if (kind === 'integer' || kind === 'decimal') {
    low = number(raw.min, `${base}.min`, variable ? 'decimal' : kind);
    high = number(raw.max, `${base}.max`, variable ? 'decimal' : kind);
    if (low !== null && high !== null && low > high) throw new Invalid(`${base}.min`, 'min-max');
  }
  const choices = kind === 'single' || kind === 'multiple' ? options(raw.options, `${base}.options`) : [];
  return {
    key,
    label,
    type: kind,
    unit,
    group,
    required,
    min: low,
    max: high,
    options: choices,
    ...(variable ? { variable } : {}),
  };
}

/** Valida e normaliza uma definição. A ordem dos erros é a do servidor (o primeiro vence). */
export function validate(raw: unknown): ValidationResult {
  try {
    if (!isRecord(raw)) throw new Invalid('definition', 'invalid');
    const name = text(raw.name, 'name', MAX_NAME, true) as string;
    const description = text(raw.description, 'description', MAX_DESCRIPTION, false, false);
    const fields = raw.fields;
    if (fields === null || fields === undefined) throw new Invalid('fields', 'no-fields');
    if (!Array.isArray(fields)) throw new Invalid('fields', 'invalid');
    if (fields.length === 0) throw new Invalid('fields', 'no-fields');
    if (fields.length > MAX_FIELDS) throw new Invalid('fields', 'too-many-fields');
    const parsed: CareField[] = [];
    const seen = new Set<string>();
    const variables = new Set<string>();
    fields.forEach((item, index) => {
      const next = field(item, index);
      if (seen.has(next.key)) throw new Invalid(`fields.${index}.key`, 'duplicate-key');
      seen.add(next.key);
      if (next.variable) {
        if (variables.has(next.variable)) {
          throw new Invalid(`fields.${index}.variable`, 'duplicate-variable');
        }
        variables.add(next.variable);
      }
      parsed.push(next);
    });
    return { ok: true, definition: { name, description, fields: parsed } };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, field: error.field, reason: error.reason };
    throw error;
  }
}

/** `true` se salvar `b` sobre `a` não muda nada (não cria versão, FR-026). */
export function sameContent(a: Definition, b: Definition): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Mensagem em português para o motivo devolvido por `validate` ou pelo servidor (`invalid-field`). */
export function reasonMessage(reason: string | null, field: string | null = null): string {
  const part = field?.split('.').pop() ?? '';
  switch (reason) {
    case 'required':
      return part === 'label' ? 'Informe o nome do campo.' : 'Informe o nome do cuidado.';
    case 'too-long':
      return 'O texto passou do limite de caracteres.';
    case 'invalid':
      return part === 'min' || part === 'max'
        ? 'Digite um número válido.'
        : 'Confira este valor.';
    case 'invalid-key':
    case 'duplicate-key':
    case 'invalid-type':
      return 'Este campo está inconsistente. Remova-o e crie novamente.';
    case 'not-integer':
      return 'Use um número inteiro, sem casas decimais.';
    case 'decimal-places':
      return 'Use no máximo 2 casas decimais.';
    case 'min-max':
      return 'O mínimo não pode ser maior que o máximo.';
    case 'option-empty':
      return 'Há uma alternativa em branco.';
    case 'option-duplicate':
      return 'Há alternativas repetidas.';
    case 'options-count':
      return 'Informe de 2 a 30 alternativas.';
    case 'no-fields':
      return 'Adicione pelo menos um campo.';
    case 'too-many-fields':
      return 'O limite é de 40 campos por cuidado.';
    // 015: variáveis
    case 'duplicate-variable':
      return 'Esta variável já está em outro campo deste cuidado. Remova um dos dois.';
    case 'inactive-variable':
      return 'Esta variável foi desativada e não entra em campos novos. Remova o campo ou escolha outra.';
    case 'unknown-variable':
      return 'Esta variável não existe mais. Remova o campo e escolha outra.';
    case 'variable-changed':
      return 'A variável deste campo mudou em outra tela. Recarregue o cuidado antes de salvar.';
    default:
      return 'Confira os dados informados.';
  }
}
