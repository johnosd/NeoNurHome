// Ligar um campo livre já salvo a uma variável (015, US4): os registros já feitos entram na série da
// variável, sem mudar. Só o gestor. O servidor confere também as versões anteriores do cuidado.

import { useRef, useState } from 'react';
import { AppIcon } from '../../access/icons';
import { CareApiError, newRequestId } from '../api';
import { CARE_ICON } from '../icons';
import type { CareField, Template } from '../types';
import { variableMessage, variablesApi } from './api';
import type { Variable } from './types';
import { useVariables } from './useVariables';
import { VariableDialog } from './VariableDialog';
import { incompatible, variableLine } from './variable';

export function LinkDialog({
  templateId,
  templateName,
  field,
  used,
  current,
  onLinked,
  onClose,
}: {
  templateId: string;
  templateName: string;
  field: CareField; // como está gravado, não como está sendo editado
  used: ReadonlySet<string>;
  /** Trocar: a variável ligada hoje. A unidade já foi confirmada ao ligar, e a nova tem a mesma. */
  current?: Variable;
  onLinked: (variable: Variable, template: Template) => void;
  onClose: () => void;
}) {
  const [state, reload] = useVariables();
  const [code, setCode] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [askUnit, setAskUnit] = useState(false); // uma versão anterior não tinha unidade
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const attempt = useRef<{ fingerprint: string; requestId: string } | null>(null);

  const active =
    state.status === 'ready'
      ? state.variables.filter((item) => item.active && item.code !== current?.code)
      : [];
  const fits = active.filter((item) => incompatible(field, item, used) === null);
  const others = active.filter((item) => incompatible(field, item, used) !== null);
  const chosen = fits.find((item) => item.code === code);
  const needsUnit = !current && Boolean(chosen?.unit && (!field.unit || askUnit));

  async function save() {
    if (!chosen || saving) return;
    const fingerprint = `${chosen.code}|${confirmed}`;
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, requestId: newRequestId() };
    }
    setSaving(true);
    setFailure(null);
    try {
      const { template } = await variablesApi.link(templateId, field.key, {
        requestId: attempt.current.requestId,
        variable: chosen.code,
        unitConfirmed: current ? true : needsUnit && confirmed,
      });
      onLinked(chosen, template);
    } catch (error) {
      setSaving(false);
      if (error instanceof CareApiError && error.reason === 'unit-unconfirmed') setAskUnit(true);
      setFailure(variableMessage(error));
    }
  }

  return (
    <VariableDialog
      title={current ? 'Trocar a variável' : 'Ligar a uma variável'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="care-btn is-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="care-btn is-primary"
            disabled={!chosen || saving || (needsUnit && !confirmed)}
            onClick={save}
          >
            {saving ? 'Salvando…' : current ? 'Trocar variável' : 'Ligar campo'}
          </button>
        </>
      }
    >
      <p className="care-lead">
        {current ? (
          <>
            Campo livre “{field.linkedFrom ?? field.label}”, ligado hoje a <b>{current.name}</b>.
          </>
        ) : (
          <>
            Campo livre “{field.label}” do cuidado {templateName}.
          </>
        )}
      </p>
      {failure && (
        <p className="care-notice is-error" role="alert">
          {failure}
        </p>
      )}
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
          {fits.length === 0 ? (
            <p className="cv-none">
              Nenhuma variável combina com este campo. Crie uma com o mesmo tipo e a mesma unidade.
            </p>
          ) : (
            <fieldset className="cv-choose">
              <legend>{current ? 'Nova variável' : 'Variável'}</legend>
              <ul className="cv-pick">
                {fits.map((item) => (
                  <li key={item.code}>
                    <label>
                      <input
                        type="radio"
                        name="cv-variable"
                        value={item.code}
                        checked={code === item.code}
                        onChange={() => {
                          setCode(item.code);
                          setConfirmed(false);
                          setAskUnit(false);
                          setFailure(null);
                        }}
                      />
                      <span>
                        <strong>{item.name}</strong>
                        <small>{variableLine(item)}</small>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
          {others.length > 0 && (
            <details className="cv-why">
              <summary>Por que não vejo outras variáveis? ({others.length})</summary>
              <ul>
                {others.map((item) => (
                  <li key={item.code}>
                    <b>{item.name}</b>: {incompatible(field, item, used)}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {needsUnit && (
            <label className="cv-confirm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
              />
              <span>
                Confirmo que os valores já registrados estão em <b>{chosen?.unit}</b>.
              </span>
            </label>
          )}
          <p className="cv-info">
            <AppIcon d={CARE_ICON.info} />
            <span>
              {current
                ? `Todos os registros deste campo deixam de contar em “${current.name}” e passam ${chosen ? `para “${chosen.name}”` : 'para a nova variável'}. Os valores registrados não mudam, e a troca fica nos Logs.`
                : `Os registros já feitos passam a fazer parte ${chosen ? `de “${chosen.name}”` : 'da variável'}. Os valores registrados não mudam.`}
            </span>
          </p>
        </>
      )}
    </VariableDialog>
  );
}
