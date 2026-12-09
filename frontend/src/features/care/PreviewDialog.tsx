// Janela da prévia na lista (010). Uma janela própria, com foco preso, Esc e foco devolvido ao botão
// que a abriu: o `<dialog>` nativo não existe no jsdom dos testes e se comporta diferente por navegador.

import { type KeyboardEvent, useEffect, useRef } from 'react';
import { AppIcon, APP_ICON } from '../access/icons';
import { FormPreview } from './FormPreview';
import type { Definition } from './types';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])';

export function PreviewDialog({
  definition,
  onClose,
}: {
  definition: Definition;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const closer = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closer.current?.focus();
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = Array.from(box.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  return (
    <div className="care-layer">
      {/* Toque fora fecha; pelo teclado há Esc e o botão "Fechar prévia". */}
      <div className="care-scrim" aria-hidden="true" onClick={onClose} />
      <div
        ref={box}
        className="care-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="care-preview-title"
        onKeyDown={onKeyDown}
      >
        <div className="care-dhead">
          <h2 id="care-preview-title">Prévia — {definition.name}</h2>
          <button
            ref={closer}
            type="button"
            className="care-iconbtn"
            aria-label="Fechar prévia"
            onClick={onClose}
          >
            <AppIcon d={APP_ICON.close} />
          </button>
        </div>
        <div className="care-dbody">
          <FormPreview fields={definition.fields} idPrefix="care-dialog" />
        </div>
      </div>
    </div>
  );
}
