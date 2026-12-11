// Regras das variáveis na tela (015). Espelho de backend/app/care/variables.py (validação): os dois
// lados rodam backend/tests/fixtures/variable_cases_015.json. O servidor continua decidindo.

import { MIN_OPTIONS, reasonMessage, validate } from '../definition';
import { num, rangeSentence } from '../format';
import { type CareField, isChoice, isNumeric, TYPE_LABEL } from '../types';
import type { Variable, VariableContent, VariableOption, VariableSummary } from './types';

type Result =
  | { ok: true; content: VariableContent }
  | { ok: false; field: string; reason: string };

const refuse = (field: string, reason: string): Result => ({ ok: false, field, reason });

/** Valida com as mesmas regras de um campo da 010. O erro vem como `variable.<atributo>`. */
export function validateVariable(raw: Record<string, unknown>): Result {
  const choice = raw.type === 'single' || raw.type === 'multiple';
  const options: VariableOption[] = [];
  if (choice) {
    if (raw.options === undefined || raw.options === null) {
      return refuse('variable.options', 'options-count');
    }
    if (!Array.isArray(raw.options)) return refuse('variable.options', 'invalid');
    for (const item of raw.options as unknown[]) {
      const option = item as Partial<VariableOption> | null;
      const active = option && typeof option === 'object' ? (option.active ?? true) : null;
      if (typeof active !== 'boolean') return refuse('variable.options', 'invalid');
      options.push({ label: option?.label as string, active });
    }
  }
  const { name, type, unit, min, max } = raw;
  const field = { key: 'v', label: name, type, unit, min, max, options: options.map((o) => o.label) };
  const checked = validate({ name: 'v', fields: [field] });
  if (!checked.ok) {
    const part = checked.field.split('.').pop() ?? '';
    return refuse(`variable.${part === 'label' ? 'name' : part}`, checked.reason);
  }
  if (choice && options.filter((option) => option.active).length < MIN_OPTIONS) {
    return refuse('variable.options', 'options-count');
  }
  const parsed = checked.definition.fields[0];
  return {
    ok: true,
    content: {
      name: parsed.label,
      type: parsed.type,
      unit: parsed.unit,
      min: parsed.min,
      max: parsed.max,
      options: parsed.options.map((label, index) => ({ label, active: options[index].active })),
    },
  };
}

export function variableReason(field: string, reason: string): string {
  if (reason === 'required') return 'Informe o nome da variável.';
  if (reason === 'options-count') return 'Deixe de 2 a 30 alternativas, com ao menos 2 ativas.';
  return reasonMessage(reason, field);
}

/** "Número decimal · °C · faixa 35 a 36,9" */
export function variableLine(variable: VariableContent): string {
  const active = variable.options.filter((option) => option.active).length;
  return [
    TYPE_LABEL[variable.type],
    variable.unit,
    isNumeric(variable.type) && (rangeSentence(variable) || 'sem faixa'),
    isChoice(variable.type) && `${active} alternativas`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** "35 a 36,9", "A partir de 35", "Até 36,9" ou "Sem faixa". */
export function rangeText({ min, max }: Pick<VariableContent, 'min' | 'max'>): string {
  if (min !== null && max !== null) return `${num(min)} a ${num(max)}`;
  if (min !== null) return `A partir de ${num(min)}`;
  if (max !== null) return `Até ${num(max)}`;
  return 'Sem faixa';
}

export function usedText(count: number): string {
  if (count === 0) return 'Nenhum cuidado usa hoje';
  return `Usada em ${count} ${count === 1 ? 'cuidado' : 'cuidados'}`;
}

const CHANGE: Record<string, string> = {
  name: 'nome',
  type: 'tipo de resposta',
  unit: 'unidade',
  range: 'faixa de referência',
  options: 'alternativas',
};

/** Frase do histórico: "Mudou: faixa de referência". */
export function variableSummary(summary: VariableSummary): string {
  if ('created' in summary) return 'Criada';
  if ('active' in summary) return summary.active ? 'Reativada' : 'Desativada';
  return `Mudou: ${summary.changed.map((key) => CHANGE[key] ?? key).join(', ')}`;
}

/** Por que um campo livre não pode ser ligado à variável, olhando só a versão atual do cuidado;
 * `null` quando pode. O servidor confere também as versões anteriores. */
export function incompatible(
  field: Pick<CareField, 'type' | 'unit' | 'options'>,
  variable: Variable,
  usedCodes: ReadonlySet<string>,
): string | null {
  if (usedCodes.has(variable.code)) return 'já está neste cuidado';
  const widens = field.type === 'integer' && variable.type === 'decimal';
  if (field.type !== variable.type && !widens) {
    return `tipo diferente (${TYPE_LABEL[variable.type].toLowerCase()})`;
  }
  if (field.unit && field.unit !== variable.unit) {
    return `unidade diferente (${variable.unit ?? 'sem unidade'})`;
  }
  const labels = new Set(variable.options.map((option) => option.label));
  if (field.options.some((option) => !labels.has(option))) return 'alternativas diferentes';
  return null;
}
