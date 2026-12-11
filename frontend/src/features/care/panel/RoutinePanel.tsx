// Painel "Rotinas" da Visão geral (014): quatro números, veredito e UM gráfico por hora.
// Só contagens (nenhum nome, foto ou identificador de residente, FR-019). Desenho aprovado em
// .docs/prototipos/visao-geral-rotinas-v3/. O servidor decide as situações (D-001).

import { useEffect, useId, useRef, useState } from 'react';
import { AppLink } from '../../access/AppLink';
import { AppIcon } from '../../access/icons';
import { CARE_ICON } from '../icons';
import type { SummaryDay, SummaryStatus } from '../routine/types';
import { HoursChart } from './HoursChart';
import {
  clockOf,
  dayReference,
  detailText,
  rotinaLink,
  STATUS_NAME,
  STATUS_ORDER,
  verdict,
} from './panel';
import { useSummary } from './useSummary';
import '../../../styles/care-panel.css';

const ICON: Record<SummaryStatus, string> = {
  done: 'm5 12 5 5 9-10',
  open: CARE_ICON.clock,
  late: CARE_ICON.alert,
  skipped: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 9l6 6M15 9l-6 6',
};

export function RoutinePanel({ go }: { go: (path: string) => void }) {
  const titleId = useId();
  const [day, setDay] = useState<SummaryDay>('today');
  const [focus, setFocus] = useState<SummaryStatus | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const { data, loading, error, staleAt, reload } = useSummary(day);

  // Virada do dia com a tela aberta: a atualização traz outra data e a seleção da hora anterior
  // deixa de valer (Edge Case "Meia-noite").
  const shownDate = useRef<string | null>(null);
  const date = data?.date ?? null;
  useEffect(() => {
    if (date === null) return;
    if (shownDate.current !== null && shownDate.current !== date) {
      setFocus(null);
      setSelected(null);
    }
    shownDate.current = date;
  }, [date]);

  function chooseDay(next: SummaryDay) {
    if (next === day) return;
    setDay(next);
    setFocus(null);
    setSelected(null);
  }

  const mark = data ? verdict(data) : { kind: 'none' as const };
  const column = data?.hours.find((item) => item.hour === selected);

  return (
    <section className="rp" aria-labelledby={titleId}>
      <header className="rp-head">
        <div className="rp-title">
          <h2 id={titleId}>Rotinas</h2>
          {data && <span className="rp-ref">{dayReference(data)}</span>}
          {mark.kind !== 'none' && (
            <span className={`rp-verdict is-${mark.kind}`}>
              <AppIcon d={mark.kind === 'late' ? CARE_ICON.alert : ICON.done} />
              {mark.text}
            </span>
          )}
          {data && data.day === 'today' && (data.previousLate ?? 0) > 0 && (
            <button type="button" className="rp-prev" onClick={() => chooseDay('yesterday')}>
              {data.previousLate} de ontem ainda em atraso
            </button>
          )}
        </div>
        <fieldset className="rp-days">
          <legend className="visually-hidden">Dia</legend>
          {(
            [
              ['today', 'Hoje'],
              ['yesterday', 'Ontem'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={day === value}
              onClick={() => chooseDay(value)}
            >
              {label}
            </button>
          ))}
        </fieldset>
      </header>

      {loading && !data && (
        <p className="rp-state" role="status">
          Carregando as rotinas…
        </p>
      )}
      {error && !data && (
        <div className="rp-state" role="alert">
          <p>{error}</p>
          <button type="button" className="button button-outline" onClick={reload}>
            Tentar novamente
          </button>
        </div>
      )}
      {error && data && (
        <p className="rp-stale" role="status">
          Não foi possível atualizar. {staleAt ? `Última atualização às ${staleAt}.` : ''}
        </p>
      )}
      {data?.pause && data.day === 'today' && (
        <p className="rp-pause" role="status">
          Rotina pausada desde {clockOf(data.pause.since)}. Os números refletem só o que existe.
        </p>
      )}

      {data && (
        <>
          <div className="rp-body">
            <fieldset className="rp-nums">
              <legend className="visually-hidden">Totais — toque para destacar no gráfico</legend>
              {STATUS_ORDER.map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`rp-num is-${status}${status === 'late' && data.counts.late > 0 ? ' has-alert' : ''}`}
                  aria-pressed={focus === status}
                  onClick={() => setFocus(focus === status ? null : status)}
                >
                  <b>{data.counts[status]}</b>
                  <span>
                    <AppIcon d={ICON[status]} />
                    {STATUS_NAME[status]}
                  </span>
                </button>
              ))}
            </fieldset>
            <div className="rp-chart">
              {data.total === 0 ? (
                <p className="rp-empty">Nenhuma rotina agendada.</p>
              ) : (
                <HoursChart
                  summary={data}
                  focus={focus}
                  selected={selected}
                  onSelect={(hour) => setSelected(selected === hour ? null : hour)}
                />
              )}
              <p className="rp-detail" role="status" aria-live="polite">
                {column
                  ? detailText(column)
                  : data.total > 0
                    ? 'Toque em uma hora para ver os detalhes. Atrasos em listras vermelhas, não realizadas em cinza.'
                    : ''}
              </p>
            </div>
          </div>
          <footer className="rp-foot">
            <span>Canceladas ficam fora da conta: {data.counts.cancelled}</span>
            <AppLink to={rotinaLink(data)} go={go} className="rp-link">
              Abrir a Rotina
              <AppIcon d={CARE_ICON.right} />
            </AppLink>
          </footer>
        </>
      )}
    </section>
  );
}
