// Controle de um campo da avaliação: números, botões de escolha, listas e textos.

import { APP_ICON, AppIcon } from '../../access/icons';
import type { Data } from './compare';
import { ADD_LABEL, type Field, UNITS } from './schema';

export function AssessmentControl({
  field,
  label,
  value,
  today,
  invalid,
  onChange,
}: {
  field: Field;
  label: string;
  value: unknown;
  today: string;
  invalid: boolean;
  onChange: (next: unknown) => void;
}) {
  const id = `ev-${label}-${field.key}`;
  if (field.type === 'num') {
    return (
      <span className="cr-unitbox">
        <input
          inputMode="decimal"
          autoComplete="off"
          aria-label={label}
          aria-invalid={invalid}
          value={(value as string | undefined) ?? ''}
          onChange={(event) => onChange(event.target.value)}
        />
        <span>{UNITS[field.key]}</span>
      </span>
    );
  }
  if (field.type === 'one' || field.type === 'level') {
    return (
      <fieldset className="cr-chs">
        <legend className="visually-hidden">{label}</legend>
        {(field.options ?? []).map((option, index) => {
          const own = field.type === 'level' ? index : option;
          const on = value === own;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? undefined : own)}
            >
              {option}
            </button>
          );
        })}
      </fieldset>
    );
  }
  if (field.type === 'many' || field.type === 'side') {
    const chosen = (value as string[] | undefined) ?? [];
    return (
      <fieldset className="cr-chs">
        <legend className="visually-hidden">
          {field.type === 'side' ? `${label}: lado` : label}
        </legend>
        {(field.options ?? []).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={chosen.includes(option)}
            onClick={() =>
              onChange(
                chosen.includes(option)
                  ? chosen.filter((item) => item !== option)
                  : (field.options ?? []).filter((item) => item === option || chosen.includes(item)),
              )
            }
          >
            {option}
          </button>
        ))}
      </fieldset>
    );
  }
  if (field.type === 'list') {
    const rows = (value as Data[] | undefined) ?? [];
    const patch = (index: number, key: string, text: string) =>
      onChange(rows.map((row, i) => (i === index ? { ...row, [key]: text } : row)));
    return (
      <div className="cr-list">
        {rows.map((row, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: os itens não têm id próprio
          <div className="cr-lrow" key={index}>
            {(field.columns ?? []).map(([key, column, options]) => (
              <div className="field" key={key}>
                <span aria-hidden="true">{column}</span>
                {options.length ? (
                  <select
                    aria-label={column}
                    value={(row[key] as string | undefined) ?? ''}
                    onChange={(event) => patch(index, key, event.target.value)}
                  >
                    <option value="" aria-label="Sem escolha" />
                    {options.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    aria-label={column}
                    value={(row[key] as string | undefined) ?? ''}
                    maxLength={field.key === 'medications' && key === 'notes' ? 500 : 100}
                    onChange={(event) => patch(index, key, event.target.value)}
                  />
                )}
              </div>
            ))}
            <button
              type="button"
              className="button button-outline cr-rm"
              aria-label={`Remover item ${index + 1} de ${label}`}
              onClick={() => onChange(rows.filter((_, i) => i !== index))}
            >
              <AppIcon d={APP_ICON.close} />
            </button>
          </div>
        ))}
        {rows.length === 0 && <p className="hint">Nenhum item.</p>}
        {rows.length < 30 && (
          <button type="button" className="button button-outline" onClick={() => onChange([...rows, {}])}>
            {ADD_LABEL[field.key]}
          </button>
        )}
      </div>
    );
  }
  if (field.type === 'area') {
    return (
      <textarea
        id={id}
        rows={4}
        maxLength={2000}
        aria-label={label}
        value={(value as string | undefined) ?? ''}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  const date = field.type === 'date';
  return (
    <label className="field cr-sub">
      <span className={date ? undefined : 'visually-hidden'}>{field.label}</span>
      <input
        type={date ? 'date' : 'text'}
        max={date ? today : undefined}
        maxLength={date ? undefined : 200}
        placeholder={date || field.label === 'Observação' ? undefined : field.label}
        aria-invalid={invalid}
        value={(value as string | undefined) ?? ''}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
