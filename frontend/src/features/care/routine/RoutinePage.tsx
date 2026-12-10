// Rotina (012, US1): o dia por horário, com data, filtros, contadores e a lista em linha com
// rolagem horizontal (protótipo .docs/prototipos/rotina/, wireframe V9). Um só DOM em todas as
// larguras: o celular só recolhe os filtros (CSS) e abre o popup em tela cheia.

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AppLink } from '../../access/AppShell';
import { APP_ICON, AppIcon } from '../../access/icons';
import { initials } from '../../access/menu';
import { CARE_ICON } from '../icons';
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
import { AddDialog, PauseDialog } from './RoutineDialogs';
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

function StatusCell({ task }: { task: TaskRow }) {
  let by = '';
  if (task.status === 'in_progress' && task.holder) {
    by = `${task.mine ? 'Com você' : `Por ${task.holder.name}`} desde ${momentLabel(task.holder.since, task.date)}`;
  }
  if (task.status === 'cancelled' && task.cancelReason) by = task.cancelReason;
  if (task.kind === 'adhoc' && task.addedBy && (task.status === 'pending' || task.status === 'late')) {
    by = `Incluída por ${task.addedBy.name}`;
  }
  return (
    <>
      <div className="rt-stc">
        <span className={`care-pill rt-st ${STATUS_CLASS[task.status]}`}>
          {task.status === 'in_progress' && <AppIcon d={APP_ICON.lock} size={14} />}
          {STATUS_LABEL[task.status]}
        </span>
        {task.alert && (
          <span className="care-pill rt-st is-alert">
            <AppIcon d={CARE_ICON.alert} size={14} />
            Com alerta
          </span>
        )}
        {task.lateRecord && <span className="care-pill rt-st is-skip">Registrado depois</span>}
        {task.kind === 'adhoc' && <span className="care-pill rt-st is-adhoc">Pontual</span>}
      </div>
      {by && <span className="rt-by">{by}</span>}
    </>
  );
}

export function RoutinePage({ go }: { go: (path: string) => void }) {
  const id = useId();
  const [day, setDay] = useState<RoutineDay | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resident, setResident] = useState('all');
  const [show, setShow] = useState<Show>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'add' | 'pause' | null>(null);
  const [resuming, setResuming] = useState(false);
  const returnTo = useRef<HTMLElement | null>(null);

  const load = useCallback(async (which: string | null) => {
    try {
      const found = await routineApi.day(which ?? undefined);
      setDay(found);
      setError(null);
    } catch (failure) {
      setError(errorMessage(failure));
    }
  }, []);

  useEffect(() => {
    load(date);
  }, [date, load]);

  function opener(taskId: string) {
    return (event: React.MouseEvent<HTMLElement>) => {
      returnTo.current = event.currentTarget;
      setOpen(taskId);
    };
  }

  function closed() {
    setOpen(null);
    setDialog(null);
    // Foco de volta à linha (ou ao botão que abriu), se ela ainda existir.
    requestAnimationFrame(() => {
      if (returnTo.current?.isConnected) returnTo.current.focus();
    });
  }

  async function resume() {
    setResuming(true);
    try {
      setDay(await routineApi.resume(newRequestId()));
      setNotice('Rotina retomada. Os próximos horários voltam a entrar.');
    } catch (failure) {
      setNotice(errorMessage(failure));
    } finally {
      setResuming(false);
    }
  }

  if (!day) {
    return (
      <div className="care rt">
        <h1>Rotina</h1>
        <p role={error ? 'alert' : 'status'}>{error ?? 'Carregando a Rotina…'}</p>
        {error && (
          <button type="button" className="care-btn" onClick={() => load(date)}>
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
      (show === 'all' || (show === 'alert' ? t.alert : t.status === show)),
  );
  const days = Array.from({ length: 15 }, (_, i) => shiftDay(day.today, i - 7));
  const filters = (resident !== 'all' ? 1 : 0) + (show !== 'all' ? 1 : 0);
  const pauseActive = day.pause?.active === true;
  const nowLabel = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });

  return (
    <div className="care rt">
      <div className="rt-head">
        <div>
          <h1>Rotina</h1>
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
      <div aria-live="polite">{notice && <p className="care-notice">{notice}</p>}</div>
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
      <form className="rt-fil" data-open={filtersOpen} onSubmit={(e) => e.preventDefault()}>
        <div className="care-q">
          <label htmlFor={`${id}-day`}>Data</label>
          <select id={`${id}-day`} value={day.date} onChange={(e) => setDate(e.target.value)}>
            {days.map((d) => (
              <option key={d} value={d}>
                {dayLabel(d)}
                {d === day.today ? ' (hoje)' : ''}
              </option>
            ))}
          </select>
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
          ) : (
            <ul className="rt-counts" aria-label="Resumo do dia">
              <li>
                <b>{day.counts.pending}</b> pendentes
              </li>
              <li>
                <b>{day.counts.late}</b> atrasados
              </li>
              <li>
                <b>{day.counts.inProgress}</b> em atendimento
              </li>
              <li>
                <b>{day.counts.done}</b> concluídos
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
                      <th scope="col">Período</th>
                      <th scope="col">Situação</th>
                      <th scope="col">Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((task, index) => {
                      const name = `${taskName(task)} · ${task.resident.name} · ${task.time}`;
                      let action: React.ReactNode = <span className="care-help">Previsto</span>;
                      if (task.id && !day.forecast) {
                        const tid = task.id;
                        if (task.canStart) {
                          const label = task.status === 'in_progress' ? 'Continuar' : 'Iniciar';
                          action = (
                            <button
                              type="button"
                              className="care-btn is-primary is-small"
                              aria-label={`${label} · ${name}`}
                              onClick={opener(tid)}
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
                              className="care-btn is-small"
                              aria-label={`${label} · ${name}`}
                              onClick={opener(tid)}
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
                          <td>{taskName(task)}</td>
                          <td className="rt-per">
                            {task.kind === 'adhoc' ? 'Pontual' : (task.period ?? '—')}
                          </td>
                          <td>
                            {day.forecast ? (
                              <span className="care-pill rt-st is-pend">Previsto</span>
                            ) : (
                              <StatusCell task={task} />
                            )}
                          </td>
                          <td className="rt-act">{action}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>
              <p className="rt-foot">
                Concluído indica que o registro foi salvo. Alertas de faixa continuam visíveis
                depois da conclusão. Atrasado: 30 min depois do horário sem registro.
              </p>
            </>
          )}
        </>
      )}
      {open && (
        <TaskDialog
          taskId={open}
          onClose={closed}
          onChanged={(text) => {
            if (text) setNotice(text);
            load(date);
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
            load(date);
            if (openNow) setOpen(task.id);
            else {
              setNotice(`Atividade incluída: ${dayLabel(task.date)} às ${task.time}.`);
              closed();
            }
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
            load(date);
          }}
        />
      )}
    </div>
  );
}

