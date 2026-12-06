import { goTo } from '../access/navigation';

// 004-acesso-equipe (FR-003/FR-028): o ponto de entrada único do rodapé continua sendo um
// `button` com o mesmo nome (contrato 003-C02) e agora leva à tela de entrada.
export function TeamAccessNotice({ footer = false }: { footer?: boolean }) {
  return (
    <div className={`team-access${footer ? ' team-access-footer' : ''}`}>
      <button
        type="button"
        className={footer ? 'footer-team-button' : 'button button-outline'}
        onClick={() => goTo('/entrar')}
      >
        Acesso da equipe
      </button>
    </div>
  );
}
