// Observação no popup do atendimento (012 + 013). Mostra a observação que vale e, para gestor e
// enfermeiro antes de concluir, edita a observação só deste horário (protótipo aprovado
// .docs/prototipos/rotina-compacta/, capturas 05 a 09). O texto em edição fica só na memória.

import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { APP_ICON, AppIcon } from '../../access/icons';
import { newRequestId } from '../api';
import { CareApiError } from '../api';
import { CARE_ICON } from '../icons';
import { routineApi } from './api';
import { dayLabel, errorMessage, momentLabel } from './messages';
import type { TaskDetail } from './types';

const LIMIT = 500;

export function TaskNoteBox({
  task,
  onSaved,
}: {
  task: TaskDetail;
  /** O servidor devolveu o atendimento atualizado (a página recarrega o dia ao fechar). */
  onSaved: (task: TaskDetail, notice: string) => void;
}) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const focusOpener = useRef(false);
  const requestIds = useRef<Record<string, string>>({});

  // Associação com observação: a deste horário a substitui; sem, a deste horário é a única.
  const fromAssignment = task.taskNote ? task.taskNote.replaces : task.notes !== null;
  const canEdit = task.permissions.canEditNote;

  useEffect(() => {
    if (editing) field.current?.focus();
  }, [editing]);

  useEffect(() => {
    if (!editing && focusOpener.current) {
      focusOpener.current = false;
      opener.current?.focus();
    }
  });

  if (task.status === 'cancelled') return null;
  if (!task.notes && !canEdit && !editing) return null;

  function open() {
    setText(task.notes ?? '');
    setError(null);
    setStatus(null);
    setEditing(true);
  }

  function cancel() {
    focusOpener.current = true;
    setEditing(false);
    setError(null);
  }

  async function save() {
    const clean = text.split(/\s+/).filter(Boolean).join(' ');
    if (clean.length > LIMIT) {
      setError(`Use no máximo ${LIMIT} caracteres.`);
      return;
    }
    // Mesmo texto na mesma versão reusa o id (reenvio sem gravar duas vezes).
    const key = `${task.noteVersion}:${clean}`;
    requestIds.current[key] ??= newRequestId();
    setBusy(true);
    setError(null);
    try {
      const { task: saved } = await routineApi.note(
        task.id,
        requestIds.current[key],
        task.noteVersion,
        clean || null,
      );
      const notice = saved.taskNote
        ? 'Observação deste horário salva.'
        : saved.notes
          ? 'Volta a valer a observação do cuidado.'
          : 'Observação removida.';
      focusOpener.current = true;
      setEditing(false);
      setStatus(notice);
      onSaved(saved, notice);
    } catch (failure) {
      if (failure instanceof CareApiError && failure.code === 'task-changed') {
        // Outra pessoa mudou antes: atualiza o que está por trás e mantém o que foi digitado.
        try {
          const { task: current } = await routineApi.task(task.id);
          onSaved(current, '');
        } catch {
          // sem rede: o aviso abaixo basta
        }
        setError(
          'Outra pessoa mudou esta observação enquanto você editava. Confira o texto atual e salve de novo.',
        );
      } else {
        setError(errorMessage(failure));
      }
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation(); // fecha só o editor, não o popup
      cancel();
    }
  }

  if (editing) {
    return (
      <div className="rt-obs-edit">
        <div className="care-q">
          <label htmlFor={`${id}-t`}>
            Observação só deste horário <span className="care-opt">(opcional)</span>
          </label>
          <textarea
            ref={field}
            id={`${id}-t`}
            rows={3}
            value={text}
            maxLength={LIMIT * 2}
            aria-describedby={`${id}-h${error ? ` ${id}-e` : ''}`}
            aria-invalid={error ? true : undefined}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <small id={`${id}-h`} className="care-help">
            Vale só para {dayLabel(task.date)} às {task.time}. Os outros horários continuam com{' '}
            {fromAssignment ? 'a observação do cuidado' : 'nenhuma observação'}.
            {fromAssignment && ' Deixe vazio para voltar à do cuidado.'}
          </small>
          {error && (
            <p id={`${id}-e`} className="care-ferr" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="rt-obs-acts">
          <button type="button" className="care-btn" disabled={busy} onClick={cancel}>
            Cancelar
          </button>
          <button type="button" className="care-btn is-primary" disabled={busy} onClick={save}>
            Salvar observação
          </button>
        </div>
      </div>
    );
  }

  if (!task.notes) {
    return (
      <>
        <button
          ref={opener}
          type="button"
          className="care-btn is-small rt-obs-add"
          onClick={open}
        >
          <AppIcon d={CARE_ICON.plus} size={16} />
          Adicionar observação para este horário
        </button>
        {status && (
          <p className="care-help" role="status">
            {status}
          </p>
        )}
      </>
    );
  }

  const own = task.taskNote;
  return (
    <div className="rt-obs" role="note">
      <AppIcon d={APP_ICON.clipboard} size={18} />
      <div className="rt-obs-body">
        <strong className="rt-obs-t">
          {own ? 'Observação deste horário' : 'Observações do cuidado'}
        </strong>
        <p className="rt-obs-x">{task.notes}</p>
        {own && (
          <span className="rt-obs-meta">
            Só neste horário · {own.by.name} às {momentLabel(own.at, task.date)}
            {own.replaces && ' · substitui a observação do cuidado'}
          </span>
        )}
        {status && (
          <span className="rt-obs-meta" role="status">
            {status}
          </span>
        )}
      </div>
      {canEdit && (
        <button
          ref={opener}
          type="button"
          className="care-btn is-small rt-obs-btn"
          aria-label="Editar a observação deste horário"
          onClick={open}
        >
          <AppIcon d={CARE_ICON.edit} size={16} />
          Editar
        </button>
      )}
    </div>
  );
}
