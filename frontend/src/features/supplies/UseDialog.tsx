// "Registrar material" (018, US2, print 03): janela no PC, folha de baixo no celular (a casca da
// medicação). Já vem com o material da última troca do residente, quantidade 1 e a hora de agora
// (FR-010). O cuidador lança de hoje ou de ontem; gestor e enfermeiro, de qualquer dia passado
// (FR-009). Reenviar o mesmo conteúdo repete o `requestId` (FR-008).

import { useEffect, useId, useRef, useState } from 'react';
import { initials } from '../access/menu';
import { CareApiError, newRequestId } from '../care/api';
import { houseNow } from '../care/assignments/schedule';
import { SheetShell } from '../medication/SheetShell';
import { suppliesApi } from './api';
import { brl, previousDay } from './format';
import { failureMessage, fieldMessage } from './messages';
import type { TabView } from './types';

const QUANTITY_MAX = 99;

export function UseDialog({
  residentId,
  residentName,
  photo,
  view,
  onClose,
}: {
  residentId: string;
  residentName: string;
  photo?: string | null;
  /** A aba já carregada (escolhas, sugestão e permissões); sem ela, a janela pede ao abrir. */
  view?: TabView | null;
  /** Sem mensagem: cancelou. Com mensagem: gravou. */
  onClose: (message?: string) => void;
}) {
  const id = useId();
  const now = useRef(houseNow()).current;
  const today = now.slice(0, 10);
  const [tab, setTab] = useState<TabView | null>(view ?? null);
  const [itemId, setItemId] = useState<string | null>(view?.suggested ?? null);
  const [quantity, setQuantity] = useState(1);
  const [day, setDay] = useState(today);
  const [time, setTime] = useState(now.slice(11, 16));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const save = useRef<{ key: string; requestId: string } | null>(null);

  useEffect(() => {
    if (view) return;
    let alive = true;
    suppliesApi
      .tab(residentId)
      .then((loaded) => {
        if (!alive) return;
        setTab(loaded);
        setItemId((chosen) => chosen ?? loaded.suggested);
      })
      .catch((failure) => alive && setError(failureMessage(failure)));
    return () => {
      alive = false;
    };
  }, [residentId, view]);

  const choices = tab?.choices ?? [];
  const senior = tab?.permissions.canBackdate ?? false;
  const first = residentName.trim().split(/\s+/)[0] ?? residentName;
  const suggested = tab?.suggested && tab.suggested === itemId;

  async function confirm() {
    const local: Record<string, string> = {};
    if (!itemId) local.item = 'Escolha o material.';
    if (!/^\d{2}:\d{2}$/.test(time) || !day) local.when = 'Informe o horário da troca.';
    setFields(local);
    setError(null);
    if (!itemId || Object.keys(local).length > 0) return;
    const body = { itemId, quantity, usedAt: `${day}T${time}` };
    const key = JSON.stringify(body);
    if (save.current?.key !== key) save.current = { key, requestId: newRequestId() };
    setBusy(true);
    try {
      const { use } = await suppliesApi.record(residentId, { ...body, requestId: save.current.requestId });
      onClose(`Uso registrado: ${use.item.name} · ${use.quantity}.`);
    } catch (failure) {
      if (failure instanceof CareApiError && failure.code === 'invalid-field') {
        const field = failure.field === 'itemId' ? 'item' : failure.field === 'quantity' ? 'quantity' : 'when';
        setFields({ [field]: fieldMessage(failure.field, failure.reason) });
      } else {
        setError(failureMessage(failure));
        if (failure instanceof CareApiError && failure.code === 'item-inactive') {
          // O material saiu das escolhas enquanto a janela estava aberta: a lista atualiza.
          suppliesApi.tab(residentId).then(setTab, () => undefined);
          setItemId(null);
        }
      }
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
      heading="Registrar material"
      busy={!tab && !error}
      onClose={() => onClose()}
      foot={
        <>
          <button type="button" className="care-btn" onClick={() => onClose()}>
            Cancelar
          </button>
          <button
            type="button"
            className="care-btn is-primary"
            disabled={busy || !tab || choices.length === 0}
            onClick={() => void confirm()}
          >
            Salvar
          </button>
        </>
      }
    >
      <div className="sp-who">
        <span className="sp-who-photo" aria-hidden="true">
          {photo ? <img src={photo} alt="" /> : initials(residentName)}
        </span>
        <strong>{residentName}</strong>
      </div>
      {!tab && !error && <p role="status">Carregando os materiais…</p>}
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
