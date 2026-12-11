import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validate } from '../../src/features/care/definition';
import {
  adopt,
  blankField,
  copyOf,
  fromDefinition,
  inherit,
  isPristine,
  toRaw,
  variableField,
} from '../../src/features/care/draft';
import type { CareField } from '../../src/features/care/types';
import type { Variable, VariableContent } from '../../src/features/care/variables/types';
import {
  incompatible,
  rangeText,
  validateVariable,
  variableLine,
  variableSummary,
} from '../../src/features/care/variables/variable';

// Espelho das regras do servidor (015): os mesmos casos de backend/tests/test_care_variables.py.

const cases = JSON.parse(
  readFileSync(
    resolve(__dirname, '../../../backend/tests/fixtures/variable_cases_015.json'),
    'utf8',
  ),
) as {
  valid: Array<{ name: string; input: Record<string, unknown>; expected: VariableContent }>;
  invalid: Array<{
    name: string;
    input: Record<string, unknown>;
    error: { field: string; reason: string };
  }>;
};

const variable = (extra: Partial<Variable> = {}): Variable => ({
  code: 'peso',
  name: 'Peso',
  type: 'decimal',
  unit: 'kg',
  min: 40.5,
  max: 90,
  options: [],
  active: true,
  version: 1,
  builtIn: false,
  used: false,
  usedBy: 0,
  updatedAt: '2026-12-11T12:00:00Z',
  updatedBy: 'Gestora',
  ...extra,
});
const field = (extra: Partial<CareField> = {}): CareField => ({
  key: 'f-1',
  label: 'Peso do dia',
  type: 'integer',
  unit: null,
  group: null,
  required: false,
  min: null,
  max: null,
  options: [],
  ...extra,
});

describe('validação da variável: espelho da tela', () => {
  it.each(cases.valid)('aceita: $name', ({ input, expected }) => {
    expect(validateVariable(input)).toEqual({ ok: true, content: expected });
  });
  it.each(cases.invalid)('recusa: $name', ({ input, error }) => {
    expect(validateVariable(input)).toEqual({ ok: false, ...error });
  });
});

describe('textos', () => {
  it('linha, faixa e histórico', () => {
    expect(variableLine(variable())).toBe('Número decimal · kg · faixa 40,5 a 90');
    expect(variableLine(variable({ min: null, max: null, unit: null }))).toBe(
      'Número decimal · sem faixa',
    );
    const options = [
      { label: 'A', active: true },
      { label: 'B', active: false },
      { label: 'C', active: true },
    ];
    expect(variableLine(variable({ type: 'single', unit: null, options }))).toBe(
      'Escolha única · 2 alternativas',
    );
    expect(rangeText({ min: null, max: 90 })).toBe('Até 90');
    expect(variableSummary({ created: true })).toBe('Criada');
    expect(variableSummary({ active: false })).toBe('Desativada');
    expect(variableSummary({ changed: ['name', 'range'] })).toBe('Mudou: nome, faixa de referência');
  });
});

describe('compatibilidade para ligar', () => {
  const none = new Set<string>();
  it('tipo, unidade, alternativas e repetida', () => {
    expect(incompatible(field(), variable(), none)).toBeNull(); // inteiro cabe em decimal
    expect(incompatible(field({ type: 'decimal' }), variable({ type: 'integer' }), none)).toMatch(/tipo/);
    expect(incompatible(field({ unit: 'g' }), variable(), none)).toMatch(/unidade/);
    expect(incompatible(field(), variable(), new Set(['peso']))).toBe('já está neste cuidado');
    const pele = variable({ type: 'single', unit: null, options: [{ label: 'A', active: false }] });
    expect(incompatible(field({ type: 'single', options: ['A'] }), pele, none)).toBeNull();
    expect(incompatible(field({ type: 'single', options: ['B'] }), pele, none)).toMatch(/alternativas/);
  });
});

describe('campo de variável no rascunho', () => {
  it('nasce com chave nova e só com as alternativas ativas', () => {
    const options = [
      { label: 'A', active: true },
      { label: 'B', active: false },
      { label: 'C', active: true },
    ];
    const made = variableField(variable({ type: 'multiple', options }));
    expect(made.key).toMatch(/^f-[0-9a-f]{8}$/);
    expect([made.variable, made.label, made.options]).toEqual(['peso', 'Peso', ['A', 'C']]);
    expect(isPristine(made)).toBe(false);
    expect(isPristine(blankField())).toBe(true);
    expect(isPristine({ ...blankField(), required: true })).toBe(false);
  });

  it('a variável viaja no envio, e o que é só da tela não', () => {
    const source = { name: 'X', description: null, fields: [field({ variable: 'peso' }), field({ key: 'f-2' })] };
    const draft = fromDefinition(source);
    expect(draft.fields.every((item) => item.saved)).toBe(true);
    const raw = toRaw(draft);
    expect(raw.fields[0].variable).toBe('peso');
    expect('variable' in raw.fields[1] || 'saved' in raw.fields[0]).toBe(false);
    // Duplicar mantém a variável e troca a chave; a cópia ainda não existe no servidor.
    const copy = copyOf(source).fields[0];
    expect([copy.variable, copy.saved]).toEqual(['peso', undefined]);
    expect(copy.key).not.toBe('f-1');
  });

  it('inteiro ligado a variável decimal não é recusado pela faixa com casas', () => {
    const linked = field({ variable: 'peso', min: 40.5, max: 90 });
    const result = validate({ name: 'X', fields: [linked] });
    expect(result.ok && result.definition.fields[0]).toEqual(linked);
    const twice = validate({ name: 'X', fields: [linked, { ...linked, key: 'f-2' }] });
    expect(twice).toEqual({ ok: false, field: 'fields.1.variable', reason: 'duplicate-variable' });
  });

  it('herdar e adotar preservam o que é do formulário', () => {
    const mine = { ...blankField('Peso do dia'), group: 'Medidas', required: true, saved: true };
    const kept = inherit({ ...mine, type: 'integer' }, variable());
    expect([kept.label, kept.type, kept.min, kept.group, kept.required]).toEqual([
      'Peso',
      'integer',
      '40,5',
      'Medidas',
      true,
    ]);
    const adopted = adopt(mine, field({ key: mine.key, label: 'Peso', variable: 'peso' }));
    expect([adopted.variable, adopted.group, adopted.required, adopted.saved]).toEqual([
      'peso',
      'Medidas',
      true,
      true,
    ]);
  });
});
