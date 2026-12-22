// Rotina (012, US1): o dia por horário, com data, filtros, contadores e a lista em linha com
// rolagem horizontal (protótipo .docs/prototipos/rotina/, wireframe V9). Situação em bolinhas e
// sem a coluna Período (ad-hoc aprovado em 2026-12-10, .docs/prototipos/rotina-compacta/): no
// celular as bolinhas ficam embaixo do horário, sem a coluna Situação (um DOM por largura).
// O celular também recolhe os filtros (CSS) e abre o popup em tela cheia.

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AppLink } from '../../access/AppShell';
import { APP_ICON, AppIcon } from '../../access/icons';
import { initials } from '../../access/menu';
import { handleUnauthenticated } from '../../access/useSession';
import { CARE_ICON } from '../icons';
import { DoseSheet, NURSE_ONLY_TEXT } from '../../medication/DoseSheet';
import { formIcon, Icon } from '../../medication/icons';
import { medLine, MedTags } from '../../medication/RowMeds';
import { useMobile } from '../../residents/mobile';
import { UseDialog } from '../../supplies/UseDialog';
import { newRequestId } from '../api';
import { routineApi } from './api';
import {
  dayLabel,
  errorMessage,
  momentLabel,
  STATUS_CLASS,
  STATUS_LABEL,
  taskName,
} from './messages';
import { readRoutineQuery, readTypeFilter, type TypeFilter } from './query';
import { AddDialog, PauseDialog } from './RoutineDialogs';
import {
  BottomSheet,
  RoutineSummary,
  SHOW_CHIPS,
  shortDay,
  type StartMode,
  TaskGroups,
} from './RoutineMobile';
import { TaskDialog } from './TaskDialog';
import type { RoutineDay, TaskRow, TaskStatus } from './types';
import '../../../styles/care.css';

type Show = 'all' | TaskStatus | 'alert';
const SHOW: ReadonlyArray<[Show, string]> = [
  ['all', 'Todos os atendimentos'],
  ['pending', 'Pendentes'],
  ['late', 'Atrasados'],
  ['in_progress', 'Em atendimento'],
  ['done', 'Concluídos'],
  ['alert', 'Com alerta'],
  ['skipped', 'Não realizados'],
  ['cancelled', 'Cancelados'],
];

function shiftDay(day: string, delta: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

const STATUS_ICON: Record<TaskStatus, string> = {
  pending: CARE_ICON.clock,
  late: CARE_ICON.hour,
  in_progress: APP_ICON.lock,
  done: CARE_ICON.check,
  skipped: CARE_ICON.x,
  cancelled: CARE_ICON.ban,
};

const LEGEND: ReadonlyArray<[string, string, string]> = [
  ['is-pend', CARE_ICON.clock, 'Pendente'],
  ['is-late', CARE_ICON.hour, 'Atrasado (30 min sem registro)'],
  ['is-prog', APP_ICON.lock, 'Em atendimento'],
  ['is-done', CARE_ICON.check, 'Concluído'],
  ['is-skip', CARE_ICON.x, 'Não realizado'],
  ['is-canc', CARE_ICON.ban, 'Cancelado'],
  ['is-alert', CARE_ICON.alert, 'Fora da faixa'],
  ['is-adhoc', CARE_ICON.plus, 'Pontual'],
];

/** Bolinha com cor e ícone; o texto aparece ao passar o mouse, tocar ou chegar pelo Tab. */
function Dot({ tone, icon, text }: { tone: string; icon: string; text: string }) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: o foco (Tab ou toque) mostra o texto da bolinha
    <span className={`rt-dot ${tone}`} role="img" aria-label={text} tabIndex={0}>
      <AppIcon d={icon} size={18} />
      <span className="rt-tip" aria-hidden="true">
        {text}
      </span>
    </span>
  );
}

/** Texto completo da situação (lido pelo leitor de tela e mostrado na dica). */
export function statusText(task: TaskRow): string {
  let detail = '';
  if (task.status === 'in_progress' && task.holder) {
    detail = `${task.mine ? 'com você' : `por ${task.holder.name}`} desde ${momentLabel(task.holder.since, task.date)}`;
  }
  if (task.status === 'done' && task.lateRecord) detail = 'registrado depois';
  if (task.status === 'cancelled' && task.cancelReason) detail = task.cancelReason;
  return detail ? `${STATUS_LABEL[task.status]}: ${detail}` : STATUS_LABEL[task.status];
}

function StatusDots({ task, forecast }: { task: TaskRow; forecast: boolean }) {
  const planned = forecast && task.status === 'pending';
  const adhoc = task.addedBy ? `Pontual · incluída por ${task.addedBy.name}` : 'Pontual';
  return (
    <span className="rt-dots">
      <Dot
        tone={STATUS_CLASS[task.status]}
        icon={planned ? CARE_ICON.cal : STATUS_ICON[task.status]}
        text={planned ? 'Previsto' : statusText(task)}
      />
      {task.alert && <Dot tone="is-alert" icon={CARE_ICON.alert} text="Com alerta: valor fora da faixa" />}
      {task.kind === 'adhoc' && <Dot tone="is-adhoc" icon={CARE_ICON.plus} text={adhoc} />}
    </span>
  );
}

const added = (task: Pick<TaskRow, 'date' | 'time'>) =>
  `Atividade incluída: ${dayLabel(task.date)} às ${task.time}.`;

const TYPES: ReadonlyArray<[TypeFilter, string]> = [
  ['all', 'Todos'],
  ['care', 'Cuidados'],
  ['medication', 'Medicamentos'],
];

const matchesType = (task: TaskRow, kind: TypeFilter) =>
  kind === 'all' || (task.kind === 'medication') === (kind === 'medication');

/** Os números do resumo só com o tipo escolhido (o servidor manda os de tudo). */
function countsOf(tasks: TaskRow[]): RoutineDay['counts'] {
  const counts = { pending: 0, late: 0, inProgress: 0, done: 0, skipped: 0, cancelled: 0 };
  for (const task of tasks) counts[task.status === 'in_progress' ? 'inProgress' : task.status] += 1;
  return counts;
}

export function RoutinePage({
  go,
  medicationOn = false,
  suppliesOn = false,
}: {
  go: (path: string) => void;
  /** 017: só com a medicação ligada existe o filtro "Tipo" (FR-030). */
  medicationOn?: boolean;
  /** 018 (US5): o atalho "Registrar material". Grava um uso; não cria tarefa nem relê a Rotina. */
  suppliesOn?: boolean;
}) {
  const id = useId();
  const [day, setDay] = useState<RoutineDay | null>(null);
  const [failed, setFailed] = useState<{ date: string | null; text: string } | null>(null);
  const [resident, setResident] = useState('all');
  // 014 (P2): o painel da Visão geral abre a Rotina no dia e no filtro certos pela URL.
  const fromUrl = useRef(
    readRoutineQuery(
      window.location.search,
      SHOW.map(([key]) => key).filter((key) => key !== 'all'),
    ),
  );
  const [show, setShow] = useState<Show>(fromUrl.current.show);
  const [chosenType, setType] = useState<TypeFilter>(() => readTypeFilter(window.location.search));
  const type: TypeFilter = medicationOn ? chosenType : 'all';
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'add' | 'pause' | null>(null);
  const [resuming, setResuming] = useState(false);
  const returnTo = useRef<HTMLElement | null>(null);
  const returnTask = useRef<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const mobile = useMobile();
  const [sheet, setSheet] = useState<'filters' | 'more' | 'add' | null>(null);
  const [openMode, setOpenMode] = useState<StartMode | undefined>(undefined);
  const [openDose, setOpenDose] = useState(false); // 017: a dose abre no DoseSheet
  const [recording, setRecording] = useState(false); // 018: atalho "Registrar material"
  const recordButton = useRef<HTMLButtonElement>(null);

  // O dia pedido (recarregar usa este) e o que está na tela; `null` = hoje, pelo servidor. Se o
  // pedido falha, a lista de antes continua e volta a valer o dia dela.
  const wanted = useRef<string | null>(null);
  const shown = useRef<string | null>(null);
  const request = useRef(0); // resposta atrasada não troca a lista

  const load = useCallback(async (which: string | null) => {
    request.current += 1;
    const mine = request.current;
    wanted.current = which;
    try {
      const found = await routineApi.day(which ?? undefined);
      if (mine !== request.current) return;
      shown.current = which;
      setDay(found);
      setFailed(null);
    } catch (failure) {
      if (mine !== request.current || handleUnauthenticated(failure)) return;
      wanted.current = shown.current;
      setFailed({ date: which, text: errorMessage(failure) });
    }
  }, []);
  const reload = useCallback(() => load(wanted.current), [load]);

  useEffect(() => {
    load(fromUrl.current.date);
    return () => {
      request.current += 1;
    };
  }, [load]);

  const openTask = (taskId: string, el: HTMLElement, startMode?: StartMode) => {
    returnTo.current = el;
    returnTask.current = taskId;
    setOpenMode(startMode);
    setOpenDose(day?.tasks.some((t) => t.id === taskId && t.kind === 'medication') ?? false);
    setOpen(taskId);
  };

  function closed() {
    setOpen(null);
    setDialog(null);
    // Foco de volta a quem abriu; se a lista trocou o botão, à linha; se a linha saiu, ao título.
    requestAnimationFrame(() => {
      if (returnTo.current?.isConnected) {
        returnTo.current.focus();
        return;
      }
      const line = document.querySelector<HTMLElement>(`[data-task="${returnTask.current}"]`);
      (line ?? heading.current)?.focus();
    });
  }

  async function resume() {
    setResuming(true);
    try {
      const found = await routineApi.resume(newRequestId());
      // O servidor devolve sempre hoje: a data da tela acompanha.
      request.current += 1;
      wanted.current = null;
      shown.current = null;
      setDay(found);
      setFailed(null);
      setNotice('Rotina retomada. Os próximos horários voltam a entrar.');
    } catch (failure) {
      if (!handleUnauthenticated(failure)) setNotice(errorMessage(failure));
    } finally {
      setResuming(false);
    }
  }

  if (!day) {
    return (
      <div className="care rt">
        <h1>Rotina</h1>
        <p role={failed ? 'alert' : 'status'}>{failed?.text ?? 'Carregando a Rotina…'}</p>
        {failed && (
          <button type="button" className="care-btn" onClick={() => load(failed.date)}>
            Tentar novamente
          </button>
        )}
      </div>
    );
  }

  const residents = Array.from(
    new Map(day.tasks.map((t) => [t.resident.id, t.resident.name])).entries(),
  ).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  const list = day.tasks.filter(
    (t) =>
      (resident === 'all' || t.resident.id === resident) &&
      matchesType(t, type) &&
      (show === 'all' || (show === 'alert' ? t.alert : t.status === show)),
  );
  const days = Array.from({ length: 15 }, (_, i) => shiftDay(day.today, i - 7));
  const filters = (resident !== 'all' ? 1 : 0) + (show !== 'all' ? 1 : 0) + (type !== 'all' ? 1 : 0);
  const summed =
    type === 'all' ? day : { ...day, counts: countsOf(day.tasks.filter((t) => matchesType(t, type))) };
  const typeLabel = TYPES.find(([value]) => value === type)?.[1];
  const clearFilters = () => {
    setShow('all');
    setResident('all');
    setType('all');
  };
  const pauseActive = day.pause?.active === true;
  const nowLabel = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });

  const dateSelect = (
    <select
      id={`${id}-day`}
      className={mobile ? 'rtm-dsel' : undefined}
      value={day.date}
      onChange={(e) => load(e.target.value)}
    >
      {days.map((d) => (
        <option key={d} value={d}>
          {dayLabel(d)}
          {d === day.today ? ' (hoje)' : ''}
        </option>
      ))}
    </select>
  );
  const showLabel = SHOW_CHIPS.find(([value]) => value === show)?.[1];
  const residentName = residents.find(([rid]) => rid === resident)?.[1];

  return (
    <div className={`care rt${mobile ? ' rtm' : ''}`}>
      {suppliesOn && !mobile && (
        <div className="sp-routine">
          <button
            ref={recordButton}
            type="button"
            className="care-btn"
            aria-haspopup="dialog"
            onClick={() => setRecording(true)}
          >
            <AppIcon d={CARE_ICON.plus} />
            Registrar material
          </button>
        </div>
      )}
      {mobile ? (
        <div className="rtm-head">
          <div>
            <h1 className="rtm-title" ref={heading} tabIndex={-1}>
              Rotina do dia
            </h1>
            <div className="rtm-date">
              <AppIcon d={CARE_ICON.cal} size={18} />
              <span aria-hidden="true">{shortDay(day.date, day.today)}</span>
              <AppIcon d={CARE_ICON.down} size={18} />
              <label htmlFor={`${id}-day`} className="visually-hidden">
                Data
              </label>
              {dateSelect}
            </div>
          </div>
          <div className="rtm-acts">
            <button
              type="button"
              className="care-btn"
              aria-haspopup="dialog"
              onClick={() => setSheet('filters')}
            >
              <AppIcon d={APP_ICON.filter} />
              Filtros
              {filters > 0 && <span className="rtm-n">{filters}</span>}
            </button>
            {day.canPause && (
              <button
                type="button"
                className="care-btn rtm-icon"
                aria-label="Mais ações da Rotina"
                aria-haspopup="dialog"
                onClick={() => setSheet('more')}
              >
                <AppIcon d={CARE_ICON.more} />
              </button>
            )}
          </div>
        </div>
      ) : (
      <div className="rt-head">
        <div>
          <h1 ref={heading} tabIndex={-1}>
            Rotina
          </h1>
          <p className="care-lead">Acompanhe os horários e registre cada atendimento.</p>
        </div>
        <div className="rt-acts">
          <button
            type="button"
            className="care-btn is-primary"
            onClick={(e) => {
              returnTo.current = e.currentTarget;
              setDialog('add');
            }}
          >
            <AppIcon d={CARE_ICON.plus} />
            Incluir atividade
          </button>
          {day.canPause &&
            (pauseActive ? (
              <button type="button" className="care-btn" disabled={resuming} onClick={resume}>
                <AppIcon d={CARE_ICON.play} />
                Retomar a Rotina
              </button>
            ) : (
              <button
                type="button"
                className="care-btn"
                onClick={(e) => {
                  returnTo.current = e.currentTarget;
                  setDialog('pause');
                }}
              >
                <AppIcon d={CARE_ICON.pause} />
                Pausar a Rotina
              </button>
            ))}
        </div>
      </div>
      )}
      <div aria-live="polite">{notice && <p className="care-notice">{notice}</p>}</div>
      {recording && (
        <UseDialog
          onClose={(message) => {
            setRecording(false);
            if (message) setNotice(message);
            requestAnimationFrame(() => recordButton.current?.focus());
          }}
        />
      )}
      {failed && (
        <div className="care-notice is-error rt-failed" role="alert">
          <p>
            {(failed.date ?? day.today) === day.date
              ? 'Não foi possível atualizar a Rotina. A lista abaixo pode estar desatualizada.'
              : `Não foi possível carregar a Rotina de ${dayLabel(failed.date ?? day.today)}. A lista abaixo continua em ${dayLabel(day.date)}.`}
          </p>
          <button type="button" className="care-btn" onClick={() => load(failed.date)}>
            Tentar novamente
          </button>
        </div>
      )}
      {day.pause && (
        <div className="rt-pausebar" role="status">
          <AppIcon d={CARE_ICON.pause} />
          <div>
            <strong>
              {pauseActive ? 'Rotina pausada' : 'Rotina ficou pausada'} desde{' '}
              {momentLabel(day.pause.since, day.date)} por {day.pause.by.name}
            </strong>
            Motivo: {day.pause.reason}
            {day.pause.resumeOn && ` · retorno previsto em ${dayLabel(day.pause.resumeOn).split(', ')[1]}`}
            . Nenhum horário novo entra na Rotina durante a pausa; o que já foi registrado continua
            igual.
          </div>
        </div>
      )}
      {mobile && filters > 0 && (
        <div className="rtm-active">
          {show !== 'all' && (
            <button
              type="button"
              className="rtm-fchip"
              aria-label={`Tirar o filtro ${showLabel}`}
              onClick={() => setShow('all')}
            >
              {showLabel} ({list.length})
              <AppIcon d={CARE_ICON.x} size={16} />
            </button>
          )}
          {resident !== 'all' && (
            <button
              type="button"
              className="rtm-fchip"
              aria-label={`Tirar o filtro ${residentName}`}
              onClick={() => setResident('all')}
            >
              {residentName}
              <AppIcon d={CARE_ICON.x} size={16} />
            </button>
          )}
          {type !== 'all' && (
            <button
              type="button"
              className="rtm-fchip"
              aria-label={`Tirar o filtro ${typeLabel}`}
              onClick={() => setType('all')}
            >
              {typeLabel}
              <AppIcon d={CARE_ICON.x} size={16} />
            </button>
          )}
          <button type="button" className="rtm-link" onClick={clearFilters}>
            Limpar filtro
          </button>
        </div>
      )}
      {!mobile && (
      <form className="rt-fil" data-open={filtersOpen} onSubmit={(e) => e.preventDefault()}>
        <div className="care-q">
          <label htmlFor={`${id}-day`}>Data</label>
          {dateSelect}
        </div>
        <button
          type="button"
          className="care-btn is-small rt-tgl"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((v) => !v)}
        >
          <AppIcon d={APP_ICON.filter} />
          Filtros{filters ? ` (${filters})` : ''}
        </button>
        <div className="rt-more">
          {medicationOn && (
            <div className="care-q">
              <label htmlFor={`${id}-type`}>Tipo</label>
              <select id={`${id}-type`} value={type} onChange={(e) => setType(e.target.value as TypeFilter)}>
                {TYPES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="care-q">
            <label htmlFor={`${id}-res`}>Residente</label>
            <select id={`${id}-res`} value={resident} onChange={(e) => setResident(e.target.value)}>
              <option value="all">Todos os residentes</option>
              {residents.map(([rid, name]) => (
                <option key={rid} value={rid}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="care-q">
            <label htmlFor={`${id}-st`}>Mostrar</label>
            <select id={`${id}-st`} value={show} onChange={(e) => setShow(e.target.value as Show)}>
              {SHOW.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </form>
      )}
      {day.notGenerated ? (
        <div className="rt-notgen">
          <AppIcon d={CARE_ICON.info} />
          <div>
            <strong>Rotina não gerada neste dia.</strong>
            <br />O sistema ficou sem uso ou com o módulo desligado; nenhum horário foi criado, por
            isso não há atrasados.
          </div>
        </div>
      ) : (
        <>
          {day.forecast ? (
            <p className="rt-info">
              <AppIcon d={CARE_ICON.cal} size={18} />
              <span>
                <strong>Previsão.</strong> Os horários deste dia vêm dos agendamentos atuais e ainda
                não podem ser iniciados.
              </span>
            </p>
          ) : mobile ? (
            <RoutineSummary day={summed} />
          ) : (
            <ul className="rt-counts" aria-label="Resumo do dia">
              <li>
                <b>{summed.counts.pending}</b> pendentes
              </li>
              <li>
                <b>{summed.counts.late}</b> atrasados
              </li>
              <li>
                <b>{summed.counts.inProgress}</b> em atendimento
              </li>
              <li>
                <b>{summed.counts.done}</b> concluídos
              </li>
            </ul>
          )}
          {list.length === 0 ? (
            <div className="care-empty rt-empty">
              <h2>Nenhum atendimento neste filtro</h2>
              <p>
                Altere a data ou o filtro
                {day.permissions.canAssign ? ', ou associe um cuidado no perfil do residente.' : '.'}
              </p>
              {day.permissions.canAssign && (
                <AppLink to="/app/residentes" go={go} className="care-btn">
                  Programar cuidado
                </AppLink>
              )}
            </div>
          ) : mobile ? (
            <TaskGroups
              tasks={list}
              forecast={day.forecast}
              onOpen={openTask}
              onRecords={(residentId) => go(`/app/residentes/${residentId}?aba=cuidados`)}
            />
          ) : (
            <>
              <p className="rt-scrollhint" id={`${id}-sh`}>
                Deslize a lista para ver todas as colunas.
              </p>
              <section
                className="rt-scroll"
                // biome-ignore lint/a11y/noNoninteractiveTabindex: a região rolável precisa de foco pelo teclado
                tabIndex={0}
                aria-label="Rotina por horário, com rolagem horizontal"
                aria-describedby={`${id}-sh`}
              >
                <table className="rt-table">
                  <caption className="visually-hidden">
                    Atendimentos de {dayLabel(day.date)} em ordem de horário
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Horário</th>
                      <th scope="col">Residente</th>
                      <th scope="col">Cuidado</th>
                      <th scope="col">Situação</th>
                      <th scope="col">Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((task, index) => {
                      const name = `${taskName(task)} · ${task.resident.name} · ${task.time}`;
                      let action: React.ReactNode = <span className="care-help">Previsto</span>;
                      // num dia futuro só a pontual já está gravada (tem id)
                      const med = task.medication;
                      if (task.id) {
                        const tid = task.id;
                        if (med && task.canStart && task.status !== 'in_progress') {
                          action = (
                            <span className="md-rowacts">
                              <button
                                type="button"
                                className="care-btn is-small"
                                aria-label={`Não administrou · ${name}`}
                                onClick={(e) => openTask(tid, e.currentTarget, 'no')}
                              >
                                Não administrou
                              </button>
                              <button
                                type="button"
                                className="care-btn is-primary is-small"
                                aria-label={`Administrou · ${name}`}
                                onClick={(e) => openTask(tid, e.currentTarget, 'yes')}
                              >
                                Administrou
                              </button>
                            </span>
                          );
                        } else if (
                          med?.mayRecord === false &&
                          (task.status === 'pending' || task.status === 'late')
                        ) {
                          action = (
                            <span className="md-rowlock">
                              <Icon name="lock" small />
                              {NURSE_ONLY_TEXT}
                            </span>
                          );
                        } else if (task.canStart) {
                          const label = task.status === 'in_progress' ? 'Continuar' : 'Iniciar';
                          action = (
                            <button
                              type="button"
                              className="care-btn is-primary is-small"
                              aria-label={`${label} · ${name}`}
                              onClick={(e) => openTask(tid, e.currentTarget)}
                            >
                              {label}
                            </button>
                          );
                        } else {
                          const label =
                            task.status === 'in_progress'
                              ? 'Ver reserva'
                              : task.status === 'done' || (med && task.status === 'skipped')
                                ? 'Ver registro'
                                : 'Ver detalhes';
                          action = (
                            <button
                              type="button"
                              className="care-btn is-small"
                              aria-label={`${label} · ${name}`}
                              onClick={(e) => openTask(tid, e.currentTarget)}
                            >
                              {task.status === 'in_progress' && <AppIcon d={APP_ICON.lock} size={16} />}
                              {label}
                            </button>
                          );
                        }
                      }
                      return (
                        <tr
                          key={task.id ?? `${task.time}-${task.resident.id}-${index}`}
                          className={task.status === 'cancelled' ? 'is-dim' : undefined}
                        >
                          <td className="rt-tm">
                            <time dateTime={`${task.date}T${task.time}`}>{task.time}</time>
                          </td>
                          <th scope="row">
                            <span className="rt-who">
                              <span className="rt-ini" aria-hidden="true">
                                {initials(task.resident.name)}
                              </span>
                              {task.resident.name}
                            </span>
                          </th>
                          <td>
                            {med ? (
                              <span className="md-rowmed">
                                <Icon name={formIcon(med.form)} />
                                {taskName(task)}
                                <MedTags med={med} />
                              </span>
                            ) : (
                              taskName(task)
                            )}
                            {med && <span className="md-rowsub">{medLine(med)}</span>}
                            {task.notes && (
                              <span className="rt-obsmark">
                                <AppIcon d={APP_ICON.clipboard} size={16} />
                                Observações
                              </span>
                            )}
                          </td>
                          <td>
                            <StatusDots task={task} forecast={day.forecast} />
                          </td>
                          <td className="rt-act">{action}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>
              <ul className="rt-legend" aria-label="Legenda das situações">
                {LEGEND.map(([tone, icon, text]) => (
                  <li key={tone}>
                    <span className={`rt-dot is-legend ${tone}`} aria-hidden="true">
                      <AppIcon d={icon} size={14} />
                    </span>
                    {text}
                  </li>
                ))}
              </ul>
              <p className="rt-foot">
                Passe o mouse, toque ou use o Tab numa bolinha para ver o detalhe. Concluído indica
                que o registro foi salvo; o alerta de faixa continua visível depois da conclusão.
              </p>
            </>
          )}
        </>
      )}
      {mobile && (
        // Uma bolinha por tela (2026-12-22, protótipo `botao-flutuante`): com os materiais
        // ligados ela abre a folha com as duas ações; sem eles, "Incluir atividade" direto.
        <button
          ref={recordButton}
          type="button"
          className="care-fab"
          aria-label={suppliesOn ? 'Registrar material ou incluir atividade' : 'Incluir atividade'}
          aria-haspopup="dialog"
          onClick={(e) => {
            returnTo.current = e.currentTarget;
            if (suppliesOn) setSheet('add');
            else setDialog('add');
          }}
        >
          <AppIcon d={CARE_ICON.plus} size={28} />
        </button>
      )}
      {mobile && sheet === 'filters' && (
        <BottomSheet label="Filtros" onClose={() => setSheet(null)}>
          <h2 className="rtm-sheet-t">Filtros</h2>
          <div className="care-q">
            <label htmlFor={`${id}-resm`}>Residente</label>
            <select id={`${id}-resm`} value={resident} onChange={(e) => setResident(e.target.value)}>
              <option value="all">Todos os residentes</option>
              {residents.map(([rid, name]) => (
                <option key={rid} value={rid}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          {medicationOn && (
            <fieldset className="rtm-chips">
              <legend className="rtm-leg">Tipo</legend>
              {TYPES.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className="rtm-chip"
                  aria-pressed={type === value}
                  onClick={() => setType(value)}
                >
                  {label}
                </button>
              ))}
            </fieldset>
          )}
          <fieldset className="rtm-chips">
            <legend className="rtm-leg">Mostrar</legend>
            {SHOW_CHIPS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                className="rtm-chip"
                aria-pressed={show === value}
                onClick={() => setShow(value)}
              >
                {label}
              </button>
            ))}
          </fieldset>
          <div className="rtm-sheet-acts">
            <button
              type="button"
              className="care-btn"
              onClick={clearFilters}
            >
              Limpar
            </button>
            <button type="button" className="care-btn is-primary" onClick={() => setSheet(null)}>
              Ver {list.length} atendimento{list.length === 1 ? '' : 's'}
            </button>
          </div>
        </BottomSheet>
      )}
      {mobile && sheet === 'add' && (
        <BottomSheet label="Registrar" onClose={() => setSheet(null)}>
          <h2 className="rtm-sheet-t">Registrar</h2>
          <button
            type="button"
            className="rtm-menu"
            onClick={() => {
              setSheet(null);
              setRecording(true);
            }}
          >
            <AppIcon d={CARE_ICON.plus} />
            <span className="rtm-menu-txt">
              Registrar material
              <small className="rtm-menu-sub">Fralda, luva e outros, de um residente</small>
            </span>
          </button>
          <button
            type="button"
            className="rtm-menu"
            onClick={() => {
              setSheet(null);
              setDialog('add');
            }}
          >
            <AppIcon d={CARE_ICON.plus} />
            <span className="rtm-menu-txt">
              Incluir atividade
              <small className="rtm-menu-sub">Uma atividade pontual fora da agenda</small>
            </span>
          </button>
        </BottomSheet>
      )}
      {mobile && sheet === 'more' && (
        <BottomSheet label="Mais ações da Rotina" onClose={() => setSheet(null)}>
          <h2 className="rtm-sheet-t">Rotina</h2>
          {pauseActive ? (
            <button
              type="button"
              className="rtm-menu"
              disabled={resuming}
              onClick={() => {
                setSheet(null);
                resume();
              }}
            >
              <AppIcon d={CARE_ICON.play} />
              Retomar a Rotina
            </button>
          ) : (
            <button
              type="button"
              className="rtm-menu"
              onClick={() => {
                setSheet(null);
                setDialog('pause');
              }}
            >
              <AppIcon d={CARE_ICON.pause} />
              Pausar a Rotina
            </button>
          )}
        </BottomSheet>
      )}
      {open && openDose && (
        <DoseSheet
          taskId={open}
          initial={openMode === 'yes' || openMode === 'no' ? openMode : undefined}
          onClose={closed}
          onChanged={(text) => {
            if (text) setNotice(text);
            reload();
          }}
        />
      )}
      {open && !openDose && (
        <TaskDialog
          taskId={open}
          today={day.today}
          startMode={openMode === 'skip' ? 'skip' : undefined}
          onClose={closed}
          onChanged={(text) => {
            if (text) setNotice(text);
            reload();
          }}
          goRecords={(residentId) => go(`/app/residentes/${residentId}?aba=cuidados`)}
        />
      )}
      {dialog === 'add' && (
        <AddDialog
          today={day.today}
          now={nowLabel}
          onClose={closed}
          onAdded={(task, openNow) => {
            setDialog(null);
            reload();
            if (openNow) {
              returnTask.current = task.id;
              setOpenMode(undefined); // o modo escolhido antes, em outra linha, não vale aqui
              setOpenDose(false); // a atividade incluída é sempre um cuidado
              setOpen(task.id);
            } else {
              setNotice(added(task));
              closed();
            }
          }}
          onAddedLate={(task) => {
            setNotice(added(task));
            reload();
          }}
        />
      )}
      {dialog === 'pause' && (
        <PauseDialog
          today={day.today}
          onClose={closed}
          onDone={() => {
            setNotice('Rotina pausada.');
            closed();
            reload();
          }}
        />
      )}
    </div>
  );
}

