// Histórico de uma variável (015, FR-009): da versão mais recente à mais antiga, com autor e mudança.

import { useCallback, useEffect, useState } from 'react';
import { formatDateTime } from '../../residents/format';
import { variableMessage, variablesApi } from './api';
import type { Variable, VariableVersion } from './types';
import { VariableDialog } from './VariableDialog';
import { variableLine, variableSummary } from './variable';

export function VariableHistory({
  variable,
  onClose,
}: {
  variable: Variable;
  onClose: () => void;
}) {
  const [versions, setVersions] = useState<VariableVersion[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const load = useCallback(() => {
    let alive = true;
    setFailure(null);
    variablesApi
      .versions(variable.code)
      .then((reply) => alive && setVersions(reply.versions))
      .catch((error) => alive && setFailure(variableMessage(error)));
    return () => {
      alive = false;
    };
  }, [variable.code]);
  useEffect(() => load(), [load]);

  return (
    <VariableDialog title="Histórico" onClose={onClose}>
      <p className="care-lead">{variable.name}</p>
      {failure && (
        <div className="care-notice is-error" role="alert">
          <p>{failure}</p>
          <button type="button" className="care-btn is-small" onClick={load}>
            Tentar novamente
          </button>
        </div>
      )}
      {!versions && !failure && <p role="status">Carregando o histórico…</p>}
      {versions && (
        <ol className="care-vlist">
          {versions.map((version) => (
            <li key={version.number}>
              <div className="care-vrow">
                <h3>Versão {version.number}</h3>
                <span className="care-vwho">
                  {version.actorName} · {formatDateTime(version.at)}
                </span>
              </div>
              <p className="care-vsum">{variableSummary(version.summary)}</p>
              <p className="care-vwho">
                {version.variable.name} · {variableLine(version.variable)}
              </p>
            </li>
          ))}
        </ol>
      )}
    </VariableDialog>
  );
}
