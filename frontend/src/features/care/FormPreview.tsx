// Prévia de preenchimento de um modelo (010, logic/editor.md §4). Os mesmos controles serão os da
// Rotina. Somente memória: nada daqui vai para a rede nem é guardado.

import { type ReactNode, useId, useState } from 'react';
import { AppIcon } from '../access/icons';
import { CARE_ICON } from './icons';
import { parseNumber, rangeLabel, rangeSentence } from './format';
import type { CareField } from './types';

type Value = string | string[] | boolean | null;

function Label({ field }: { field: CareField }) {
  return (
    <>
      {field.label || 'Campo sem nome'}
      {field.required && (
        <>
          {' '}
          <span className="care-req" aria-hidden="true">
            *
          </span>
          <span className="visually-hidden"> (obrigatório)</span>
        </>
      )}
    </>
  );
}

function rangeNote(field: CareField, raw: string): string | null {
  const value = parseNumber(raw);
  if (value === null) return null;
  const range = rangeLabel(field);
  if (field.max !== null && value > field.max) {
    return `Acima da faixa de referência (${range}). O valor pode ser registrado.`;
  }
  if (field.min !== null && value < field.min) {
    return `Abaixo da faixa de referência (${range}). O valor pode ser registrado.`;
  }
  return null;
}

/** Agrupa os campos vizinhos de mesmo grupo; sem grupo, cada campo fica solto. */
function blocks(fields: ReadonlyArray<CareField>) {
  const found: Array<{ group: string | null; items: Array<{ field: CareField; index: number }> }> = [];
  fields.forEach((field, index) => {
    const group = field.group || null;
    const last = found[found.length - 1];
    if (last && last.group === group) last.items.push({ field, index });
    else found.push({ group, items: [{ field, index }] });
  });
  return found;
}

export function FormPreview({
  fields,
  idPrefix,
}: {
  fields: ReadonlyArray<CareField>;
  idPrefix?: string;
}) {
  const auto = useId();
  const prefix = idPrefix ?? auto;
  const [values, setValues] = useState<Record<string, Value>>({});
  const set = (key: string, value: Value) => setValues((old) => ({ ...old, [key]: value }));

  if (fields.length === 0) {
    return <p className="care-help">Adicione pelo menos um campo para ver o formulário.</p>;
  }

  function control(field: CareField, index: number): ReactNode {
    const id = `${prefix}-${index}`;
    const value = values[field.key];
    const text = typeof value === 'string' ? value : '';
    switch (field.type) {
      case 'text':
        return (
          <div className="care-q" key={field.key}>
            <label htmlFor={id}>
              <Label field={field} />
            </label>
            <input type="text" id={id} value={text} onChange={(e) => set(field.key, e.target.value)} />
          </div>
        );
      case 'textarea':
        return (
          <div className="care-q" key={field.key}>
            <label htmlFor={id}>
              <Label field={field} />
            </label>
            <textarea id={id} rows={3} value={text} onChange={(e) => set(field.key, e.target.value)} />
          </div>
        );
      case 'integer':
      case 'decimal': {
        const range = rangeSentence(field);
        const note = rangeNote(field, text);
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
                onChange={(e) => set(field.key, e.target.value)}
                aria-describedby={`${id}-range ${id}-out`}
              />
              {field.unit && <span className="care-unit-label">{field.unit}</span>}
            </div>
            <span id={`${id}-range`} className="care-range">
              {range && `Faixa de referência: ${range.replace(/^faixa /, '')}`}
            </span>
            <span id={`${id}-out`} aria-live="polite">
              {note && (
                <span className="care-out">
                  <AppIcon d={CARE_ICON.alert} size={18} />
                  {note}
                </span>
              )}
            </span>
          </div>
        );
      }
      case 'single':
      case 'multiple': {
        const options = field.options.length ? field.options : ['Alternativa 1', 'Alternativa 2'];
        const chosen = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
        return (
          <fieldset key={field.key}>
            <legend>
              <Label field={field} />
              {field.type === 'multiple' && <span className="care-opt"> (marque quantas quiser)</span>}
            </legend>
            <div className="care-choices">
              {options.map((option) => (
                <label key={option}>
                  <input
                    type={field.type === 'single' ? 'radio' : 'checkbox'}
                    name={id}
                    checked={chosen.includes(option)}
                    onChange={() =>
                      field.type === 'single'
                        ? set(field.key, [option])
                        : set(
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
          </fieldset>
        );
      }
      case 'yesno':
        return (
          <fieldset key={field.key}>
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
                  onClick={() => set(field.key, answer === 'Sim')}
                >
                  {answer}
                </button>
              ))}
            </div>
          </fieldset>
        );
      default:
        return (
          <div className="care-q" key={field.key}>
            <label htmlFor={id}>
              <Label field={field} />
            </label>
            <input type="time" id={id} value={text} onChange={(e) => set(field.key, e.target.value)} />
          </div>
        );
    }
  }

  return (
    <div className="care-pv">
      <p className="care-pv-info">Teste o preenchimento. Nada desta prévia é gravado.</p>
      {blocks(fields).map((block) =>
        block.group ? (
          <fieldset className="care-pv-group" key={`${block.group}-${block.items[0].field.key}`}>
            <legend>{block.group}</legend>
            {block.items.map((item) => control(item.field, item.index))}
          </fieldset>
        ) : (
          block.items.map((item) => control(item.field, item.index))
        ),
      )}
    </div>
  );
}
