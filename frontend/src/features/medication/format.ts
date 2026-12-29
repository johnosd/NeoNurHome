// Formatação da medicação (017). Só apresentação: regras (situação, etiquetas, validade) vêm do
// servidor (D-008).

import { houseNow } from '../care/assignments/schedule';
import { FORM_LABELS, REASON_LABEL, ROUTE_LABELS } from './labels';
import type { AdministrationView, AppliedDose, MedicationView } from './types';

export const formLabel = (code: string) => FORM_LABELS[code] ?? code;
export const routeLabel = (code: string) => ROUTE_LABELS[code] ?? code;

/** `YYYY-MM-DD` -> `dd/mm/aaaa`. */
export function brDate(value: string | null | undefined): string {
  if (!value) return '';
  return `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}`;
}

/** `YYYY-MM-DD` -> `dd/mm`. */
export function brShort(value: string | null | undefined): string {
  if (!value) return '';
  return `${value.slice(8, 10)}/${value.slice(5, 7)}`;
}

/** `YYYY-MM-DDTHH:MM` -> `dd/mm/aaaa HH:MM`. */
export function brMoment(value: string | null | undefined): string {
  if (!value) return '';
  return `${brDate(value.slice(0, 10))} ${value.slice(11, 16)}`;
}

export const title = (med: Pick<MedicationView, 'name' | 'strength'>) => `${med.name} ${med.strength}`;

/** Linha resumida do item fechado: "1 comprimido · oral · diário às 08:00 e 20:00". */
export function summaryLine(med: MedicationView): string {
  const when =
    med.kind === 'prn'
      ? 'se necessário'
      : (med.summary ?? '').replace(/^Todos os dias às /, 'diário às ').replace(/^(\p{Lu})/u, (c) => c.toLowerCase());
  return `${med.dose} · ${routeLabel(med.route).toLowerCase()} · ${when}`;
}

/** "hoje às 06:10" ou "06/12/2026 06:10", no relógio da casa. */
export function when(value: string, now: string = houseNow()): string {
  return value.slice(0, 10) === now.slice(0, 10) ? `hoje às ${value.slice(11, 16)}` : brMoment(value);
}

/** "há 2 h 50 min" entre um instante da casa (`YYYY-MM-DDTHH:MM`) e agora, no mesmo relógio. */
export function ago(value: string, now: string = houseNow()): string {
  const minutes = Math.max(0, Math.round((Date.parse(`${now}Z`) - Date.parse(`${value}Z`)) / 60000));
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 48) return rest ? `há ${hours} h ${rest} min` : `há ${hours} h`;
  return `há ${Math.floor(hours / 24)} dias`;
}

/** 020: `{amount: "2.5", unit: "UI"}` -> "2,5 UI". */
export const appliedText = (applied: AppliedDose) => `${applied.amount.replace('.', ',')} ${applied.unit}`;

export const NO_REASON_TEXT = 'Motivo não informado (registro anterior)';

/** "Administrado · 4 UI" ou "Não administrado · Em hospital". */
export function outcomeText(record: Pick<AdministrationView, 'outcome' | 'applied' | 'reason'>): string {
  if (record.outcome === 'given') {
    return record.applied ? `Administrado · ${appliedText(record.applied)}` : 'Administrado';
  }
  return `Não administrado · ${record.reason ? (REASON_LABEL[record.reason] ?? record.reason) : NO_REASON_TEXT}`;
}

/** O que a pessoa digitou na dose aplicada, no formato da API (ponto); vazio ou inválido = null. */
export function parseAmount(input: string): string | null {
  const value = input.trim().replace(',', '.');
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(value)) return null;
  const amount = Number(value);
  return amount > 0 && amount <= 9999.99 ? value : null;
}
