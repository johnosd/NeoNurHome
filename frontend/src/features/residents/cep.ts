// Regra pura do preenchimento pelo CEP (007): o que muda no endereço quando a resposta chega.
// logic/cep-autofill.md. Sem React.

import { digits } from './format';
import type { Address } from './types';

export interface CepResult {
  street?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
}

const FROM_CEP = ['street', 'neighborhood', 'city', 'state'] as const;
/** Campos que o CEP preenche e que ficam bloqueados (FR-019). */
const LOCKABLE = [...FROM_CEP, 'country'] as const;

/** O que veio de um CEP em um endereço: o valor que cada campo bloqueado deve ter. */
export interface CepLock {
  cep: string;
  values: Address;
}

/** Bloqueio de um cadastro salvo: tudo que está preenchido entre os campos do CEP. */
export function savedLock(cep: string, address: Address): CepLock {
  const values: Address = {};
  for (const key of LOCKABLE) {
    if (address[key]?.trim()) values[key] = address[key];
  }
  return { cep, values };
}

/** Bloqueio depois de uma resposta: só o campo que ficou com o valor do CEP. */
export function filledLock(
  cep: string,
  next: Address,
  result: CepResult,
  previous?: CepLock,
): CepLock {
  const values: Address = previous?.cep === cep ? { ...previous.values } : {};
  for (const key of FROM_CEP) {
    if (result[key] && next[key] === result[key]) values[key] = next[key];
  }
  if (next.country === 'Brasil') values.country = next.country;
  return { cep, values };
}

/**
 * Campos bloqueados agora: só com o mesmo CEP no campo e enquanto o valor for o que veio dele
 * (o que foi digitado à mão nunca é travado).
 */
export function lockedFields(lock: CepLock | undefined, address: Address): string[] {
  if (!lock || digits(address.postalCode ?? '') !== lock.cep) return [];
  return LOCKABLE.filter((key) => lock.values[key] && address[key] === lock.values[key]);
}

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
  // Mesmo CEP redigitado: só completa o que falta, sem desfazer correções.
  const sameCep = appliedCep === cep;
  const next: Address = { ...current };
  for (const key of FROM_CEP) {
    const value = result[key];
    if (value && untouched(key) && !(sameCep && current[key]?.trim())) {
      next[key] = value; // o que não veio fica como está
    }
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
