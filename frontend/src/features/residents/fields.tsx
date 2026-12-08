// Campos do cadastro de residentes (006), no padrão do wireframe #resident-new.

import type { ReactNode } from 'react';
import { ADDRESS_FIELDS, HIDDEN_MASK, UFS } from './catalog';
import { maskPostalCode } from './format';
import { ICON, LineIcon } from './icons';
import type { Address } from './types';
import type { CepStatus } from './useCepLookup';

// 007: textos e desenho aprovados pelo usuário (D3); nenhum deles impede salvar.
const CEP_MESSAGES = {
  searching: 'Buscando o endereço…',
  'not-found': 'CEP não encontrado. Preencha o endereço à mão.',
  unavailable: 'Não foi possível buscar o CEP agora. Preencha o endereço à mão.',
} as const;

/** A região existe vazia desde o início para o leitor de tela anunciar o que entrar nela. */
export function CepNotice({ status }: { status: CepStatus }) {
  return (
    <div className="rs-cep-live" role="status">
      {status && (
        <p className={`rs-cep-status is-${status === 'searching' ? 'searching' : 'warning'}`}>
          <LineIcon d={status === 'searching' ? ICON.wait : ICON.info} size={16} />
          <span>{CEP_MESSAGES[status]}</span>
        </p>
      )}
    </div>
  );
}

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
  min?: string;
  max?: string;
  /** Conferência ao sair do campo, sem esperar o "Salvar cadastro". */
  onBlur?: (value: string) => void;
  /** Conteúdo abaixo do campo (ex.: aviso da busca de CEP). */
  footer?: ReactNode;
  /** 007: valor veio do CEP; só muda depois de "Corrigir endereço" (FR-019). */
  locked?: boolean;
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
        <LineIcon d={ICON.lock} size={16} />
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
    min,
    max,
    onBlur,
    footer,
    locked,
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
    'data-locked': locked ? '' : undefined,
    readOnly: readOnly || locked,
    disabled: readOnly,
  };
  let control: ReactNode;
  if (options) {
    control = (
      <select
        {...common}
        disabled={readOnly || locked} // a lista não tem "somente leitura"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur ? (event) => onBlur(event.target.value) : undefined}
      >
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
        onBlur={onBlur ? (event) => onBlur(event.target.value) : undefined}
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
        min={min}
        max={max}
        onBlur={onBlur ? (event) => onBlur(event.target.value) : undefined}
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
      {footer}
    </div>
  );
}

export function AddressFields({
  prefix,
  value,
  onChange,
  errors,
  readOnly,
  onCheck,
  cepStatus,
  onCep,
  locked = [],
  onUnlock,
}: {
  prefix: string;
  value: Address;
  onChange: (value: Address) => void;
  errors: Record<string, string>;
  readOnly?: boolean;
  /** Conferência ao sair do campo: recebe a chave do erro (ex.: `address.postalCode`). */
  onCheck?: (field: string) => void;
  /** 007: situação da busca; `undefined` = bloco sem busca de CEP. */
  cepStatus?: CepStatus;
  /** 007: o usuário digitou no CEP; recebe o endereço já com o valor novo. */
  onCep?: (value: Address) => void;
  /** 007: campos que vieram do CEP e estão bloqueados. */
  locked?: string[];
  /** 007: "Corrigir endereço". */
  onUnlock?: () => void;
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
          // CEP colado com ponto ou espaço: a máscara fica com os 8 dígitos.
          maxLength={key === 'postalCode' ? 16 : 120}
          placeholder={key === 'postalCode' ? '00000-000' : undefined}
          options={key === 'state' ? UFS : undefined}
          error={errors[`${prefix}.${key}`]}
          // Campo com erro nunca fica travado: precisa poder ser corrigido.
          locked={locked.includes(key) && !errors[`${prefix}.${key}`]}
          onBlur={onCheck ? () => onCheck(`${prefix}.${key}`) : undefined}
          footer={
            key === 'postalCode' && cepStatus !== undefined ? (
              <>
                <CepNotice status={cepStatus} />
                {locked.length > 0 && (
                  <div className="rs-cep-lock">
                    <p>
                      <LineIcon d={ICON.lock} size={16} />
                      <span>Preenchido pelo CEP.</span>
                    </p>
                    <button type="button" className="button button-outline" onClick={onUnlock}>
                      Corrigir endereço
                    </button>
                  </div>
                )}
              </>
            ) : undefined
          }
          onChange={(text) => {
            const next = { ...value, [key]: key === 'postalCode' ? maskPostalCode(text) : text };
            onChange(next);
            if (key === 'postalCode') onCep?.(next);
          }}
        />
      ))}
    </div>
  );
}
