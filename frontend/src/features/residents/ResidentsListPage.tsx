// Lista de residentes (006), fiel ao wireframe #residents com D3 (sem aviso de demonstração),
// D4 (cuidador sem "Cadastrar residente") e D6 (filtro Ativos/Arquivados).

import { useEffect, useMemo, useState } from 'react';
import { AppLink } from '../access/AppShell';
import { ResidentsApiError, residentsApi } from './api';
import { normalizeSearch } from './format';
import type { ResidentList, ResidentSummary } from './types';

export function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="40%" height="40%" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </svg>
  );
}

export function ResidentsListPage({
  go,
  onUnavailable,
}: {
  go: (path: string) => void;
  onUnavailable?: () => void;
}) {
  const [archived, setArchived] = useState(false);
  const [list, setList] = useState<ResidentList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let alive = true;
    setList(null);
    setError(null);
    residentsApi
      .list(archived)
      .then((data) => alive && setList(data))
      .catch((failure) => {
        if (!alive) return;
        if (failure instanceof ResidentsApiError && failure.code === 'residents-unavailable') {
          onUnavailable?.();
          setError('O cadastro de residentes ainda não está disponível.');
        } else {
          setError('Não foi possível carregar os residentes.');
        }
      });
    return () => {
      alive = false;
    };
  }, [archived, onUnavailable]);

  const matches = useMemo(() => {
    const term = normalizeSearch(query);
    return (list?.residents ?? []).filter((resident) =>
      normalizeSearch(resident.name).includes(term),
    );
  }, [list, query]);

  const canCreate = list?.permissions.canCreate ?? false;
  const createButton = canCreate && (
    <AppLink to="/app/residentes/novo" go={go} className="button button-primary">
      ＋ Cadastrar residente
    </AppLink>
  );

  return (
    <>
      <header className="rs-heading">
        <div>
          <h1 tabIndex={-1}>Residentes</h1>
          <p className="access-lead">Localize o residente para registrar ou consultar o cuidado.</p>
        </div>
        {createButton}
      </header>

      <section className="rs-toolbar" aria-label="Busca de residentes">
        <div className="field rs-search">
          <label htmlFor="resident-search">Buscar por nome</label>
          <input
            id="resident-search"
            type="search"
            placeholder="Digite o nome do residente"
            autoComplete="off"
            aria-controls="resident-list-results"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {query && (
          <button type="button" className="button button-outline" onClick={() => setQuery('')}>
            Limpar busca
          </button>
        )}
        <p className="hint rs-count" role="status" aria-live="polite">
          {list ? `${matches.length} ${matches.length === 1 ? 'residente' : 'residentes'}` : ''}
        </p>
        <fieldset className="rs-segment">
          <legend className="hint">Mostrar</legend>
          <label>
            <input type="radio" name="resident-status" checked={!archived} onChange={() => setArchived(false)} />
            <span>Ativos</span>
          </label>
          <label>
            <input type="radio" name="resident-status" checked={archived} onChange={() => setArchived(true)} />
            <span>Arquivados</span>
          </label>
        </fieldset>
      </section>

      <div id="resident-list-results">
        {error && (
          <p className="form-alert" role="alert">
            {error}
          </p>
        )}
        {!list && !error && <p role="status">Carregando residentes…</p>}
        {list && matches.length === 0 && (
          <div className="rs-empty-state">
            {query ? (
              <>
                <p>Nenhum residente encontrado para “{query}”.</p>
                <button type="button" className="button button-outline" onClick={() => setQuery('')}>
                  Limpar busca
                </button>
              </>
            ) : (
              <p>
                {archived
                  ? 'Nenhum residente arquivado.'
                  : 'Nenhum residente cadastrado ainda.'}
              </p>
            )}
            {!archived && createButton}
          </div>
        )}
        {list && matches.length > 0 && (
          <ul className="rs-cards">
            {matches.map((resident) => (
              <ResidentCard key={resident.id} resident={resident} go={go} />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function ResidentCard({ resident, go }: { resident: ResidentSummary; go: (path: string) => void }) {
  return (
    <li className="rs-card">
      <div className="rs-who">
        <div className="rs-avatar">
          {resident.photo ? <img src={resident.photo} alt="" loading="lazy" /> : <PersonIcon />}
        </div>
        <div>
          <span className="rs-eyebrow">Residente</span>
          <h2 className="rs-card-name">{resident.name}</h2>
          {!resident.photo && <span className="hint">Foto não adicionada</span>}
          {resident.archived && <span className="badge">Arquivado</span>}
        </div>
      </div>
      <div className="rs-card-actions">
        <AppLink to={`/app/residentes/${resident.id}`} go={go} className="button button-primary">
          Abrir perfil ›
        </AppLink>
        <AppLink to={`/app/residentes/${resident.id}/qr`} go={go} className="button button-outline">
          <span aria-hidden="true">▦</span> QR<span className="visually-hidden"> de {resident.name}</span>
        </AppLink>
      </div>
    </li>
  );
}
