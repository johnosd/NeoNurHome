// Formulário do registro (012): os controles da prévia do catálogo (010), agora controlados, com o
// alerta de faixa ao lado do campo e o erro de cada campo vindo da validação ou do servidor.

import { type ReactNode, useId } from 'react';
import { AppIcon } from '../../access/icons';
import { parseNumber, rangeSentence } from '../format';
import { CARE_ICON } from '../icons';
import type { CareField } from '../types';
import type { FormValue, FormValues } from './drafts';
import { alertText } from './messages';

function Label({ field }: { field: CareField }) {
  return (
    <>
      {field.label}
      {field.required ? (
        <>
          {' '}
          <span className="care-req" aria-hidden="true">
            *
          </span>
          <span className="visually-hidden"> (obrigatório)</span>
        </>
      ) : (
        <span className="care-opt"> (opcional)</span>
      )}
    </>
  );
}

function liveAlert(field: CareField, raw: FormValue): 'low' | 'high' | null {
  if (typeof raw !== 'string') return null;
  const value = parseNumber(raw);
  if (value === null) return null;
  if (field.min !== null && value < field.min) return 'low';
  if (field.max !== null && value > field.max) return 'high';
  return null;
}

/** Valores salvos -> valores do formulário (números viram texto; decimal com vírgula). */
export function toForm(fields: ReadonlyArray<CareField>, saved: Record<string, unknown>): FormValues {
  const out: FormValues = {};
  for (const field of fields) {
    const value = saved[field.key];
    if (value === null || value === undefined) out[field.key] = null;
    else if (typeof value === 'number') out[field.key] = String(value);
    else if (field.type === 'decimal') out[field.key] = String(value).replace('.', ',');
    else if (field.type === 'single' && typeof value === 'string') out[field.key] = value;
    else out[field.key] = value as FormValue;
  }
  return out;
}

export function TaskForm({
  fields,
  values,
  errors,
  onChange,
}: {
  fields: ReadonlyArray<CareField>;
  values: FormValues;
  errors: Record<string, string>;
  onChange: (key: string, value: FormValue) => void;
}) {
  const prefix = useId();

  function error(field: CareField, id: string): ReactNode {
    const text = errors[field.key];
    return text ? (
      <span className="care-ferr" id={`${id}-err`}>
        {text}
      </span>
    ) : null;
  }

  function control(field: CareField, index: number): ReactNode {
    const id = `${prefix}-${index}`;
    const value = values[field.key] ?? null;
    const text = typeof value === 'string' ? value : '';
    const invalid = errors[field.key] ? true : undefined;
    switch (field.type) {
      case 'integer':
      case 'decimal': {
        const range = rangeSentence(field);
        const alert = liveAlert(field, value);
        return (
          <div className="care-q" key={field.key}>
            <label htmlFor={id}>
              <Label field={field} />
            </label>
            <div className="care-unit">
              <input
                id={id}
                inputMode={field.type === 'integer' ? 'numeric' : 'decimal'}
                value={text}
                aria-invalid={invalid}
                aria-describedby={`${id}-range ${id}-out ${id}-err`}
                onChange={(e) => onChange(field.key, e.target.value)}
              />
              {field.unit && <span className="care-unit-label">{field.unit}</span>}
            </div>
            <span id={`${id}-range`} className="care-range">
              {range && `Faixa de referência: ${range.replace(/^faixa /, '')}`}
            </span>
            <span id={`${id}-out`} aria-live="polite">
              {alert && (
                <span className="care-out">
                  <AppIcon d={CARE_ICON.alert} size={18} />
                  {alertText(field, alert)}. O valor pode ser registrado.
                </span>
              )}
            </span>
            {error(field, id)}
          </div>
        );
      }
      case 'single':
      case 'multiple': {
        const chosen = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
        return (
          <fieldset key={field.key} aria-invalid={invalid} aria-describedby={`${id}-err`}>
            <legend>
              <Label field={field} />
              {field.type === 'multiple' && <span className="care-opt"> (marque quantas quiser)</span>}
            </legend>
            <div className="care-choices">
              {field.options.map((option) => (
                <label key={option}>
                  <input
                    type={field.type === 'single' ? 'radio' : 'checkbox'}
                    name={id}
                    checked={chosen.includes(option)}
                    onChange={() =>
                      field.type === 'single'
                        ? onChange(field.key, option)
                        : onChange(
                            field.key,
                            chosen.includes(option)
                              ? chosen.filter((item) => item !== option)
                              : [...chosen, option],
                          )
                    }
                  />
                  {option}
                </label>
              ))}
            </div>
            {error(field, id)}
          </fieldset>
        );
      }
      case 'yesno':
        return (
          <fieldset key={field.key} aria-describedby={`${id}-err`}>
            <legend>
              <Label field={field} />
            </legend>
            <div className="care-yn">
              {(['Sim', 'Não'] as const).map((answer) => (
                <button
                  key={answer}
                  type="button"
                  className="care-yn-btn"
                  aria-pressed={value === (answer === 'Sim')}
                  onClick={() => onChange(field.key, answer === 'Sim')}
                >
                  {answer}
                </button>
              ))}
            </div>
            {error(field, id)}
          </fieldset>
        );
      default: {
        const kind = field.type === 'time' ? 'time' : 'text';
        return (
          <div className="care-q" key={field.key}>
            <label htmlFor={id}>
              <Label field={field} />
            </label>
            {field.type === 'textarea' ? (
              <textarea
                id={id}
                rows={3}
                value={text}
                aria-invalid={invalid}
                aria-describedby={`${id}-err`}
                onChange={(e) => onChange(field.key, e.target.value)}
              />
            ) : (
              <input
                type={kind}
                id={id}
                value={text}
                aria-invalid={invalid}
                aria-describedby={`${id}-err`}
                onChange={(e) => onChange(field.key, e.target.value)}
              />
            )}
            {error(field, id)}
          </div>
        );
      }
    }
  }

  // Campos vizinhos do mesmo grupo ficam juntos (como na prévia do catálogo).
  const blocks: Array<{ group: string | null; items: Array<[CareField, number]> }> = [];
  fields.forEach((field, index) => {
    const last = blocks[blocks.length - 1];
    const group = field.group || null;
    if (last && last.group === group) last.items.push([field, index]);
    else blocks.push({ group, items: [[field, index]] });
  });
  return (
    <div className="care-pv rt-form">
      {blocks.map((block) =>
        block.group ? (
          <fieldset className="care-pv-group" key={`${block.group}-${block.items[0][0].key}`}>
            <legend>{block.group}</legend>
            {block.items.map(([field, index]) => control(field, index))}
          </fieldset>
        ) : (
          block.items.map(([field, index]) => control(field, index))
        ),
      )}
    </div>
  );
}
