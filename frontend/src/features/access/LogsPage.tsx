// Logs (009, FR-004b–FR-004g): o registro de acessos e as alterações de cadastro de todos os
// residentes numa lista só, para leitura. Só o gestor; quem decide é o servidor.

import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { residentsApi } from '../residents/api';
import { useMobile } from '../residents/mobile';
import { AppLink } from './AppLink';
import { ApiError, api, NetworkError } from './api';
import { ConfigTabs } from './ConfigTabs';
import { APP_ICON, AppIcon } from './icons';
import { describeLog, formatWhen, who } from './logText';
import { Pager } from './Pager';
import type { LogEventView, LogKind } from './types';
import { handleUnauthenticated } from './useSession';

export const LOGS_PAGE_SIZE = 50;

const KINDS: Array<[LogKind, string]> = [
  ['all', 'Todos'],
  ['access', 'Acessos'],
  ['residents', 'Residentes'],
  ['care', 'Cuidados'], // só com o módulo ligado (010)
  ['supplies', 'Materiais'], // só com os materiais ligados (018)
  ['reports', 'Relatórios'], // só com o relatório ligado (019)
];
const KIND_BADGE = {
  access: 'Acesso',
  residents: 'Residente',
  care: 'Cuidado',
  supplies: 'Material',
  reports: 'Relatório',
} as const;

interface Filters {
  kind: LogKind;
  account: string;
  resident: string;
  from: string;
  until: string;
}

type Option = { id: string; name: string };

const TIPO: Record<string, LogKind> = {
  acessos: 'access',
  residentes: 'residents',
  cuidados: 'care',
  materiais: 'supplies',
  relatorios: 'reports',
};

/** `?tipo=acessos|residentes|cuidados|materiais|relatorios` abre já filtrado (o endereço antigo do registro usa isso). */
function initialFilters(careOn: boolean, suppliesOn: boolean, reportsOn: boolean): Filters {
  const type = new URLSearchParams(window.location.search).get('tipo') ?? '';
  const kind = TIPO[type] ?? 'all';
  const off =
    (kind === 'care' && !careOn) ||
    (kind === 'supplies' && !suppliesOn) ||
    (kind === 'reports' && !reportsOn);
  return {
    kind: off ? 'all' : kind,
    account: '',
    resident: '',
    from: '',
    until: '',
  };
}

const startOfDay = (day: string) => (day ? new Date(`${day}T00:00:00`).toISOString() : undefined);
const endOfDay = (day: string) => (day ? new Date(`${day}T23:59:59.999`).toISOString() : undefined);

const dayMonth = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
function periodSummary({ from, until }: Filters): string {
  if (from && until) return `Período: ${dayMonth(from)} a ${dayMonth(until)}`;
  if (from) return `Período: desde ${dayMonth(from)}`;
  if (until) return `Período: até ${dayMonth(until)}`;
  return 'Período: todo';
}

function messageFor(failure: unknown): string {
  if (failure instanceof ApiError && failure.status === 403) {
    return 'Seu perfil não tem permissão para ver os logs.';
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
  return 'Não foi possível carregar os logs. Tente de novo.';
}

export function LogsPage({
  go,
  residentsOn = true,
  careOn = false,
  suppliesOn = false,
  reportsOn = false,
}: {
  go: (path: string) => void;
  residentsOn?: boolean;
  careOn?: boolean; // 010: "Cuidados" só aparece no filtro com o módulo ligado
  suppliesOn?: boolean; // 018: idem para "Materiais"
  reportsOn?: boolean; // 019: idem para "Relatórios"
}) {
  const mobile = useMobile();
  const kinds = KINDS.filter(
    ([value]) =>
      (value !== 'care' || careOn) &&
      (value !== 'supplies' || suppliesOn) &&
      (value !== 'reports' || reportsOn),
  );
  const [filters, setFilters] = useState(() => initialFilters(careOn, suppliesOn, reportsOn)); // o que está nos campos
  const applied = useRef(filters); // o que a lista mostra
  const [shown, setShown] = useState(filters);
  const [open, setOpen] = useState(false); // celular: campos de filtro à mostra
  const [events, setEvents] = useState<LogEventView[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  // `cursors[n]` é o cursor que abre a página n (a primeira não tem): permite voltar sem contar.
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [pageIndex, setPageIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const request = useRef(0); // só a resposta do pedido mais recente é aplicada
  const [people, setPeople] = useState<Option[]>([]);
  const [residents, setResidents] = useState<Option[]>([]);

  const fetchPage = useCallback((before: string | null) => {
    const { kind, account, resident, from, until } = applied.current;
    return api.logs({
      kind,
      account: account || undefined,
      resident: resident || undefined,
      since: startOfDay(from),
      until: endOfDay(until),
      before,
      limit: LOGS_PAGE_SIZE,
    });
  }, []);

  /** Primeira página dos filtros aplicados. */
  const restart = useCallback(async () => {
    const mine = ++request.current;
    setEvents(null);
    setError(null);
    setCursors([null]);
    setPageIndex(0);
    setBusy(false);
    try {
      const page = await fetchPage(null);
      if (mine !== request.current) return;
      setEvents(page.events);
      setNext(page.next);
    } catch (failure) {
      if (mine !== request.current || handleUnauthenticated(failure)) return;
      setEvents([]);
      setNext(null);
      setError(messageFor(failure));
    }
  }, [fetchPage]);

  useEffect(() => {
    void restart();
  }, [restart]);

  useEffect(() => {
    // Opções dos filtros: se não carregarem, a lista continua utilizável sem elas.
    api
      .accounts()
      .then(({ accounts }) => setPeople(accounts.map(({ id, name }) => ({ id, name }))))
      .catch((failure) => handleUnauthenticated(failure));
  }, []);
  useEffect(() => {
    if (!residentsOn) return;
    Promise.all([residentsApi.list(), residentsApi.list(true)])
      .then((lists) => {
        const all = lists.flatMap((list) => list.residents.map(({ id, name }) => ({ id, name })));
        setResidents(all.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));
      })
      .catch((failure) => handleUnauthenticated(failure));
  }, [residentsOn]);

  async function goTo(index: number) {
    if (busy) return;
    const forward = index > pageIndex;
    const cursor = forward ? next : cursors[index];
    if (forward && cursor === null) return;
    const mine = ++request.current;
    setBusy(true);
    setError(null);
    try {
      const page = await fetchPage(cursor);
      if (mine !== request.current) return;
      if (forward) {
        if (page.events.length === 0) {
          setNext(null); // a página anterior fechou exatamente no fim
          setBusy(false);
          return;
        }
        setCursors([...cursors.slice(0, index), cursor]);
      }
      setPageIndex(index);
      setEvents(page.events);
      setNext(page.next);
      setBusy(false);
    } catch (failure) {
      if (mine !== request.current || handleUnauthenticated(failure)) return;
      setError(messageFor(failure));
      setBusy(false);
    }
  }

  function apply(values: Filters) {
    applied.current = values;
    setShown(values);
    void restart();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setOpen(false);
    apply(filters);
  }

  /** Atalho de tipo do celular: vale na hora. */
  function pickKind(kind: LogKind) {
    setFilters((current) => ({ ...current, kind }));
    apply({ ...applied.current, kind });
  }

  const change = (key: keyof Filters) => (event: { target: { value: string } }) =>
    setFilters((current) => ({ ...current, [key]: event.target.value }));

  const fields = (
    <form className="logs-filters" id="logs-filters" onSubmit={submit}>
      {!mobile && (
        <div className="field">
          <label htmlFor="logs-kind">Tipo</label>
          <select id="logs-kind" value={filters.kind} onChange={change('kind')}>
            {kinds.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="field">
        <label htmlFor="logs-account">Pessoa da equipe</label>
        <select id="logs-account" value={filters.account} onChange={change('account')}>
          <option value="">Todas</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </select>
      </div>
      {residentsOn && (
        <div className="field">
          <label htmlFor="logs-resident">Residente</label>
          <select id="logs-resident" value={filters.resident} onChange={change('resident')}>
            <option value="">Todos</option>
            {residents.map((resident) => (
              <option key={resident.id} value={resident.id}>
                {resident.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="field">
        <label htmlFor="logs-from">De</label>
        <input id="logs-from" type="date" value={filters.from} onChange={change('from')} />
      </div>
      <div className="field">
        <label htmlFor="logs-until">Até</label>
        <input id="logs-until" type="date" value={filters.until} onChange={change('until')} />
      </div>
      <button type="submit" className="button button-primary">
        Filtrar
      </button>
    </form>
  );

  return (
    <div className="logs">
      <div>
        <h1 tabIndex={-1}>Logs</h1>
        <p className="logs-lead">Acessos e alterações de cadastro, do mais recente ao mais antigo.</p>
      </div>
      <ConfigTabs current="/app/logs" go={go} residentsOn={residentsOn} careOn={careOn} />
      {mobile ? (
        <>
          <button
            type="button"
            className="logs-toggle"
            aria-expanded={open}
            aria-controls="logs-filters"
            onClick={() => setOpen(!open)}
          >
            <span>
              <AppIcon d={APP_ICON.filter} />
              Filtros
            </span>
            <span className="logs-badge">{periodSummary(shown)}</span>
          </button>
          {open && fields}
          <fieldset className="logs-chips">
            <legend className="visually-hidden">Tipo</legend>
            {kinds.map(([value, label]) => (
              <button
                key={value}
                type="button"
                className="logs-chip"
                aria-pressed={shown.kind === value}
                onClick={() => pickKind(value)}
              >
                {label}
              </button>
            ))}
          </fieldset>
        </>
      ) : (
        fields
      )}
      {error && (
        <div className="form-alert" role="alert">
          {error}{' '}
          <button type="button" className="text-link" onClick={() => void restart()}>
            Tentar novamente
          </button>
        </div>
      )}
      {events === null && <p role="status">Carregando os logs…</p>}
      {events && events.length === 0 && !error && <p>Nenhum evento para esse filtro.</p>}
      {events && events.length > 0 && (
        <>
          {mobile ? <LogCards events={events} go={go} /> : <LogTable events={events} go={go} />}
          <Pager
            label="Paginação dos logs"
            summary={`Página ${pageIndex + 1} · ${events.length} ${events.length === 1 ? 'evento' : 'eventos'}`}
            canPrevious={pageIndex > 0}
            canNext={next !== null}
            busy={busy}
            onPrevious={() => void goTo(pageIndex - 1)}
            onNext={() => void goTo(pageIndex + 1)}
          />
        </>
      )}
    </div>
  );
}

function Badge({ kind }: { kind: LogEventView['kind'] }) {
  return <span className={`logs-badge is-${kind}`}>{KIND_BADGE[kind]}</span>;
}

function Lines({ lines }: { lines: string[] }) {
  return lines.map((line, index) => (
    // A posição é a identidade: a lista de um evento nunca muda.
    // biome-ignore lint/suspicious/noArrayIndexKey: linhas fixas de um evento só de leitura
    <span key={index} className="logs-line">
      {line}
    </span>
  ));
}

const residentName = (event: LogEventView) => event.resident?.name ?? 'Abrir residente';

function LogTable({ events, go }: { events: LogEventView[]; go: (path: string) => void }) {
  return (
    <div className="logs-panel">
      <table className="logs-table">
        <thead>
          <tr>
            <th scope="col">Quando</th>
            <th scope="col">Tipo</th>
            <th scope="col">Quem</th>
            <th scope="col">O que aconteceu</th>
            <th scope="col">Residente</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => {
            const { title, lines } = describeLog(event);
            return (
              <tr key={event.id}>
                <td className="logs-when">
                  <time dateTime={event.at}>{formatWhen(event.at)}</time>
                </td>
                <td>
                  <Badge kind={event.kind} />
                </td>
                <td>{who(event)}</td>
                <td>
                  {title}
                  <Lines lines={lines} />
                </td>
                <td>
                  {event.resident ? (
                    <AppLink to={`/app/residentes/${event.resident.id}`} go={go}>
                      {residentName(event)}
                    </AppLink>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function LogCards({ events, go }: { events: LogEventView[]; go: (path: string) => void }) {
  return (
    <ul className="logs-cards">
      {events.map((event) => {
        const { title, lines } = describeLog(event);
        return (
          <li key={event.id}>
            <div className="logs-card-top">
              <span>
                <time dateTime={event.at}>{formatWhen(event.at)}</time> · {who(event)}
              </span>
              <Badge kind={event.kind} />
            </div>
            <p className="logs-what">{title}</p>
            <Lines lines={lines} />
            {event.resident && (
              <AppLink
                to={`/app/residentes/${event.resident.id}`}
                go={go}
                className="logs-resident"
              >
                {residentName(event)} <span aria-hidden="true">›</span>
              </AppLink>
            )}
          </li>
        );
      })}
    </ul>
  );
}
