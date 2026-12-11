// Texto das faixas e dos campos, igual na lista, na prévia e no histórico (010).

import { type CareField, TYPE_LABEL, type VersionSummary } from './types';

/** Número com vírgula, como se escreve no Brasil. */
export function num(value: number | null): string {
  return value === null ? '' : String(value).replace('.', ',');
}

/** "35 – 36,9", "mín. 35" ou "máx. 36,9"; vazio sem faixa. */
export function rangeLabel(field: Pick<CareField, 'min' | 'max'>): string {
  if (field.min !== null && field.max !== null) return `${num(field.min)} – ${num(field.max)}`;
  if (field.min !== null) return `mín. ${num(field.min)}`;
  if (field.max !== null) return `máx. ${num(field.max)}`;
  return '';
}

/** "faixa 35 a 36,9", "a partir de 35" ou "até 36,9"; vazio sem faixa. */
export function rangeSentence(field: Pick<CareField, 'min' | 'max'>): string {
  const { min, max } = field;
  if (min !== null && max !== null) return `faixa ${num(min)} a ${num(max)}`;
  if (min !== null) return `a partir de ${num(min)}`;
  if (max !== null) return `até ${num(max)}`;
  return '';
}

/** Lê o que a pessoa digitou (vírgula ou ponto); `null` se não for número. */
export function parseNumber(raw: string): number | null {
  const text = raw.trim().replace(',', '.');
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** "Número decimal · faixa 35 a 36,9 · obrigatório" (Ver campos). */
export function fieldMeta(field: CareField, withUnit = false): string {
  const parts: string[] = [TYPE_LABEL[field.type]];
  if (withUnit && field.unit) parts.push(field.unit);
  const range = rangeSentence(field);
  if (range) parts.push(range);
  if (field.options.length) parts.push(`${field.options.length} alternativas`);
  if (field.required) parts.push('obrigatório');
  return parts.join(' · ');
}

export const fieldsCount = (count: number) => `${count} ${count === 1 ? 'campo' : 'campos'}`;

/** Frase do histórico: "Campos alterados: Saturação · ordem alterada" (FR-031). */
export function summaryText(summary: VersionSummary): string {
  if ('created' in summary) return 'Criado';
  const parts: string[] = [];
  if (summary.renamed) parts.push('Nome alterado');
  if (summary.description) parts.push('Descrição alterada');
  if (summary.added.length) parts.push(`Campos adicionados: ${summary.added.join(', ')}`);
  if (summary.removed.length) parts.push(`Campos removidos: ${summary.removed.join(', ')}`);
  if (summary.changed.length) parts.push(`Campos alterados: ${summary.changed.join(', ')}`);
  if (summary.reordered) parts.push('ordem alterada');
  return parts.length ? parts.join(' · ') : 'Sem alterações de conteúdo';
}
