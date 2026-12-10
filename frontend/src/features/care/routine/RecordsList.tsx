// Registros do residente (012, US7): concluídos e não realizados, do mais recente para o mais
// antigo, paginados ("Ver mais registros"), dentro da aba Cuidados do perfil.

import { useCallback, useEffect, useState } from 'react';
import { routineApi } from './api';
import { errorMessage, momentLabel, SKIP_LABEL, taskName } from './messages';
import type { RecordItem } from './types';

function detail(item: RecordItem): string {
  if (item.status === 'skipped') {
    const reason = item.skip ? SKIP_LABEL[item.skip.reason] : '';
    return item.skip?.note ? `${reason} · “${item.skip.note}”` : reason;
  }
  const count = Object.keys(item.alerts).length;
  return count ? `${count} ${count === 1 ? 'alerta' : 'alertas'} de faixa` : 'Sem alerta';
}

export function RecordsList({ residentId }: { residentId: string }) {
  const [items, setItems] = useState<RecordItem[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (before: string | null) => {
      setBusy(true);
      try {
        const page = await routineApi.records(residentId, before);
        setItems((old) => (before && old ? [...old, ...page.records] : page.records));
        setNext(page.next);
        setError(null);
      } catch (failure) {
        setError(errorMessage(failure));
      } finally {
        setBusy(false);
      }
    },
    [residentId],
  );

  useEffect(() => {
    load(null);
  }, [load]);

  return (
    <section className="rt-records" aria-labelledby={`rec-${residentId}`}>
      <h3 id={`rec-${residentId}`}>Registros</h3>
      <p className="care-help">Concluídos e não realizados, do mais recente para o mais antigo.</p>
      {error && (
        <p className="care-notice is-error" role="alert">
          {error}
        </p>
      )}
      {items !== null && items.length === 0 && <p className="care-help">Nenhum registro ainda.</p>}
      {items !== null && items.length > 0 && (
        <ul className="rt-recs">
          {items.map((item) => (
            <li key={item.taskId}>
              <span className="rt-recs-time">{item.time}</span>
              <div>
                <strong>{taskName(item)}</strong>{' '}
                <span className={`care-pill rt-st ${item.status === 'done' ? 'is-done' : 'is-skip'}`}>
                  {item.status === 'done' ? 'Concluído' : 'Não realizado'}
                </span>
                {item.kind === 'adhoc' && <span className="care-pill rt-st is-adhoc">Pontual</span>}
                <div className="rt-recs-d">
                  {momentLabel(item.at)} · {item.by.name} · {detail(item)}
                  {item.lateRecord ? ' · registrado depois' : ''}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {next && (
        <button type="button" className="care-btn is-small" disabled={busy} onClick={() => load(next)}>
          Ver mais registros
        </button>
      )}
    </section>
  );
}
