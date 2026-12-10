// Rotina no celular (abaixo de 768 px): cartões por período (Manhã, Tarde, Noite), resumo do dia,
// filtro ativo como etiqueta, folhas de Filtros e de ações do gestor e ＋ "Incluir atividade".
// Protótipo aprovado em 2026-12-10: .docs/prototipos/rotina-celular/. O PC continua com a tabela.

import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef } from 'react';
import { APP_ICON, AppIcon } from '../../access/icons';
import { CARE_ICON } from '../icons';
import { dayLabel, STATUS_LABEL, taskName } from './messages';
import type { RoutineDay, TaskRow, TaskStatus } from './types';

export type Show = 'all' | TaskStatus | 'alert';

/** Rótulos dos filtros "Mostrar" no celular (o PC usa a mesma lista num select). */
export const SHOW_CHIPS: ReadonlyArray<[Show, string]> = [
  ['all', 'Todos'],
  ['pending', 'Pendentes'],
  ['late', 'Em atraso'],
  ['in_progress', 'Em atendimento'],
  ['done', 'Concluídos'],
  ['alert', 'Fora da faixa'],
  ['skipped', 'Não realizados'],
  ['cancelled', 'Cancelados'],
];

const MOBILE_STATUS: Record<TaskStatus, string> = { ...STATUS_LABEL, late: 'Em atraso' };

const STATUS_ICON: Record<TaskStatus, string> = {
  pending: CARE_ICON.clock,
  late: CARE_ICON.hour,
  in_progress: APP_ICON.lock,
  done: CARE_ICON.check,
  skipped: CARE_ICON.x,
  cancelled: CARE_ICON.ban,
};

const PERIODS: ReadonlyArray<[string, string, (time: string) => boolean]> = [
  ['Manhã', CARE_ICON.sunrise, (t) => t < '12:00'],
  ['Tarde', CARE_ICON.sun, (t) => t >= '12:00' && t < '18:00'],
  ['Noite', CARE_ICON.moon, (t) => t >= '18:00'],
];

/** "Hoje · sáb, 12 de dez" — curto para caber numa linha no celular. */
export function shortDay(day: string, today: string): string {
  const date = new Date(`${day}T12:00:00Z`);
  const text = date
    .toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
    .replace(/\./g, '');
  return day === today ? `Hoje · ${text}` : text.charAt(0).toUpperCase() + text.slice(1);
}

/** Folha que sobe de baixo, com foco preso e Esc para fechar. */
export function BottomSheet({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLElement | null>(null);
  useEffect(() => {
    before.current = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>('button, select, input')?.focus();
    return () => {
      if (before.current?.isConnected) before.current.focus();
    };
  }, []);
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = Array.from(
      box.current?.querySelectorAll<HTMLElement>('button:not([disabled]), select, input') ?? [],
    );
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }
  return (
    <div className="rtm-layer">
      <div className="care-scrim" aria-hidden="true" onClick={onClose} />
      <div
        ref={box}
        className="rtm-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onKeyDown={onKeyDown}
      >
        <div className="rtm-grip" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}

export function RoutineSummary({ day }: { day: RoutineDay }) {
  const { counts } = day;
  const extra = [
    counts.late ? `${counts.late} em atraso` : '',
    counts.skipped ? `${counts.skipped} não realizado${counts.skipped > 1 ? 's' : ''}` : '',
    counts.cancelled ? `${counts.cancelled} cancelado${counts.cancelled > 1 ? 's' : ''}` : '',
  ].filter(Boolean);
  const tone: Partial<Record<TaskStatus, string>> = {
    done: 'is-done',
    in_progress: 'is-prog',
    late: 'is-late',
    skipped: 'is-skip',
  };
  return (
    <section className="rtm-sum" aria-label="Resumo do dia">
      <ul>
        <li className="rtm-sum-i">
          <b>{counts.pending + counts.late}</b>
          <span className="rtm-sum-l">
            <i className="is-late" aria-hidden="true" />
            Pendentes
          </span>
        </li>
        <li className="rtm-sum-i">
          <b>{counts.inProgress}</b>
          <span className="rtm-sum-l">
            <i className="is-prog" aria-hidden="true" />
            Em atendimento
          </span>
        </li>
        <li className="rtm-sum-i">
          <b>{counts.done}</b>
          <span className="rtm-sum-l">
            <i className="is-done" aria-hidden="true" />
            Concluídos
          </span>
        </li>
      </ul>
      {extra.length > 0 && <p className="rtm-extra">{extra.join(' · ')}</p>}
      <div className="rtm-bar" aria-hidden="true">
        {day.tasks.map((task, index) => (
          <s key={task.id ?? index} className={tone[task.status] ?? ''} />
        ))}
      </div>
    </section>
  );
}

export function TaskCard({
  task,
  forecast,
  onOpen,
}: {
  task: TaskRow;
  forecast: boolean;
  onOpen: (taskId: string, opener: HTMLElement) => void;
}) {
  const name = `${taskName(task)} · ${task.resident.name} · ${task.time}`;
  const status = forecast ? 'Previsto' : MOBILE_STATUS[task.status];
  let detail = '';
  if (!forecast && task.status === 'in_progress' && task.holder) {
    detail = task.mine ? 'com você' : task.holder.name;
  }
  if (!forecast && task.status === 'done' && task.lateRecord) detail = 'registrado depois';
  if (!forecast && task.status === 'cancelled' && task.cancelReason) detail = task.cancelReason;
  let action: ReactNode = null;
  if (task.id && !forecast) {
    const tid = task.id;
    if (task.canStart) {
      const label = task.status === 'in_progress' ? 'Continuar' : 'Iniciar';
      const strong = task.status === 'late' || task.status === 'in_progress';
      action = (
        <button
          type="button"
          className={`care-btn${strong ? ' is-primary' : ''} rtm-act`}
          aria-label={`${label} · ${name}`}
          onClick={(e) => onOpen(tid, e.currentTarget)}
        >
          {label}
        </button>
      );
    } else {
      const label =
        task.status === 'in_progress'
          ? 'Ver reserva'
          : task.status === 'done'
            ? 'Ver registro'
            : 'Ver detalhes';
      action = (
        <button
          type="button"
          className="rtm-go"
          aria-label={`${label} · ${name}`}
          onClick={(e) => onOpen(tid, e.currentTarget)}
        >
          <AppIcon d={CARE_ICON.right} />
        </button>
      );
    }
  }
  const tone = forecast ? 'pending' : task.status;
  return (
    <li className={`rtm-it is-${tone}`}>
      <div className="rtm-tm">
        <time dateTime={`${task.date}T${task.time}`}>{task.time}</time>
        <span className={`rtm-st is-${tone}`} aria-hidden="true">
          <AppIcon d={forecast ? CARE_ICON.cal : STATUS_ICON[task.status]} size={16} />
        </span>
      </div>
      <div className="rtm-bd">
        <h3>{taskName(task)}</h3>
        <p className="rtm-sub">
          {task.resident.name} ·{' '}
          <span className={`rtm-s is-${tone}`}>
            {status}
            {detail && ` · ${detail}`}
          </span>
        </p>
        {(task.alert || task.notes || task.kind === 'adhoc') && (
          <div className="rtm-tags">
            {task.alert && (
              <span className="rtm-tag is-alert">
                <AppIcon d={CARE_ICON.alert} size={14} />
                Fora da faixa
              </span>
            )}
            {task.notes && (
              <span className="rtm-tag is-obs">
                <AppIcon d={APP_ICON.clipboard} size={14} />
                Observações
              </span>
            )}
            {task.kind === 'adhoc' && (
              <span className="rtm-tag is-adhoc">
                <AppIcon d={CARE_ICON.plus} size={14} />
                Pontual
              </span>
            )}
          </div>
        )}
      </div>
      {action}
    </li>
  );
}

export function TaskGroups({
  tasks,
  forecast,
  onOpen,
}: {
  tasks: TaskRow[];
  forecast: boolean;
  onOpen: (taskId: string, opener: HTMLElement) => void;
}) {
  const id = useId();
  return (
    <>
      {PERIODS.map(([title, icon, within]) => {
        const items = tasks.filter((t) => within(t.time));
        if (!items.length) return null;
        return (
          <section key={title} className="rtm-per" aria-labelledby={`${id}-${title}`}>
            <div className="rtm-perh">
              <h2 id={`${id}-${title}`}>
                <AppIcon d={icon} size={18} />
                {title}
              </h2>
              <small>
                {items.length} atendimento{items.length > 1 ? 's' : ''}
              </small>
            </div>
            <ul className="rtm-list">
              {items.map((task, index) => (
                <TaskCard
                  key={task.id ?? `${task.time}-${task.resident.id}-${index}`}
                  task={task}
                  forecast={forecast}
                  onOpen={onOpen}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

export function dayOptionLabel(day: string, today: string): string {
  return `${dayLabel(day)}${day === today ? ' (hoje)' : ''}`;
}
