// Percentual de preenchimento (008).
// ESPELHO de backend/app/residents/completion.py, usado só para a contagem ao vivo das seções na
// edição em sanfona; o número oficial vem sempre do servidor (`ResidentView.completion`).
// Regra: .sdd/specs/008-residentes-celular/logic/completion.md. Casos compartilhados:
// backend/tests/fixtures/completion_cases_008.json.

import type { SectionKey } from './catalog';
import type { ResidentData } from './types';

export const COUNTED: Record<SectionKey, readonly string[]> = {
  personal: ['photo', 'name', 'birthDate', 'cpf', 'sex', 'maritalStatus', 'address'],
  health: [
    'dependency',
    'healthStatus',
    'allergies',
    'clinicalHistory',
    'sleep',
    'eatingHabits',
    'swallowingDifficulty',
  ],
  contacts: ['contactName', 'contactRelationship', 'contactPhone'],
  admission: [
    'admissionDate',
    'room',
    'origin',
    'arrival',
    'informant',
    'admissionReason',
    'monthlyFee',
    'paymentDay',
  ],
  files: [],
};

export const ESSENTIALS = [
  'photo',
  'name',
  'birthDate',
  'cpf',
  'address',
  'room',
  'admissionDate',
  'dependency',
  'allergies',
  'contact',
] as const;

const NOT_INFORMED = 'Não informado';
const ALLERGY_FILLED = new Set(['Nenhuma alergia relatada', 'Alergias informadas']);
const CONTACT_SUB: Record<string, 'name' | 'relationship' | 'phone'> = {
  contactName: 'name',
  contactRelationship: 'relationship',
  contactPhone: 'phone',
};

function has(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === 'string') {
    const text = value.trim();
    return text !== '' && text !== NOT_INFORMED;
  }
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value).length > 0;
  return true;
}

export function isFilled(item: string, data: ResidentData, hasPhoto: boolean): boolean {
  if (item === 'photo') return hasPhoto;
  if (item === 'allergies') return ALLERGY_FILLED.has(String(data.allergyStatus ?? ''));
  if (item === 'clinicalHistory') return has(data.clinicalHistory) || has(data.clinicalHistoryNotes);
  if (item === 'address') {
    const address = data.address;
    return !!address && ['street', 'number', 'city', 'state'].every((key) => has(address[key]));
  }
  const sub = CONTACT_SUB[item];
  if (sub) return (data.contacts ?? []).some((contact) => has(contact?.[sub]));
  return has(data[item]);
}

/** Itens visíveis preenchidos por seção (os ocultos vêm de `sections[key].hiddenFilled`). */
export function visibleFilled(
  data: ResidentData,
  hasPhoto: boolean,
  hidden: ReadonlySet<string>,
): Record<SectionKey, number> {
  const out = {} as Record<SectionKey, number>;
  for (const [section, items] of Object.entries(COUNTED) as [SectionKey, readonly string[]][]) {
    out[section] = items.filter((item) => !hidden.has(item) && isFilled(item, data, hasPhoto)).length;
  }
  return out;
}
