// Campos do registro da dose acrescentados pela 020 (US1; prints 02a e 02b do protótipo
// `complementos-registro`): "Dose aplicada" na dose variável e o motivo do "Não", usados pela folha
// da dose e pelo "se necessário". A observação continua obrigatória em todo "Não" (R-002).

import { Icon } from './icons';
import { REASON_LABEL } from './labels';
import '../../styles/complementos.css';

export function AppliedField({
  id,
  unit,
  value,
  error,
  onChange,
}: {
  id: string;
  unit: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="care-q">
      <label htmlFor={id}>
        Dose aplicada <span className="care-req">*</span>
      </label>
      <span className="cr-unitbox">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          maxLength={8}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-u ${error ? `${id}-e` : `${id}-h`}`}
          onChange={(event) => onChange(event.target.value)}
        />
        <span id={`${id}-u`}>{unit}</span>
      </span>
      {error && (
        <span className="care-ferr" id={`${id}-e`}>
          {error}
        </span>
      )}
      <span className="md-hint" id={`${id}-h`}>
        Número maior que zero, até 2 casas decimais. A unidade vem da prescrição.
      </span>
    </div>
  );
}

export function ReasonChips({
  value,
  error,
  errorId,
  onChange,
}: {
  value: string | null;
  error?: string;
  errorId: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset className="cr-reasons" aria-describedby={error ? errorId : undefined}>
      <legend>
        Motivo <span className="care-req">*</span>
      </legend>
      <div>
        {Object.entries(REASON_LABEL).map(([code, label]) => (
          <button key={code} type="button" aria-pressed={value === code} onClick={() => onChange(code)}>
            {label}
          </button>
        ))}
      </div>
      {error && (
        <span className="care-ferr" id={errorId}>
          {error}
        </span>
      )}
    </fieldset>
  );
}

/** "Regra da dose: conforme glicemia…" no cartão do medicamento. */
export function DoseRule({ rule }: { rule: string | null | undefined }) {
  if (!rule) return null;
  return (
    <div className="cr-rule">
      <Icon name="info" small />
      <span>
        <b>Regra da dose:</b> {rule}
      </span>
    </div>
  );
}
