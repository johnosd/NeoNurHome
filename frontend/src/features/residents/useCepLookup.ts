// Busca do endereço pelo CEP (007), uma por bloco de endereço. logic/cep-autofill.md.
// O estado fica no formulário (não nos campos): trocar de aba desmonta os campos e a resposta
// precisa valer mesmo assim.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ResidentsApiError, residentsApi } from './api';
import { mergeCep } from './cep';
import { digits } from './format';
import type { Address } from './types';

export type CepStatus = 'searching' | 'not-found' | 'unavailable' | null;

const TIMEOUT_MS = 8_000;

interface Block {
  /** CEP dono do endereço que está nos campos. */
  applied: string | null;
  /** Número da última busca pedida: resposta de busca anterior é descartada. */
  seq: number;
  /** CEP em busca neste bloco, se houver. */
  pending: string | null;
}

export interface CepBlock {
  /** `"resident"` ou o identificador estável do responsável. */
  key: string;
  target: 'resident' | 'contact';
}

function eightDigits(value: string | undefined): string | null {
  const cep = digits(value ?? '');
  return cep.length === 8 ? cep : null;
}

export function useCepLookup({
  read,
  apply,
}: {
  /** Endereço atual do bloco; `undefined` se o bloco deixou de existir. */
  read: (key: string) => Address | undefined;
  /** Grava o endereço preenchido; `filled` são os campos que mudaram. */
  apply: (key: string, next: Address, filled: string[]) => void;
}) {
  const [statuses, setStatuses] = useState<Record<string, CepStatus>>({});
  const blocks = useRef(new Map<string, Block>());
  const alive = useRef(true);
  // A resposta chega depois de outras renderizações: ler e gravar sempre pelas funções atuais.
  const handlers = useRef({ read, apply });
  useLayoutEffect(() => {
    handlers.current = { read, apply };
  });
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const block = useCallback((key: string) => {
    let found = blocks.current.get(key);
    if (!found) {
      found = { applied: null, seq: 0, pending: null };
      blocks.current.set(key, found);
    }
    return found;
  }, []);

  const show = useCallback((key: string, status: CepStatus) => {
    setStatuses((current) =>
      (current[key] ?? null) === status ? current : { ...current, [key]: status },
    );
  }, []);

  /** Ao carregar o cadastro: nada é buscado e buscas em andamento deixam de valer. */
  const reset = useCallback((saved: Record<string, string | undefined>) => {
    blocks.current = new Map(
      Object.entries(saved).map(([key, cep]) => [
        key,
        { applied: eightDigits(cep), seq: 0, pending: null },
      ]),
    );
    setStatuses({});
  }, []);

  /** Endereço copiado de outro bloco: vale como está, sem busca. */
  const copied = useCallback(
    (key: string, address: Address) => {
      const state = block(key);
      state.seq += 1;
      state.pending = null;
      state.applied = eightDigits(address.postalCode);
      show(key, null);
    },
    [block, show],
  );

  /** O usuário digitou no campo CEP; `address` já tem o valor novo. */
  const typed = useCallback(
    ({ key, target }: CepBlock, address: Address, prefix: string) => {
      const state = block(key);
      const cep = eightDigits(address.postalCode);
      if (!cep || cep === state.applied) {
        show(key, null);
        return;
      }
      if (cep === state.pending) {
        show(key, 'searching');
        return;
      }
      state.seq += 1;
      state.pending = cep;
      show(key, 'searching');

      const seq = state.seq;
      const atStart = { ...address };
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
      // Outra busca, "copiar endereço", recarga ou saída da tela tornam a resposta inútil.
      const stale = () => !alive.current || blocks.current.get(key) !== state || state.seq !== seq;

      /** Endereço atual do bloco, ou `null` se a resposta já não se aplica. */
      const settle = () => {
        window.clearTimeout(timer);
        if (stale()) return null;
        state.pending = null;
        const current = handlers.current.read(key);
        if (!current || eightDigits(current.postalCode) !== cep) {
          show(key, null);
          return null;
        }
        return current;
      };

      residentsApi.lookupCep(cep, target, controller.signal).then(
        (response) => {
          const current = settle();
          if (!current) return;
          const result = response?.address;
          if (!result) {
            show(key, 'unavailable');
            return;
          }
          const next = mergeCep({ current, atStart, result, appliedCep: state.applied, cep });
          state.applied = cep;
          show(key, null);
          const filled = Object.keys(next).filter(
            (field) => (next[field] ?? '') !== (current[field] ?? ''),
          );
          const fromCepField = document.activeElement?.id === `${prefix}-postalCode`;
          handlers.current.apply(key, next, filled);
          if (!fromCepField) return;
          // Depois de o React desenhar: logradouro se vazio, senão número.
          window.setTimeout(() => {
            if (document.activeElement?.id !== `${prefix}-postalCode`) return;
            const field = next.street?.trim() ? 'number' : 'street';
            document.getElementById(`${prefix}-${field}`)?.focus();
          }, 0);
        },
        (error) => {
          if (!settle()) return;
          const missing = error instanceof ResidentsApiError && error.code === 'cep-not-found';
          show(key, missing ? 'not-found' : 'unavailable');
        },
      );
    },
    [block, show],
  );

  return { statuses, typed, copied, reset };
}
