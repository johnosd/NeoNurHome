// Dose "se necessário" (017, US3; prints 03 e 13): registrar pela aba, com o horário (padrão:
// agora, até 24 h para trás) e o motivo, sem bloqueio pelo intervalo (FR-021). O mesmo popup
// corrige um registro, aberto pela grade do mês.

import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { initials } from '../access/menu';
import { CareApiError, newRequestId } from '../care/api';
import { houseNow } from '../care/assignments/schedule';
import { medicationApi } from './api';
import { ago, brMoment, brShort, parseAmount, routeLabel, title, when } from './format';
import { Icon } from './icons';
import { failureMessage, fieldMessage } from './messages';
import { AppliedField, DoseRule, ReasonChips } from './OutcomeFields';
import { SheetShell } from './SheetShell';
import type { AdministrationView, MedicationView } from './types';

export interface SheetResident {
  name: string;
  photo: string | null;
  room: string | null;
}

/** O dia anterior a `YYYY-MM-DD`. */
function previousDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

export function PrnDialog({
  med,
  record,
  doseUnit,
  resident,
  onClose,
  onSaved,
}: {
  /** Registro novo: o medicamento da aba. */
  med?: MedicationView;
  /** Correção: o registro vigente. */
  record?: AdministrationView;
  /** 020: unidade da dose variável na correção aberta pela grade. */
  doseUnit?: string | null;
  resident: SheetResident;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [time, setTime] = useState(() => (record ? record.givenAt : houseNow()).slice(11, 16));
  const [touched, setTouched] = useState(false);
  const [given, setGiven] = useState(record ? record.outcome === 'given' : true);
  const [note, setNote] = useState(record?.note ?? '');
  const [applied, setApplied] = useState(record?.applied?.amount.replace('.', ',') ?? '');
  const [reason, setReason] = useState<string | null>(record?.reason ?? null);
  const [errors, setErrors] = useState<{ time?: string; applied?: string; reason?: string; note?: string }>({});
  const unit = med ? (med.doseVariable ? (med.doseUnit ?? '') : null) : (doseUnit ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const requestIds = useRef<Record<string, string>>({});

  useEffect(() => {
    box.current?.querySelector<HTMLElement>('input, textarea')?.focus();
  }, []);

  const what = record ? record.snapshot : (med as MedicationView);
  const now = houseNow();
  // Horário "maior que o de agora" só pode ser de ontem: a janela é de 24 h (FR-021).
  const yesterday = !record && touched && time > now.slice(11, 16);

  /** Sem mexer no campo, o servidor usa o "agora" dele (ou mantém o do registro). */
  function givenAt(): string | undefined {
    if (!touched || !time) return undefined;
    if (record) return `${record.givenAt.slice(0, 10)}T${time}`;
    const clock = houseNow();
    const today = clock.slice(0, 10);
    return `${time > clock.slice(11, 16) ? previousDay(today) : today}T${time}`;
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const text = note.trim();
    if (!time) return setErrors({ time: 'Informe o horário.' });
    const amount = given && unit !== null ? parseAmount(applied) : null;
    if (given && unit !== null && !amount) {
      return setErrors({
        applied: applied.trim()
          ? 'Informe um número maior que zero, com até 2 casas decimais.'
          : `Informe a dose aplicada, em ${unit}.`,
      });
    }
    if (!given && !reason) return setErrors({ reason: 'Escolha o motivo.' });
    if (!text) return setErrors({ note: 'Conte o motivo ou o que observou.' });
    setErrors({});
    setError(null);
    setBusy(true);
    const at = givenAt();
    const content = {
      note: text,
      ...(record ? { administered: given } : {}),
      ...(at ? { givenAt: at } : {}),
      ...(amount ? { appliedDose: amount } : {}),
      ...(given ? {} : { reason }),
    };
    const key = JSON.stringify(content);
    requestIds.current[key] ??= newRequestId();
    const body = { requestId: requestIds.current[key], ...content };
    try {
      if (record) await medicationApi.correct(record.id, body);
      else await medicationApi.prn((med as MedicationView).id, body);
      onSaved(record ? 'Correção salva.' : 'Dose registrada.');
    } catch (failure) {
      if (failure instanceof CareApiError && failure.code === 'invalid-field') {
        const field =
          failure.field === 'appliedDose'
            ? 'applied'
            : failure.field === 'reason'
              ? 'reason'
              : failure.field === 'note'
                ? 'note'
                : 'time';
        setErrors({ [field]: fieldMessage(failure.reason) });
        setError('Confira o campo marcado.');
      } else {
        setError(failureMessage(failure));
      }
      setBusy(false);
    }
  }

  const last = med?.lastDose;

  return (
    <SheetShell
      boxRef={box}
      heading={record ? 'Corrigir dose (se necessário)' : 'Registrar dose (se necessário)'}
      onClose={onClose}
      foot={
        <>
          <button type="button" className="care-btn is-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" form={`${id}-f`} className="care-btn is-primary" disabled={busy}>
            {record ? 'Salvar correção' : 'Registrar dose'}
          </button>
        </>
      }
    >
      <div className="md-who2">
        {resident.photo ? (
          <img className="md-photo" src={resident.photo} alt="" />
        ) : (
          <span className="md-photo" aria-hidden="true">
            {initials(resident.name)}
          </span>
        )}
        <strong>{resident.name}</strong>
        <span>{resident.room ? `Acomodação ${resident.room}` : ''}</span>
      </div>
      <div className="md-medcard">
        <strong>{title(what)}</strong>
        <div className="md-ln">
          <span>
            Dose <b>{what.dose}</b>
          </span>
          <span>
            Via <b>{routeLabel(what.route)}</b>
          </span>
        </div>
        <DoseRule rule={med?.doseRule} />
        {med?.prnWhen && (
          <div className="md-ln">
            <span>
              <b>Quando usar:</b> {med.prnWhen}
            </span>
          </div>
        )}
        {med?.prnLimit && (
          <div className="md-ln">
            <span>
              <b>Intervalo informado:</b> {med.prnLimit}
            </span>
          </div>
        )}
      </div>
      {record ? (
        <p className="md-info">
          <Icon name="info" small />
          <span>
            Registrado por {record.by.name} em {brMoment(record.at)}. O registro anterior fica no histórico.
          </span>
        </p>
      ) : (
        <p className="md-warn">
          <Icon name="clock" small />
          <span>
            {last
              ? `Última dose ${when(last.at)} por ${last.by.name} (${ago(last.at)}). `
              : 'Nenhuma dose registrada ainda. '}
            Doses hoje: {med?.dosesToday ?? 0}.
          </span>
        </p>
      )}
      <form id={`${id}-f`} className="md-prnform" noValidate onSubmit={save}>
        {record && (
          <fieldset className="md-yn">
            <legend>Administrou?</legend>
            {(
              [
                [true, 'Sim', 'check'],
                [false, 'Não', 'x'],
              ] as const
            ).map(([value, label, icon]) => (
              <label key={label} className="md-yn-opt">
                <input type="radio" name={`${id}-yn`} checked={given === value} onChange={() => setGiven(value)} />
                <Icon name={icon} />
                {label}
              </label>
            ))}
          </fieldset>
        )}
        <div className="care-q">
          <label htmlFor={`${id}-at`}>
            Horário em que deu <span className="care-req">*</span>
          </label>
          <input
            id={`${id}-at`}
            type="time"
            value={time}
            aria-invalid={errors.time ? true : undefined}
            aria-describedby={errors.time ? `${id}-te` : undefined}
            onChange={(e) => {
              setTime(e.target.value);
              setTouched(true);
              setErrors({});
            }}
          />
          {yesterday && (
            <span className="md-hint">
              Conta como ontem, {brShort(previousDay(now.slice(0, 10)))} às {time}.
            </span>
          )}
          {errors.time && (
            <span className="care-ferr" id={`${id}-te`}>
              {errors.time}
            </span>
          )}
        </div>
        {given && unit !== null && (
          <AppliedField
            id={`${id}-a`}
            unit={unit}
            value={applied}
            error={errors.applied}
            onChange={(value) => {
              setApplied(value);
              setErrors({});
            }}
          />
        )}
        {!given && (
          <ReasonChips
            value={reason}
            error={errors.reason}
            errorId={`${id}-re`}
            onChange={(value) => {
              setReason(value);
              setErrors({});
            }}
          />
        )}
        <div className="care-q">
          <label htmlFor={`${id}-n`}>
            {given ? 'Motivo e observação' : 'Observação'} <span className="care-req">*</span>
          </label>
          <textarea
            id={`${id}-n`}
            rows={3}
            maxLength={500}
            value={note}
            placeholder="Ex.: temperatura 38,1 °C; queixa de dor de cabeça"
            aria-invalid={errors.note ? true : undefined}
            aria-describedby={errors.note ? `${id}-ne` : undefined}
            onChange={(e) => {
              setNote(e.target.value);
              setErrors({});
            }}
          />
          {errors.note && (
            <span className="care-ferr" id={`${id}-ne`}>
              {errors.note}
            </span>
          )}
        </div>
      </form>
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