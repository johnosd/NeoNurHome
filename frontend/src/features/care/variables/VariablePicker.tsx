// "Adicionar campo" (015): primeiro o catálogo de variáveis, com busca; depois, criar uma variável (só
// o gestor) ou usar um campo livre. Se o catálogo não carregar, o campo livre continua à mão.

import { useId, useState } from 'react';
import { AppIcon } from '../../access/icons';
import { clean, normalize } from '../definition';
import { CARE_ICON } from '../icons';
import type { Variable } from './types';
import { useVariables } from './useVariables';
import { VariableDialog } from './VariableDialog';
import { variableLine } from './variable';

export function VariablePicker({
  used,
  manager,
  initialQuery = '',
  onPick,
  onCreate,
  onFree,
  onClose,
}: {
  used: ReadonlySet<string>; // códigos que já estão neste cuidado
  manager: boolean;
  initialQuery?: string;
  onPick: (variable: Variable) => void;
  onCreate: (name: string) => void;
  onFree: (name: string) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [state, reload] = useVariables();
  const [query, setQuery] = useState(initialQuery);
  const wanted = normalize(query);
  const text = clean(query);
  const found =
    state.status === 'ready'
      ? state.variables
          .filter((item) => item.active && normalize(item.name).includes(wanted))
          .sort((a, b) => Number(used.has(a.code)) - Number(used.has(b.code)))
      : [];

  return (
    <VariableDialog title="Adicionar campo" onClose={onClose}>
      <div className="care-field">
        <label htmlFor={`${id}-q`}>Buscar no catálogo de variáveis</label>
        <input
          id={`${id}-q`}
          type="search"
          value={query}
          placeholder="Ex.: glicemia"
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {state.status === 'loading' && <p role="status">Carregando as variáveis…</p>}
      {state.status === 'error' && (
        <div className="care-notice is-error" role="alert">
          <p>{state.message}</p>
          <button type="button" className="care-btn is-small" onClick={() => void reload()}>
            Tentar novamente
          </button>
        </div>
      )}
      {state.status === 'ready' && (
        <>
          <p className="visually-hidden" role="status">
            {found.length} {found.length === 1 ? 'variável encontrada' : 'variáveis encontradas'}
          </p>
          {found.length === 0 ? (
            <p className="cv-none">
              {text ? `Nenhuma variável com “${text}”.` : 'Nenhuma variável ativa no catálogo.'}
            </p>
          ) : (
            <ul className="cv-pick">
              {found.map((item) => {
                const taken = used.has(item.code);
                return (
                  <li key={item.code}>
                    <button type="button" disabled={taken} onClick={() => onPick(item)}>
                      <span>
                        <strong>{item.name}</strong>
                        <small>{taken ? 'Já está neste cuidado' : variableLine(item)}</small>
                      </span>
                      <AppIcon d={taken ? CARE_ICON.check : CARE_ICON.plus} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      <div className="cv-alt">
        {manager && state.status === 'ready' && (
          <button type="button" className="care-btn" onClick={() => onCreate(text)}>
            <AppIcon d={CARE_ICON.plus} />
            {text ? `Criar variável “${text}”` : 'Criar variável'}
          </button>
        )}
        <button type="button" className="care-btn is-ghost" onClick={() => onFree(text)}>
          Usar um campo livre
        </button>
        <p className="care-help">
          O campo livre vale só neste cuidado.{' '}
          {manager
            ? 'Você pode ligá-lo a uma variável depois.'
            : 'O gestor pode ligá-lo a uma variável depois.'}
        </p>
      </div>
    </VariableDialog>
  );
}
