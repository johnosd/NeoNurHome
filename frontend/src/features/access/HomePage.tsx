// Visão geral (009, FR-012–FR-016): o que dá para fazer agora e quantos residentes ativos há.
// Nenhum nome, foto ou outro dado de residente aparece aqui (FR-013): só a contagem.

import { useCallback, useEffect, useState } from 'react';
import { RoutinePanel } from '../care/panel/RoutinePanel';
import { ResidentsApiError, residentsApi } from '../residents/api';
import { useMobile } from '../residents/mobile';
import { AppLink } from './AppLink';
import { APP_ICON, AppIcon } from './icons';
import type { Role } from './types';
import { handleUnauthenticated } from './useSession';

type Summary =
  | { status: 'loading' }
  | { status: 'ready'; total: number; canCreate: boolean }
  | { status: 'failed' };

export function HomePage({
  profile,
  go,
  notice,
  residents = true,
  careOn = false,
  onUnavailable,
}: {
  profile: Role;
  go: (path: string) => void;
  notice: string | null;
  residents?: boolean;
  careOn?: boolean; // 014: com Cuidados ligado, o painel de rotinas e sem "Localizar residente"
  onUnavailable?: () => void;
}) {
  const mobile = useMobile();
  const [summary, setSummary] = useState<Summary>({ status: 'loading' });

  const load = useCallback(async () => {
    setSummary({ status: 'loading' });
    try {
      const list = await residentsApi.list();
      setSummary({
        status: 'ready',
        total: list.residents.length,
        canCreate: list.permissions.canCreate,
      });
    } catch (failure) {
      if (handleUnauthenticated(failure)) return;
      if (failure instanceof ResidentsApiError && failure.code === 'residents-unavailable') {
        onUnavailable?.();
        return;
      }
      setSummary({ status: 'failed' });
    }
  }, [onUnavailable]);

  useEffect(() => {
    if (residents) void load();
  }, [residents, load]);

  // Sem a contagem não há a permissão do servidor: vale o perfil só para mostrar o botão (o
  // servidor continua decidindo quem cadastra).
  const canCreate =
    summary.status === 'ready' ? summary.canCreate : summary.status === 'failed' && profile !== 'cuidador';

  const create = canCreate && (
    <AppLink to="/app/residentes/novo" go={go} className="button button-primary home-create">
      <AppIcon d={APP_ICON.plus} />
      Cadastrar residente
    </AppLink>
  );

  // 014: com Cuidados e residentes ligados, a tela é o painel de rotinas. O painel e a contagem de
  // residentes carregam e falham separados (D-005). Sem `careOn` fica a tela da 009, intacta.
  if (careOn && residents) {
    return (
      <div className="home home--panel">
        <div className="home-head">
          <div>
            <h1 tabIndex={-1}>Visão geral</h1>
            {summary.status === 'ready' && (
              <p className="home-stats">
                <strong>{summary.total}</strong> <span>Residentes ativos</span>
              </p>
            )}
          </div>
          {create}
        </div>
        {notice && (
          <p className="form-notice" role="status">
            {notice}
          </p>
        )}
        <RoutinePanel go={go} />
        {summary.status === 'failed' && (
          <div className="home-failed">
            <p className="form-alert" role="alert">
              Não foi possível carregar o total de residentes.
            </p>
            <button type="button" className="button button-outline" onClick={() => void load()}>
              Tentar novamente
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="home">
      <div className="home-head">
        <div>
          <h1 tabIndex={-1}>Visão geral</h1>
          <p className="home-lead">
            {residents
              ? 'Cadastre um residente ou localize quem você procura.'
              : 'Boas-vindas à área da equipe.'}
          </p>
        </div>
        {residents && !mobile && create}
      </div>
      {notice && (
        <p className="form-notice" role="status">
          {notice}
        </p>
      )}
      {!residents && (
        <p className="home-off">O cadastro de residentes ainda não está disponível neste ambiente.</p>
      )}
      {residents && summary.status === 'loading' && <p role="status">Carregando…</p>}
      {residents && summary.status !== 'loading' && (
        <>
          <div className="home-actions">
            {mobile && create}
            <AppLink
              to="/app/residentes"
              go={go}
              className={mobile ? 'home-find' : 'button button-outline home-search'}
            >
              <AppIcon d={APP_ICON.search} />
              Localizar residente
            </AppLink>
          </div>
          {summary.status === 'ready' ? (
            <p className="home-stats">
              <strong>{summary.total}</strong> <span>Residentes ativos</span>
            </p>
          ) : (
            <div className="home-failed">
              <p className="form-alert" role="alert">
                Não foi possível carregar o total de residentes.
              </p>
              <button type="button" className="button button-outline" onClick={() => void load()}>
                Tentar novamente
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
