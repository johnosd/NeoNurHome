// "Editar a variável" a partir de um campo do formulário (015): busca a variável e abre a edição.

import type { Variable } from './types';
import { useVariables } from './useVariables';
import { VariableDialog } from './VariableDialog';
import { VariableForm } from './VariableForm';

export function EditVariableDialog({
  code,
  onSaved,
  onClose,
}: {
  code: string;
  onSaved: (variable: Variable, changed: boolean) => void;
  onClose: () => void;
}) {
  const [state, reload] = useVariables();
  const variable =
    state.status === 'ready' ? state.variables.find((item) => item.code === code) : undefined;
  if (variable) return <VariableForm variable={variable} onSaved={onSaved} onClose={onClose} />;
  return (
    <VariableDialog title="Editar variável" onClose={onClose}>
      {state.status === 'loading' ? (
        <p role="status">Carregando a variável…</p>
      ) : (
        <div className="care-notice is-error" role="alert">
          <p>{state.status === 'error' ? state.message : 'Esta variável não existe mais.'}</p>
          <button type="button" className="care-btn is-small" onClick={() => void reload()}>
            Tentar novamente
          </button>
        </div>
      )}
    </VariableDialog>
  );
}
