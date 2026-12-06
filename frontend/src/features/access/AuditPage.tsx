import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api, NetworkError } from './api';
import { eventLabel, roleLabel } from './labels';
import { DEFAULT_PAGE_SIZE, PageSizeSelect, Pager } from './Pager';
import type { AuditEventView, Role } from './types';
import { useMediaQuery } from './useMediaQuery';
import { handleUnauthenticated } from './useSession';

const REASONS: Record<string, string> = {
  'bad-password': 'senha incorreta',
  locked: 'conta bloqueada',
  inactive: 'conta desativada',
  bootstrap: 'pelo desenvolvedor',
};

function two(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatWhen(iso: string): string {
  const date = new Date(iso);
  return `${two(date.getDate())}/${two(date.getMonth() + 1)} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

export function who(event: AuditEventView): string {
  const actor = event.actor?.username;
  const target = event.target?.username;
  if (actor && target) return actor === target ? actor : `${actor} → ${target}`;
  if (target) return `— → ${target}`;
  return actor ?? '—';
}

function detailText(event: AuditEventView): string | null {
  const { reason, from, to, role } = event.detail;
  if (typeof reason === 'string') return REASONS[reason] ?? null;
  if (typeof from === 'string' && typeof to === 'string') {
    return `${roleLabel[from as Role] ?? from} → ${roleLabel[to as Role] ?? to}`;
  }
  if (typeof role === 'string') return roleLabel[role as Role] ?? null;
  return null;
}

function startOfDay(day: string): string | undefined {
  return day ? new Date(`${day}T00:00:00`).toISOString() : undefined;
}
function endOfDay(day: string): string | undefined {
  return day ? new Date(`${day}T23:59:59.999`).toISOString() : undefined;
}

export function AuditPage() {
  const [username, setUsername] = useState('');
  const [from, setFrom] = useState('');
  const [until, setUntil] = useState('');
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [events, setEvents] = useState<AuditEventView[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  // `cursors[n]` é o cursor que abre a página n (a primeira não tem): permite voltar sem contar.
  const [cursors, setCursors] = useState<Array<number | null>>([null]);
  const [pageIndex, setPageIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const applied = useRef({ username: '', from: '', until: '' });
  const wide = useMediaQuery('(min-width: 768px)');

  const fetchPage = useCallback(
    async (before: number | null, limit: number) => {
      const { username: name, from: start, until: end } = applied.current;
      return api.audit({
        username: name.trim() || undefined,
        since: startOfDay(start),
        until: endOfDay(end),
        before,
        limit,
      });
    },
    [],
  );

  /** Volta à primeira página (filtro novo ou tamanho de página novo). */
  const restart = useCallback(
    async (limit: number) => {
      setEvents(null);
      setError(null);
      setCursors([null]);
      setPageIndex(0);
      try {
        const page = await fetchPage(null, limit);
        setEvents(page.events);
        setNext(page.next);
      } catch (failure) {
        if (handleUnauthenticated(failure)) return;
        setEvents([]);
        setNext(null);
        setError(messageFor(failure));
      }
    },
    [fetchPage],
  );

  useEffect(() => {
    void restart(DEFAULT_PAGE_SIZE);
  }, [restart]);

  async function goTo(index: number) {
    if (busy) return;
    const cursor = index > pageIndex ? next : cursors[index];
    if (index > pageIndex && cursor === null) return;
    setBusy(true);
    setError(null);
    try {
      const page = await fetchPage(cursor, pageSize);
      if (index > pageIndex) {
        if (page.events.length === 0) {
          setNext(null); // a página anterior fechou exatamente no fim do registro
          return;
        }
        setCursors([...cursors.slice(0, index), cursor]);
      }
      setPageIndex(index);
      setEvents(page.events);
      setNext(page.next);
    } catch (failure) {
      if (handleUnauthenticated(failure)) return;
      setError(messageFor(failure));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    applied.current = { username, from, until };
    void restart(pageSize);
  }

  return (
    <>
      <h1 tabIndex={-1}>Registro de acessos</h1>
      <form className="audit-filters access-form" onSubmit={submit}>
        <div className="field">
          <label htmlFor="audit-username">Usuário</label>
          <input
            id="audit-username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </div>
        <div className="field">
          <label htmlFor="audit-from">De</label>
          <input
            id="audit-from"
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="audit-until">Até</label>
          <input
            id="audit-until"
            type="date"
            value={until}
            onChange={(event) => setUntil(event.target.value)}
          />
        </div>
        <button type="submit" className="button button-primary">
          Filtrar
        </button>
      </form>
      <div className="list-toolbar">
        <PageSizeSelect
          value={pageSize}
          onChange={(size) => {
            setPageSize(size);
            void restart(size);
          }}
        />
      </div>
      {error && (
        <div className="form-alert" role="alert">
          {error}{' '}
          <button type="button" className="text-link" onClick={() => void restart(pageSize)}>
            Tentar novamente
          </button>
        </div>
      )}
      {events === null && <p role="status">Carregando registro…</p>}
      {events && events.length === 0 && !error && <p>Nenhum evento para esse filtro.</p>}
      {events && events.length > 0 && (
        <>
          <EventList events={events} wide={wide} />
          <Pager
            label="Paginação do registro"
            summary={`Página ${pageIndex + 1} · ${events.length} ${events.length === 1 ? 'evento' : 'eventos'}`}
            canPrevious={pageIndex > 0}
            canNext={next !== null}
            busy={busy}
            onPrevious={() => void goTo(pageIndex - 1)}
            onNext={() => void goTo(pageIndex + 1)}
          />
        </>
      )}
    </>
  );
}

function messageFor(failure: unknown): string {
  if (failure instanceof ApiError && failure.status === 403) {
    return 'Seu perfil não tem permissão para ver o registro.';
  }
  if (failure instanceof ApiError && failure.status === 503) {
    return 'O acesso da equipe está indisponível. Tente mais tarde.';
  }
  if (failure instanceof ApiError && failure.status === 422) {
    return 'Confira o filtro: use datas válidas.';
  }
  if (failure instanceof NetworkError) {
    return 'Não foi possível falar com o servidor. Confira a internet e tente de novo.';
  }
  return 'Não foi possível carregar o registro. Tente de novo.';
}

function EventList({ events, wide }: { events: AuditEventView[]; wide: boolean }) {
  if (wide) {
    return (
      <table className="accounts-table audit-table">
        <thead>
          <tr>
            <th scope="col">Quando</th>
            <th scope="col">Evento</th>
            <th scope="col">Quem → Conta</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => (
            <tr key={event.id}>
              <td>
                <time dateTime={event.at}>{formatWhen(event.at)}</time>
              </td>
              <td>
                {eventLabel[event.type]}
                {detailText(event) && <span className="badge"> {detailText(event)}</span>}
              </td>
              <td>{who(event)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  return (
    <ul className="audit-list">
      {events.map((event) => (
        <li key={event.id} className="audit-item">
          <time dateTime={event.at}>{formatWhen(event.at)}</time>
          <span className="audit-type">{eventLabel[event.type]}</span>
          <span>{who(event)}</span>
          {detailText(event) && <span className="account-meta">{detailText(event)}</span>}
        </li>
      ))}
    </ul>
  );
}
