// Incluir atividade (US9) e pausar a Rotina de todos (US8), sobre o `ActionDialog` da 011.

import { useEffect, useId, useRef, useState } from 'react';
import { APP_ICON, AppIcon } from '../../access/icons';
import { ActionDialog } from '../ActionDialog';
import { CareApiError, newRequestId } from '../api';
import { routineApi } from './api';
import { errorMessage, fieldMessage } from './messages';
import { parseReason, parseTitle, RecordError } from './record';
import type { RoutineOptions, TaskDetail, When } from './types';

const FREE = '__livre__';

export function AddDialog({
  today,
  now,
  onClose,
  onAdded,
  onAddedLate,
}: {
  today: string;
  now: string; // HH:MM local, para o texto de "Agora"
  onClose: () => void;
  /** Incluída: "Agora" abre o registro (SC-009); "Mais tarde" só avisa. */
  onAdded: (task: TaskDetail, openNow: boolean) => void;
  /** A resposta chegou com a janela já fechada: só avisa, sem mexer no que estiver aberto. */
  onAddedLate: (task: TaskDetail) => void;
}) {
  const id = useId();
  const [options, setOptions] = useState<RoutineOptions | null>(null);
  const [resident, setResident] = useState('');
  const [what, setWhat] = useState('');
  const [title, setTitle] = useState('');
  const [later, setLater] = useState(false);
  const [date, setDate] = useState(today);
  const [time, setTime] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sent = useRef<{ key: string; id: string } | null>(null);
  // Fechada antes da resposta: a atividade fica incluída, mas o registro não abre sozinho.
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false; // StrictMode monta duas vezes
    return () => {
      gone.current = true;
    };
  }, []);

  useEffect(() => {
    routineApi
      .options()
      .then((found) => {
        setOptions(found);
        setResident(found.residents[0]?.id ?? '');
        setWhat(found.templates[0]?.id ?? FREE);
      })
      .catch((failure) => setError(errorMessage(failure)));
  }, []);

  async function submit() {
    const found: Record<string, string> = {};
    let chosen: { templateId: string } | { title: string } = { templateId: what };
    if (what === FREE) {
      try {
        chosen = { title: parseTitle(title) };
      } catch (failure) {
        if (failure instanceof RecordError) found.title = fieldMessage(failure.reason);
      }
    }
    if (later && !date) found.date = fieldMessage('required');
    if (later && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) found.time = fieldMessage('invalid-time');
    setErrors(found);
    if (Object.keys(found).length) return;
    const when: When = later ? { date, time } : 'now';
    const key = JSON.stringify([resident, chosen, when]);
    if (sent.current?.key !== key) sent.current = { key, id: newRequestId() };
    setBusy(true);
    setError(null);
    try {
      const { task } = await routineApi.add(sent.current.id, resident, chosen, when);
      if (gone.current) {
        // "Agora" já nasce reservada para quem incluiu: sem popup, o horário fica livre.
        if (!later) await routineApi.leave(task.id).catch(() => undefined);
        onAddedLate(task);
        return;
      }
      onAdded(task, !later);
    } catch (failure) {
      if (gone.current) return;
      if (failure instanceof CareApiError && failure.code === 'invalid-field') {
        const field = (failure.field ?? '').replace(/^when\./, '');
        setErrors({ [field === 'template' ? 'what' : field]: fieldMessage(failure.reason) });
      }
      setError(errorMessage(failure));
    } finally {
      if (!gone.current) setBusy(false);
    }
  }

  return (
    <ActionDialog
      title="Incluir atividade"
      confirm={later ? 'Incluir na Rotina' : 'Incluir e registrar'}
      busy={busy || options === null}
      error={error}
      onConfirm={submit}
      onClose={onClose}
    >
      <p className="care-help">
        Para algo fora do agendamento. Aparece na Rotina com a marca <strong>Pontual</strong>.
      </p>
      {options && (
        <div className="rt-addform">
          <div className="care-q">
            <label htmlFor={`${id}-r`}>Residente</label>
            <select id={`${id}-r`} value={resident} onChange={(e) => setResident(e.target.value)}>
              {options.residents.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className="care-q">
            <label htmlFor={`${id}-c`}>O que vai ser feito</label>
            <select id={`${id}-c`} value={what} onChange={(e) => setWhat(e.target.value)}>
              <optgroup label="Cuidados do catálogo">
                {options.templates.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Sem modelo">
                <option value={FREE}>Atividade livre (escrever o título)</option>
              </optgroup>
            </select>
          </div>
          {what === FREE && (
            <div className="care-q">
              <label htmlFor={`${id}-t`}>Título da atividade</label>
              <input
                type="text"
                id={`${id}-t`}
                value={title}
                maxLength={100}
                aria-invalid={errors.title ? true : undefined}
                onChange={(e) => setTitle(e.target.value)}
              />
              {errors.title && <span className="care-ferr">{errors.title}</span>}
            </div>
          )}
          <fieldset className="rt-when">
            <legend>Quando</legend>
            <div className="rt-seg">
              <label>
                <input type="radio" name={`${id}-w`} checked={!later} onChange={() => setLater(false)} />
                <span>Agora</span>
              </label>
              <label>
                <input type="radio" name={`${id}-w`} checked={later} onChange={() => setLater(true)} />
                <span>Mais tarde</span>
              </label>
            </div>
          </fieldset>
          {later ? (
            <div className="rt-g2">
              <div className="care-q">
                <label htmlFor={`${id}-d`}>Data</label>
                <input
                  id={`${id}-d`}
                  type="date"
                  value={date}
                  min={today}
                  aria-invalid={errors.date ? true : undefined}
                  onChange={(e) => setDate(e.target.value)}
                />
                {errors.date && <span className="care-ferr">{errors.date}</span>}
              </div>
              <div className="care-q">
                <label htmlFor={`${id}-h`}>Horário</label>
                <input
                  id={`${id}-h`}
                  type="time"
                  value={time}
                  aria-invalid={errors.time ? true : undefined}
                  onChange={(e) => setTime(e.target.value)}
                />
                {errors.time && <span className="care-ferr">{errors.time}</span>}
              </div>
            </div>
          ) : (
            <p className="rt-info">
              <AppIcon d={APP_ICON.lock} size={18} />
              <span>"Agora" cria o horário de {now} já reservado para você e abre o registro.</span>
            </p>
          )}
        </div>
      )}
    </ActionDialog>
  );
}

export function PauseDialog({
  today,
  onClose,
  onDone,
}: {
  today: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const id = useId();
  const [reason, setReason] = useState('');
  const [resumeOn, setResumeOn] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sent = useRef<{ key: string; id: string } | null>(null);

  async function submit() {
    let clean = '';
    try {
      clean = parseReason(reason);
    } catch (failure) {
      if (failure instanceof RecordError) {
        setErrors({ reason: fieldMessage(failure.reason) });
        return;
      }
    }
    if (resumeOn && resumeOn <= today) {
      setErrors({ resumeOn: 'Escolha uma data depois de hoje.' });
      return;
    }
    setErrors({});
    const key = JSON.stringify([clean, resumeOn]);
    if (sent.current?.key !== key) sent.current = { key, id: newRequestId() };
    setBusy(true);
    setError(null);
    try {
      await routineApi.pause(sent.current.id, clean, resumeOn || null);
      onDone();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ActionDialog
      title="Pausar a Rotina de todos?"
      confirm="Pausar a Rotina"
      busy={busy}
      error={error}
      onConfirm={submit}
      onClose={onClose}
    >
      <p>
        A partir de agora, nenhum horário novo entra na Rotina, de nenhum residente. Os horários
        pendentes de hoje depois de agora ficam <strong>Cancelados</strong>.
      </p>
      <p>
        Os registros já feitos, os atendimentos em andamento e as associações de cada residente não
        mudam. Atividades pontuais continuam possíveis.
      </p>
      <div className="care-q">
        <label htmlFor={`${id}-r`}>
          Motivo <span className="care-req">*</span>
        </label>
        <input
          type="text"
          id={`${id}-r`}
          value={reason}
          maxLength={200}
          aria-invalid={errors.reason ? true : undefined}
          onChange={(e) => setReason(e.target.value)}
        />
        {errors.reason && <span className="care-ferr">{errors.reason}</span>}
      </div>
      <div className="care-q">
        <label htmlFor={`${id}-d`}>
          Retomar em <span className="care-opt">(opcional)</span>
        </label>
        <input
          id={`${id}-d`}
          type="date"
          value={resumeOn}
          aria-invalid={errors.resumeOn ? true : undefined}
          aria-describedby={`${id}-dh`}
          onChange={(e) => setResumeOn(e.target.value)}
        />
        <small id={`${id}-dh`} className="care-help">
          Sem data, a Rotina fica pausada até alguém retomar. Com data, volta sozinha à 00:00 desse
          dia.
        </small>
        {errors.resumeOn && <span className="care-ferr">{errors.resumeOn}</span>}
      </div>
    </ActionDialog>
  );
}
