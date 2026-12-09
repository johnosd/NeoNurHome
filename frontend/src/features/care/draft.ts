// Rascunho do editor (010, logic/editor.md §3). Só memória: os campos de número ficam como texto
// enquanto se digita, e `toRaw` entrega o que `validate` (definition.ts) confere antes de enviar.

import { parseNumber } from './format';
import { type CareField, type Definition, type FieldType, isChoice, isNumeric } from './types';

export interface DraftField {
  key: string;
  label: string;
  type: FieldType;
  unit: string;
  group: string;
  required: boolean;
  min: string;
  max: string;
  options: string[];
  /** Aviso de troca de tipo: o que não será salvo com o tipo atual (FR-015). Não vai ao servidor. */
  lost?: string;
}

export interface Draft {
  name: string;
  description: string;
  fields: DraftField[];
}

/** A chave só nasce aqui e nunca muda, nem ao renomear ou mover o campo (FR-027). */
export function newKey(): string {
  return `f-${crypto.randomUUID().slice(0, 8)}`;
}

export function blankField(): DraftField {
  return {
    key: newKey(),
    label: '',
    type: 'text',
    unit: '',
    group: '',
    required: false,
    min: '',
    max: '',
    options: [],
  };
}

const text = (value: number | null) => (value === null ? '' : String(value).replace('.', ','));

function fromField(field: CareField, key = field.key): DraftField {
  return {
    key,
    label: field.label,
    type: field.type,
    unit: field.unit ?? '',
    group: field.group ?? '',
    required: field.required,
    min: text(field.min),
    max: text(field.max),
    options: [...field.options],
  };
}

export const blankDraft = (): Draft => ({ name: '', description: '', fields: [blankField()] });

export const fromDefinition = (definition: Definition): Draft => ({
  name: definition.name,
  description: definition.description ?? '',
  fields: definition.fields.map((field) => fromField(field)),
});

/** Duplicar: nome "— cópia", campos com chaves novas e o rascunho já "sujo". */
export function copyOf(definition: Definition): Draft {
  const name = `${definition.name} — cópia`;
  return {
    name: Array.from(name).slice(0, 100).join(''),
    description: definition.description ?? '',
    fields: definition.fields.map((field) => fromField(field, newKey())),
  };
}

/** O que `validate` e a API recebem (sem o aviso de troca de tipo). */
export function toRaw(draft: Draft) {
  return {
    name: draft.name,
    description: draft.description,
    fields: draft.fields.map(({ lost: _lost, ...field }) => field),
  };
}

/** Campos como a prévia os mostra enquanto se edita: lenientes, sem exigir que esteja válido. */
export function previewFields(draft: Draft): CareField[] {
  return draft.fields.map((field) => ({
    key: field.key,
    label: field.label.trim(),
    type: field.type,
    unit: field.unit.trim() || null,
    group: field.group.trim() || null,
    required: field.required,
    min: isNumeric(field.type) ? parseNumber(field.min) : null,
    max: isNumeric(field.type) ? parseNumber(field.max) : null,
    options: isChoice(field.type) ? field.options.filter((option) => option.trim()) : [],
  }));
}

/** Grupos já usados no modelo, na ordem em que aparecem. */
export function groupsOf(draft: Draft): string[] {
  return [...new Set(draft.fields.map((field) => field.group.trim()).filter(Boolean))];
}

/** O que se perde ao trocar de tipo: a faixa e/ou as alternativas (FR-015). */
export function lostOnChange(field: DraftField, next: FieldType): string | undefined {
  const lost: string[] = [];
  if ((field.min.trim() || field.max.trim()) && !isNumeric(next)) lost.push('a faixa');
  if (field.options.length && !isChoice(next)) lost.push('as alternativas');
  return lost.length ? lost.join(' e ') : undefined;
}
