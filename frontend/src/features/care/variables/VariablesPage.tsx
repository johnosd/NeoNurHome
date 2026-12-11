// Catálogo de variáveis (015, protótipo aprovado .docs/prototipos/variaveis-cuidado/). Gestor cria,
// edita, desativa e vê o histórico; enfermeiro só consulta; cuidador não chega aqui.

import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AppLink } from '../../access/AppLink';
import { APP_ICON, AppIcon } from '../../access/icons';
import { CATALOG_PATH } from '../../access/menu';
import { handleUnauthenticated } from '../../access/useSession';
import { formatDateTime } from '../../residents/format';
import { useMobile } from '../../residents/mobile';
import { newRequestId } from '../api';
import { normalize } from '../definition';
import { CARE_ICON } from '../icons';
import { variableMessage, variablesApi } from './api';
import type { Variable } from './types';
import { useVariables } from './useVariables';
import { VariableCard } from './VariableCard';
import { VariableForm } from './VariableForm';
import { VariableHistory } from './VariableHistory';
import { usedText, variableLine } from './variable';
import '../../../styles/care.css';
import '../../../styles/care-variables.css';

type Tab = 'on' | 'off';
type Dialog = { kind: 'new' } | { kind: 'edit' | 'history'; variable: Variable };

export function VariablesPage({ go }: { go: (path: string) => void }) {
  const id = useId();
  const mobile = useMobile();
  const [state, reload] = useVariables();
  const [tab, setTab] = useState<Tab>('on');
  const [query, setQuery] = useState('');
  const [opened, setOpened] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const tabs = useRef<Record<Tab, HTMLButtonElement | null>>({ on: null, off: null });
  const panel = useRef<HTMLDivElement>(null);

  const failed = state.status === 'error' ? state.error : null;
  useEffect(() => {
    if (failed) handleUnauthenticated(failed);
  }, [failed]);

  const variables = state.status === 'ready' ? state.variables : [];
  const canEdit = state.status === 'ready' && state.canEdit;
  const groups = useMemo(
    () => ({
      on: variables.filter((item) => item.active),
      off: variables.filter((item) => !item.active),
    }),
    [variables],
  );
  const shown = groups[tab].filter((item) => normalize(item.name).includes(normalize(query)));

  async function toggle(variable: Variable) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const { variable: saved } = await variablesApi.setActive(
        variable.code,
        newRequestId(),
        variable.version,
        !variable.active,
      );
      setNotice({
        text: saved.active
          ? `${saved.name}: reativada.`
          : `${saved.name}: desativada. Os cuidados que já a usam continuam funcionando.`,
        error: false,
      });
      setOpened(null);
      panel.current?.focus();
    } catch (error) {
      if (handleUnauthenticated(error)) return;
      setNotice({ text: variableMessage(error), error: true });
    }
    await reload();
    setBusy(false);
  }

  async function saved(variable: Variable, changed: boolean) {
    setDialog(null);
    setNotice({
      text: changed ? `${variable.name}: variável salva.` : `${variable.name}: nada mudou.`,
      error: false,
    });
    setTab(variable.active ? 'on' : 'off');
    setQuery('');
    setOpened(variable.code);
    await reload();
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next: Tab = tab === 'on' ? 'off' : 'on';
    setTab(next);
    tabs.current[next]?.focus();
  }

  return (
    <div className="care">
      <AppLink to={CATALOG_PATH} go={go} className="care-back">
        <AppIcon d={CARE_ICON.back} />
        Cuidados
      </AppLink>
      <div className="care-shead">
        <div>
          <h1 tabIndex={-1}>Variáveis</h1>
          <p className="care-lead">
            Medidas e respostas padronizadas. Uma variável tem o mesmo significado em todos os
            cuidados.
          </p>
        </div>
        {canEdit && !mobile && (
          <button
            type="button"
            className="care-btn is-primary"
            onClick={() => setDialog({ kind: 'new' })}
          >
            <AppIcon d={APP_ICON.plus} />
            Criar variável
          </button>
        )}
      </div>
      {state.status === 'loading' && <p role="status">Carregando as variáveis…</p>}
      {state.status === 'error' && (
        <div className="care-empty">
          <h2>Não foi possível abrir as variáveis</h2>
          <p role="alert">{state.message}</p>
          <button type="button" className="care-btn" onClick={() => void reload()}>
            Tentar novamente
          </button>
        </div>
      )}
      {state.status === 'ready' && (
        <>
          <p className="care-note">
            <AppIcon d={CARE_ICON.info} size={18} />
            <span>
              {canEdit
                ? 'As faixas iniciais são exemplos: valide com a equipe responsável antes do uso real.'
                : 'Só o gestor cria e altera variáveis. Faltou alguma? Use um campo livre no cuidado e peça ao gestor.'}
            </span>
          </p>
          <div className="care-findrow">
            <div className="care-field">
              <label htmlFor={`${id}-q`}>Buscar variável</label>
              <input
                id={`${id}-q`}
                type="search"
                value={query}
                placeholder="Ex.: temperatura"
                autoComplete="off"
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
          </div>
          <div className="care-seg" role="tablist" aria-label="Situação">
            {(['on', 'off'] as const).map((item) => (
              <button
                key={item}
                ref={(node) => {
                  tabs.current[item] = node;
                }}
                role="tab"
                type="button"
                id={`${id}-tab-${item}`}
                aria-selected={tab === item}
                aria-controls={`${id}-panel`}
                tabIndex={tab === item ? 0 : -1}
                onKeyDown={onTabKey}
                onClick={() => setTab(item)}
              >
                {item === 'on' ? 'Ativas' : 'Desativadas'} ({groups[item].length})
              </button>
            ))}
          </div>
          <p className="care-count" role="status">
            {shown.length} {shown.length === 1 ? 'variável' : 'variáveis'}
          </p>
          <div aria-live="polite">
            {notice && (
              <p className={`care-notice${notice.error ? ' is-error' : ''}`}>{notice.text}</p>
            )}
          </div>
          <div
            ref={panel}
            className="care-list"
            role="tabpanel"
            id={`${id}-panel`}
            aria-labelledby={`${id}-tab-${tab}`}
            tabIndex={-1}
          >
            {shown.length === 0 && (
              <div className="care-empty">
                <h2>Nenhuma variável encontrada</h2>
                <p>
                  {query.trim()
                    ? `Nada corresponde a “${query.trim()}” nesta aba.`
                    : 'Nenhuma variável nesta aba.'}
                </p>
              </div>
            )}
            {shown.map((item) => (
              <details
                key={item.code}
                className="care-acc"
                open={opened === item.code}
                onToggle={(event) => {
                  const open = event.currentTarget.open;
                  setOpened((old) => {
                    if (open) return item.code;
                    return old === item.code ? null : old;
                  });
                }}
              >
                <summary>
                  <span className="cv-title">
                    <span className="care-acc-title">{item.name}</span>
                    <small>{variableLine(item)}</small>
                  </span>
                  <span className="care-chev" aria-hidden="true">
                    <AppIcon d={CARE_ICON.down} />
                  </span>
                </summary>
                <div className="care-acc-body cv-body">
                  <VariableCard variable={item} />
                  <p className="care-meta">
                    {usedText(item.usedBy)} · Versão {item.version} · {item.updatedBy},{' '}
                    {formatDateTime(item.updatedAt)}
                  </p>
                  {canEdit && (
                    <div className="cv-acts">
                      <button
                        type="button"
                        className="care-btn is-small"
                        aria-label={`Editar ${item.name}`}
                        onClick={() => setDialog({ kind: 'edit', variable: item })}
                      >
                        <AppIcon d={CARE_ICON.edit} />
                        Editar
                      </button>
                      <button
                        type="button"
                        className="care-btn is-small"
                        aria-label={`Histórico de ${item.name}`}
                        onClick={() => setDialog({ kind: 'history', variable: item })}
                      >
                        <AppIcon d={CARE_ICON.history} />
                        Histórico
                      </button>
                      <button
                        type="button"
                        className="care-btn is-small is-ghost"
                        aria-label={`${item.active ? 'Desativar' : 'Reativar'} ${item.name}`}
                        disabled={busy}
                        onClick={() => void toggle(item)}
                      >
                        {item.active ? 'Desativar' : 'Reativar'}
                      </button>
                    </div>
                  )}
                </div>
              </details>
            ))}
          </div>
        </>
      )}
      {canEdit && mobile && (
        <button
          type="button"
          className="care-fab"
          aria-label="Criar variável"
          onClick={() => setDialog({ kind: 'new' })}
        >
          <AppIcon d={APP_ICON.plus} size={26} />
        </button>
      )}
      {dialog?.kind === 'history' && (
        <VariableHistory variable={dialog.variable} onClose={() => setDialog(null)} />
      )}
      {(dialog?.kind === 'new' || dialog?.kind === 'edit') && (
        <VariableForm
          variable={dialog.kind === 'edit' ? dialog.variable : undefined}
          onSaved={(variable, changed) => void saved(variable, changed)}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
