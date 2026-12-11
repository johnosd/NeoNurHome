// Criar e editar uma variável (015, protótipo .docs/prototipos/variaveis-cuidado/). Só o gestor chega
// aqui. Depois do primeiro uso, tipo e unidade ficam presos e as alternativas só se desativam.

import { useEffect, useId, useRef, useState } from 'react';
import { AppIcon } from '../../access/icons';
import { CareApiError, newRequestId } from '../api';
import { clean, MAX_LABEL, MAX_OPTION, MAX_OPTIONS, MAX_UNIT, normalize } from '../definition';
import { num } from '../format';
import { CARE_ICON } from '../icons';
import { move } from '../reorder';
import { FIELD_TYPES, type FieldType, isChoice, isNumeric } from '../types';
import { variableMessage, variablesApi } from './api';
import type { Variable, VariableOption } from './types';
import { VariableDialog } from './VariableDialog';
import { usedText, validateVariable, variableReason } from './variable';

const LOCKED = 'Já usada: para mudar, crie outra variável.';
/** Atributo com erro → controle que recebe o foco. */
const CONTROL: Record<string, string> = { options: 'add' };

export function VariableForm({
  variable,
  initialName = '',
  fromEditor = false,
  onSaved,
  onBack,
  onClose,
}: {
  variable?: Variable; // sem ela: criar
  initialName?: string;
  fromEditor?: boolean; // criada a partir de "Adicionar campo"
  onSaved: (variable: Variable, changed: boolean) => void;
  onBack?: () => void;
  onClose: () => void;
}) {
  const id = useId();
  const locked = variable?.used === true;
  const [name, setName] = useState(variable?.name ?? initialName);
  const [type, setType] = useState<FieldType>(variable?.type ?? 'decimal');
  const [unit, setUnit] = useState(variable?.unit ?? '');
  const [min, setMin] = useState(num(variable?.min ?? null));
  const [max, setMax] = useState(num(variable?.max ?? null));
  const [options, setOptions] = useState<VariableOption[]>(variable?.options ?? []);
  const [adding, setAdding] = useState('');
  const [error, setError] = useState<{ prop: string; text: string } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [live, setLive] = useState('');
  const attempt = useRef<{ fingerprint: string; requestId: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  function show(prop: string, text: string) {
    setError({ prop, text });
    document.getElementById(`${id}-${CONTROL[prop] ?? prop}`)?.focus();
  }

  function addOption() {
    const label = clean(adding);
    if (!label) return;
    if (options.some((option) => normalize(option.label) === normalize(label))) {
      show('options', 'Esta alternativa já existe. Se estiver desativada, reative-a.');
      return;
    }
    if (options.length >= MAX_OPTIONS) {
      show('options', 'O limite é de 30 alternativas, contando as desativadas.');
      return;
    }
    setOptions([...options, { label, active: true }]);
    setAdding('');
    setError(null);
    setLive(`Alternativa ${label} acrescentada.`);
  }

  function shift(index: number, to: number) {
    setOptions(move(options, index, to));
    setLive(`Alternativa ${options[index].label} na posição ${to + 1}.`);
  }

  async function save() {
    if (saving) return;
    setFailure(null);
    if (clean(adding)) {
      show('options', 'Toque em Acrescentar para incluir esta alternativa, ou apague o texto.');
      return;
    }
    const result = validateVariable({ name, type, unit, min, max, options });
    if (!result.ok) {
      show(result.field.replace('variable.', ''), variableReason(result.field, result.reason));
      return;
    }
    setError(null);
    const fingerprint = JSON.stringify([variable?.code, variable?.version, result.content]);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, requestId: newRequestId() };
    }
    const { requestId } = attempt.current;
    setSaving(true);
    try {
      const reply = variable
        ? await variablesApi.save(variable.code, requestId, variable.version, result.content)
        : { ...(await variablesApi.create(requestId, result.content)), changed: true };
      if (alive.current) onSaved(reply.variable, reply.changed);
    } catch (problem) {
      if (!alive.current) return;
      setSaving(false);
      if (problem instanceof CareApiError) {
        if (problem.code === 'name-taken') {
          show('name', variableMessage(problem));
          return;
        }
        if (problem.code === 'invalid-field' && problem.field?.startsWith('variable.')) {
          const prop = problem.field.replace('variable.', '');
          show(prop, variableReason(problem.field, problem.reason ?? ''));
          return;
        }
      }
      setFailure(variableMessage(problem));
    }
  }

  const errorOf = (prop: string) =>
    error?.prop === prop && (
      <p className="care-error" id={`${id}-${prop}-error`} role="alert">
        {error.text}
      </p>
    );
  const described = (prop: string) =>
    error?.prop === prop
      ? { 'aria-invalid': true as const, 'aria-describedby': `${id}-${prop}-error` }
      : {};

  let confirm = 'Salvar variável';
  if (saving) confirm = 'Salvando…';
  else if (fromEditor) confirm = 'Criar e usar neste cuidado';

  return (
    <VariableDialog
      title={variable ? 'Editar variável' : 'Criar variável'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="care-btn is-ghost" onClick={onBack ?? onClose}>
            {onBack ? 'Voltar' : 'Cancelar'}
          </button>
          <button type="button" className="care-btn is-primary" disabled={saving} onClick={save}>
            {confirm}
          </button>
        </>
      }
    >
      {failure && (
        <p className="care-notice is-error" role="alert">
          {failure}
        </p>
      )}
      {locked && variable && (
        <p className="cv-info">
          <AppIcon d={CARE_ICON.info} />
          <span>
            {usedText(variable.usedBy)}. A mudança vale já em todos eles, para o que ainda vai ser
            registrado. Os registros feitos não mudam.
          </span>
        </p>
      )}
      <div className="care-field">
        <label htmlFor={`${id}-name`}>
          Nome da variável <span className="care-req">*</span>
        </label>
        <input
          id={`${id}-name`}
          value={name}
          maxLength={MAX_LABEL}
          placeholder="Ex.: Peso"
          autoComplete="off"
          {...described('name')}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
        />
        {errorOf('name')}
      </div>
      <div className="care-g2">
        <div className="care-field">
          <label htmlFor={`${id}-type`}>Tipo de resposta</label>
          <select
            id={`${id}-type`}
            value={type}
            disabled={locked}
            aria-describedby={locked ? `${id}-type-lock` : undefined}
            onChange={(event) => {
              setType(event.target.value as FieldType);
              setError(null);
            }}
          >
            {FIELD_TYPES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          {locked && <small id={`${id}-type-lock`}>{LOCKED}</small>}
          {errorOf('type')}
        </div>
        {(isNumeric(type) || unit) && (
          <div className="care-field">
            <label htmlFor={`${id}-unit`}>
              Unidade <span className="care-opt">(opcional)</span>
            </label>
            <input
              id={`${id}-unit`}
              value={unit}
              maxLength={MAX_UNIT}
              placeholder="Ex.: kg"
              autoComplete="off"
              disabled={locked}
              {...(locked ? { 'aria-describedby': `${id}-unit-lock` } : described('unit'))}
              onChange={(event) => setUnit(event.target.value)}
            />
            {locked && <small id={`${id}-unit-lock`}>{LOCKED}</small>}
            {errorOf('unit')}
          </div>
        )}
      </div>
      {isNumeric(type) && (
        <>
          <div className="care-g2">
            {(
              [
                ['min', 'Mínimo', min, setMin],
                ['max', 'Máximo', max, setMax],
              ] as const
            ).map(([prop, label, value, set]) => (
              <div className="care-field" key={prop}>
                <label htmlFor={`${id}-${prop}`}>
                  {label} de referência <span className="care-opt">(opcional)</span>
                </label>
                <input
                  id={`${id}-${prop}`}
                  inputMode="decimal"
                  value={value}
                  placeholder={`Sem ${label.toLowerCase()}`}
                  autoComplete="off"
                  {...described(prop)}
                  onChange={(event) => {
                    set(event.target.value);
                    setError(null);
                  }}
                />
                {errorOf(prop)}
              </div>
            ))}
          </div>
          <p className="care-help">
            A faixa só indica valores fora do esperado: o registro nunca é bloqueado e ninguém é
            notificado.
          </p>
        </>
      )}
      {isChoice(type) && (
        <fieldset className="care-field care-optset">
          <legend className="care-optset-legend">
            Alternativas <span className="care-req">*</span>
          </legend>
          {options.length > 0 && (
            <ul className="cv-options">
              {options.map((option, index) => (
                <li key={option.label} className={option.active ? undefined : 'is-off'}>
                  <span>
                    {option.label}
                    {!option.active && <small> desativada</small>}
                  </span>
                  <span className="cv-option-acts">
                    <button
                      type="button"
                      className="care-iconbtn"
                      aria-label={`Subir ${option.label}`}
                      disabled={index === 0}
                      onClick={() => shift(index, index - 1)}
                    >
                      <AppIcon d={CARE_ICON.up} />
                    </button>
                    <button
                      type="button"
                      className="care-iconbtn"
                      aria-label={`Descer ${option.label}`}
                      disabled={index === options.length - 1}
                      onClick={() => shift(index, index + 1)}
                    >
                      <AppIcon d={CARE_ICON.down} />
                    </button>
                    {variable?.options.some((old) => old.label === option.label) && locked ? (
                      <button
                        type="button"
                        className="care-btn is-small is-ghost"
                        aria-label={`${option.active ? 'Desativar' : 'Reativar'} ${option.label}`}
                        onClick={() => {
                          setOptions(
                            options.map((item, i) =>
                              i === index ? { ...item, active: !item.active } : item,
                            ),
                          );
                          setError(null);
                        }}
                      >
                        {option.active ? 'Desativar' : 'Reativar'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="care-iconbtn"
                        aria-label={`Remover ${option.label}`}
                        onClick={() => {
                          setOptions(options.filter((_, i) => i !== index));
                          setLive(`Alternativa ${option.label} removida.`);
                          document.getElementById(`${id}-add`)?.focus();
                        }}
                      >
                        <AppIcon d={CARE_ICON.x} />
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="cv-addoption">
            <input
              id={`${id}-add`}
              aria-label="Nova alternativa"
              placeholder="Nova alternativa"
              value={adding}
              maxLength={MAX_OPTION}
              autoComplete="off"
              {...described('options')}
              onChange={(event) => {
                setAdding(event.target.value);
                setError(null);
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                addOption();
              }}
            />
            <button type="button" className="care-btn is-small" onClick={addOption}>
              Acrescentar
            </button>
          </div>
          {errorOf('options')}
          {locked && (
            <small>Alternativa já usada não muda de nome nem sai: desative e acrescente outra.</small>
          )}
        </fieldset>
      )}
      <p className="visually-hidden" aria-live="polite">
        {live}
      </p>
    </VariableDialog>
  );
}
