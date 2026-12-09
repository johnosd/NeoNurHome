// Grupo de um campo (010, FR-017): os grupos já usados no modelo, "Sem grupo" e "Novo grupo…".

import { useEffect, useRef, useState } from 'react';
import { MAX_GROUP } from './definition';

const NEW = '__new';

export function GroupPicker({
  id,
  value,
  groups,
  onChange,
  error,
}: {
  id: string;
  value: string;
  groups: string[];
  onChange: (group: string) => void;
  error?: string;
}) {
  const [creating, setCreating] = useState(false);
  const name = useRef<HTMLInputElement>(null);
  // Quem escolheu "Novo grupo…" pediu para digitar: o foco vai ao campo de texto.
  useEffect(() => {
    if (creating) name.current?.focus();
  }, [creating]);
  const known = value && !groups.includes(value) ? [...groups, value] : groups;
  return (
    <div className="care-field">
      <label htmlFor={id}>
        Grupo <span className="care-opt">(opcional)</span>
      </label>
      <select
        id={id}
        value={creating ? NEW : value}
        aria-invalid={error ? true : undefined}
        onChange={(event) => {
          if (event.target.value === NEW) {
            setCreating(true);
            onChange('');
          } else {
            setCreating(false);
            onChange(event.target.value);
          }
        }}
      >
        <option value="">Sem grupo</option>
        {known.map((group) => (
          <option key={group} value={group}>
            {group}
          </option>
        ))}
        <option value={NEW}>Novo grupo…</option>
      </select>
      {creating && (
        <input
          aria-label="Nome do novo grupo"
          maxLength={MAX_GROUP}
          ref={name}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={() => setCreating(false)}
        />
      )}
      <small>Campos vizinhos do mesmo grupo aparecem juntos.</small>
      {error && <p className="care-error">{error}</p>}
    </div>
  );
}
