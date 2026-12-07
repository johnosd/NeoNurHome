// Campos do cadastro de residentes (006), no padrão do wireframe #resident-new.

import type { ReactNode } from 'react';
import { ADDRESS_FIELDS, HIDDEN_MASK } from './catalog';
import type { Address } from './types';

export interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  help?: string;
  hidden?: boolean;
  full?: boolean;
  required?: boolean;
  type?: 'text' | 'date' | 'email' | 'tel' | 'number';
  inputMode?: 'numeric' | 'decimal' | 'text' | 'tel' | 'email';
  placeholder?: string;
  maxLength?: number;
  autoComplete?: string;
  multiline?: boolean;
  options?: string[];
  readOnly?: boolean;
}

/** Campo oculto para o perfil: rótulo + caixa só de leitura `***********` (D5 aprovado). */
export function LockedField({ id, label, full }: { id: string; label: string; full?: boolean }) {
  return (
    <div className={`field${full ? ' rs-full' : ''}`}>
      <span className="rs-label" id={`${id}-label`}>
        {label}
      </span>
      <div className="rs-locked" role="note" aria-labelledby={`${id}-label`}>
        <span aria-hidden="true">{HIDDEN_MASK}</span>
        <span className="visually-hidden">Oculto para o seu perfil</span>
        <span aria-hidden="true">🔒</span>
      </div>
      <p className="hint">Oculto para o seu perfil</p>
    </div>
  );
}

export function Field(props: FieldProps) {
  const {
    id,
    label,
    value,
    onChange,
    error,
    help,
    hidden,
    full,
    required,
    type = 'text',
    inputMode,
    placeholder,
    maxLength,
    autoComplete,
    multiline,
    options,
    readOnly,
  } = props;
  if (hidden) return <LockedField id={id} label={label} full={full} />;
  const describedBy = [help ? `${id}-help` : '', error ? `${id}-error` : '']
    .filter(Boolean)
    .join(' ');
  const common = {
    id,
    name: id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy || undefined,
    'aria-required': required || undefined,
    readOnly,
    disabled: readOnly,
  };
  let control: ReactNode;
  if (options) {
    control = (
      <select {...common} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Selecione, se souber</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  } else if (multiline) {
    control = (
      <textarea
        {...common}
        rows={3}
        value={value}
        maxLength={maxLength ?? 4000}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  } else {
    control = (
      <input
        {...common}
        type={type}
        value={value}
        inputMode={inputMode}
        placeholder={placeholder}
        maxLength={maxLength ?? 120}
        autoComplete={autoComplete ?? 'off'}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  return (
    <div className={`field${full ? ' rs-full' : ''}`}>
      <label htmlFor={id}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {control}
      {help && (
        <p className="hint" id={`${id}-help`}>
          {help}
        </p>
      )}
      {error && (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

export function AddressFields({
  prefix,
  value,
  onChange,
  errors,
  readOnly,
}: {
  prefix: string;
  value: Address;
  onChange: (value: Address) => void;
  errors: Record<string, string>;
  readOnly?: boolean;
}) {
  return (
    <div className="rs-fields">
      {ADDRESS_FIELDS.map(([key, label]) => (
        <Field
          key={key}
          id={`${prefix}-${key}`}
          label={label}
          value={value[key] ?? ''}
          full={key === 'street'}
          readOnly={readOnly}
          inputMode={key === 'postalCode' ? 'numeric' : undefined}
          maxLength={key === 'postalCode' ? 9 : 120}
          placeholder={key === 'postalCode' ? '00000-000' : undefined}
          error={errors[`${prefix}.${key}`]}
          onChange={(text) => onChange({ ...value, [key]: text })}
        />
      ))}
    </div>
  );
}
