// Popup do atendimento (012, US2–US6, US9): popup no PC, tela cheia no celular (CSS), foco preso
// e devolvido à linha. A reserva só vale com o popup aberto (ajuste de 2026-12-10, a pedido do
// usuário): fechar de qualquer jeito (X, Esc, clicar fora, "Voltar à rotina") ou sair da página
// libera na hora, e o que foi digitado fica só na memória (D-011). Renovação por interação, no
// máximo uma vez por minuto.
// Não usa o `<dialog>` nativo (ausente no jsdom), como o `ActionDialog` da 011.

import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { APP_ICON, AppIcon } from '../../access/icons';
import { newRequestId } from '../api';
import { CARE_ICON } from '../icons';
import { routineApi } from './api';
import { dropDraft, type FormValue, type FormValues, keepDraft, takeDraft } from './drafts';
import {
  alertText,
  dayLabel,
  errorMessage,
  fieldMessage,
  momentLabel,
  SKIP_LABEL,
  taskName,
  valueText,
} from './messages';
import {
  FREE_ACTIVITY,
  parseReason,
  parseSkip,
  parseValues,
  RecordError,
  type RecordValue,
  SKIP_REASONS,
  type SkipReason,
} from './record';
import { TaskForm, toForm } from './TaskForm';
import { TaskNoteBox } from './TaskNoteBox';
import { useMobile } from '../../residents/mobile';
import type { TaskDetail } from './types';
import { CareApiError } from '../api';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled])';
const RENEW_MS = 60_000;
/** Popups abertos agora: a reserva que chega sem popup para a tarefa é liberada na hora. */
const opened = new Set<string>();

type Mode = 'main' | 'skip' | 'correct' | 'cancel';

/** O que vai para o servidor: o texto como foi digitado (o servidor normaliza). */
function payload(values: FormValues): Record<string, RecordValue> {
  const out: Record<string, RecordValue> = {};
  for (const [key, value] of Object.entries(values)) out[key] = value;
  return out;
}

function localErrors(task: TaskDetail, values: FormValues): Record<string, string> {
  try {
    parseValues(task.fields.length ? task.fields : FREE_ACTIVITY, payload(values));
    return {};
  } catch (error) {
    if (error instanceof RecordError && error.field.startsWith('values.')) {
      return { [error.field.slice(7)]: fieldMessage(error.reason) };
    }
    return {};
  }
}

export function TaskDialog({
  taskId,
  today,
  startMode,
  onClose,
  onChanged,
  goRecords,
}: {
  taskId: string;
  /** Hoje na casa (do servidor): um dia depois dele só mostra os detalhes. */
  today: string;
  /** Celular: "Não realizada" na linha abre o atendimento já em "Não realizada". */
  startMode?: 'skip';
  /** Fecha o popup (a página devolve o foco à linha). */
  onClose: () => void;
  /** Algo mudou no servidor: a página recarrega o dia. */
  onChanged: (notice?: string) => void;
  goRecords: (residentId: string) => void;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [mode, setMode] = useState<Mode>('main');
  const [values, setValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [skipReason, setSkipReason] = useState<SkipReason>('refused');
  const [skipNote, setSkipNote] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const requestIds = useRef<Record<string, string>>({});
  const renewed = useRef(0);
  const initialMode = useRef(startMode); // só vale na abertura
  const changed = useRef(false);
  const late = useRef(onChanged);
  late.current = onChanged;

  const editing = task !== null && mode === 'main' && task.status === 'in_progress' && task.mine;
  // Celular (protótipo rotina-celular): "Situação" no corpo, "Salvar e concluir"/"Sair e liberar"
  // no rodapé e a tela "Registro concluído" depois de salvar. O PC continua como estava.
  const mobile = useMobile();
  const [finished, setFinished] = useState<TaskDetail | null>(null);

  useEffect(() => {
    let alive = true;
    opened.add(taskId);
    (async () => {
      try {
        let { task: found } = await routineApi.task(taskId);
        if (!alive) return;
        if (found.permissions.canStart) {
          try {
            found = (await routineApi.start(taskId)).task;
            if (!alive && !opened.has(taskId)) {
              // Fechado durante "Abrindo o atendimento…": a reserva chegou sem popup.
              await routineApi.leave(taskId).catch(() => undefined);
              late.current();
              return;
            }
            renewed.current = Date.now();
            changed.current = true;
          } catch (failure) {
            if (!(failure instanceof CareApiError && failure.code === 'task-taken')) throw failure;
            found = (await routineApi.task(taskId)).task;
          }
        }
        if (!alive) return;
        setTask(found);
        if (initialMode.current === 'skip' && found.status === 'in_progress' && found.mine) {
          setMode('skip');
        }
        const fields = found.fields.length ? found.fields : FREE_ACTIVITY;
        setValues(takeDraft(taskId) ?? toForm(fields, {}));
      } catch (failure) {
        if (alive) setError(errorMessage(failure));
      }
    })();
    return () => {
      alive = false;
      opened.delete(taskId);
    };
  }, [taskId]);

  // Foco no primeiro campo (ou botão) quando o atendimento chega e a cada troca de etapa.
  const focusKey = `${task?.id ?? ''}:${mode}`;
  useEffect(() => {
    if (!focusKey) return;
    const field = box.current?.querySelector<HTMLElement>('.rt-dbody input, .rt-dbody textarea');
    (field ?? box.current?.querySelector<HTMLElement>('button'))?.focus();
  }, [focusKey]);

  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  function rid(action: string, content: unknown): string {
    // Mesmo envio de novo reusa o id (reenvio sem gravar duas vezes); conteúdo novo, id novo.
    const key = `${action}:${JSON.stringify(content)}`;
    requestIds.current[key] ??= newRequestId();
    return requestIds.current[key];
  }

  // Reserva minha e ainda não liberada: o que `close` e a saída da página precisam liberar.
  const held = task !== null && task.status === 'in_progress' && task.mine;
  const holding = useRef<string | null>(null);
  holding.current = held && task && !finished ? task.id : null;

  useEffect(() => {
    // Sair da página (fechar a aba, recarregar, ir para outro site) com o popup aberto.
    function leave() {
      const taskId = holding.current;
      if (!taskId) return;
      holding.current = null;
      fetch(`/api/care/tasks/${encodeURIComponent(taskId)}/leave`, {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: true,
      }).catch(() => undefined);
    }
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      // Desmontado sem passar por `close` (ex.: voltar do navegador): libera do mesmo jeito.
      const taskId = holding.current;
      if (taskId) {
        holding.current = null;
        routineApi.leave(taskId).catch(() => undefined);
      }
    };
  }, []);

  function close() {
    if (task && held) {
      holding.current = null;
      const typed = Object.values(values).some((v) =>
        Array.isArray(v) ? v.length > 0 : v !== '' && v !== null && v !== undefined,
      );
      if (typed) keepDraft(task.id, values);
      const notice = typed
        ? 'Horário liberado; o que você digitou fica neste aparelho.'
        : 'Horário liberado.';
      // A lista recarrega depois da liberação, para não mostrar a reserva que acabou de sair.
      routineApi
        .leave(task.id)
        .catch(() => undefined)
        .finally(() => onChanged(notice));
      onClose();
      return;
    }
    if (changed.current) onChanged(undefined);
    onClose();
  }

  function renew() {
    if (!task || !editing || Date.now() - renewed.current < RENEW_MS) return;
    renewed.current = Date.now();
    routineApi.start(task.id).catch(() => undefined);
  }

  function change(key: string, value: FormValue) {
    setValues((old) => ({ ...old, [key]: value }));
    setErrors((old) => ({ ...old, [key]: '' }));
    renew();
  }

  async function run(
    action: () => Promise<{ task: TaskDetail }>,
    notice: string,
    done = true,
    finish = false,
  ) {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      changed.current = true;
      if (done && finish && mobile) {
        // celular: mostra "Registro concluído" e só fecha quando a pessoa voltar à rotina
        holding.current = null;
        dropDraft(result.task.id);
        onChanged(notice);
        setFinished(result.task);
        return;
      }
      if (done) {
        holding.current = null; // concluído, não realizado ou cancelado: nada a liberar
        dropDraft(result.task.id);
        onChanged(notice);
        onClose();
      } else {
        setTask(result.task);
        setMode('main');
      }
    } catch (failure) {
      if (failure instanceof CareApiError && failure.code === 'invalid-field' && failure.field) {
        const field = failure.field.replace(/^values\./, '');
        setErrors({ [field]: fieldMessage(failure.reason) });
      }
      setError(errorMessage(failure));
      if (failure instanceof CareApiError && failure.code === 'task-closed') changed.current = true;
    } finally {
      setBusy(false);
    }
  }

  function complete() {
    if (!task) return;
    const found = localErrors(task, values);
    setErrors(found);
    if (Object.keys(found).length) {
      setError('Confira os campos marcados.');
      return;
    }
    const body = payload(values);
    run(
      () => routineApi.complete(task.id, rid('complete', body), body),
      'Atendimento concluído.',
      true,
      true,
    );
  }

  function correct() {
    if (!task) return;
    const found = localErrors(task, values);
    setErrors(found);
    if (Object.keys(found).length) return;
    const body = payload(values);
    run(
      () => routineApi.correct(task.id, rid('correct', body), task.version, body),
      'Correção salva.',
    );
  }

  function skip() {
    if (!task) return;
    try {
      const [reason, note] = parseSkip({ reason: skipReason, note: skipNote });
      setErrors({});
      run(
        () => routineApi.skip(task.id, rid('skip', [reason, note]), reason, note),
        'Registrado como não realizado.',
        true,
        true,
      );
    } catch (failure) {
      if (failure instanceof RecordError) setErrors({ note: fieldMessage(failure.reason) });
    }
  }

  function cancelTask() {
    if (!task) return;
    try {
      const reason = parseReason(cancelReason);
      setErrors({});
      run(() => routineApi.cancel(task.id, rid('cancel', reason), reason), 'Atividade cancelada.');
    } catch (failure) {
      if (failure instanceof RecordError) setErrors({ reason: fieldMessage(failure.reason) });
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = Array.from(box.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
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

  const fields = task ? (task.fields.length ? task.fields : FREE_ACTIVITY) : [];
  const title = finished
    ? 'Registro salvo'
    : task
      ? `${mode === 'correct' ? 'Corrigir · ' : ''}${taskName(task)}`
      : 'Atendimento';
  let body: React.ReactNode = null;
  let foot: React.ReactNode = null;
  const back = (
    <button type="button" className="care-btn is-primary" onClick={() => close()}>
      Voltar à rotina
    </button>
  );

  if (finished) {
    const skipped = finished.status === 'skipped';
    const when = skipped ? finished.skip?.at : finished.record?.at;
    const by = skipped ? finished.skip?.by.name : finished.record?.by.name;
    body = (
      <div className="rtm-done">
        <span className="rtm-done-i" aria-hidden="true">
          <span className="rtm-done-c">
            <AppIcon d={CARE_ICON.check} size={30} />
          </span>
        </span>
        <p className="rtm-done-t" role="status">
          {skipped ? 'Registrado como não realizado' : 'Registro concluído'}
        </p>
        <p className="rtm-done-s">{taskName(finished)}</p>
        <dl className="rtm-kv">
          <div>
            <dt>Residente</dt>
            <dd>{finished.resident.name}</dd>
          </div>
          <div>
            <dt>Horário previsto</dt>
            <dd>{finished.time}</dd>
          </div>
          <div>
            <dt>Situação</dt>
            <dd className={skipped ? undefined : 'is-ok'}>
              {skipped ? `Não realizada · ${SKIP_LABEL[finished.skip?.reason ?? 'other']}` : 'Realizada'}
            </dd>
          </div>
          {when && (
            <div>
              <dt>Registro salvo</dt>
              <dd>{momentLabel(when, finished.date)}</dd>
            </div>
          )}
          {by && (
            <div>
              <dt>Responsável</dt>
              <dd>{by}</dd>
            </div>
          )}
        </dl>
      </div>
    );
    foot = (
      <>
        <button type="button" className="care-btn is-primary rtm-save" onClick={() => onClose()}>
          <AppIcon d={APP_ICON.list} size={18} />
          Voltar à rotina
        </button>
        <button
          type="button"
          className="care-btn rtm-save"
          onClick={() => {
            onClose();
            goRecords(finished.resident.id);
          }}
        >
          Registros do residente
        </button>
      </>
    );
  } else if (task) {
    const context = (
      <>
        <dl className="rt-ctx">
          <dt>Residente</dt>
          <dd>{task.resident.name}</dd>
          <dt>Horário</dt>
          <dd>
            {dayLabel(task.date)} às {task.time}
          </dd>
          <dt>Período</dt>
          <dd>
            {task.kind === 'adhoc' ? 'Pontual' : (task.period ?? 'Associação excluída')}
            {task.addedBy && ` · incluída por ${task.addedBy.name}`}
          </dd>
        </dl>
        <TaskNoteBox
          task={task}
          onSaved={(saved) => {
            setTask(saved);
            changed.current = true;
          }}
        />
      </>
    );
    const held = task.status === 'in_progress' && task.mine;
    const situation =
      mobile && held && (mode === 'main' || mode === 'skip') && task.permissions.canSkip ? (
        <fieldset className="rtm-seg">
          <legend className="rtm-leg">
            Situação <span className="care-req">*</span>
          </legend>
          <button
            type="button"
            className="rtm-opt"
            aria-pressed={mode === 'main'}
            onClick={() => {
              setErrors({});
              setMode('main');
            }}
          >
            {mode === 'main' && <AppIcon d={CARE_ICON.check} size={18} />}
            Realizada
          </button>
          <button
            type="button"
            className="rtm-opt is-no"
            aria-pressed={mode === 'skip'}
            onClick={() => {
              setErrors({});
              setMode('skip');
            }}
          >
            {mode === 'skip' && <AppIcon d={CARE_ICON.x} size={18} />}
            Não realizada
          </button>
        </fieldset>
      ) : null;
    const leave = (
      <button type="button" className="rtm-leave" onClick={() => close()}>
        <AppIcon d={APP_ICON.logout} size={18} />
        Sair e liberar
      </button>
    );
    if (mode === 'cancel') {
      body = (
        <>
          <p>
            {taskName(task)} de {task.resident.name}, {dayLabel(task.date)} às {task.time}, fica como{' '}
            <strong>Cancelado</strong>, com o motivo.
          </p>
          <div className="care-q">
            <label htmlFor={`${id}-cr`}>
              Motivo <span className="care-req">*</span>
            </label>
            <input
              type="text"
              id={`${id}-cr`}
              value={cancelReason}
              maxLength={200}
              aria-invalid={errors.reason ? true : undefined}
              onChange={(e) => setCancelReason(e.target.value)}
            />
            {errors.reason && <span className="care-ferr">{errors.reason}</span>}
          </div>
        </>
      );
      foot = (
        <>
          <button type="button" className="care-btn" onClick={() => setMode('main')}>
            Voltar
          </button>
          <button type="button" className="care-btn is-danger" disabled={busy} onClick={cancelTask}>
            Cancelar atividade
          </button>
        </>
      );
    } else if (mode === 'skip') {
      body = (
        <>
          {context}
          {situation}
          <fieldset className="rt-why">
            <legend>Por que não foi realizado?</legend>
            <div className="care-choices">
              {SKIP_REASONS.map((reason) => (
                <label key={reason}>
                  <input
                    type="radio"
                    name={`${id}-why`}
                    checked={skipReason === reason}
                    onChange={() => setSkipReason(reason)}
                  />
                  {SKIP_LABEL[reason]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="care-q">
            <label htmlFor={`${id}-why-n`}>
              Observação{' '}
              {skipReason === 'other' ? (
                <span className="care-req">*</span>
              ) : (
                <span className="care-opt">(opcional)</span>
              )}
            </label>
            <textarea
              id={`${id}-why-n`}
              rows={3}
              maxLength={500}
              value={skipNote}
              aria-invalid={errors.note ? true : undefined}
              aria-describedby={`${id}-why-e`}
              onChange={(e) => setSkipNote(e.target.value)}
            />
            {errors.note && (
              <span className="care-ferr" id={`${id}-why-e`}>
                {skipReason === 'other' && errors.note === fieldMessage('required')
                  ? 'Em "Outro", descreva o motivo.'
                  : errors.note}
              </span>
            )}
          </div>
        </>
      );
      foot = mobile ? (
        <>
          <button type="button" className="care-btn is-primary rtm-save" disabled={busy} onClick={skip}>
            <AppIcon d={CARE_ICON.check} size={18} />
            Salvar como não realizada
          </button>
          {held && leave}
        </>
      ) : (
        <>
          <button type="button" className="care-btn" onClick={() => setMode('main')}>
            Voltar ao registro
          </button>
          <button type="button" className="care-btn is-primary" disabled={busy} onClick={skip}>
            Confirmar não realizado
          </button>
        </>
      );
    } else if (mode === 'correct') {
      body = (
        <>
          {context}
          <p className="rt-info">
            <AppIcon d={CARE_ICON.info} size={18} />
            <span>
              O valor anterior fica no histórico, com o seu nome e o horário. Os alertas são
              recalculados.
            </span>
          </p>
          <TaskForm fields={fields} values={values} errors={errors} onChange={change} />
        </>
      );
      foot = (
        <>
          <button type="button" className="care-btn" onClick={() => setMode('main')}>
            Cancelar
          </button>
          <button type="button" className="care-btn is-primary" disabled={busy} onClick={correct}>
            Salvar correção
          </button>
        </>
      );
    } else if (task.status === 'pending' && task.date > today) {
      // Pontual de um dia futuro (protótipo rotina-cancelar-pontual): só detalhes e cancelar.
      const cancel = task.permissions.canCancel && (
        <button
          type="button"
          className={mobile ? 'rtm-leave rt-danger' : 'care-btn is-ghost rt-danger'}
          onClick={() => {
            setErrors({});
            setMode('cancel');
          }}
        >
          Cancelar atividade
        </button>
      );
      body = (
        <>
          {context}
          <p className="rt-info">
            <AppIcon d={CARE_ICON.cal} size={18} />
            <span>
              O registro só abre no dia do atendimento.
              {!task.permissions.canCancel &&
                ' Para cancelar, fale com quem incluiu, com a enfermagem ou com a gestão.'}
            </span>
          </p>
        </>
      );
      foot = mobile ? (
        <>
          <button type="button" className="care-btn is-primary rtm-save" onClick={() => close()}>
            Voltar à rotina
          </button>
          {cancel}
        </>
      ) : (
        <>
          {cancel}
          {back}
        </>
      );
    } else if (task.status === 'cancelled') {
      body = (
        <>
          {context}
          <p className="care-warn rt-warn">
            <AppIcon d={CARE_ICON.info} size={18} />
            <span>
              <strong>Atendimento cancelado.</strong>{' '}
              {task.cancelReason ? `Motivo: ${task.cancelReason}. ` : ''}Nenhum registro foi feito.
            </span>
          </p>
        </>
      );
      foot = back;
    } else if (task.status === 'in_progress' && !task.mine) {
      body = (
        <>
          {context}
          <div className="rt-lock">
            <AppIcon d={APP_ICON.lock} size={20} />
            <div>
              <strong>Em atendimento por {task.holder?.name}</strong>
              <br />
              Reservado às {task.holder ? momentLabel(task.holder.since, task.date) : ''}. O
              formulário fica indisponível para outra pessoa enquanto a reserva estiver ativa
              (expira com 15 min sem atividade).
            </div>
          </div>
        </>
      );
      foot = (
        <>
          {task.permissions.canRelease && (
            <button
              type="button"
              className="care-btn"
              disabled={busy}
              onClick={() => run(() => routineApi.release(task.id), 'Reserva liberada.')}
            >
              Liberar a reserva
            </button>
          )}
          {back}
        </>
      );
    } else if (task.status === 'done' && task.record) {
      const count = Object.keys(task.record.alerts).length;
      body = (
        <>
          {context}
          {count > 0 && (
            <p className="care-warn rt-warn">
              <AppIcon d={CARE_ICON.alert} size={18} />
              <span>
                {count} {count === 1 ? 'parâmetro fora' : 'parâmetros fora'} da faixa configurada.
                Os dados foram salvos e o alerta continua visível.
              </span>
            </p>
          )}
          <p className="care-help">
            Registrado por <strong>{task.record.by.name}</strong> às{' '}
            {momentLabel(task.record.at, task.date)}
            {task.record.lateRecord && (
              <>
                {' · '}
                <strong>registrado depois</strong> do horário
              </>
            )}
          </p>
          <dl className="rt-kv">
            {fields.map((field) => {
              const kind = task.record?.alerts[field.key];
              return (
                <div key={field.key}>
                  <dt>{field.label}</dt>
                  <dd>
                    {valueText(field, task.record?.values[field.key])}
                    {kind && (
                      <span className="care-out">
                        <AppIcon d={CARE_ICON.alert} size={16} />
                        {alertText(field, kind)}
                      </span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          {task.corrections.length > 0 && (
            <div className="rt-hist">
              <strong>Correções</strong>
              <ol>
                {task.corrections.map((item) => (
                  <li key={`${item.at}-${item.by.name}`}>
                    {momentLabel(item.at)} · {item.by.name}:{' '}
                    {item.changes
                      .map((c) => `${c.label} ${String(c.before ?? '—')} → ${String(c.after ?? '—')}`)
                      .join('; ')}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </>
      );
      foot = (
        <>
          {task.permissions.canCorrect && (
            <button
              type="button"
              className="care-btn"
              onClick={() => {
                setValues(toForm(fields, task.record?.values ?? {}));
                setErrors({});
                setMode('correct');
              }}
            >
              <AppIcon d={CARE_ICON.edit} />
              Corrigir
            </button>
          )}
          <button type="button" className="care-btn" onClick={() => goRecords(task.resident.id)}>
            Registros do residente
          </button>
          {back}
        </>
      );
    } else if (task.status === 'skipped' && task.skip) {
      body = (
        <>
          {context}
          <p className="rt-info">
            <AppIcon d={CARE_ICON.info} size={18} />
            <span>
              <strong>Não realizado:</strong> {SKIP_LABEL[task.skip.reason]} · por {task.skip.by.name}{' '}
              às {momentLabel(task.skip.at, task.date)}
            </span>
          </p>
          {task.skip.note && <p>{task.skip.note}</p>}
        </>
      );
      foot = (
        <>
          {task.permissions.canUndoSkip && (
            <button
              type="button"
              className="care-btn"
              disabled={busy}
              onClick={() =>
                run(
                  () => routineApi.undoSkip(task.id, rid('undo', task.version), task.version),
                  'Não realizado desfeito.',
                )
              }
            >
              Desfazer
            </button>
          )}
          {back}
        </>
      );
    } else {
      // Pendente/atrasada aberta sem reserva (janela fechada) ou com a reserva do próprio.
      body = (
        <>
          {context}
          {editing && situation}
          {editing ? (
            <p className="rt-info">
              <AppIcon d={APP_ICON.lock} size={18} />
              <span>
                Reservado para você às {task.holder ? momentLabel(task.holder.since, task.date) : ''}{' '}
                enquanto esta janela estiver aberta. Ao fechar, o horário é liberado na hora; o que você
                digitou fica neste aparelho.
              </span>
            </p>
          ) : (
            <p className="rt-info">
              <AppIcon d={CARE_ICON.info} size={18} />
              <span>O prazo para registrar este horário terminou.</span>
            </p>
          )}
          {editing && <TaskForm fields={fields} values={values} errors={errors} onChange={change} />}
        </>
      );
      foot = editing && mobile ? (
        <>
          <button
            type="button"
            className="care-btn is-primary rtm-save"
            disabled={busy}
            onClick={complete}
          >
            <AppIcon d={CARE_ICON.check} size={18} />
            Salvar e concluir
          </button>
          {leave}
          {task.permissions.canCancel && (
            <button
              type="button"
              className="rtm-leave rt-danger"
              onClick={() => {
                setErrors({});
                setMode('cancel');
              }}
            >
              Cancelar atividade
            </button>
          )}
        </>
      ) : editing ? (
        <>
          {task.permissions.canCancel && (
            <button
              type="button"
              className="care-btn is-ghost rt-danger"
              onClick={() => {
                setErrors({});
                setMode('cancel');
              }}
            >
              Cancelar atividade
            </button>
          )}
          <button
            type="button"
            className="care-btn is-ghost"
            onClick={() => {
              setErrors({});
              setMode('skip');
            }}
          >
            Não realizado
          </button>
          <button
            type="button"
            className="care-btn"
            disabled={busy}
            onClick={() => {
              keepDraft(task.id, values);
              run(() => routineApi.leave(task.id), 'Horário liberado; o rascunho fica neste aparelho.');
            }}
          >
            Liberar
          </button>
          <button type="button" className="care-btn is-primary" disabled={busy} onClick={complete}>
            Concluir
          </button>
        </>
      ) : (
        <>
          {task.permissions.canSkip && (
            <button type="button" className="care-btn is-ghost" onClick={() => setMode('skip')}>
              Não realizado
            </button>
          )}
          {back}
        </>
      );
    }
  }

  return (
    <div className="care-layer rt-layer">
      <div className="care-scrim" aria-hidden="true" onClick={() => close()} />
      <div
        ref={box}
        className="care-dialog rt-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        aria-busy={task === null && !error ? true : undefined}
        onKeyDown={onKeyDown}
      >
        <div className="care-dhead">
          <h2 id={`${id}-t`}>{title}</h2>
          <button
            type="button"
            className="care-iconbtn"
            aria-label={held ? 'Fechar (libera o horário)' : 'Fechar'}
            onClick={() => close()}
          >
            <AppIcon d={CARE_ICON.x} />
          </button>
        </div>
        <div className="care-dbody rt-dbody">
          {task === null && !error && <p role="status">Abrindo o atendimento…</p>}
          {body}
          <div aria-live="assertive">
            {error && (
              <p className="care-notice is-error" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>
        {(foot || error) && <div className="care-dfoot rt-dfoot">{foot ?? back}</div>}
      </div>
    </div>
  );
}
