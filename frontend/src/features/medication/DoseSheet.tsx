// Popup da dose (017, US2; prints 11 e 12 do protótipo): registrar "Sim" ou "Não", ver o registro e
// corrigir. A reserva segue a 012 (R-018): abre reservando, e fechar de qualquer jeito (X, Esc,
// clicar fora, Cancelar) ou sair da página libera na hora. A mesma casca do popup da Rotina
// (`rt-dialog`): janela no PC, folha de baixo no celular.

import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { initials } from '../access/menu';
import { CareApiError, newRequestId } from '../care/api';
import { houseNow } from '../care/assignments/schedule';
import { routineApi } from '../care/routine/api';
import { medicationApi } from './api';
import { brDate, brMoment, formLabel, outcomeText, parseAmount, routeLabel, title } from './format';
import { Icon } from './icons';
import { failureMessage, fieldMessage } from './messages';
import { AppliedField, DoseRule, ReasonChips } from './OutcomeFields';
import { SheetShell } from './SheetShell';
import type { AdministrationView, DoseView } from './types';

const RENEW_MS = 60_000;
const LATE_MINUTES = 30;
/** Popups abertos agora: a reserva que chega sem popup para a dose é liberada na hora. */
const opened = new Set<string>();

export type DoseChoice = 'yes' | 'no';
export const NURSE_ONLY_TEXT = 'Só enfermagem ou gestor registram esta dose';

/** "atrasado 1 h 5 min" a partir do horário previsto, no relógio da casa; vazio se não atrasou. */
function lateText(date: string, time: string, now: string = houseNow()): string {
  const minutes = Math.round((Date.parse(`${now}Z`) - Date.parse(`${date}T${time}Z`)) / 60_000);
  if (!(minutes > LATE_MINUTES)) return '';
  if (minutes < 60) return `atrasado ${minutes} min`;
  const rest = minutes % 60;
  return `atrasado ${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ''}`;
}

export function DoseSheet({
  taskId,
  initial,
  backLabel = 'Voltar à rotina',
  onClose,
  onChanged,
}: {
  taskId: string;
  /** Texto do botão de saída quando o popup não vem da Rotina. */
  backLabel?: string;
  /** Vem das ações da linha: "Administrou" ou "Não administrou". */
  initial?: DoseChoice;
  /** Fecha o popup (quem abriu devolve o foco). */
  onClose: () => void;
  /** Algo mudou no servidor: quem abriu recarrega. */
  onChanged: (notice?: string) => void;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [dose, setDose] = useState<DoseView | null>(null);
  const [correcting, setCorrecting] = useState(false);
  const [choice, setChoice] = useState<DoseChoice | null>(initial ?? null);
  const [note, setNote] = useState('');
  const [applied, setApplied] = useState('');
  const [reason, setReason] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ choice?: string; applied?: string; reason?: string; note?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const requestIds = useRef<Record<string, string>>({});
  const renewed = useRef(0);
  const changed = useRef(false);
  const late = useRef(onChanged);
  late.current = onChanged;

  useEffect(() => {
    let alive = true;
    opened.add(taskId);
    (async () => {
      try {
        let { dose: found } = await medicationApi.dose(taskId);
        if (!alive) return;
        if (found.permissions.canStart) {
          try {
            await routineApi.start(taskId);
            if (!alive && !opened.has(taskId)) {
              // Fechado durante "Abrindo a dose…": a reserva chegou sem popup.
              await routineApi.leave(taskId).catch(() => undefined);
              late.current();
              return;
            }
            renewed.current = Date.now();
            changed.current = true;
          } catch (failure) {
            if (!(failure instanceof CareApiError && failure.code === 'task-taken')) throw failure;
          }
          found = (await medicationApi.dose(taskId)).dose;
        }
        if (alive) setDose(found);
      } catch (failure) {
        if (alive) setError(failureMessage(failure));
      }
    })();
    return () => {
      alive = false;
      opened.delete(taskId);
    };
  }, [taskId]);

  const held = dose !== null && dose.status === 'in_progress' && dose.mine;
  const holding = useRef<string | null>(null);
  holding.current = held && dose ? dose.taskId : null;

  useEffect(() => {
    // Sair da página (fechar a aba, recarregar) com o popup aberto.
    function leave() {
      const open = holding.current;
      if (!open) return;
      holding.current = null;
      fetch(`/api/care/tasks/${encodeURIComponent(open)}/leave`, {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: true,
      }).catch(() => undefined);
    }
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      // Desmontado sem passar por `close` (ex.: voltar do navegador): libera do mesmo jeito.
      const open = holding.current;
      if (open) {
        holding.current = null;
        routineApi.leave(open).catch(() => undefined);
      }
    };
  }, []);

  // Foco no primeiro campo (ou botão) quando a dose chega e ao entrar na correção.
  const focusKey = `${dose?.taskId ?? ''}:${correcting}`;
  useEffect(() => {
    if (!focusKey) return;
    const body = box.current?.querySelector<HTMLElement>('.rt-dbody');
    const field =
      (initial === 'no' ? body?.querySelector<HTMLElement>('.cr-reasons button') : null) ??
      body?.querySelector<HTMLElement>('input, textarea');
    (field ?? box.current?.querySelector<HTMLElement>('button'))?.focus();
  }, [focusKey, initial]);


  function close() {
    if (dose && held) {
      holding.current = null;
      // A lista recarrega depois da liberação, para não mostrar a reserva que acabou de sair.
      routineApi
        .leave(dose.taskId)
        .catch(() => undefined)
        .finally(() => onChanged(undefined));
      onClose();
      return;
    }
    if (changed.current) onChanged(undefined);
    onClose();
  }

  function renew() {
    if (!dose || !held || Date.now() - renewed.current < RENEW_MS) return;
    renewed.current = Date.now();
    routineApi.start(dose.taskId).catch(() => undefined);
  }

  /** Mesmo envio de novo reusa o id (sem gravar duas vezes); conteúdo novo, id novo. */
  function requestId(content: unknown): string {
    const key = JSON.stringify(content);
    requestIds.current[key] ??= newRequestId();
    return requestIds.current[key];
  }

  async function reload() {
    try {
      setDose((await medicationApi.dose(taskId)).dose);
    } catch {
      // a mensagem do erro original continua na tela
    }
  }

  async function submit(action: () => Promise<unknown>, notice: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      holding.current = null; // registrada: nada a liberar
      onChanged(notice);
      onClose();
    } catch (failure) {
      if (failure instanceof CareApiError && failure.code === 'invalid-field') {
        const field =
          failure.field === 'appliedDose'
            ? 'applied'
            : failure.field === 'reason'
              ? 'reason'
              : failure.field === 'note'
                ? 'note'
                : 'choice';
        setErrors({ [field]: fieldMessage(failure.reason) });
        setError('Confira o campo marcado.');
      } else {
        setError(failureMessage(failure));
        if (failure instanceof CareApiError) {
          // outra pessoa registrou, assumiu ou corrigiu: mostra como está agora
          changed.current = true;
          setCorrecting(false);
          await reload();
        }
      }
    } finally {
      setBusy(false);
    }
  }

  const variableUnit = dose?.medication.doseVariable ? (dose.medication.doseUnit ?? '') : null;

  function save() {
    if (!dose) return;
    if (!choice) {
      setErrors({ choice: 'Escolha Sim ou Não.' });
      return;
    }
    const text = note.trim();
    const unit = variableUnit;
    const amount = choice === 'yes' && unit ? parseAmount(applied) : null;
    if (choice === 'yes' && unit && !amount) {
      setErrors({
        applied: applied.trim()
          ? 'Informe um número maior que zero, com até 2 casas decimais.'
          : `Informe a dose aplicada, em ${unit}.`,
      });
      box.current?.querySelector<HTMLElement>('.cr-unitbox input')?.focus();
      return;
    }
    if (choice === 'no' && !reason) {
      setErrors({ reason: 'Escolha o motivo.' });
      box.current?.querySelector<HTMLElement>('.cr-reasons button')?.focus();
      return;
    }
    if (choice === 'no' && !text) {
      setErrors({ note: 'Conte por que a dose não foi dada.' });
      box.current?.querySelector<HTMLElement>('textarea')?.focus();
      return;
    }
    setErrors({});
    const body = {
      administered: choice === 'yes',
      note: text || null,
      ...(amount ? { appliedDose: amount } : {}),
      ...(choice === 'no' ? { reason } : {}),
    };
    const record = dose.record;
    if (correcting && record) {
      submit(
        () =>
          medicationApi.correct(record.id, {
            requestId: requestId([record.id, body]),
            ...body,
          }),
        'Correção salva.',
      );
      return;
    }
    submit(
      () => medicationApi.record(dose.taskId, { requestId: requestId(body), ...body }),
      'Dose registrada.',
    );
  }

  function startCorrection(record: AdministrationView) {
    setChoice(record.outcome === 'given' ? 'yes' : 'no');
    setNote(record.note ?? '');
    setApplied(record.applied?.amount.replace('.', ',') ?? '');
    setReason(record.reason ?? null);
    setErrors({});
    setError(null);
    setCorrecting(true);
  }

  async function release() {
    if (!dose) return;
    setBusy(true);
    try {
      await routineApi.release(dose.taskId);
      onChanged('Reserva liberada.');
      onClose();
    } catch (failure) {
      setError(failureMessage(failure));
      setBusy(false);
    }
  }

  const back = (
    <button type="button" className="care-btn is-primary" onClick={() => close()}>
      {backLabel}
    </button>
  );
  let heading = 'Dose';
  let body: ReactNode = null;
  let foot: ReactNode = null;

  if (dose) {
    const record = dose.record;
    const open = dose.status !== 'done' && dose.status !== 'skipped' && dose.status !== 'cancelled';
    const delay = open ? lateText(dose.date, dose.time) : '';
    const today = houseNow().slice(0, 10);
    // Depois de registrada, vale o que foi dado (FR-018), não o cadastro de agora.
    const med = record && !correcting ? record.snapshot : dose.medication;
    const context = (
      <>
        <div className="md-who2">
          {dose.resident.photo ? (
            <img className="md-photo" src={dose.resident.photo} alt="" />
          ) : (
            <span className="md-photo" aria-hidden="true">
              {initials(dose.resident.name)}
            </span>
          )}
          <strong>{dose.resident.name}</strong>
          <span>
            {dose.resident.room && `Acomodação ${dose.resident.room} · `}
            previsto {dose.date === today ? '' : `em ${brDate(dose.date)} `}às {dose.time}
            {delay && (
              <>
                {' · '}
                <b className="md-delay">{delay}</b>
              </>
            )}
          </span>
        </div>
        <div className="md-medcard">
          <strong>{title(med)}</strong>
          <div className="md-ln">
            <span>
              {/* 020: o texto da dose variável já começa por "Dose" (print 02a). */}
              Dose <b>{med.dose.replace(/^Dose (?=variável)/, '')}</b>
            </span>
            <span>
              Via <b>{routeLabel(med.route)}</b>
            </span>
            <span>{formLabel(med.form)}</span>
          </div>
          {(!record || correcting) && <DoseRule rule={dose.medication.doseRule} />}
          {dose.medication.guidance && (
            <div className="md-ln">
              <span className="md-guide">
                <Icon name="alert" small /> {dose.medication.guidance}
              </span>
            </div>
          )}
        </div>
      </>
    );
    const form = (
      <>
        <fieldset className="md-yn" aria-describedby={errors.choice ? `${id}-ce` : undefined}>
          <legend>Administrou?</legend>
          {(
            [
              ['yes', 'Sim', 'check'],
              ['no', 'Não', 'x'],
            ] as const
          ).map(([value, label, icon]) => (
            <label key={value} className="md-yn-opt">
              <input
                type="radio"
                name={`${id}-yn`}
                checked={choice === value}
                onChange={() => {
                  setChoice(value);
                  setErrors({});
                  renew();
                }}
              />
              <Icon name={icon} />
              {label}
            </label>
          ))}
        </fieldset>
        {errors.choice && (
          <span className="care-ferr" id={`${id}-ce`}>
            {errors.choice}
          </span>
        )}
        {choice === 'yes' && variableUnit !== null && (
          <AppliedField
            id={`${id}-a`}
            unit={variableUnit}
            value={applied}
            error={errors.applied}
            onChange={(value) => {
              setApplied(value);
              setErrors({});
              renew();
            }}
          />
        )}
        {choice === 'no' && (
          <ReasonChips
            value={reason}
            error={errors.reason}
            errorId={`${id}-re`}
            onChange={(value) => {
              setReason(value);
              setErrors({});
              renew();
            }}
          />
        )}
        <div className="care-q">
          <label htmlFor={`${id}-n`}>
            Observação{' '}
            {choice === 'no' ? (
              <span className="care-req">*</span>
            ) : (
              <span className="care-opt">(opcional)</span>
            )}
          </label>
          <textarea
            id={`${id}-n`}
            rows={3}
            maxLength={500}
            value={note}
            placeholder={
              choice === 'no'
                ? 'Conte o que aconteceu. Ex.: internada desde ontem à noite'
                : variableUnit !== null
                  ? 'Ex.: glicemia 172 mg/dL às 06:55'
                  : 'Ex.: tomou com suco'
            }
            aria-invalid={errors.note ? true : undefined}
            aria-describedby={errors.note ? `${id}-ne` : `${id}-h`}
            onChange={(e) => {
              setNote(e.target.value);
              setErrors({});
              renew();
            }}
          />
          {errors.note && (
            <span className="care-ferr" id={`${id}-ne`}>
              {errors.note}
            </span>
          )}
        </div>
        <p className="md-hint" id={`${id}-h`}>
          Quem registra e o horário são gravados automaticamente.
        </p>
      </>
    );

    if (correcting) {
      heading = 'Corrigir dose';
      body = (
        <>
          {context}
          <p className="md-info">
            <Icon name="info" small />
            <span>O registro anterior fica no histórico, com o nome e o horário de quem fez.</span>
          </p>
          {form}
        </>
      );
      foot = (
        <>
          <button
            type="button"
            className="care-btn is-ghost"
            onClick={() => {
              setCorrecting(false);
              setErrors({});
              setError(null);
            }}
          >
            Cancelar
          </button>
          <button type="button" className="care-btn is-primary" disabled={busy} onClick={save}>
            Salvar correção
          </button>
        </>
      );
    } else if (record) {
      heading = 'Registro da dose';
      body = (
        <>
          {context}
          <div className={`md-result ${record.outcome === 'given' ? 'is-ok' : 'is-no'}`}>
            <strong>
              <Icon name={record.outcome === 'given' ? 'check' : 'x'} small /> {outcomeText(record)}
            </strong>
            <span>
              Registrado por {record.by.name} em {brMoment(record.at)}
              {record.corrected && ' (corrigido)'}
            </span>
            {record.note && <p>{record.note}</p>}
          </div>
          {dose.previous.length > 0 && (
            <div>
              <h3 className="md-prev-t">Registros anteriores</h3>
              <ul className="md-hist">
                {dose.previous.map((item) => (
                  <li key={item.id}>
                    <time dateTime={item.at}>{brMoment(item.at)}</time>
                    <span>
                      {outcomeText(item)} · {item.by.name}
                      {item.note && ` · ${item.note}`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      );
      foot = (
        <>
          {dose.permissions.canCorrect && (
            <button type="button" className="care-btn" onClick={() => startCorrection(record)}>
              <Icon name="edit" small />
              Corrigir
            </button>
          )}
          {back}
        </>
      );
    } else if (dose.permissions.canRecord) {
      heading = 'Registrar dose';
      body = (
        <>
          {context}
          {form}
        </>
      );
      foot = (
        <>
          <button type="button" className="care-btn is-ghost" onClick={() => close()}>
            Cancelar
          </button>
          <button type="button" className="care-btn is-primary" disabled={busy} onClick={save}>
            Salvar
          </button>
        </>
      );
    } else {
      let notice: ReactNode;
      if (dose.status === 'cancelled') {
        notice = 'Dose cancelada: nenhum registro foi feito.';
      } else if (!dose.permissions.mayRecord) {
        notice = `${NURSE_ONLY_TEXT}.`;
      } else if (dose.status === 'in_progress' && !dose.mine) {
        notice = `Em atendimento por ${dose.holder?.name}. O registro fica indisponível para outra pessoa enquanto a reserva estiver ativa (expira com 15 min sem atividade).`;
      } else if (dose.date > today) {
        notice = 'O registro só abre no dia do atendimento.';
      } else {
        notice = 'O prazo para registrar este horário terminou.';
      }
      body = (
        <>
          {context}
          <p className="md-note">
            <Icon
              name={!dose.permissions.mayRecord || dose.status === 'in_progress' ? 'lock' : 'info'}
              small
            />
            <span>{notice}</span>
          </p>
        </>
      );
      foot = (
        <>
          {dose.permissions.canRelease && !dose.mine && (
            <button type="button" className="care-btn" disabled={busy} onClick={release}>
              Liberar a reserva
            </button>
          )}
          {back}
        </>
      );
    }
  }

  return (
    <SheetShell
      boxRef={box}
      heading={heading}
      busy={dose === null && !error}
      onClose={() => close()}
      foot={foot || error ? (foot ?? back) : null}
    >
      {dose === null && !error && <p role="status">Abrindo a dose…</p>}
      {body}
      <div aria-live="assertive">
        {error && (
          <p className="care-notice is-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </SheetShell>
  );
}
