// Campo em tela própria no celular (010, FR-020): "Concluir" volta à lista e devolve o foco ao item;
// "Remover campo" fica no rodapé. O rascunho vive no editor, então girar o aparelho não o perde.

import { type KeyboardEvent, type ReactNode, useEffect, useRef } from 'react';
import { AppIcon } from '../access/icons';
import { CARE_ICON } from './icons';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])';

export function FieldSheet({
  title,
  position,
  total,
  onDone,
  onRemove,
  children,
}: {
  title: string;
  position: number;
  total: number;
  onDone: () => void;
  onRemove: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Campo novo: o foco vai ao nome; os demais, ao primeiro controle.
    box.current?.querySelector<HTMLElement>('input, select, textarea')?.focus();
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onDone();
      return;
    }
    if (event.key !== 'Tab') return;
    const list = Array.from(box.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    const first = list[0];
    const last = list[list.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  return (
    <div
      ref={box}
      className="care-fsheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="care-sheet-title"
      onKeyDown={onKeyDown}
    >
      <header>
        <div>
          <strong id="care-sheet-title">{title}</strong>
          <span>
            Campo {position} de {total}
          </span>
        </div>
      </header>
      <div className="care-fsheet-body">{children}</div>
      <footer>
        <button type="button" className="care-btn is-ghost" onClick={onRemove}>
          <AppIcon d={CARE_ICON.trash} />
          Remover campo
        </button>
        <button type="button" className="care-btn is-primary" onClick={onDone}>
          Concluir
        </button>
      </footer>
    </div>
  );
}
