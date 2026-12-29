// Lista de residentes (006), fiel ao wireframe #residents com D3 (sem aviso de demonstração),
// D4 (cuidador sem "Cadastrar residente") e D6 (filtro Ativos/Arquivados).
// 008: no celular, o protótipo aprovado .docs/prototipos/residentes-celular/1-lista.html (busca numa
// linha, abas com contagem, lista/cards lembrados no aparelho, ＋ flutuante); em todas as larguras,
// a etiqueta "Cadastro incompleto · n%" (D5).

import { useEffect, useMemo, useState } from 'react';
import { AppLink } from '../access/AppShell';
import { ResidentsApiError, residentsApi } from './api';
import { ageFrom, initials, normalizeSearch } from './format';
import { useMobile } from './mobile';
import type { ResidentList, ResidentSummary } from './types';

export function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="40%" height="40%" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </svg>
  );
}

/** Preferência de exibição (celular e PC), guardada só neste aparelho. */
const VIEW_KEY = 'neonur.residentes.exibicao';
type ViewMode = 'list' | 'cards';

/** Sem escolha guardada: lista no celular e cards no PC (como sempre foi). */
function savedView(fallback: ViewMode): ViewMode {
  try {
    const stored = window.localStorage.getItem(VIEW_KEY);
    return stored === 'cards' || stored === 'list' ? stored : fallback;
  } catch {
    return fallback;
  }
}

function storeView(mode: ViewMode) {
  try {
    window.localStorage.setItem(VIEW_KEY, mode);
  } catch {
    // Sem armazenamento (modo privado): vale só enquanto a tela está aberta.
  }
}

/** Etiqueta D5: só para quem tem essencial faltando. */
export function IncompleteBadge({ resident, short }: { resident: ResidentSummary; short?: boolean }) {
  const completion = resident.completion;
  if (!completion?.incomplete) return null;
  return (
    <span className="rs-badge-incomplete">
      {short ? 'Incompleto' : 'Cadastro incompleto'} · {completion.percent}%
    </span>
  );
}

/** "Acomodação 8 · 85 anos"; só o que o perfil vê e está preenchido. */
function facts(resident: ResidentSummary): string {
  if (resident.archived) return 'Arquivado';
  const age = ageFrom(resident.birthDate);
  return [resident.room ? `Acomodação ${resident.room}` : '', age === null ? '' : `${age} anos`]
    .filter(Boolean)
    .join(' · ');
}

type Lists = { active?: ResidentList; archived?: ResidentList };

export function ResidentsListPage({
  go,
  onUnavailable,
}: {
  go: (path: string) => void;
  onUnavailable?: () => void;
}) {
  const mobile = useMobile();
  const [archived, setArchived] = useState(false);
  const [lists, setLists] = useState<Lists>({});
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<ViewMode>(() => savedView(mobile ? 'list' : 'cards'));

  // No PC, uma lista por vez (como na 006); no celular, as duas, para as abas mostrarem a contagem.
  const fetchKey = mobile ? 'both' : archived ? 'archived' : 'active';
  useEffect(() => {
    let alive = true;
    const wanted: (keyof Lists)[] = fetchKey === 'both' ? ['active', 'archived'] : [fetchKey];
    setError(null);
    if (fetchKey !== 'both') setLists((current) => ({ ...current, [fetchKey]: undefined }));
    Promise.all(wanted.map((key) => residentsApi.list(key === 'archived')))
      .then((found) => {
        if (!alive) return;
        setLists((current) => {
          const next = { ...current };
          wanted.forEach((key, i) => {
            next[key] = found[i];
          });
          return next;
        });
      })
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
  }, [fetchKey, onUnavailable]);

  const list = archived ? lists.archived : lists.active;
  const matches = useMemo(() => {
    const term = normalizeSearch(query);
    // 020: só dígitos = número exato do prontuário ("1" não acha o 17).
    const number = /^\d+$/.test(query.trim()) ? Number(query.trim()) : null;
    return (list?.residents ?? []).filter((resident) =>
      number === null ? normalizeSearch(resident.name).includes(term) : resident.recordNumber === number,
    );
  }, [list, query]);

  const canCreate = list?.permissions.canCreate ?? false;
  const createButton = canCreate && (
    <AppLink to="/app/residentes/novo" go={go} className="button button-primary">
      ＋ Cadastrar residente
    </AppLink>
  );
  const count = list ? `${matches.length} ${matches.length === 1 ? 'residente' : 'residentes'}` : '';

  const results = (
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
            <p>{archived ? 'Nenhum residente arquivado.' : 'Nenhum residente cadastrado ainda.'}</p>
          )}
          {!archived && !mobile && createButton}
        </div>
      )}
      {list && matches.length > 0 && !mobile && view === 'cards' && (
        <ul className="rs-cards">
          {matches.map((resident) => (
            <ResidentCard key={resident.id} resident={resident} go={go} />
          ))}
        </ul>
      )}
      {list && matches.length > 0 && !mobile && view === 'list' && (
        <ResidentTable residents={matches} go={go} />
      )}
      {list && matches.length > 0 && mobile && (
        <ul className={view === 'cards' ? 'rs-m-cards' : 'rs-m-list'}>
          {matches.map((resident) => (
            <MobileItem key={resident.id} resident={resident} go={go} cards={view === 'cards'} />
          ))}
        </ul>
      )}
    </div>
  );

  const mode = (value: ViewMode, label: string, d: string) => (
    <button
      type="button"
      aria-label={label}
      aria-pressed={view === value}
      onClick={() => {
        setView(value);
        storeView(value);
      }}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d={d} />
      </svg>
    </button>
  );
  if (mobile) {
    const tab = (value: boolean, label: string) => {
      const total = (value ? lists.archived : lists.active)?.residents.length;
      return (
        <button type="button" aria-pressed={archived === value} onClick={() => setArchived(value)}>
          {label}
          {total === undefined ? '' : ` (${total})`}
        </button>
      );
    };
    return (
      <div className="rs-m">
        <h1 tabIndex={-1}>Residentes</h1>
        <div className="rs-m-search">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
          </svg>
          <input
            type="search"
            className="rs-m-search-input"
            aria-label="Buscar por nome ou prontuário"
            placeholder="Nome ou nº do prontuário"
            autoComplete="off"
            aria-controls="resident-list-results"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button type="button" aria-label="Limpar busca" onClick={() => setQuery('')}>
              <span aria-hidden="true">✕</span>
            </button>
          )}
        </div>
        <div className="rs-m-bar">
          <fieldset className="rs-m-tabs">
            <legend className="visually-hidden">Mostrar</legend>
            {tab(false, 'Ativos')}
            {tab(true, 'Arquivados')}
          </fieldset>
          <fieldset className="rs-m-view">
            <legend className="visually-hidden">Modo de exibição</legend>
            {mode('list', 'Lista', 'M4 6h16M4 12h16M4 18h16')}
            {mode('cards', 'Cards', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z')}
          </fieldset>
        </div>
        <p className="visually-hidden" role="status" aria-live="polite">
          {count}
        </p>
        {results}
        {canCreate && !archived && (
          <AppLink to="/app/residentes/novo" go={go} className="rs-fab">
            <span aria-hidden="true">＋</span>
            <span className="visually-hidden">Cadastrar residente</span>
          </AppLink>
        )}
      </div>
    );
  }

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
          <label htmlFor="resident-search">Buscar por nome ou prontuário</label>
          <input
            id="resident-search"
            type="search"
            placeholder="Nome ou nº do prontuário"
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
          {count}
        </p>
        <div className="rs-toolbar-row">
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
          <fieldset className="rs-m-view rs-view">
            <legend className="visually-hidden">Modo de exibição</legend>
            {mode('list', 'Lista', 'M4 6h16M4 12h16M4 18h16')}
            {mode('cards', 'Cards', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z')}
          </fieldset>
        </div>
      </section>

      {results}
    </>
  );
}

function Avatar({ resident }: { resident: ResidentSummary }) {
  return resident.photo ? (
    <img src={resident.photo} alt="" loading="lazy" />
  ) : (
    <span aria-hidden="true">{initials(resident.name)}</span>
  );
}

/** Celular: o residente inteiro é o link para o perfil. */
function MobileItem({
  resident,
  go,
  cards,
}: {
  resident: ResidentSummary;
  go: (path: string) => void;
  cards: boolean;
}) {
  const sub = facts(resident);
  return (
    <li>
      <AppLink to={`/app/residentes/${resident.id}`} go={go}>
        <span className={cards ? 'rs-m-photo' : 'rs-m-avatar'}>
          <Avatar resident={resident} />
        </span>
        <span className="rs-m-who">
          <strong>{resident.name}</strong>
          {(sub || resident.recordNumber) && (
            <small>
              {resident.recordNumber && <b>Prontuário {resident.recordNumber}</b>}
              {resident.recordNumber && sub ? ' · ' : ''}
              {sub}
            </small>
          )}
          <IncompleteBadge resident={resident} short={cards} />
        </span>
        {!cards && (
          <span className="rs-m-chev" aria-hidden="true">
            ›
          </span>
        )}
      </AppLink>
    </li>
  );
}

/** Modo "lista" do PC: uma linha por residente; acomodação e idade só se o perfil as vê. */
function ResidentTable({ residents, go }: { residents: ResidentSummary[]; go: (path: string) => void }) {
  return (
    <table className="rs-table">
      <caption className="visually-hidden">Residentes</caption>
      <thead>
        <tr>
          <th scope="col">Nº</th>
          <th scope="col">Residente</th>
          <th scope="col">Acomodação</th>
          <th scope="col">Idade</th>
          <th scope="col">Cadastro</th>
          <th scope="col">
            <span className="visually-hidden">Ações</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {residents.map((resident) => {
          const age = ageFrom(resident.birthDate);
          const percent = resident.completion?.percent;
          return (
            <tr key={resident.id}>
              <td className="rs-table-number">{resident.recordNumber ?? '—'}</td>
              <th scope="row">
                <div className="rs-table-who">
                  <span className="rs-table-avatar">
                    <Avatar resident={resident} />
                  </span>
                  <AppLink to={`/app/residentes/${resident.id}`} go={go} className="rs-table-name">
                    {resident.name}
                  </AppLink>
                  {resident.archived && <span className="badge">Arquivado</span>}
                  {resident.completion?.incomplete && <span className="rs-badge-incomplete">Cadastro incompleto</span>}
                </div>
              </th>
              <td>{resident.room || '—'}</td>
              <td>{age === null ? '—' : `${age} anos`}</td>
              <td>
                {percent === undefined ? (
                  '—'
                ) : (
                  <span className={`rs-pc${resident.completion?.incomplete ? ' is-low' : ''}`}>
                    <span className="rs-pc-bar" aria-hidden="true">
                      <span style={{ width: `${percent}%` }} />
                    </span>
                    <span>{percent}%</span>
                  </span>
                )}
              </td>
              <td>
                <div className="rs-table-acts">
                  <AppLink to={`/app/residentes/${resident.id}`} go={go} className="button button-outline">
                    Abrir perfil ›
                  </AppLink>
                  <AppLink to={`/app/residentes/${resident.id}/qr`} go={go} className="button button-outline">
                    <span aria-hidden="true">▦</span>
                    <span className="visually-hidden">QR de {resident.name}</span>
                  </AppLink>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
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
          <span className="rs-eyebrow">
            {resident.recordNumber ? `Prontuário ${resident.recordNumber}` : 'Residente'}
          </span>
          <h2 className="rs-card-name">{resident.name}</h2>
          {!resident.photo && <span className="hint">Foto não adicionada</span>}
          {resident.archived && <span className="badge">Arquivado</span>}
          <IncompleteBadge resident={resident} />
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
