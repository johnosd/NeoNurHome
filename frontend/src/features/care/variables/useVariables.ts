// Lista de variáveis pedida só quando a janela abre (015): o editor não depende dela para funcionar.

import { useCallback, useEffect, useRef, useState } from 'react';
import { variableMessage, variablesApi } from './api';
import type { Variable } from './types';

export type VariablesState =
  | { status: 'loading' }
  | { status: 'ready'; variables: Variable[]; canEdit: boolean }
  | { status: 'error'; message: string; error: unknown };

export function useVariables(): [VariablesState, () => Promise<void>] {
  const [state, setState] = useState<VariablesState>({ status: 'loading' });
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const { variables, permissions } = await variablesApi.list();
      if (alive.current) setState({ status: 'ready', variables, canEdit: permissions.canEdit });
    } catch (error) {
      if (alive.current) setState({ status: 'error', message: variableMessage(error), error });
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  return [state, load];
}
