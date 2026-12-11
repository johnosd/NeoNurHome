// Carga do resumo de rotinas (014): ao abrir, a cada 60 s com a aba visível, ao voltar a ficar
// visível e ao trocar o dia. Resposta atrasada não substitui a mais nova; falha depois de uma
// carga boa mantém os números e só avisa (FR-016, FR-017).

import { useCallback, useEffect, useRef, useState } from 'react';
import { NetworkError } from '../../access/api';
import { handleUnauthenticated } from '../../access/useSession';
import { routineApi } from '../routine/api';
import type { DaySummary, SummaryDay } from '../routine/types';

export const REFRESH_MS = 60_000;

export interface SummaryState {
  data: DaySummary | null;
  loading: boolean;
  error: string | null;
  /** Hora (do navegador, só para exibir) da última carga boa, quando a atualização falhou. */
  staleAt: string | null;
}

const clock = () =>
  new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false });

function failureText(failure: unknown): string {
  return failure instanceof NetworkError
    ? 'Sem conexão com o servidor.'
    : 'Não foi possível carregar as rotinas.';
}

export function useSummary(day: SummaryDay, interval = REFRESH_MS) {
  const [state, setState] = useState<SummaryState>({
    data: null,
    loading: true,
    error: null,
    staleAt: null,
  });
  const request = useRef(0);
  const loadedAt = useRef<string | null>(null);

  const load = useCallback(async (which: SummaryDay) => {
    request.current += 1;
    const mine = request.current;
    try {
      const found = await routineApi.summary(which);
      if (mine !== request.current) return;
      loadedAt.current = clock();
      setState({ data: found, loading: false, error: null, staleAt: null });
    } catch (failure) {
      if (mine !== request.current || handleUnauthenticated(failure)) return;
      const message = failureText(failure);
      setState((current) =>
        current.data
          ? { ...current, loading: false, error: message, staleAt: loadedAt.current }
          : { data: null, loading: false, error: message, staleAt: null },
      );
    }
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    };
    const start = () => {
      stop();
      if (document.visibilityState === 'visible') timer = setInterval(() => void load(day), interval);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void load(day);
        start();
      } else {
        stop();
      }
    };
    loadedAt.current = null;
    setState({ data: null, loading: true, error: null, staleAt: null });
    void load(day);
    start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      request.current += 1; // o que ainda estiver a caminho é descartado
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [day, interval, load]);

  const reload = useCallback(() => {
    setState((current) => ({ ...current, loading: current.data === null }));
    void load(day);
  }, [day, load]);

  return { ...state, reload };
}
