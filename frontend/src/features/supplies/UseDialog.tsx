// "Registrar material" (018, US2, print 03): janela no PC, folha de baixo no celular (a casca da
// medicação). Já vem com o material da última troca do residente, quantidade 1 e a hora de agora
// (FR-010). O cuidador lança de hoje ou de ontem; gestor e enfermeiro, de qualquer dia passado
// (FR-009). Reenviar o mesmo conteúdo repete o `requestId` (FR-008).
// Com `use`, a mesma janela corrige um uso (print 05, FR-013 e FR-014): vem preenchida, envia só o
// que mudou e tem "Anular este uso"; o registro anterior fica guardado no servidor.
// Sem `residentId` (atalho da Rotina, US5, print 04), a janela começa pela escolha do residente
// entre os ativos; o material sugerido acompanha o residente escolhido.

import { useEffect, useId, useRef, useState } from 'react';
import { initials } from '../access/menu';
import { CareApiError, newRequestId } from '../care/api';
import { houseNow } from '../care/assignments/schedule';
import { residentsApi } from '../residents/api';
import { SheetShell } from '../medication/SheetShell';
import { suppliesApi } from './api';
import { brl, moment, previousDay } from './format';
import { failureMessage, fieldMessage } from './messages';
import type { Choice, TabView, UseView } from './types';
import '../../styles/supplies.css';

const QUANTITY_MAX = 99;

export function UseDialog({
  residentId,
  residentName,
  photo,
  view,
  use,
  onClose,
  onStale,
}: {
  /** Sem ele, a janela pede o residente (atalho da Rotina). */
  residentId?: string;
  residentName?: string;
  photo?: string | null;
  /** A aba já carregada (escolhas, sugestão e permissões); sem ela, a janela pede ao abrir. */
  view?: TabView | null;
  /** Corrigir este uso em vez de registrar um novo. */
  use?: UseView;
  /** Sem mensagem: cancelou. Com mensagem: gravou. */
  onClose: (message?: string) => void;
  /** O uso mudou noutro lugar (corrigido, anulado ou prazo vencido): a aba relê. */
  onStale?: () => void;
}) {
  const id = useId();
  const now = useRef(houseNow()).current;
  const today = now.slice(0, 10);
  const picking = !residentId;
  const [chosen, setChosen] = useState('');
  const [people, setPeople] = useState<Array<{ id: string; name: string; room?: string }> | null>(null);
  const target = residentId ?? chosen;
  const [tab, setTab] = useState<TabView | null>(view ?? null);
  const [itemId, setItemId] = useState<string | null>(use ? use.itemId : (view?.suggested ?? null));
  const [quantity, setQuantity] = useState(use?.quantity ?? 1);
  const [day, setDay] = useState(use ? use.usedAt.slice(0, 10) : today);
  const [time, setTime] = useState(use ? use.usedAt.slice(11, 16) : now.slice(11, 16));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const save = useRef<{ key: string; requestId: string } | null>(null);
  const voiding = useRef<{ key: string; requestId: string } | null>(null);

  useEffect(() => {
    if (!picking) return;
    let alive = true;
    residentsApi
      .list()
      .then(({ residents }) => {
        if (!alive) return;
        setPeople(residents.map(({ id: rid, name, room }) => ({ id: rid, name, room })));
      })
      .catch((failure) => alive && setError(failureMessage(failure)));
    return () => {
      alive = false;
    };
  }, [picking]);

  useEffect(() => {
    if (view || !target) return;
    let alive = true;
    setTab(null);
    suppliesApi
      .tab(target)
      .then((loaded) => {
        if (!alive) return;
        setTab(loaded);
        // Outro residente: a sugestão passa a ser a dele.
        setItemId((current) => (picking ? loaded.suggested : (current ?? loaded.suggested)));
      })
      .catch((failure) => alive && setError(failureMessage(failure)));
    return () => {
      alive = false;
    };
  }, [target, view, picking]);

  // Na correção, o material do uso continua na lista mesmo se ficou indisponível depois.
  const active = tab?.choices ?? [];
  const choices: Choice[] =
    use && tab && !active.some((choice) => choice.id === use.itemId)
      ? [...active, { id: use.itemId, ...use.item }]
      : active;
  const senior = tab?.permissions.canBackdate ?? false;
  const shownName = residentName ?? tab?.resident.name ?? '';
  const first = shownName.trim().split(/\s+/)[0] ?? shownName;
  const suggested = !use && tab?.suggested && tab.suggested === itemId;

  function requestId(ref: typeof save, key: string): string {
    if (ref.current?.key !== key) ref.current = { key, requestId: newRequestId() };
    return ref.current.requestId;
  }

  function failed(failure: unknown) {
    if (failure instanceof CareApiError && failure.code === 'invalid-field') {
      const field = failure.field === 'itemId' ? 'item' : failure.field === 'quantity' ? 'quantity' : 'when';
      setFields({ [field]: fieldMessage(failure.field, failure.reason) });
      return;
    }
    setError(failureMessage(failure));
    if (failure instanceof CareApiError && failure.code === 'item-inactive') {
      // O material saiu das escolhas enquanto a janela estava aberta: a lista atualiza.
      suppliesApi.tab(target).then(setTab, () => undefined);
      setItemId(use ? use.itemId : null);
    }
    if (
      failure instanceof CareApiError &&
      ['use-changed', 'window-closed', 'not-found'].includes(failure.code)
    ) {
      onStale?.();
    }
  }

  async function correct(current: UseView, usedAt: string) {
    const body: { itemId?: string; quantity?: number; usedAt?: string } = {};
    if (itemId && itemId !== current.itemId) body.itemId = itemId;
    if (quantity !== current.quantity) body.quantity = quantity;
    if (usedAt !== current.usedAt.slice(0, 16)) body.usedAt = usedAt;
    if (Object.keys(body).length === 0) {
      onClose('Nada mudou.');
      return;
    }
    setBusy(true);
    try {
      await suppliesApi.correct(current.id, { ...body, requestId: requestId(save, JSON.stringify(body)) });
      onClose('Correção salva. O registro anterior fica no histórico.');
    } catch (failure) {
      failed(failure);
      setBusy(false);
    }
  }

  async function annul(current: UseView) {
    const body = { reason: reason.trim() || null };
    setError(null);
    setBusy(true);
    try {
      await suppliesApi.void(current.id, { ...body, requestId: requestId(voiding, JSON.stringify(body)) });
      onClose('Uso anulado.');
    } catch (failure) {
      failed(failure);
      setBusy(false);
    }
  }

  async function confirm() {
    const local: Record<string, string> = {};
    if (!target) local.resident = 'Escolha o residente.';
    if (target && !itemId) local.item = 'Escolha o material.';
    if (!/^\d{2}:\d{2}$/.test(time) || !day) local.when = 'Informe o horário da troca.';
    setFields(local);
    setError(null);
    if (!target || !itemId || Object.keys(local).length > 0) return;
    if (use) {
      await correct(use, `${day}T${time}`);
      return;
    }
    const body = { itemId, quantity, usedAt: `${day}T${time}` };
    setBusy(true);
    try {
      const { use: saved } = await suppliesApi.record(target, {
        ...body,
        requestId: requestId(save, JSON.stringify(body)),
      });
      onClose(`Uso registrado: ${saved.item.name} · ${saved.quantity}.`);
    } catch (failure) {
      failed(failure);
      setBusy(false);
    }
  }

  const fieldError = (key: string) =>
    fields[key] ? (
      <p className="care-error" id={`${id}-${key}-err`}>
        {fields[key]}
      </p>
    ) : null;

  return (
    <SheetShell
      heading={use ? `Corrigir uso das ${use.usedAt.slice(11, 16)}` : 'Registrar material'}
      busy={Boolean(target) && !tab && !error}
      onClose={() => onClose()}
      foot={
        <>
          <button type="button" className="care-btn" onClick={() => onClose()}>
            Cancelar
          </button>
          <button
            type="button"
            className="care-btn is-primary"
            disabled={busy || (Boolean(target) && (!tab || choices.length === 0))}
            onClick={() => void confirm()}
          >
            {use ? 'Salvar correção' : 'Salvar'}
          </button>
        </>
      }
    >
      {use && (
        <p className="sp-hint">
          Registrado por {use.by.name} em {moment(use.recordedAt)}. O registro anterior fica no
          histórico.
        </p>
      )}
      {picking ? (
        <div className="care-field">
          <label htmlFor={`${id}-res`}>
            Residente <span className="care-req">*</span>
          </label>
          <select
            id={`${id}-res`}
            value={chosen}
            disabled={!people}
            aria-invalid={fields.resident ? true : undefined}
            aria-describedby={fields.resident ? `${id}-resident-err` : undefined}
            onChange={(event) => {
              setChosen(event.target.value);
              setFields({});
              setError(null);
            }}
          >
            <option value="">{people ? 'Escolha o residente' : 'Carregando os residentes…'}</option>
            {people?.map((person) => (
              <option key={person.id} value={person.id}>
                {person.room ? `${person.name} · Acomodação ${person.room}` : person.name}
              </option>
            ))}
          </select>
          {fieldError('resident')}
        </div>
      ) : (
        <div className="sp-who">
          <span className="sp-who-photo" aria-hidden="true">
            {photo ? <img src={photo} alt="" /> : initials(shownName)}
          </span>
          <strong>{shownName}</strong>
        </div>
      )}
      {target && !tab && !error && <p role="status">Carregando os materiais…</p>}
      {tab && choices.length === 0 && (
        <p className="sp-hint">
          Nenhum material disponível. Peça ao gestor ou ao enfermeiro para cadastrar em Materiais.
        </p>
      )}
      {tab && choices.length > 0 && (
        <>
          <fieldset
            className="sp-choose"
            aria-describedby={fields.item ? `${id}-item-err` : undefined}
          >
            <legend>
              Material <span className="care-req">*</span>
            </legend>
            <div className="sp-chips">
              {choices.map((choice) => (
                <label key={choice.id}>
                  <input
                    type="radio"
                    name={`${id}-item`}
                    value={choice.id}
                    checked={itemId === choice.id}
                    onChange={() => setItemId(choice.id)}
                  />
                  <span>
                    {choice.name}
                    {choice.priceCents !== undefined && ` · ${brl(choice.priceCents)}`}
                  </span>
                </label>
              ))}
            </div>
            {suggested && (
              <small className="sp-hint">Já escolhido: o material da última troca de {first}.</small>
            )}
            {fieldError('item')}
          </fieldset>
          <div className="sp-g2">
            <div className="care-field">
              <span className="sp-label" id={`${id}-q`}>
                Quantidade
              </span>
              <fieldset className="sp-stepper" aria-labelledby={`${id}-q`}>
                <button
                  type="button"
                  aria-label="Menos um"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                >
                  −
                </button>
                <output aria-live="polite">{quantity}</output>
                <button
                  type="button"
                  aria-label="Mais um"
                  disabled={quantity >= QUANTITY_MAX}
                  onClick={() => setQuantity((value) => Math.min(QUANTITY_MAX, value + 1))}
                >
                  +
                </button>
              </fieldset>
              {fieldError('quantity')}
            </div>
            <div className="care-field">
              <label htmlFor={`${id}-time`}>Quando</label>
              <input
                id={`${id}-time`}
                type="time"
                value={time}
                aria-invalid={fields.when ? true : undefined}
                aria-describedby={[`${id}-time-hint`, fields.when ? `${id}-when-err` : '']
                  .filter(Boolean)
                  .join(' ')}
                onChange={(event) => setTime(event.target.value)}
              />
              <small id={`${id}-time-hint`}>
                {senior ? 'Agora. Mude se a troca foi antes.' : 'Agora. Mude se a troca foi antes (até ontem).'}
              </small>
              {fieldError('when')}
            </div>
          </div>
          <div className="care-field sp-day">
            <label htmlFor={`${id}-day`}>Dia</label>
            {senior ? (
              <input
                id={`${id}-day`}
                type="date"
                value={day}
                max={today}
                onChange={(event) => setDay(event.target.value)}
              />
            ) : (
              <select id={`${id}-day`} value={day} onChange={(event) => setDay(event.target.value)}>
                <option value={today}>Hoje</option>
                <option value={previousDay(today)}>Ontem</option>
              </select>
            )}
          </div>
          {use && (
            <details className="sp-void">
              <summary>Anular este uso</summary>
              <div className="care-field">
                <label htmlFor={`${id}-why`}>
                  Motivo <span className="care-opt">(opcional)</span>
                </label>
                <input
                  id={`${id}-why`}
                  maxLength={200}
                  value={reason}
                  placeholder="Ex.: lançado em duplicidade"
                  onChange={(event) => setReason(event.target.value)}
                />
              </div>
              <button
                type="button"
                className="care-btn is-small is-danger"
                disabled={busy}
                onClick={() => void annul(use)}
              >
                Anular uso
              </button>
            </details>
          )}
        </>
      )}
      {error && (
        <div className="care-notice is-error" role="alert">
          <p>{error}</p>
        </div>
      )}
    </SheetShell>
  );
}
