// Cadastrar ou editar um material (018, US1, prints 09 e 10). Gestor e enfermeiro. Na edição, a
// chave "Disponível para uso", o preço anterior, o histórico e a exclusão ficam dentro da janela
// (D-012: a linha da lista tem só o ícone de editar).

import { useEffect, useId, useRef, useState } from 'react';
import { CareApiError, newRequestId } from '../care/api';
import { ActionDialog } from '../care/ActionDialog';
import { suppliesApi } from './api';
import {
  brl,
  CATEGORY_MAX,
  CODE_MAX,
  momentDate,
  NAME_MAX,
  parsePrice,
  priceInput,
  UNIT_MAX,
} from './format';
import { failureMessage, fieldMessage, ITEM_FIELD } from './messages';
import type { ItemFields, ItemView } from './types';

type Previous = { cents: number; until: string; by: string };

/** Último reajuste do preço, lido do histórico (o mais recente vem primeiro). */
async function previousPrice(id: string): Promise<Previous | null> {
  const { events } = await suppliesApi.history(id);
  for (const event of events) {
    const change = event.changes?.priceCents;
    if (change && typeof change.before === 'number') {
      return { cents: change.before, until: momentDate(event.at), by: event.by.name };
    }
  }
  return null;
}

export function ItemDialog({
  current,
  categories,
  onClose,
  onSaved,
  onStale,
  onHistory,
  onDelete,
}: {
  current?: ItemView;
  categories: string[];
  onClose: () => void;
  onSaved: (item: ItemView | null, message: string) => void;
  /** O material mudou noutro lugar: a lista recarrega. */
  onStale: () => void;
  onHistory: (item: ItemView) => void;
  onDelete: (item: ItemView) => void;
}) {
  const id = useId();
  const [name, setName] = useState(current?.name ?? '');
  const [code, setCode] = useState(current?.code ?? '');
  const [category, setCategory] = useState(current?.category ?? '');
  const [unit, setUnit] = useState(current?.unit ?? 'unidade');
  const [price, setPrice] = useState(current ? priceInput(current.priceCents) : '');
  const [active, setActive] = useState(current?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [previous, setPrevious] = useState<Previous | null>(null);
  // Um id por intenção: reenviar os mesmos dados não duplica (o servidor devolve o mesmo resultado).
  const save = useRef<{ key: string; requestId: string } | null>(null);
  const toggle = useRef<{ key: string; requestId: string } | null>(null);

  useEffect(() => {
    if (!current) return;
    let alive = true;
    previousPrice(current.id)
      .then((found) => alive && setPrevious(found))
      .catch(() => undefined); // o preço anterior é só informação: sem ele a janela continua
    return () => {
      alive = false;
    };
  }, [current]);

  function requestId(ref: typeof save, key: string): string {
    if (ref.current?.key !== key) ref.current = { key, requestId: newRequestId() };
    return ref.current.requestId;
  }

  async function confirm() {
    const cents = parsePrice(price);
    const local: Record<string, string> = {};
    if (!name.trim()) local.name = 'Preencha este campo.';
    if (!category.trim()) local.category = 'Preencha este campo.';
    if (!unit.trim()) local.unit = 'Preencha este campo.';
    if (cents === null) local.price = 'Informe o preço em reais, de 0,00 a 9.999,99. Ex.: 2,60';
    setFields(local);
    setError(null);
    if (cents === null || Object.keys(local).length > 0) return;
    const body: ItemFields = {
      name: name.trim(),
      code: code.trim() || null,
      category: category.trim(),
      unit: unit.trim(),
      priceCents: cents,
    };
    setBusy(true);
    try {
      if (!current) {
        const { item } = await suppliesApi.create(requestId(save, JSON.stringify(body)), body);
        onSaved(item, `${item.name}: material cadastrado.`);
        return;
      }
      let item = current;
      const changed =
        body.name !== current.name ||
        body.code !== (current.code ?? null) ||
        body.category !== current.category ||
        body.unit !== current.unit ||
        body.priceCents !== current.priceCents;
      if (changed) {
        const key = JSON.stringify({ ...body, version: current.version });
        ({ item } = await suppliesApi.update(current.id, requestId(save, key), current.version, body));
      }
      if (active !== item.active) {
        const key = JSON.stringify({ active, version: item.version });
        ({ item } = await suppliesApi.setActive(item.id, requestId(toggle, key), item.version, active));
      }
      onSaved(
        item,
        item === current ? `${current.name}: nada mudou.` : `${item.name}: material salvo.`,
      );
    } catch (failure) {
      if (failure instanceof CareApiError && failure.code === 'invalid-field' && failure.field) {
        setFields({
          [ITEM_FIELD[failure.field] ?? failure.field]: fieldMessage(failure.field, failure.reason),
        });
      } else if (failure instanceof CareApiError && failure.code === 'item-name-taken') {
        setFields({ name: failureMessage(failure) });
      } else if (failure instanceof CareApiError && failure.code === 'item-code-taken') {
        setFields({ code: failureMessage(failure) });
      } else {
        const outdated =
          failure instanceof CareApiError &&
          (failure.code === 'item-changed' || failure.code === 'not-found');
        if (outdated) onStale();
        setStale(outdated);
        setError(failureMessage(failure));
      }
      setBusy(false);
    }
  }

  const invalid = (key: string) => (fields[key] ? true : undefined);
  const describe = (key: string, hint?: string) =>
    [fields[key] ? `${id}-${key}-err` : null, hint ?? null].filter(Boolean).join(' ') || undefined;
  const fieldError = (key: string) =>
    fields[key] ? (
      <p className="care-error" id={`${id}-${key}-err`}>
        {fields[key]}
      </p>
    ) : null;

  return (
    <ActionDialog
      title={current ? 'Editar material' : 'Cadastrar material'}
      confirm="Salvar"
      busy={busy}
      error={error}
      onConfirm={() => void confirm()}
      onClose={onClose}
      onReload={stale ? onClose : undefined}
    >
      <div className="sp-form">
        <div className="care-field">
          <label htmlFor={`${id}-name`}>
            Nome <span className="care-req">*</span>
          </label>
          <input
            id={`${id}-name`}
            maxLength={NAME_MAX}
            value={name}
            placeholder="Ex.: Fralda geriátrica M"
            aria-invalid={invalid('name')}
            aria-describedby={describe('name', `${id}-name-hint`)}
            onChange={(event) => setName(event.target.value)}
          />
          <small id={`${id}-name-hint`}>Cada tipo ou tamanho é um material.</small>
          {fieldError('name')}
        </div>
        <div className="care-field">
          <label htmlFor={`${id}-code`}>
            Código <span className="care-opt">(opcional)</span>
          </label>
          <input
            id={`${id}-code`}
            maxLength={CODE_MAX}
            value={code}
            placeholder="Ex.: FRD-G-01"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={invalid('code')}
            aria-describedby={describe('code', `${id}-code-hint`)}
            onChange={(event) => setCode(event.target.value)}
          />
          <small id={`${id}-code-hint`}>
            O código do item no seu sistema de compras ou no fornecedor. Ajuda a ligar com um ERP no
            futuro.
          </small>
          {fieldError('code')}
        </div>
        <div className="sp-g2">
          <div className="care-field">
            <label htmlFor={`${id}-category`}>
              Categoria <span className="care-req">*</span>
            </label>
            <input
              id={`${id}-category`}
              list={`${id}-categories`}
              maxLength={CATEGORY_MAX}
              value={category}
              placeholder="Ex.: Fraldas"
              aria-invalid={invalid('category')}
              aria-describedby={describe('category')}
              onChange={(event) => setCategory(event.target.value)}
            />
            <datalist id={`${id}-categories`}>
              {categories.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
            {fieldError('category')}
          </div>
          <div className="care-field">
            <label htmlFor={`${id}-unit`}>
              Unidade <span className="care-req">*</span>
            </label>
            <input
              id={`${id}-unit`}
              maxLength={UNIT_MAX}
              value={unit}
              placeholder="Ex.: unidade, par, pacote"
              aria-invalid={invalid('unit')}
              aria-describedby={describe('unit')}
              onChange={(event) => setUnit(event.target.value)}
            />
            {fieldError('unit')}
          </div>
        </div>
        <div className="care-field">
          <label htmlFor={`${id}-price`}>
            Preço por unidade <span className="care-req">*</span>
          </label>
          <input
            id={`${id}-price`}
            inputMode="decimal"
            autoComplete="off"
            value={price}
            placeholder="0,00"
            aria-invalid={invalid('price')}
            aria-describedby={describe('price', `${id}-price-hint`)}
            onChange={(event) => setPrice(event.target.value)}
          />
          <small id={`${id}-price-hint`}>
            Em reais. Pode ser 0,00.
            {current && ' Mudar o preço vale dali em diante; os usos já registrados não mudam.'}
          </small>
          {fieldError('price')}
        </div>
        {current && (
          <>
            <label className="sp-sw">
              <input
                type="checkbox"
                checked={active}
                onChange={(event) => setActive(event.target.checked)}
              />
              <span className="sp-sw-track" aria-hidden="true" />
              <span>
                <strong className="sp-sw-title">Disponível para uso</strong>
                <small className="sp-sw-text">
                  Desligado, sai das escolhas; os usos antigos continuam no fechamento.
                </small>
              </span>
            </label>
            <p className="sp-hint">
              {previous &&
                `Preço anterior: ${brl(previous.cents)} até ${previous.until} (${previous.by}). `}
              <button type="button" className="sp-link" onClick={() => onHistory(current)}>
                Ver histórico
              </button>
            </p>
            <div className="sp-delete">
              <p className="sp-hint">
                Só se exclui um material que nunca foi usado. Já usado, ele só fica indisponível.
              </p>
              <button
                type="button"
                className="care-btn is-small is-danger"
                onClick={() => onDelete(current)}
              >
                Excluir material
              </button>
            </div>
          </>
        )}
      </div>
    </ActionDialog>
  );
}
