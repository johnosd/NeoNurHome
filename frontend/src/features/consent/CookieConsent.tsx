import { useEffect, useRef } from 'react';

// Aviso não bloqueante (ADR-008): sem aria-modal, sem armadilha de foco. Ver logic/consent-measurement.md.
export interface CookieConsentProps {
  onAccept: () => void;
  onReject: () => void;
  /** Move o foco para o aviso (usado ao reabrir por "Preferências de cookies"). */
  focusOnMount?: boolean;
}

export function CookieConsent({
  onAccept,
  onReject,
  focusOnMount = false,
}: CookieConsentProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (focusOnMount) ref.current?.focus();
  }, [focusOnMount]);

  // O flutuante e o rodapé usam a altura do aviso para nunca ficarem sob ele.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const root = document.documentElement;
    const publish = () =>
      root.style.setProperty('--consent-height', `${element.offsetHeight}px`);
    publish();
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(publish);
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      root.style.removeProperty('--consent-height');
    };
  }, []);

  return (
    <section
      ref={ref}
      className="cookie-consent"
      aria-label="Aviso de cookies"
      tabIndex={-1}
    >
      <p>
        Usamos cookies de medição do Google para entender se o site ajuda
        famílias a falar conosco. Só ativamos se você aceitar.{' '}
        <a href="/privacidade">Política de privacidade</a>
      </p>
      <div className="cookie-actions">
        <button
          type="button"
          className="button button-outline cookie-button"
          onClick={onReject}
        >
          Recusar
        </button>
        <button
          type="button"
          className="button button-outline cookie-button"
          onClick={onAccept}
        >
          Aceitar
        </button>
      </div>
    </section>
  );
}
