// Textos dos valores de um cadastro (006): usados no perfil, no histórico do residente e em
// Logs (009), para a mesma alteração ser descrita do mesmo jeito.

import { ADDRESS_FIELDS, HIDDEN_MASK, ITEMS, itemOf } from './catalog';
import { feeToScreen, formatCpf, formatDate, formatPostalCode } from './format';
import type { Address } from './types';

export const NOT_INFORMED = 'Não informado';
export const EMPTY_VALUE = '(vazio)';

export const CATEGORY_LABEL: Record<string, string> = {
  photo: 'Foto de identificação',
  admissionPhotos: 'Fotos da entrada',
  documents: 'Documentos digitalizados',
  admissionContracts: 'Contratos de admissão',
};

export function addressText(address: Address | undefined): string {
  if (!address) return '';
  const street = [address.street, address.number].filter(Boolean).join(', ');
  const place = [address.neighborhood, [address.city, address.state].filter(Boolean).join('/')]
    .filter(Boolean)
    .join(' · ');
  return [street, address.complement, place, address.postalCode && `CEP ${formatPostalCode(address.postalCode)}`, address.country]
    .filter(Boolean)
    .join(' · ');
}

export function display(key: string, value: unknown): string {
  if (value == null || value === '' || (Array.isArray(value) && !value.length)) return NOT_INFORMED;
  if (key === 'cpf') return formatCpf(value);
  if (key === 'monthlyFee') return `R$ ${feeToScreen(value)}`;
  if (key.endsWith('Date') || key === 'monthlyFeeStart') return formatDate(value) || String(value);
  if (key === 'address' || key === 'contactAddress') return addressText(value as Address) || NOT_INFORMED;
  if (Array.isArray(value)) return value.join(', ');
  return String(value);
}

/** Valor anterior ou novo de uma alteração. */
export function valueText(key: string, value: unknown): string {
  if (value == null || value === '') return EMPTY_VALUE;
  if (key === 'contacts' && Array.isArray(value)) {
    return value.map((c) => (c as { name?: string }).name ?? HIDDEN_MASK).join(', ') || EMPTY_VALUE;
  }
  if (key === 'inventory' && Array.isArray(value)) {
    return value.map((i) => (i as { description?: string }).description).join(', ');
  }
  if (key === 'address') return addressText(value as Address) || EMPTY_VALUE;
  return display(key, value);
}

/** Nome do campo alterado, como o histórico o mostra. */
export function fieldLabel(key: string): string {
  if (key === 'contacts') return 'Responsáveis';
  if (key === 'allergyStatus') return 'Alergias';
  return ITEMS[itemOf(key)]?.[1] ?? ADDRESS_FIELDS.find(([k]) => k === key)?.[1] ?? key;
}
