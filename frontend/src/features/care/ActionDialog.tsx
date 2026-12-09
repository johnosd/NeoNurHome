// Janela de confirmação do módulo (011): pausar, encerrar, excluir, atualizar versão, desativar
// modelo em uso. Mesmo comportamento da prévia (010): foco preso, Esc fecha, foco devolvido.
// Não usa o `<dialog>` nativo (ausente no jsdom e diferente entre navegadores).

import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])';

export function ActionDialog({
  title,
  children,
  confirm,
  cancel = 'Cancelar',
  danger = false,
  busy = false,
  error,
  onConfirm,
  onClose,
  onReload,
}: {
  title: string;
  children: ReactNode;
  confirm?: string; // sem `confirm`: só o botão de fechar
  cancel?: string;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  onConfirm?: () => void;
  onClose: () => void;
  /** Com o dado desatualizado: a lista já foi recarregada e este botão fecha a janela (FR-025). */
  onReload?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    // O primeiro campo da janela (ex.: a data da retomada) ou "Cancelar" recebe o foco.
    const field = box.current?.querySelector<HTMLElement>('.care-dbody input, .care-dbody select');
    (field ?? first.current)?.focus();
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
    <div className="care-layer is-action">
      <div className="care-scrim" aria-hidden="true" onClick={onClose} />
      <div
        ref={box}
        className="care-dialog is-action"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        onKeyDown={onKeyDown}
      >
        <div className="care-dhead">
          <h2 id={`${id}-t`}>{title}</h2>
        </div>
        <div className="care-dbody">
          {children}
          {error && (
            <div className="care-notice is-error" role="alert">
              <p>{error}</p>
              {onReload && (
                <button type="button" className="care-btn is-small" onClick={onReload}>
                  Recarregar
                </button>
              )}
            </div>
          )}
        </div>
        <div className="care-dfoot">
          <button ref={first} type="button" className="care-btn" onClick={onClose}>
            {confirm ? cancel : 'Fechar'}
          </button>
          {confirm && (
            <button
              type="button"
              className={`care-btn ${danger ? 'is-danger' : 'is-primary'}`}
              disabled={busy}
              onClick={onConfirm}
            >
              {confirm}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
