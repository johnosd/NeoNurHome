// Regra pura do preenchimento pelo CEP (007): o que muda no endereço quando a resposta chega.
// logic/cep-autofill.md. Sem React.

import type { Address } from './types';

export interface CepResult {
  street?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
}

const FROM_CEP = ['street', 'neighborhood', 'city', 'state'] as const;

export function mergeCep({
  current,
  atStart,
  result,
  appliedCep,
  cep,
}: {
  /** Endereço no momento da resposta. */
  current: Address;
  /** Endereço quando a busca começou (já com o CEP novo). */
  atStart: Address;
  result: CepResult;
  /** CEP dono do endereço que está nos campos (salvo ou preenchido), se houver. */
  appliedCep: string | null;
  cep: string;
}): Address {
  // Campo digitado depois do início da busca não é sobrescrito.
  const untouched = (key: string) => (current[key] ?? '') === (atStart[key] ?? '');
  const next: Address = { ...current };
  for (const key of FROM_CEP) {
    const value = result[key];
    if (value && untouched(key)) next[key] = value; // o que não veio fica como está
  }
  if (!atStart.country?.trim() && untouched('country')) next.country = 'Brasil';
  // CEP trocado por outro com rua: número e complemento eram do endereço antigo.
  if (appliedCep && appliedCep !== cep && result.street) {
    for (const key of ['number', 'complement']) {
      if (next[key] && untouched(key)) next[key] = '';
    }
  }
  return next;
}
