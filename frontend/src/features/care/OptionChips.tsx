// Alternativas de uma escolha (010, FR-014): etiquetas que se adicionam com Enter, se removem com ✕
// e se reordenam com ‹ ›, tudo por teclado. A repetição é barrada na hora, com a regra do servidor.

import { useId, useRef, useState } from 'react';
import { AppIcon } from '../access/icons';
import { clean, MAX_OPTION, MAX_OPTIONS, normalize } from './definition';
import { CARE_ICON } from './icons';
import { move } from './reorder';

export function OptionChips({
  id,
  label,
  options,
  onChange,
  error,
}: {
  id: string;
  label: string;
  options: string[];
  onChange: (options: string[]) => void;
  error?: string;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const [live, setLive] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const help = useId();

  function add() {
    const field = input.current;
    if (!field) return;
    const value = clean(field.value);
    if (!value) return;
    if (options.some((option) => normalize(option) === normalize(value))) {
      setProblem('Esta alternativa já existe.');
      return;
    }
    if (options.length >= MAX_OPTIONS) {
      setProblem('O limite é de 30 alternativas.');
      return;
    }
    setProblem(null);
    onChange([...options, value]);
    field.value = '';
    setLive(`Alternativa ${value} adicionada.`);
  }

  function shift(index: number, to: number) {
    onChange(move(options, index, to));
    setLive(`Alternativa ${options[index]} na posição ${to + 1}.`);
  }

  return (
    <fieldset className="care-field care-optset">
      <legend className="care-optset-legend">
        {label} <span className="care-req">*</span>
      </legend>
      <div className="care-chips">
        {options.map((option, index) => (
          <span className="care-chip" key={option}>
            {option}
            <button
              type="button"
              className="care-chip-btn"
              aria-label={`Mover ${option} para a esquerda`}
              disabled={index === 0}
              onClick={() => shift(index, index - 1)}
            >
              <AppIcon d={CARE_ICON.left} size={16} />
            </button>
            <button
              type="button"
              className="care-chip-btn"
              aria-label={`Mover ${option} para a direita`}
              disabled={index === options.length - 1}
              onClick={() => shift(index, index + 1)}
            >
              <AppIcon d={CARE_ICON.right} size={16} />
            </button>
            <button
              type="button"
              className="care-chip-btn"
              aria-label={`Remover ${option}`}
              onClick={() => {
                onChange(options.filter((_, i) => i !== index));
                setLive(`Alternativa ${option} removida.`);
                input.current?.focus();
              }}
            >
              <AppIcon d={CARE_ICON.x} size={16} />
            </button>
          </span>
        ))}
        <input
          ref={input}
          id={`${id}-add`}
          aria-label="Adicionar alternativa"
          placeholder="Adicionar alternativa e Enter"
          maxLength={MAX_OPTION}
          aria-describedby={help}
          aria-invalid={problem || error ? true : undefined}
          onChange={() => setProblem(null)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            add();
          }}
        />
      </div>
      <small id={help}>De 2 a 30 alternativas, sem repetir.</small>
      {(problem || error) && (
        <p className="care-error" role="alert">
          {problem ?? error}
        </p>
      )}
      <p className="visually-hidden" aria-live="polite">
        {live}
      </p>
    </fieldset>
  );
}
