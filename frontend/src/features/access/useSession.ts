import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api, NetworkError } from './api';
import { loginUrl, replaceTo } from './navigation';
import type { Session } from './types';

export type SessionState =
  | { status: 'loading' }
  | { status: 'ready'; session: Session }
  | { status: 'unavailable' } // 503: acesso ainda não configurado ou banco fora do ar
  | { status: 'offline' } // sem rede: nada foi alterado
  | { status: 'signed-out' }; // 401: a página está sendo trocada pela entrada

/** Envia à entrada guardando o caminho atual como retorno (só `/app…` é aceito de volta). */
export function redirectToLogin(): void {
  const here = `${window.location.pathname}${window.location.search}`;
  replaceTo(loginUrl(here.startsWith('/app') ? here : undefined));
}

/**
 * Trata a sessão vencida (401 `unauthenticated`) de qualquer chamada interna. Devolve true se
 * redirecionou. O 401 `invalid-credentials` (senha atual errada) é erro de formulário, não sessão.
 */
export function handleUnauthenticated(error: unknown): boolean {
  if (
    error instanceof ApiError &&
    error.status === 401 &&
    error.code === 'unauthenticated'
  ) {
    redirectToLogin();
    return true;
  }
  return false;
}

/**
 * Sessão da área interna: consulta `me` ao montar, ao voltar do bfcache e ao recuperar o
 * foco da aba, para que "voltar" depois de Sair nunca mostre uma tela interna (FR-018).
 */
export function useSession() {
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const session = await api.me();
      if (alive.current) setState({ status: 'ready', session });
    } catch (error) {
      if (!alive.current) return;
      if (error instanceof ApiError && error.status === 401) {
        setState({ status: 'signed-out' });
        redirectToLogin();
      } else if (error instanceof ApiError && error.status === 503) {
        setState({ status: 'unavailable' });
      } else if (error instanceof NetworkError) {
        setState((previous) =>
          previous.status === 'ready' ? previous : { status: 'offline' },
        );
      } else {
        setState({ status: 'offline' });
      }
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    void refresh();
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setState({ status: 'loading' }); // esconde o conteúdo restaurado até confirmar
        void refresh();
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive.current = false;
      window.removeEventListener('pageshow', onPageShow);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  return { state, refresh };
}
