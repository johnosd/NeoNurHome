// Campos de um modelo em leitura (010): rótulo, unidade e resumo, com o título de cada grupo.
// Usado em "Ver campos" da lista e em "Ver campos desta versão" do histórico.

import { fieldMeta } from './format';
import type { CareField } from './types';

export function FieldSummaryList({ fields }: { fields: CareField[] }) {
  let last: string | null = null;
  return (
    <ul>
      {fields.map((field) => {
        const heading = field.group && field.group !== last ? field.group : null;
        last = field.group;
        return (
          <FieldSummaryItem key={field.key} field={field} heading={heading} />
        );
      })}
    </ul>
  );
}

function FieldSummaryItem({ field, heading }: { field: CareField; heading: string | null }) {
  return (
    <>
      {heading && <li className="care-group">{heading}</li>}
      <li>
        <strong>
          {field.label}
          {field.unit ? ` (${field.unit})` : ''}
        </strong>
        <span>{fieldMeta(field)}</span>
      </li>
    </>
  );
}
