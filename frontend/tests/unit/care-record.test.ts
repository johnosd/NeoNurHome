// Regras do registro (012) na tela: a MESMA fixture do servidor (record_cases_012.json).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  alerts,
  FREE_ACTIVITY,
  parseReason,
  parseSkip,
  parseTitle,
  parseValues,
  RecordError,
} from '../../src/features/care/routine/record';
import type { CareField } from '../../src/features/care/types';

type Raw = Record<string, unknown>;
// Lida em tempo de execução: o build da imagem só copia frontend/ e não enxerga backend/.
const fixture = JSON.parse(
  readFileSync(resolve(__dirname, '../../../backend/tests/fixtures/record_cases_012.json'), 'utf8'),
) as {
  fields: Array<Partial<CareField> & { key: string; type: CareField['type'] }>;
  values: Array<{
    name: string;
    input: Raw;
    expect?: Raw;
    expect_key?: [string, unknown];
    alerts?: Raw;
    error?: { field: string; reason: string };
  }>;
  free: Array<{ name: string; input: Raw; expect: Raw; alerts: Raw }>;
  skip: Array<{ input: Raw; expect?: unknown[]; error?: { field: string; reason: string } }>;
};

const FIELDS: CareField[] = fixture.fields.map((f) => ({
  label: f.key,
  unit: null,
  group: null,
  required: false,
  min: null,
  max: null,
  options: [],
  ...f,
})) as CareField[];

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

function caught(run: () => unknown) {
  try {
    run();
  } catch (error) {
    if (error instanceof RecordError) return { field: error.field, reason: error.reason };
    throw error;
  }
  throw new Error('esperava RecordError');
}

describe('valores do registro (fixture compartilhada)', () => {
  for (const item of fixture.values) {
    it(item.name, () => {
      const raw = expand(item.input);
      if (item.error) {
        expect(caught(() => parseValues(FIELDS, raw))).toEqual(item.error);
        return;
      }
      const values = parseValues(FIELDS, raw);
      expect(Object.keys(values)).toEqual(FIELDS.map((f) => f.key));
      if (item.expect) expect(values).toEqual(item.expect);
      if (item.expect_key) expect(values[item.expect_key[0]]).toEqual(item.expect_key[1]);
      if (item.alerts) expect(alerts(FIELDS, values)).toEqual(item.alerts);
    });
  }
});

describe('Atividade livre e Não realizado', () => {
  for (const item of fixture.free) {
    it(item.name, () => {
      const values = parseValues(FREE_ACTIVITY, item.input);
      expect(values).toEqual(item.expect);
      expect(alerts(FREE_ACTIVITY, values)).toEqual(item.alerts);
    });
  }
  for (const item of fixture.skip) {
    it(`não realizado ${JSON.stringify(item.input).slice(0, 40)}`, () => {
      const raw = expand(item.input) as Raw;
      if (item.error) expect(caught(() => parseSkip(raw))).toEqual(item.error);
      else expect(parseSkip(raw)).toEqual(item.expect);
    });
  }
  it('motivo e título', () => {
    expect(parseReason('  Chuva   forte ')).toBe('Chuva forte');
    expect(caught(() => parseReason('   '))).toEqual({ field: 'reason', reason: 'required' });
    expect(caught(() => parseTitle('x'.repeat(101)))).toEqual({ field: 'title', reason: 'too-long' });
  });
});
