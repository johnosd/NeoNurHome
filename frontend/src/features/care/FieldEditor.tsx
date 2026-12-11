// Edição de um campo (010): nome, tipo, unidade, grupo, faixa de referência, alternativas e
// obrigatoriedade. Usado na sanfona (PC e tablet) e na folha do celular.

import { AppIcon } from '../access/icons';
import type { DraftField } from './draft';
import { MAX_LABEL, MAX_UNIT } from './definition';
import { GroupPicker } from './GroupPicker';
import { CARE_ICON } from './icons';
import { OptionChips } from './OptionChips';
import { FIELD_TYPES, type FieldType, isChoice, isNumeric, TYPE_LABEL } from './types';
import { parseNumber } from './format';
import { VariableCard } from './variables/VariableCard';

export function fieldControlId(uid: string, index: number, prop: string): string {
  return `${uid}-f${index}-${prop}`;
}

export function FieldEditor({
  uid,
  index,
  field,
  groups,
  errors,
  onChange,
  onType,
  onRemove,
  manager = false,
  inactive = false,
  onEditVariable,
  onLink,
  onSwap,
}: {
  uid: string;
  index: number;
  field: DraftField;
  groups: string[];
  errors: Record<string, string>;
  onChange: (patch: Partial<DraftField>) => void;
  onType: (type: FieldType) => void;
  onRemove?: () => void; // só na sanfona; na folha o "Remover campo" fica no rodapé
  // 015: só o gestor edita variáveis e liga campos; `onLink` só em campo livre já salvo
  manager?: boolean;
  inactive?: boolean; // a variável deste campo foi desativada (continua valendo aqui)
  onEditVariable?: (code: string) => void;
  onLink?: () => void;
  onSwap?: () => void; // 015: só o gestor, em campo cuja variável veio de vínculo
}) {
  const id = (prop: string) => fieldControlId(uid, index, prop);
  const error = (prop: string) => errors[`fields.${index}.${prop}`];
  const numeric = isNumeric(field.type);
  const required = (
    <label className="care-check">
      <input
        type="checkbox"
        id={id('required')}
        checked={field.required}
        onChange={(event) => onChange({ required: event.target.checked })}
      />
      Resposta obrigatória para concluir este cuidado
    </label>
  );
  const remove = onRemove && (
    <div className="care-fbfoot">
      <button type="button" className="care-btn is-small is-ghost" onClick={onRemove}>
        <AppIcon d={CARE_ICON.trash} />
        Remover campo
      </button>
    </div>
  );
  if (field.variable) {
    const code = field.variable;
    const problem = error('variable') ?? error('key') ?? errors[`fields.${index}`];
    return (
      <>
        {problem && (
          <p className="care-error" role="alert">
            {problem}
          </p>
        )}
        {inactive && (
          <p className="care-warn">
            <AppIcon d={CARE_ICON.alert} size={18} />
            <span>
              A variável “{field.label}” foi desativada: continua valendo neste cuidado, mas não
              entra em campos novos.
            </span>
          </p>
        )}
        <div className="cv-info" id={id('variable')} tabIndex={-1}>
          <AppIcon d={CARE_ICON.link} />
          <div>
            <b>Variável do catálogo</b>
            {field.linkedFrom && (
              <span className="cv-via">ligada a partir do campo livre “{field.linkedFrom}”</span>
            )}
            <p>
              Nome, tipo, unidade e faixa vêm da variável “{field.label}” e valem em todos os
              cuidados.{' '}
              {manager && onEditVariable ? (
                <button type="button" className="cv-textbtn" onClick={() => onEditVariable(code)}>
                  Editar a variável
                </button>
              ) : (
                'Só o gestor altera.'
              )}
            </p>
          </div>
        </div>
        <VariableCard
          variable={{
            type: field.type,
            unit: field.unit || null,
            min: parseNumber(field.min),
            max: parseNumber(field.max),
            options: field.options.map((label) => ({ label, active: true })),
          }}
        />
        {manager && field.linkedFrom && onSwap && (
          <div className="cv-free">
            <p>Ligou à variável errada? Troque: os registros deste campo mudam de variável junto.</p>
            <button type="button" className="care-btn is-small" onClick={onSwap}>
              <AppIcon d={CARE_ICON.link} />
              Trocar variável
            </button>
          </div>
        )}
        <GroupPicker
          id={id('group')}
          value={field.group}
          groups={groups}
          error={error('group')}
          onChange={(group) => onChange({ group })}
        />
        {required}
        {remove}
      </>
    );
  }
  let hint = 'Para comparar esta informação entre cuidados, peça ao gestor para ligar o campo a uma variável.';
  if (manager && onLink) {
    hint = 'Ligue este campo a uma variável para comparar os valores com outros cuidados. Os registros já feitos entram junto.';
  } else if (manager) {
    hint = 'Salve o cuidado para poder ligar este campo a uma variável.';
  }
  return (
    <>
      {(error('key') || error('type') || errors[`fields.${index}`]) && (
        <p className="care-error" role="alert">
          {error('key') ?? error('type') ?? errors[`fields.${index}`]}
        </p>
      )}
      <div className="care-g2">
        <div className="care-field">
          <label htmlFor={id('label')}>
            Nome do campo <span className="care-req">*</span>
          </label>
          <input
            id={id('label')}
            value={field.label}
            maxLength={MAX_LABEL}
            placeholder="Ex.: Temperatura"
            aria-invalid={error('label') ? true : undefined}
            aria-describedby={error('label') ? id('label-error') : undefined}
            onChange={(event) => onChange({ label: event.target.value })}
          />
          {error('label') && (
            <p className="care-error" id={id('label-error')}>
              {error('label')}
            </p>
          )}
        </div>
        <div className="care-field">
          <label htmlFor={id('type')}>Tipo de resposta</label>
          <select
            id={id('type')}
            value={field.type}
            onChange={(event) => onType(event.target.value as FieldType)}
          >
            {FIELD_TYPES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
        <div className="care-field">
          <label htmlFor={id('unit')}>
            Unidade <span className="care-opt">(opcional)</span>
          </label>
          <input
            id={id('unit')}
            value={field.unit}
            maxLength={MAX_UNIT}
            placeholder="Ex.: °C, bpm, mmHg"
            aria-invalid={error('unit') ? true : undefined}
            onChange={(event) => onChange({ unit: event.target.value })}
          />
          {error('unit') && <p className="care-error">{error('unit')}</p>}
        </div>
        <GroupPicker
          id={id('group')}
          value={field.group}
          groups={groups}
          error={error('group')}
          onChange={(group) => onChange({ group })}
        />
      </div>
      {field.lost && (
        <p className="care-warn" role="status">
          <AppIcon d={CARE_ICON.alert} size={18} />
          <span>
            Com o tipo “{TYPE_LABEL[field.type]}”, {field.lost} deste campo{' '}
            {field.lost === 'a faixa' ? 'não será salva' : 'não serão salvas'}.
          </span>
        </p>
      )}
      {numeric && (
        <>
          <div className="care-g2">
            {(['min', 'max'] as const).map((prop) => (
              <div className="care-field" key={prop}>
                <label htmlFor={id(prop)}>
                  {prop === 'min' ? 'Mínimo' : 'Máximo'} de referência{' '}
                  <span className="care-opt">(opcional)</span>
                </label>
                <input
                  id={id(prop)}
                  inputMode="decimal"
                  value={field[prop]}
                  placeholder={prop === 'min' ? 'Sem mínimo' : 'Sem máximo'}
                  aria-invalid={error(prop) ? true : undefined}
                  aria-describedby={error(prop) ? id(`${prop}-error`) : undefined}
                  onChange={(event) => onChange({ [prop]: event.target.value })}
                />
                {error(prop) && (
                  <p className="care-error" id={id(`${prop}-error`)}>
                    {error(prop)}
                  </p>
                )}
              </div>
            ))}
          </div>
          <p className="care-help">
            A faixa só indica valores fora do esperado: o registro nunca é bloqueado e ninguém é
            notificado.
          </p>
        </>
      )}
      {isChoice(field.type) && (
        <OptionChips
          id={id('options')}
          label="Alternativas"
          options={field.options}
          error={error('options')}
          onChange={(options) => onChange({ options })}
        />
      )}
      {required}
      <div className="cv-free">
        <div>
          <b>Campo livre</b>
          <p>{hint}</p>
        </div>
        {manager && onLink && (
          <button type="button" className="care-btn is-small" onClick={onLink}>
            <AppIcon d={CARE_ICON.link} />
            Ligar a uma variável
          </button>
        )}
      </div>
      {remove}
    </>
  );
}
