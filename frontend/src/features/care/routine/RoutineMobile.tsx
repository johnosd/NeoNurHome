// Rotina no celular (abaixo de 768 px): cartões por período (Manhã, Tarde, Noite), resumo do dia,
// filtro ativo como etiqueta, folhas de Filtros e de ações do gestor e ＋ "Incluir atividade".
// Protótipo aprovado em 2026-12-10: .docs/prototipos/rotina-celular/. O PC continua com a tabela.

import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { initials } from '../../access/menu';
import { APP_ICON, AppIcon } from '../../access/icons';
import { NURSE_ONLY_TEXT } from '../../medication/DoseSheet';
import { formIcon, Icon, iconPath } from '../../medication/icons';
import { medLine, MedTags } from '../../medication/RowMeds';
import { CARE_ICON } from '../icons';
import { dayLabel, taskName } from './messages';
import { shiftGroups } from './shiftGroups';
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

/** Etiqueta curta sob o horário (o pendente não tem etiqueta). */
const TAG: Partial<Record<TaskStatus, string>> = {
  late: 'Atrasado',
  in_progress: 'Atendendo',
  done: 'Concluído',
  skipped: 'Não feito',
  cancelled: 'Cancelado',
};

/** Ícone fixo dos 10 cuidados prontos (pelo nome); os da equipe usam o genérico. */
const CARE_SYMBOL: Record<string, string> = {
  'Sinais vitais': 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10zM5 12h3l2-3 2 5 2-2h5',
  'Mobilidade e auxílio': 'M13 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM9 21l2-7 3 3v4M7 13l3-4 4 2 3 3',
  'Higiene, pele e unhas': 'M4 12h16v3a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM6 12V5a2 2 0 0 1 4 0',
  Eliminações: 'M7 3h10v6H7zM5 9h14a7 7 0 0 1-14 0zM9 16l-1 5h8l-1-5',
  'Sono e repouso': 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  'Evolução diária': 'M5 3h11l3 3v15H5zM9 9h6M9 13h6M9 17h3',
  'Hidratação assistida': 'M6 4h12l-1.5 16h-9zM6.5 9h11',
  Glicemia: 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z',
  Nutrição: 'M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 0-3 2-3 5s1 4 3 4v9',
  'Controle diário': APP_ICON.list,
};

/** Primeiro e segundo nome (a foto e o perfil completam a identificação). */
export function twoNames(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).join(' ');
}

/** 'skip' é do cuidado; 'yes' e 'no' são "Administrou" e "Não administrou" da dose (017). */
export type StartMode = 'skip' | 'yes' | 'no';
export type OpenTask = (taskId: string, opener: HTMLElement, startMode?: StartMode) => void;

export function TaskCard({
  task,
  forecast,
  expanded,
  onToggle,
  onOpen,
  onRecords,
}: {
  task: TaskRow;
  forecast: boolean;
  expanded: boolean;
  onToggle: () => void;
  onOpen: OpenTask;
  onRecords: (residentId: string) => void;
}) {
  const id = useId();
  const med = task.medication;
  const name = `${taskName(task)} · ${task.resident.name} · ${task.time}`;
  // "Previsto" é só para a pendente: a pontual futura já cancelada mostra a situação real.
  const tone = task.status;
  const tag = forecast && task.status === 'pending' ? 'Previsto' : TAG[task.status];
  let detail = '';
  if (task.status === 'in_progress' && task.holder) {
    detail = task.mine ? 'com você' : `com ${twoNames(task.holder.name).split(' ')[0]}`;
  }
  if (task.status === 'done' && task.lateRecord) detail = 'registrado depois';
  if (task.status === 'cancelled' && task.cancelReason) detail = task.cancelReason;
  // O nome do botão substitui o conteúdo da linha: tudo o que ela mostra precisa estar aqui.
  const spoken = [
    name,
    tag ?? 'Pendente',
    detail,
    task.alert ? 'Fora da faixa' : '',
    task.notes ? 'Com observações' : '',
    task.kind === 'adhoc' ? 'Pontual' : '',
    med ? 'Medicamento' : '',
    med?.nurseOnly ? 'Enfermagem' : '',
    med ? medLine(med, task) : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const symbol = med
    ? iconPath(formIcon(med.form))
    : task.kind === 'adhoc' && !task.template
      ? CARE_ICON.plus
      : (CARE_SYMBOL[task.template?.name ?? ''] ?? APP_ICON.clipboard);
  // Chaves "side" e "main" fixas: depois de salvar, o botão muda de texto sem sair do DOM, e o
  // foco devolvido a ele não se perde quando a lista recarrega.
  const actions: ReactNode[] = [];
  // Num dia futuro só a pontual já está gravada (tem id): abre os detalhes, onde dá para cancelar.
  if (task.id) {
    const tid = task.id;
    if (med && task.canStart && task.status !== 'in_progress') {
      actions.push(
        <button
          key="side"
          type="button"
          className="rtm-ac"
          aria-label={`Não administrou · ${name}`}
          onClick={(e) => onOpen(tid, e.currentTarget, 'no')}
        >
          <AppIcon d={CARE_ICON.x} size={18} />
          Não administrou
        </button>,
        <button
          key="main"
          type="button"
          className="rtm-ac is-main"
          aria-label={`Administrou · ${name}`}
          onClick={(e) => onOpen(tid, e.currentTarget, 'yes')}
        >
          <AppIcon d={CARE_ICON.check} size={18} />
          Administrou
        </button>,
      );
    } else if (med?.mayRecord === false && (task.status === 'pending' || task.status === 'late')) {
      actions.push(
        <p key="main" className="md-rowlock">
          <Icon name="lock" small />
          {NURSE_ONLY_TEXT}
        </p>,
      );
    } else if (task.canStart) {
      const label = task.status === 'in_progress' ? 'Continuar' : 'Iniciar';
      if (task.status !== 'in_progress') {
        actions.push(
          <button
            key="side"
            type="button"
            className="rtm-ac"
            aria-label={`Não realizada · ${name}`}
            onClick={(e) => onOpen(tid, e.currentTarget, 'skip')}
          >
            <AppIcon d={CARE_ICON.x} size={18} />
            Não realizada
          </button>,
        );
      }
      actions.push(
        <button
          key="main"
          type="button"
          className="rtm-ac is-main"
          aria-label={`${label} · ${name}`}
          onClick={(e) => onOpen(tid, e.currentTarget)}
        >
          <AppIcon d={CARE_ICON.check} size={18} />
          {label} registro
        </button>,
      );
    } else {
      if (task.status === 'done' && !med) {
        actions.push(
          <button key="side" type="button" className="rtm-ac" onClick={() => onRecords(task.resident.id)}>
            <AppIcon d={APP_ICON.clipboard} size={18} />
            Registros do residente
          </button>,
        );
      }
      const label =
        task.status === 'in_progress'
          ? 'Ver reserva'
          : task.status === 'done' || (med && task.status === 'skipped')
            ? 'Ver registro'
            : 'Ver detalhes';
      actions.push(
        <button
          key="main"
          type="button"
          className="rtm-ac is-main"
          aria-label={`${label} · ${name}`}
          onClick={(e) => onOpen(tid, e.currentTarget)}
        >
          <AppIcon d={task.status === 'in_progress' ? APP_ICON.lock : CARE_ICON.right} size={18} />
          {label}
        </button>,
      );
    }
  }
  const content = (
    <>
      <span className="rtm-tm">
        <time dateTime={`${task.date}T${task.time}`}>{task.time}</time>
        {tag ? (
          <span className={`rtm-tg is-${tone}`}>{tag}</span>
        ) : (
          <span className="visually-hidden">Pendente</span>
        )}
      </span>
      <span className="rtm-ci" aria-hidden="true">
        <AppIcon d={symbol} size={18} />
      </span>
      <span className="rtm-bd">
        <span className="rtm-cn">
          {taskName(task)}
          {task.alert && (
            <span className="rtm-mk is-alert">
              <AppIcon d={CARE_ICON.alert} size={13} />
              <span className="visually-hidden">Fora da faixa</span>
            </span>
          )}
          {task.notes && (
            <span className="rtm-mk is-obs">
              <AppIcon d={APP_ICON.clipboard} size={13} />
              <span className="visually-hidden">Observações</span>
            </span>
          )}
          {task.kind === 'adhoc' && <span className="rtm-mk is-adhoc">Pontual</span>}
        </span>
        {med && (
          <span className="md-medtags">
            <MedTags med={med} />
          </span>
        )}
        <span className="rtm-rn">
          {twoNames(task.resident.name)}
          {med && ` · ${medLine(med, task)}`}
          {detail && ` · ${detail}`}
        </span>
      </span>
      <span className="rtm-av" aria-hidden="true">
        {task.resident.photo ? (
          <img src={task.resident.photo} alt="" loading="lazy" />
        ) : (
          initials(task.resident.name)
        )}
      </span>
    </>
  );
  return (
    <li className={`rtm-it is-${tone}${expanded ? ' is-open' : ''}`}>
      {actions.length ? (
        <button
          type="button"
          className="rtm-row"
          aria-expanded={expanded}
          aria-controls={`${id}-ex`}
          aria-label={spoken}
          data-task={task.id ?? undefined}
          onClick={onToggle}
        >
          {content}
        </button>
      ) : (
        <div className="rtm-row">{content}</div>
      )}
      {expanded && actions.length > 0 && (
        <div id={`${id}-ex`} className={`rtm-ex${actions.length === 1 ? ' is-one' : ''}`}>
          {actions}
        </div>
      )}
    </li>
  );
}

export function TaskGroups({
  tasks,
  forecast,
  onOpen,
  onRecords,
  shifts,
  date,
}: {
  tasks: TaskRow[];
  forecast: boolean;
  onOpen: OpenTask;
  onRecords: (residentId: string) => void;
  /** 020: com plantões, os grupos são eles; sem, Manhã, Tarde e Noite. */
  shifts?: RoutineDay['shifts'];
  date: string;
}) {
  const id = useId();
  const [open, setOpen] = useState<string | null>(null);
  const groups = shifts?.length
    ? shiftGroups(tasks, shifts, date)
    : PERIODS.map(([title, icon, within]) => ({
        key: title,
        title,
        range: '',
        icon,
        tasks: tasks.filter((t) => within(t.time)),
      }));
  return (
    <>
      {groups.map(({ key: group, title, range, icon, tasks: items }) => {
        if (!items.length) return null;
        return (
          <section key={group} className="rtm-per" aria-labelledby={`${id}-${group}`}>
            <div className="rtm-perh">
              <h2 id={`${id}-${group}`}>
                <AppIcon d={icon} size={18} />
                {title}
                {range && <span className="rtm-range"> · {range}</span>}
              </h2>
              <small>
                {items.length} atendimento{items.length > 1 ? 's' : ''}
              </small>
            </div>
            <ul className="rtm-list">
              {items.map((task, index) => {
                const key = task.id ?? `${task.time}-${task.resident.id}-${index}`;
                return (
                  <TaskCard
                    key={key}
                    task={task}
                    forecast={forecast}
                    expanded={open === key}
                    onToggle={() => setOpen((current) => (current === key ? null : key))}
                    onOpen={onOpen}
                    onRecords={onRecords}
                  />
                );
              })}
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
