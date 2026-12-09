import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  normalize,
  reasonMessage,
  sameContent,
  validate,
} from '../../src/features/care/definition';
import type { Definition } from '../../src/features/care/types';

// Espelho da regra do servidor (010): os mesmos casos de
// backend/tests/fixtures/care_definition_cases_010.json (rodados lá por test_care_definitions.py).

interface ValidCase {
  name: string;
  input: unknown;
  expected: Definition;
}
interface InvalidCase {
  name: string;
  input: unknown;
  error: { field: string; reason: string };
}

const cases = JSON.parse(
  readFileSync(
    resolve(__dirname, '../../../backend/tests/fixtures/care_definition_cases_010.json'),
    'utf8',
  ),
) as { nameKey: Array<[string, string]>; valid: ValidCase[]; invalid: InvalidCase[] };

/** Geradores descritos em `_macros` da fixture (iguais aos do teste do servidor). */
function expand(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(expand);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, expand(item)]));
  }
  if (typeof value === 'string' && value.startsWith('@')) {
    const [kind, ...rest] = value.slice(1).split(':');
    if (kind === 'repeat') return rest[0].repeat(Number(rest[1]));
    if (kind === 'fields') {
      return Array.from({ length: Number(rest[0]) }, (_, i) => ({
        key: `k${i}`,
        label: 'Campo',
        type: i === 0 ? 'nada' : 'text',
      }));
    }
    if (kind === 'options') {
      return Array.from({ length: Number(rest[0]) }, (_, i) => `Opção ${i + 1}`);
    }
  }
  return value;
}

describe('regras de um modelo de cuidado: espelho da tela', () => {
  it.each(cases.nameKey)('normalize(%j) = %j', (raw, expected) => {
    expect(normalize(raw)).toBe(expected);
  });

  it.each(cases.valid.map((item) => [item.name, item] as const))('válido: %s', (_name, item) => {
    const result = validate(expand(item.input));
    expect(result).toEqual({ ok: true, definition: item.expected });
  });

  it.each(cases.invalid.map((item) => [item.name, item] as const))('inválido: %s', (_name, item) => {
    const result = validate(expand(item.input));
    expect(result).toEqual({ ok: false, ...item.error });
  });

  it('todo motivo da tabela tem mensagem em português, sem eco do valor', () => {
    const reasons = new Set(cases.invalid.map((item) => item.error.reason));
    for (const reason of reasons) {
      const message = reasonMessage(reason, 'fields.0.min');
      expect(message).toMatch(/[A-Za-zÀ-ú]/);
      expect(message).not.toBe(reasonMessage('desconhecido'));
    }
  });

  it('mesmo conteúdo não muda de versão; qualquer diferença muda', () => {
    const base = (cases.valid[0].expected as Definition) satisfies Definition;
    expect(sameContent(base, structuredClone(base))).toBe(true);
    const other = structuredClone(base);
    other.fields[0].required = true;
    expect(sameContent(base, other)).toBe(false);
  });
});
