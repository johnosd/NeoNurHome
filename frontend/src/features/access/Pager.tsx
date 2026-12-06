import { useId } from 'react';

export const PAGE_SIZES = [10, 30, 50] as const;
export const DEFAULT_PAGE_SIZE = 10;

/** Quantos itens por página: 10, 30 ou 50. */
export function PageSizeSelect({
  value,
  onChange,
}: {
  value: number;
  onChange: (size: number) => void;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>Por página</label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {PAGE_SIZES.map((size) => (
          <option key={size} value={size}>
            {size}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Navegação Anterior/Próxima com o resumo da página anunciado a leitores de tela. */
export function Pager({
  label,
  summary,
  canPrevious,
  canNext,
  busy = false,
  onPrevious,
  onNext,
}: {
  label: string;
  summary: string;
  canPrevious: boolean;
  canNext: boolean;
  busy?: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  return (
    <nav className="pager" aria-label={label}>
      <button
        type="button"
        className="button button-outline"
        onClick={onPrevious}
        disabled={!canPrevious || busy}
      >
        Anterior
      </button>
      <span className="pager-summary" aria-live="polite">
        {summary}
      </span>
      <button
        type="button"
        className="button button-outline"
        onClick={onNext}
        disabled={!canNext || busy}
      >
        Próxima
      </button>
    </nav>
  );
}
