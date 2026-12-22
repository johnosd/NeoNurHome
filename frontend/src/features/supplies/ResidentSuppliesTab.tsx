// Aba "Materiais" do perfil do residente (018, US2, prints 01 e 02): o mês escolhido, os totais por
// material e os usos por dia, do mais recente ao mais antigo. Valores só para gestor e enfermeiro
// (o servidor nem envia as chaves de dinheiro ao cuidador, FR-022).

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { APP_ICON, AppIcon } from '../access/icons';
import { handleUnauthenticated } from '../access/useSession';
import { houseNow } from '../care/assignments/schedule';
import { CARE_ICON } from '../care/icons';
import { suppliesApi } from './api';
import { brl, dayHeading, monthLabel, PERIOD_LABEL, quantityText, recentMonths } from './format';
import { failureMessage } from './messages';
import type { TabView, UseView } from './types';
import { UseDialog } from './UseDialog';

type State =
  | { status: 'loading' }
  | { status: 'ready'; view: TabView }
  | { status: 'error'; message: string };

/** Usos agrupados pelo dia em que foram feitos, na ordem que o servidor mandou (recentes primeiro). */
export function byDay(uses: UseView[]): Array<[string, UseView[]]> {
  const groups = new Map<string, UseView[]>();
  for (const use of uses) {
    const list = groups.get(use.day) ?? [];
    list.push(use);
    groups.set(use.day, list);
  }
  return [...groups];
}

export function ResidentSuppliesTab({
  residentId,
  residentName,
  photo,
  refresh = 0,
  onLoaded,
  onRecord,
}: {
  residentId: string;
  residentName: string;
  photo?: string | null;
  /** Muda quando um uso foi registrado pela ação rápida: a aba recarrega. */
  refresh?: number;
  onLoaded?: (view: TabView) => void;
  /** PC: o botão "Registrar material" fica no cabeçalho da aba (como "Cadastrar medicamento"). */
  onRecord?: (opener: HTMLElement) => void;
}) {
  const id = useId();
  const current = houseNow().slice(0, 7);
  const today = houseNow().slice(0, 10);
  const [month, setMonth] = useState(current);
  const [state, setState] = useState<State>({ status: 'loading' });
  const [fixing, setFixing] = useState<UseView | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  const load = useCallback(async () => {
    try {
      const view = await suppliesApi.tab(residentId, month);
      setState({ status: 'ready', view });
      onLoaded?.(view);
    } catch (error) {
      if (handleUnauthenticated(error)) return;
      setState({ status: 'error', message: failureMessage(error) });
    }
  }, [residentId, month, onLoaded]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `refresh` só pede outra leitura.
  useEffect(() => {
    void load();
  }, [load, refresh]);

  const first = residentName.trim().split(/\s+/)[0] ?? residentName;
  const view = state.status === 'ready' ? state.view : null;
  const values = view?.permissions.canSeeValues ?? false;

  return (
    <section className="care-panel sp-tab" aria-labelledby={`${id}-t`}>
      <div className="care-panel-head sp-tab-head">
        <div>
          <h2 id={`${id}-t`} className="care-panel-title">
            Materiais
          </h2>
          <p className="care-panel-sub">
            Fraldas e outros materiais usados por {first}.
            {values && ' Valores pelo preço do dia de cada uso.'}
          </p>
        </div>
        <div className="sp-tab-acts">
          <div className="care-field sp-month">
            <label htmlFor={`${id}-m`}>Mês</label>
            <select id={`${id}-m`} value={month} onChange={(event) => setMonth(event.target.value)}>
              {recentMonths(current).map((item) => (
                <option key={item} value={item}>
                  {monthLabel(item)}
                </option>
              ))}
            </select>
          </div>
          {onRecord && (
            <button
              type="button"
              className="care-btn is-primary"
              onClick={(event) => onRecord(event.currentTarget)}
            >
              <AppIcon d={APP_ICON.plus} />
              Registrar material
            </button>
          )}
        </div>
      </div>
      {state.status === 'loading' && <p role="status">Carregando os materiais…</p>}
      {state.status === 'error' && (
        <div className="care-empty">
          <p role="alert">{state.message}</p>
          <button type="button" className="care-btn" onClick={() => void load()}>
            Tentar novamente
          </button>
        </div>
      )}
      <div aria-live="polite">{notice && <p className="care-notice">{notice}</p>}</div>
      {view && view.uses.length === 0 && (
        <p className="sp-hint">Nenhum uso registrado em {monthLabel(view.month).toLowerCase()}.</p>
      )}
      {view && view.uses.length > 0 && (
        <>
          <h3 className="sp-sech">No mês</h3>
          <ul className="sp-tot">
            {view.totals.map((total) => (
              <li key={total.itemId}>
                <span>{total.name}</span>
                <b>
                  {quantityText(total.quantity, total.unit)}
                  {total.valueCents !== undefined && ` · ${brl(total.valueCents)}`}
                </b>
              </li>
            ))}
          </ul>
          {byDay(view.uses).map(([day, uses]) => (
            <div key={day}>
              <h3 className="sp-sech">{dayHeading(day, today)}</h3>
              <ul className="sp-uses">
                {uses.map((use) => (
                  <li key={use.id}>
                    <span className="sp-uses-t">{use.usedAt.slice(11, 16)}</span>
                    <span className="sp-uses-w">
                      <strong>
                        {use.item.name} · {use.quantity}
                      </strong>
                      <small>
                        {PERIOD_LABEL[use.period]} · por {use.by.name}
                        {use.corrected && ' · corrigido'}
                      </small>
                    </span>
                    {use.valueCents !== undefined && <span>{brl(use.valueCents)}</span>}
                    {use.canCorrect && (
                      <button
                        type="button"
                        className="care-iconbtn"
                        aria-label={`Corrigir ou anular o uso das ${use.usedAt.slice(11, 16)} (${use.item.name})`}
                        title="Corrigir ou anular"
                        onClick={(event) => {
                          opener.current = event.currentTarget;
                          setNotice(null);
                          setFixing(use);
                        }}
                      >
                        <AppIcon d={CARE_ICON.edit} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </>
      )}
      {view && (
        <p className="sp-hint sp-foot">
          {values
            ? 'Correções guardam o registro anterior e aparecem em Logs.'
            : 'Você pode corrigir os seus registros até o fim do dia seguinte.'}
        </p>
      )}
      {fixing && view && (
        <UseDialog
          residentId={residentId}
          residentName={residentName}
          photo={photo}
          view={view}
          use={fixing}
          onStale={() => void load()}
          onClose={(message) => {
            setFixing(null);
            if (message) {
              setNotice(message);
              void load();
            }
            const back = opener.current;
            requestAnimationFrame(() => (back?.isConnected ? back : null)?.focus());
          }}
        />
      )}
    </section>
  );
}
