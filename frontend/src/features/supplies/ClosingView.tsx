// Materiais › Fechamento do mês (018, US3, prints 06 e 07). Filtros (mês, categoria, material,
// residente), quatro números, a tabela por residente e material com manhã, tarde e noite (PC) ou os
// cartões por residente (celular, outro DOM), e o dia a dia. É consulta: não fecha nem bloqueia o mês.

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { handleUnauthenticated } from '../access/useSession';
import { houseNow } from '../care/assignments/schedule';
import { residentsApi } from '../residents/api';
import { useMobile } from '../residents/mobile';
import { suppliesApi } from './api';
import { DayDialog } from './DayDialog';
import { brl, monthLabel, quantityText, recentMonths } from './format';
import { failureMessage } from './messages';
import type { Amount, ClosingFilters, ClosingRow, ClosingView as Closing } from './types';

type State =
  | { status: 'loading' }
  | { status: 'ready'; closing: Closing }
  | { status: 'error'; message: string };

type Option = { id: string; name: string };

const PERIODS = [
  ['morning', 'Manhã', '07h–12h'],
  ['afternoon', 'Tarde', '12h–19h'],
  ['night', 'Noite', '19h–07h'],
] as const;

/** Linhas agrupadas por residente (cartões do celular), na ordem que o servidor mandou. */
export function byResident(rows: ClosingRow[]): Array<{ id: string; name: string; rows: ClosingRow[] }> {
  const groups = new Map<string, { id: string; name: string; rows: ClosingRow[] }>();
  for (const row of rows) {
    const group = groups.get(row.residentId) ?? { id: row.residentId, name: row.residentName, rows: [] };
    group.rows.push(row);
    groups.set(row.residentId, group);
  }
  return [...groups.values()];
}

/** Cabeçalho do dia no dia a dia: `Hoje, 12/12` ou `11/12`. */
export function dayLabel(date: string, today: string): string {
  const short = `${date.slice(8, 10)}/${date.slice(5, 7)}`;
  return date === today ? `Hoje, ${short}` : short;
}

function Cell({ amount }: { amount: Amount }) {
  if (!amount.quantity) return <>—</>;
  return (
    <>
      {amount.quantity}
      <small>{brl(amount.valueCents)}</small>
    </>
  );
}

export function ClosingView() {
  const id = useId();
  const mobile = useMobile();
  const current = houseNow().slice(0, 7);
  const today = houseNow().slice(0, 10);
  const [month, setMonth] = useState(current);
  const [category, setCategory] = useState('');
  const [item, setItem] = useState('');
  const [resident, setResident] = useState('');
  const [state, setState] = useState<State>({ status: 'loading' });
  const [items, setItems] = useState<Option[]>([]);
  const [residents, setResidents] = useState<Option[]>([]);
  const [day, setDay] = useState<string | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  const filters = useMemo<ClosingFilters>(
    () => ({ category: category || undefined, item: item || undefined, resident: resident || undefined }),
    [category, item, resident],
  );

  const load = useCallback(async () => {
    try {
      setState({ status: 'ready', closing: await suppliesApi.closing(month, filters) });
    } catch (error) {
      if (handleUnauthenticated(error)) return;
      setState({ status: 'error', message: failureMessage(error) });
    }
  }, [month, filters]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    // As escolhas dos filtros: todos os materiais (também os indisponíveis, que contam no mês) e os
    // residentes ativos. Sem elas, os filtros ficam só com "Todos".
    suppliesApi.items().then(
      ({ items: found }) => setItems(found.map(({ id: itemId, name }) => ({ id: itemId, name }))),
      () => undefined,
    );
    residentsApi.list().then(
      ({ residents: found }) => setResidents(found.map(({ id: residentId, name }) => ({ id: residentId, name }))),
      () => undefined,
    );
  }, []);

  const closing = state.status === 'ready' ? state.closing : null;
  const categories = closing ? [...new Set([...closing.categories, ...(category ? [category] : [])])] : [];
  const residentCount = closing ? new Set(closing.rows.map((row) => row.residentId)).size : 0;
  const itemCount = closing ? new Set(closing.rows.map((row) => row.itemId)).size : 0;
  const filtered = Boolean(category || item || resident);

  return (
    <>
      <div className="sp-filters">
        <div className="care-field">
          <label htmlFor={`${id}-month`}>Mês</label>
          <select id={`${id}-month`} value={month} onChange={(event) => setMonth(event.target.value)}>
            {recentMonths(current).map((value) => (
              <option key={value} value={value}>
                {monthLabel(value)}
              </option>
            ))}
          </select>
        </div>
        <div className="care-field">
          <label htmlFor={`${id}-cat`}>Categoria</label>
          <select id={`${id}-cat`} value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">Todas</option>
            {categories.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <div className="care-field">
          <label htmlFor={`${id}-item`}>Material</label>
          <select id={`${id}-item`} value={item} onChange={(event) => setItem(event.target.value)}>
            <option value="">Todos</option>
            {items.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        </div>
        <div className="care-field">
          <label htmlFor={`${id}-res`}>Residente</label>
          <select id={`${id}-res`} value={resident} onChange={(event) => setResident(event.target.value)}>
            <option value="">Todos</option>
            {residents.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {state.status === 'loading' && <p role="status">Carregando o fechamento…</p>}
      {state.status === 'error' && (
        <div className="care-empty">
          <p role="alert">{state.message}</p>
          <button type="button" className="care-btn" onClick={() => void load()}>
            Tentar novamente
          </button>
        </div>
      )}

      {closing && (
        <>
          <dl className="sp-kpis">
            <div>
              <dt>Unidades no mês</dt>
              <dd>{closing.totals.total.quantity}</dd>
            </div>
            <div>
              <dt>Valor no mês</dt>
              <dd>{brl(closing.totals.total.valueCents)}</dd>
            </div>
            <div>
              <dt>Residentes</dt>
              <dd>{residentCount}</dd>
            </div>
            <div>
              <dt>Materiais usados</dt>
              <dd>{itemCount}</dd>
            </div>
          </dl>

          {closing.rows.length === 0 ? (
            <p className="sp-hint">
              {filtered
                ? `Nenhum uso em ${monthLabel(closing.month).toLowerCase()} com estes filtros.`
                : 'Nenhum uso neste mês.'}
            </p>
          ) : mobile ? (
            <ul className="sp-rcards" aria-label="Fechamento por residente">
              {byResident(closing.rows).map((group) => (
                <li key={group.id}>
                  <h3>{group.name}</h3>
                  {group.rows.map((row) => (
                    <div key={row.itemId} className="sp-rcard-ln">
                      <span>
                        {row.itemName}
                        <span className="sp-per">
                          <span>Manhã {row.morning.quantity}</span>
                          <span>Tarde {row.afternoon.quantity}</span>
                          <span>Noite {row.night.quantity}</span>
                        </span>
                      </span>
                      <span className="sp-rcard-tot">
                        <b>{row.total.quantity}</b>
                        {brl(row.total.valueCents)}
                      </span>
                    </div>
                  ))}
                </li>
              ))}
            </ul>
          ) : (
            <div className="sp-cl-wrap">
              <table className="sp-cl">
                <caption className="care-sr">
                  Fechamento de {monthLabel(closing.month).toLowerCase()} por residente e material
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Residente</th>
                    <th scope="col">Material</th>
                    {PERIODS.map(([key, label, hours]) => (
                      <th key={key} scope="col" className="is-num">
                        {label}
                        <small>{hours}</small>
                      </th>
                    ))}
                    <th scope="col" className="is-num">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {closing.rows.map((row) => (
                    <tr key={`${row.residentId}-${row.itemId}`}>
                      <td>{row.residentName}</td>
                      <td>{row.itemName}</td>
                      {PERIODS.map(([key]) => (
                        <td key={key} className="is-num">
                          <Cell amount={row[key]} />
                        </td>
                      ))}
                      <td className="is-num is-total">
                        <Cell amount={row.total} />
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" colSpan={2}>
                      Total da casa
                    </th>
                    {PERIODS.map(([key]) => (
                      <td key={key} className="is-num">
                        {closing.totals[key].quantity}
                      </td>
                    ))}
                    <td className="is-num is-total">
                      <Cell amount={closing.totals.total} />
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <p className="sp-hint sp-foot">
            Cada uso conta no dia e no período em que foi feito (uma troca às 02h do dia 1º conta no mês
            novo). O valor é o preço do dia de cada uso. É uma consulta: não fecha nem bloqueia o mês.
          </p>

          {closing.byDay.length > 0 && (
            <>
              <h2 className="sp-sech">Dia a dia</h2>
              <ul className="sp-dayl">
                {closing.byDay.map((entry) => (
                  <li key={entry.date}>
                    <button
                      type="button"
                      onClick={(event) => {
                        opener.current = event.currentTarget;
                        setDay(entry.date);
                      }}
                    >
                      <span>{dayLabel(entry.date, today)}</span>
                      <b>
                        {quantityText(entry.quantity, 'unidade')} · {brl(entry.valueCents)}
                      </b>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {day && (
        <DayDialog
          date={day}
          filters={filters}
          onClose={() => {
            setDay(null);
            requestAnimationFrame(() => opener.current?.focus());
          }}
        />
      )}
    </>
  );
}
