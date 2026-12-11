// Moldura das janelas das variáveis (015): título, fechar, corpo com rolagem e rodapé. Janela no PC
// e tela cheia no celular. Foco preso, Esc fecha e o foco volta para quem a abriu.

import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef } from 'react';
import { APP_ICON, AppIcon } from '../../access/icons';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), summary';

export function VariableDialog({
  title,
  children,
  footer,
  onClose,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>(
      '.care-dbody input:not([disabled]), .care-dbody select:not([disabled])',
    );
    (first ?? box.current?.querySelector<HTMLElement>('button'))?.focus();
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = before;
      // Quem fechou pode já ter levado o foco a outro lugar (campo novo, aviso): não o rouba.
      if (opener?.isConnected && document.activeElement === document.body) opener.focus();
    };
  }, []);

  function onKeyDown(event: KeyboardEvent) {
    event.stopPropagation(); // a folha do campo, atrás, também ouve Esc e Tab
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = Array.from(box.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    const start = items[0];
    const end = items[items.length - 1];
    if (event.shiftKey && document.activeElement === start) {
      event.preventDefault();
      end?.focus();
    } else if (!event.shiftKey && document.activeElement === end) {
      event.preventDefault();
      start?.focus();
    }
  }

  return (
    <div className="care-layer cv-layer">
      <div className="care-scrim" aria-hidden="true" onClick={onClose} />
      <div
        ref={box}
        className="care-dialog cv-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        onKeyDown={onKeyDown}
      >
        <div className="care-dhead">
          <h2 id={`${id}-t`}>{title}</h2>
          <button type="button" className="care-iconbtn" aria-label="Fechar" onClick={onClose}>
            <AppIcon d={APP_ICON.close} />
          </button>
        </div>
        <div className="care-dbody">{children}</div>
        {footer && <div className="care-dfoot">{footer}</div>}
      </div>
    </div>
  );
}
