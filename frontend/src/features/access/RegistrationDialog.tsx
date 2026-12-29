// Registro profissional da conta (020, US2): campos usados em "Nova conta" e no painel da conta.
// Espelho das regras de `access/registrations.py`; o servidor é quem decide.

import { UFS } from '../residents/catalog';
import '../../styles/complementos.css';

export const COUNCILS = ['COREN', 'CRM', 'CRN', 'CREFITO', 'CRP', 'CRESS', 'CRF', 'OUTRO'] as const;

export interface Registration {
  council: string;
  number: string;
  uf: string;
  other?: string;
}

export type RegistrationDraft = Required<Registration>;
export type RegistrationErrors = Partial<Record<'other' | 'number' | 'uf', string>>;

export function draftOf(value: (Registration & { label?: string }) | null | undefined): RegistrationDraft {
  return {
    council: value?.council ?? '',
    number: value?.number ?? '',
    uf: value?.uf ?? '',
    other: value?.other ?? '',
  };
}

/** `null` = sem registro. */
export function registrationOf(draft: RegistrationDraft): Registration | null {
  if (!draft.council) return null;
  return {
    council: draft.council,
    number: draft.number.trim().toUpperCase(),
    uf: draft.uf,
    ...(draft.council === 'OUTRO' ? { other: draft.other.trim().toUpperCase() } : {}),
  };
}

export function registrationErrors(draft: RegistrationDraft): RegistrationErrors {
  const value = registrationOf(draft);
  if (!value) return {};
  const errors: RegistrationErrors = {};
  if (value.council === 'OUTRO' && !/^[A-Z0-9]{2,12}$/.test(value.other ?? '')) {
    errors.other = 'Informe a sigla: de 2 a 12 letras ou números.';
  }
  if (!value.number) errors.number = 'Informe o número do registro.';
  else if (!/^[A-Z0-9-]{1,20}$/.test(value.number)) {
    errors.number = 'Use só letras, números e hífen.';
  }
  if (!value.uf) errors.uf = 'Escolha a UF do registro.';
  return errors;
}

export const registrationLabel = (value: Registration) =>
  `${value.other || value.council} ${value.number} ${value.uf}`;

export function RegistrationFields({
  draft,
  errors,
  onChange,
}: {
  draft: RegistrationDraft;
  errors: RegistrationErrors;
  onChange: (next: RegistrationDraft) => void;
}) {
  const set = (patch: Partial<RegistrationDraft>) => onChange({ ...draft, ...patch });
  const problem = (key: keyof RegistrationErrors) =>
    errors[key] && (
      <p className="cr-ferr" id={`reg-${key}-error`}>
        {errors[key]}
      </p>
    );
  return (
    <div className="cr-reg">
      <div className="field">
        <label htmlFor="reg-council">Conselho</label>
        <select
          id="reg-council"
          value={draft.council}
          onChange={(event) => set({ council: event.target.value })}
        >
          <option value="">Sem registro</option>
          {COUNCILS.map((council) => (
            <option key={council} value={council}>
              {council === 'OUTRO' ? 'Outro' : council}
            </option>
          ))}
        </select>
      </div>
      {draft.council === 'OUTRO' && (
        <div className="field">
          <label htmlFor="reg-other">Sigla do conselho</label>
          <input
            id="reg-other"
            value={draft.other}
            maxLength={12}
            autoComplete="off"
            aria-invalid={Boolean(errors.other)}
            aria-describedby={errors.other ? 'reg-other-error' : undefined}
            onChange={(event) => set({ other: event.target.value })}
          />
          {problem('other')}
        </div>
      )}
      <div className="field">
        <label htmlFor="reg-number">Número</label>
        <input
          id="reg-number"
          value={draft.number}
          maxLength={20}
          autoComplete="off"
          aria-invalid={Boolean(errors.number)}
          aria-describedby={errors.number ? 'reg-number-error reg-number-hint' : 'reg-number-hint'}
          onChange={(event) => set({ number: event.target.value })}
        />
        {problem('number')}
        <p className="hint" id="reg-number-hint">
          Até 20 caracteres: letras, números e hífen.
        </p>
      </div>
      <div className="field">
        <label htmlFor="reg-uf">UF</label>
        <select
          id="reg-uf"
          value={draft.uf}
          aria-invalid={Boolean(errors.uf)}
          aria-describedby={errors.uf ? 'reg-uf-error' : undefined}
          onChange={(event) => set({ uf: event.target.value })}
        >
          <option value="">Escolha</option>
          {UFS.map((uf) => (
            <option key={uf} value={uf}>
              {uf}
            </option>
          ))}
        </select>
        {problem('uf')}
      </div>
    </div>
  );
}
