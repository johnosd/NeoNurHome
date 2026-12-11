// Gráfico único do painel (014): uma coluna por hora, empilhada em feitas, abertas, em atraso e
// não realizadas, com a mesma escala e a linha "agora". Uma parada de Tab no grupo (rodízio):
// setas, Home e End movem; Enter ou Espaço selecionam (D-007).

import { type KeyboardEvent, useRef, useState } from 'react';
import type { DaySummary, SummaryStatus } from '../routine/types';
import { detailText, heightPercent, hourLabel, maxColumn, nowPosition, STATUS_ORDER } from './panel';

export function HoursChart({
  summary,
  focus,
  selected,
  onSelect,
}: {
  summary: Pick<DaySummary, 'hours' | 'nowAt'>;
  focus: SummaryStatus | null;
  selected: number | null;
  onSelect: (hour: number) => void;
}) {
  const { hours, nowAt } = summary;
  const max = maxColumn(hours);
  const now = nowPosition(nowAt, hours);
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const [moved, setMoved] = useState<number | null>(null);
  const selectedIndex = hours.findIndex((column) => column.hour === selected);
  const nowIndex = nowAt ? hours.findIndex((column) => column.hour === Number(nowAt.slice(0, 2))) : -1;
  const active = Math.min(
    moved ?? (selectedIndex >= 0 ? selectedIndex : Math.max(nowIndex, 0)),
    hours.length - 1,
  );

  function onKeyDown(event: KeyboardEvent<HTMLFieldSetElement>) {
    const last = hours.length - 1;
    const next =
      event.key === 'ArrowRight'
        ? Math.min(active + 1, last)
        : event.key === 'ArrowLeft'
          ? Math.max(active - 1, 0)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    setMoved(next);
    refs.current[next]?.focus();
  }

  return (
    <div className="rp-chart-wrap">
      <fieldset className="rp-hours" data-focus={focus ?? ''} onKeyDown={onKeyDown}>
        <legend className="visually-hidden">Rotinas por hora</legend>
        {hours.map((column, index) => (
          <button
            key={column.hour}
            ref={(element) => {
              refs.current[index] = element;
            }}
            type="button"
            className="rp-col"
            tabIndex={index === active ? 0 : -1}
            aria-pressed={selected === column.hour}
            aria-label={detailText(column)}
            onClick={() => {
              setMoved(index);
              onSelect(column.hour);
            }}
          >
            {STATUS_ORDER.map((status) =>
              column[status] > 0 ? (
                <i
                  key={status}
                  className={`rp-seg is-${status}`}
                  style={{ height: `${heightPercent(column[status], max)}%` }}
                />
              ) : null,
            )}
          </button>
        ))}
        {now !== null && (
          <div className="rp-now" style={{ left: `${now}%` }} aria-hidden="true">
            <span>agora</span>
          </div>
        )}
      </fieldset>
      <div className="rp-hlab" aria-hidden="true">
        {hours.map((column, index) => (
          <span key={column.hour}>{index % 2 === 0 ? hourLabel(column.hour) : ''}</span>
        ))}
      </div>
    </div>
  );
}
