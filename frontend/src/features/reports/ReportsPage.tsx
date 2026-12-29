// Página "Relatórios" (019, `/app/relatorios`): busca o residente (ativos e arquivados, por nome ou
// nº do prontuário) e abre o mesmo relatório da aba do perfil. `?residente=<id>` guarda a escolha.

import { useCallback, useEffect, useState } from 'react';
import { APP_ICON, AppIcon } from '../access/icons';
import { initials } from '../access/menu';
import { handleUnauthenticated } from '../access/useSession';
import { reportsApi } from './api';
import { ReportPanel } from './ReportPanel';
import type { ReportDoc, ReportResident } from './types';
import '../../styles/reports.css';

function address(id: string | null) {
  window.history.replaceState(null, '', id ? `/app/relatorios?residente=${id}` : '/app/relatorios');
}

export function ReportsPage() {
  const [chosen, setChosen] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get('residente'),
  );
  const [resident, setResident] = useState<ReportResident | null>(null);
  const [text, setText] = useState('');
  const [found, setFound] = useState<ReportResident[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (chosen) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      reportsApi
        .search(text.trim())
        .then((data) => {
          if (!alive) return;
          setFound(data.residents);
          setFailed(false);
        })
        .catch((error) => {
          if (alive && !handleUnauthenticated(error)) setFailed(true);
        });
    }, 250);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [chosen, text]);

  const onDocument = useCallback((doc: ReportDoc) => setResident(doc.resident), []);
  const choose = (next: ReportResident | null) => {
    setResident(next);
    setChosen(next?.id ?? null);
    address(next?.id ?? null);
  };
  const picked = resident && resident.id === chosen ? resident : null;

  return (
    <div className="rpt-page">
      <h1 tabIndex={-1}>Relatórios</h1>
      {chosen ? (
        <>
          <div className="rpt-picked">
            <span className="rpt-avatar" aria-hidden="true">
              {picked ? initials(picked.name) : ''}
            </span>
            <p>
              {picked ? (
                <>
                  <b>{picked.name}</b> · prontuário {picked.recordNumber}
                  {picked.archived && <span className="rpt-badge">Arquivado</span>}
                </>
              ) : (
                'Carregando o residente…'
              )}
            </p>
            <button type="button" className="button button-outline" onClick={() => choose(null)}>
              Trocar
            </button>
          </div>
          <ReportPanel key={chosen} residentId={chosen} onDocument={onDocument} />
        </>
      ) : (
        <>
          <p>
            Relatório individual de um residente: cuidados, medicação e materiais de um período, com
            prévia e PDF.
          </p>
          <div className="rpt-finder">
            <label htmlFor="rpt-q">Residente</label>
            <div className="rpt-search">
              <AppIcon d={APP_ICON.search} />
              <input
                id="rpt-q"
                type="search"
                autoComplete="off"
                value={text}
                placeholder="Buscar pelo nome ou nº do prontuário"
                onChange={(event) => setText(event.target.value)}
              />
            </div>
            {failed && (
              <p className="rpt-msg is-error" role="alert">
                Não foi possível buscar os residentes. Digite de novo para tentar.
              </p>
            )}
            {found && found.length === 0 && (
              <p role="status">Nenhum residente encontrado.</p>
            )}
            <ul className="rpt-results">
              {(found ?? []).map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => choose(item)}>
                    <span className="rpt-avatar" aria-hidden="true">
                      {initials(item.name)}
                    </span>
                    <span>
                      <b>{item.name}</b>
                      <small>Prontuário {item.recordNumber}</small>
                    </span>
                    {item.archived && <span className="rpt-badge">Arquivado</span>}
                    <span className="rpt-go" aria-hidden="true">
                      Escolher ›
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="rpt-hint">A busca inclui residentes arquivados.</p>
          </div>
        </>
      )}
    </div>
  );
}
