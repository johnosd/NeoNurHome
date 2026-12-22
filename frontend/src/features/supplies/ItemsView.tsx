// Materiais › Cadastro (018, US1, print 08). Uma linha por material com só o ícone de editar
// (D-012); indisponíveis ficam no fim, acinzentados. No celular, "Cadastrar material" é a bolinha "+".

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APP_ICON, AppIcon } from '../access/icons';
import { handleUnauthenticated } from '../access/useSession';
import { newRequestId } from '../care/api';
import { ActionDialog } from '../care/ActionDialog';
import { CARE_ICON } from '../care/icons';
import { useMobile } from '../residents/mobile';
import { suppliesApi } from './api';
import { brl } from './format';
import { ItemDialog } from './ItemDialog';
import { ItemHistoryDialog } from './ItemHistoryDialog';
import { failureMessage } from './messages';
import type { ItemView } from './types';

type Dialog =
  | { kind: 'new' }
  | { kind: 'edit' | 'history' | 'delete'; item: ItemView };

type State =
  | { status: 'loading' }
  | { status: 'ready'; items: ItemView[] }
  | { status: 'error'; message: string };

/** Disponíveis primeiro; dentro de cada grupo, a ordem do servidor (por nome). */
export function ordered(items: ItemView[]): ItemView[] {
  return [...items.filter((item) => item.active), ...items.filter((item) => !item.active)];
}

export function ItemsView({
  creating,
  onCreatingChange,
}: {
  /** "Cadastrar material" do cabeçalho (PC) abre a mesma janela da bolinha. */
  creating: boolean;
  onCreatingChange: (open: boolean) => void;
}) {
  const mobile = useMobile();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const fab = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const load = useCallback(async () => {
    try {
      const { items } = await suppliesApi.items();
      setState({ status: 'ready', items });
    } catch (error) {
      if (handleUnauthenticated(error)) return;
      setState({ status: 'error', message: failureMessage(error) });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (creating) {
      opener.current = document.activeElement as HTMLElement | null;
      setDialog({ kind: 'new' });
    }
  }, [creating]);

  const items = state.status === 'ready' ? state.items : [];
  const categories = useMemo(
    () => [...new Set(items.map((item) => item.category))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [items],
  );

  function open(next: Dialog) {
    opener.current = document.activeElement as HTMLElement | null;
    setDeleteError(null);
    setDialog(next);
  }

  function close() {
    setDialog(null);
    onCreatingChange(false);
    // O foco volta a quem abriu a janela (o lápis da linha, a bolinha ou o botão do cabeçalho).
    const back = opener.current;
    requestAnimationFrame(() => (back?.isConnected ? back : fab.current)?.focus());
  }

  async function saved(_item: ItemView | null, message: string) {
    close();
    setNotice(message);
    await load();
  }

  async function remove(item: ItemView) {
    if (busy) return;
    setBusy(true);
    setDeleteError(null);
    try {
      await suppliesApi.remove(item.id, newRequestId(), item.version);
      setBusy(false);
      setDialog(null);
      onCreatingChange(false);
      setNotice(`${item.name}: material excluído.`);
      await load();
    } catch (error) {
      if (handleUnauthenticated(error)) return;
      setDeleteError(failureMessage(error));
      setBusy(false);
    }
  }

  return (
    <>
      {state.status === 'loading' && <p role="status">Carregando os materiais…</p>}
      {state.status === 'error' && (
        <div className="care-empty">
          <h2>Não foi possível abrir os materiais</h2>
          <p role="alert">{state.message}</p>
          <button type="button" className="care-btn" onClick={() => void load()}>
            Tentar novamente
          </button>
        </div>
      )}
      <div aria-live="polite">{notice && <p className="care-notice">{notice}</p>}</div>
      {state.status === 'ready' &&
        (items.length === 0 ? (
          <div className="care-empty">
            <h2>Nenhum material cadastrado</h2>
            <p>Cadastre as fraldas e os outros materiais usados com os residentes, com o preço.</p>
          </div>
        ) : (
          <ul className="sp-itl" aria-label="Materiais cadastrados">
            {ordered(items).map((item) => (
              <li key={item.id} className={item.active ? undefined : 'is-off'}>
                <span>
                  <strong>{item.name}</strong>
                  <small>
                    {[item.code, item.category, `por ${item.unit}`, brl(item.priceCents)]
                      .filter(Boolean)
                      .join(' · ')}
                    {!item.active && (
                      <>
                        {' · '}
                        <span className="sp-pill">Indisponível</span>
                      </>
                    )}
                  </small>
                </span>
                <button
                  type="button"
                  className="care-iconbtn"
                  aria-label={`Editar ${item.name}`}
                  title="Editar"
                  onClick={() => open({ kind: 'edit', item })}
                >
                  <AppIcon d={CARE_ICON.edit} />
                </button>
              </li>
            ))}
          </ul>
        ))}
      {state.status === 'ready' && (
        <p className="sp-hint sp-foot">
          Mudar o preço vale dali em diante: os usos já registrados guardam o preço do dia. Material
          já usado não se exclui, só fica indisponível.
        </p>
      )}
      {mobile && state.status === 'ready' && (
        <button
          ref={fab}
          type="button"
          className="sp-fab"
          aria-label="Cadastrar material"
          onClick={() => open({ kind: 'new' })}
        >
          <AppIcon d={APP_ICON.plus} />
        </button>
      )}

      {(dialog?.kind === 'new' || dialog?.kind === 'edit') && (
        <ItemDialog
          key={dialog.kind === 'edit' ? dialog.item.id : 'new'}
          current={dialog.kind === 'edit' ? dialog.item : undefined}
          categories={categories}
          onClose={close}
          onSaved={(item, message) => void saved(item, message)}
          onStale={() => void load()}
          onHistory={(item) => setDialog({ kind: 'history', item })}
          onDelete={(item) => {
            setDeleteError(null);
            setDialog({ kind: 'delete', item });
          }}
        />
      )}
      {dialog?.kind === 'history' && (
        <ItemHistoryDialog item={dialog.item} onClose={() => setDialog({ kind: 'edit', item: dialog.item })} />
      )}
      {dialog?.kind === 'delete' && (
        <ActionDialog
          title="Excluir material?"
          confirm="Excluir"
          cancel="Voltar"
          danger
          busy={busy}
          error={deleteError}
          onConfirm={() => void remove(dialog.item)}
          onClose={() => setDialog({ kind: 'edit', item: dialog.item })}
        >
          <p>
            <strong>{dialog.item.name}</strong> sai do cadastro. Só dá para excluir um material que
            nunca foi usado; se já foi, deixe-o indisponível.
          </p>
        </ActionDialog>
      )}
    </>
  );
}
