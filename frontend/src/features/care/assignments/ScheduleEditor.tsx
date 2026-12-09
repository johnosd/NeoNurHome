// Um agendamento dentro do editor de associação (011): recorrência, dias e horários. Controles grandes
// (44 px) para o celular; horários como etiquetas em ordem, com "Adicionar horário" (FR-010, FR-031).

import { useState } from 'react';
import { AppIcon } from '../../access/icons';
import { CARE_ICON } from '../icons';
import {
  MAX_TIMES,
  normalizeTime,
  summarizeSchedule,
  WEEKDAY_NAMES,
  WEEKDAY_SHORT,
} from './schedule';
import type { Schedule, ScheduleKind } from './types';

export interface DraftSchedule extends Schedule {
  uid: string; // só da tela, para a chave da lista; nunca enviado
}

const KIND_LABEL: ReadonlyArray<[ScheduleKind, string]> = [
  ['daily', 'Todos os dias'],
  ['weekly', 'Dias da semana'],
  ['monthly', 'Dias do mês'],
  ['once', 'Data única'],
];

/** Id de cada controle, para levar o foco a ele quando há erro (FR-026). */
export const scheduleControlId = (base: string, index: number, part: string) =>
  `${base}-s${index}-${part}`;

const ready = (s: Schedule) =>
  s.times.length > 0 &&
  (s.kind === 'daily' ||
    (s.kind === 'weekly' && s.weekdays.length > 0) ||
    (s.kind === 'monthly' && s.monthDays.length > 0) ||
    (s.kind === 'once' && Boolean(s.onDate)));

export function ScheduleEditor({
  base,
  index,
  schedule,
  count,
  today,
  error,
  onChange,
  onRemove,
  onAnnounce,
}: {
  base: string;
  index: number;
  schedule: DraftSchedule;
  count: number;
  today: string;
  error: { part: string; text: string } | null;
  onChange: (next: DraftSchedule, focus?: string) => void;
  onRemove: () => void;
  onAnnounce: (text: string) => void;
}) {
  const [newTime, setNewTime] = useState('');
  const [timeError, setTimeError] = useState<string | null>(null);
  const cid = (part: string) => scheduleControlId(base, index, part);
  const number = index + 1;
  const shownError = timeError ?? (error?.part === 'nt' ? error.text : null);

  function toggleIn(list: number[], value: number) {
    return list.includes(value)
      ? list.filter((v) => v !== value)
      : [...list, value].sort((a, b) => a - b);
  }

  function addTime() {
    const time = normalizeTime(newTime);
    if (time === null) {
      setTimeError('Informe um horário válido, de 00:00 a 23:59.');
      document.getElementById(cid('nt'))?.focus();
      return;
    }
    if (schedule.times.includes(time)) {
      setTimeError('Esse horário já está neste agendamento.');
      document.getElementById(cid('nt'))?.focus();
      return;
    }
    if (schedule.times.length >= MAX_TIMES) {
      setTimeError('Use no máximo 12 horários por agendamento.');
      return;
    }
    setTimeError(null);
    setNewTime('');
    onChange({ ...schedule, times: [...schedule.times, time].sort() }, cid('nt'));
    onAnnounce(`Horário ${time} adicionado ao agendamento ${number}.`);
  }

  function removeTime(time: string) {
    onChange({ ...schedule, times: schedule.times.filter((t) => t !== time) }, cid('nt'));
    onAnnounce(`Horário ${time} removido do agendamento ${number}.`);
  }

  const fieldError = (part: string) =>
    error?.part === part ? (
      <p className="care-ferr" id={cid(`${part}-e`)}>
        <AppIcon d={CARE_ICON.alert} size={16} />
        {error.text}
      </p>
    ) : null;

  return (
    <fieldset className="care-scard">
      <legend className="care-sr">Agendamento {number}</legend>
      <div className="care-shd">
        <strong aria-hidden="true">Agendamento {number}</strong>
        {count > 1 && (
          <button
            type="button"
            className="care-btn is-small is-ghost"
            aria-label={`Remover agendamento ${number}`}
            onClick={onRemove}
          >
            <AppIcon d={CARE_ICON.trash} />
            <span className="care-desk">Remover</span>
          </button>
        )}
      </div>
      <fieldset className="care-kinds">
        <legend className="care-kinds-legend">Repetir</legend>
        {KIND_LABEL.map(([kind, label]) => (
          <label key={kind} className="care-kind">
            <input
              type="radio"
              className="care-kind-radio"
              id={cid(`k-${kind}`)}
              name={cid('k')}
              value={kind}
              checked={schedule.kind === kind}
              onChange={() =>
                onChange(
                  {
                    ...schedule,
                    kind,
                    onDate: kind === 'once' ? (schedule.onDate ?? today) : schedule.onDate,
                  },
                  cid(`k-${kind}`),
                )
              }
            />
            {label}
          </label>
        ))}
      </fieldset>
      {schedule.kind === 'weekly' && (
        <fieldset
          className="care-field care-dayset"
          aria-describedby={error?.part === 'days' ? cid('days-e') : undefined}
        >
          <legend className="care-lab care-dayset-legend">
            Dias da semana <span className="care-req">*</span>
          </legend>
          <div className="care-days">
            {WEEKDAY_SHORT.map((short, i) => (
              <button
                key={short}
                type="button"
                className="care-day"
                id={cid(`w${i + 1}`)}
                aria-pressed={schedule.weekdays.includes(i + 1)}
                aria-label={WEEKDAY_NAMES[i].charAt(0).toUpperCase() + WEEKDAY_NAMES[i].slice(1)}
                onClick={() =>
                  onChange(
                    {
                      ...schedule,
                      weekdays: toggleIn(schedule.weekdays, i + 1),
                    },
                    cid(`w${i + 1}`),
                  )
                }
              >
                {short}
              </button>
            ))}
          </div>
          {fieldError('days')}
        </fieldset>
      )}
      {schedule.kind === 'monthly' && (
        <fieldset
          className="care-field care-dayset"
          aria-describedby={error?.part === 'days' ? cid('days-e') : undefined}
        >
          <legend className="care-lab care-dayset-legend">
            Dias do mês <span className="care-req">*</span>
          </legend>
          <div className="care-days is-month">
            {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
              <button
                key={day}
                type="button"
                className="care-day"
                id={cid(`m${day}`)}
                aria-pressed={schedule.monthDays.includes(day)}
                aria-label={`Dia ${day}`}
                onClick={() =>
                  onChange(
                    {
                      ...schedule,
                      monthDays: toggleIn(schedule.monthDays, day),
                    },
                    cid(`m${day}`),
                  )
                }
              >
                {day}
              </button>
            ))}
          </div>
          {schedule.monthDays.some((day) => day > 28) && (
            <small className="care-help">
              Em meses mais curtos, os dias 29, 30 e 31 valem no último dia do mês.
            </small>
          )}
          {fieldError('days')}
        </fieldset>
      )}
      {schedule.kind === 'once' && (
        <div className="care-field care-date">
          <label htmlFor={cid('od')}>
            Data <span className="care-req">*</span>
          </label>
          <input
            id={cid('od')}
            type="date"
            min={today}
            value={schedule.onDate ?? ''}
            aria-invalid={error?.part === 'od' || undefined}
            aria-describedby={error?.part === 'od' ? cid('od-e') : undefined}
            onChange={(event) => onChange({ ...schedule, onDate: event.target.value || null })}
          />
          {fieldError('od')}
        </div>
      )}
      <div className="care-field">
        <span className="care-lab" id={cid('tl')}>
          Horários <span className="care-req">*</span>{' '}
          <span className="care-opt">
            ({schedule.times.length} de {MAX_TIMES})
          </span>
        </span>
        {schedule.times.length ? (
          <ul className="care-times" aria-labelledby={cid('tl')}>
            {schedule.times.map((time) => (
              <li key={time} className="care-tchip">
                {time}
                <button
                  type="button"
                  className="care-tchip-x"
                  aria-label={`Remover ${time}`}
                  onClick={() => removeTime(time)}
                >
                  <AppIcon d={CARE_ICON.x} size={16} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="care-help">Nenhum horário ainda.</p>
        )}
        <div className="care-addt">
          <div className="care-field">
            <label htmlFor={cid('nt')}>Novo horário</label>
            <input
              id={cid('nt')}
              type="time"
              step={60}
              value={newTime}
              aria-invalid={shownError ? true : undefined}
              aria-describedby={shownError ? cid('nt-e') : undefined}
              onChange={(event) => {
                setNewTime(event.target.value);
                setTimeError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  addTime();
                }
              }}
            />
          </div>
          <button type="button" className="care-btn" id={cid('at')} onClick={addTime}>
            <AppIcon d={CARE_ICON.plus} />
            Adicionar horário
          </button>
        </div>
        {shownError && (
          <p className="care-ferr" id={cid('nt-e')}>
            <AppIcon d={CARE_ICON.alert} size={16} />
            {shownError}
          </p>
        )}
      </div>
      {ready(schedule) && <p className="care-ssum">{summarizeSchedule(schedule)}</p>}
    </fieldset>
  );
}
