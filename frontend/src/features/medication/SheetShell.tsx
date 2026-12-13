// Casca dos popups da medicação (janela no PC, folha de baixo no celular, como o popup da Rotina):
// foco preso, Esc e clique fora fecham, e a página de trás não rola.

import { type KeyboardEvent, type ReactNode, type Ref, useEffect, useId, useImperativeHandle, useRef } from 'react';
import { Icon } from './icons';
import '../../styles/care.css';
import '../../styles/medication.css';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])';

export function SheetShell({
  boxRef,
  heading,
  busy,
  onClose,
  foot,
  children,
}: {
  boxRef?: Ref<HTMLDivElement | null>;
  heading: string;
  /** Ainda carregando o conteúdo. */
  busy?: boolean;
  onClose: () => void;
  foot?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useImperativeHandle<HTMLDivElement | null, HTMLDivElement | null>(boxRef, () => box.current, []);

  useEffect(() => {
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
    <div className="care-layer rt-layer md">
      <div className="care-scrim" aria-hidden="true" onClick={onClose} />
      <div
        ref={box}
        className="care-dialog rt-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        aria-busy={busy ? true : undefined}
        onKeyDown={onKeyDown}
      >
        <div className="care-dhead">
          <h2 id={id}>{heading}</h2>
          <button type="button" className="care-iconbtn" aria-label="Fechar" onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>
        <div className="care-dbody rt-dbody md-dose">{children}</div>
        {foot && <div className="care-dfoot rt-dfoot">{foot}</div>}
      </div>
    </div>
  );
}
