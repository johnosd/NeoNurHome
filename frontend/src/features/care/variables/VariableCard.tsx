// Tipo, unidade, faixa e alternativas de uma variável, só para leitura (015).

import { isChoice, isNumeric, TYPE_LABEL } from '../types';
import type { VariableContent } from './types';
import { rangeText } from './variable';

export function VariableCard({ variable }: { variable: Omit<VariableContent, 'name'> }) {
  return (
    <dl className="cv-card">
      <div>
        <dt>Tipo de resposta</dt>
        <dd>{TYPE_LABEL[variable.type]}</dd>
      </div>
      {variable.unit && (
        <div>
          <dt>Unidade</dt>
          <dd>{variable.unit}</dd>
        </div>
      )}
      {isNumeric(variable.type) && (
        <div>
          <dt>Faixa de referência</dt>
          <dd>{rangeText(variable)}</dd>
        </div>
      )}
      {isChoice(variable.type) && (
        <div className="is-wide">
          <dt>Alternativas</dt>
          <dd>
            <ul className="cv-tags">
              {variable.options.map((option) => (
                <li key={option.label} className={option.active ? undefined : 'is-off'}>
                  {option.label}
                  {!option.active && ' (desativada)'}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
    </dl>
  );
}
