import { useId, useState } from 'react';

export function TeamAccessNotice({ footer = false }: { footer?: boolean }) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  return (
    <div className={`team-access${footer ? ' team-access-footer' : ''}`}>
      <button
        type="button"
        className={footer ? 'footer-team-button' : 'button button-outline'}
        aria-expanded={visible}
        aria-controls={id}
        onClick={() => setVisible(!visible)}
      >
        Acesso da equipe
      </button>
      <div id={id} className="team-notice" role="status" aria-live="polite">
        {visible && (
          <>
            <strong>O acesso da equipe está em preparação.</strong>
            <p>Você pode continuar navegando pela apresentação da casa.</p>
            <button
              type="button"
              className="notice-close"
              onClick={() => setVisible(false)}
            >
              Fechar aviso
            </button>
          </>
        )}
      </div>
    </div>
  );
}
