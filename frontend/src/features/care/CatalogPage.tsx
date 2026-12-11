// Catálogo de cuidados (010, protótipos aprovados .docs/prototipos/catalogo-cuidados/ e
// catalogo-cuidados-lista/; 011: sem a barra de abas e com "usado por N residentes",
// .docs/prototipos/cuidados-residente/). A lista vem numa chamada só; busca, abas e paginação (10, 30 ou 50)
// trabalham na memória. Cada cuidado é uma linha expansível. Quem não pode editar só consulta.

import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { NetworkError } from '../access/api';
import { AppLink } from '../access/AppLink';
import { APP_ICON, AppIcon } from '../access/icons';
import { CATALOG_PATH, VARIABLES_PATH } from '../access/menu';
import { Pager } from '../access/Pager';
import { handleUnauthenticated } from '../access/useSession';
import { useMobile } from '../residents/mobile';
import { ActionDialog } from './ActionDialog';
import { CareApiError, careApi, newRequestId } from './api';
import { takeFlash } from './flash';
import { FieldSummaryList } from './FieldSummaryList';
import { fieldsCount } from './format';
import { CARE_ICON } from './icons';
import { actionMessage } from './messages';
import { normalize } from './definition';
import { PreviewDialog } from './PreviewDialog';
import type { Template } from './types';
import '../../styles/care.css';
import '../../styles/care-variables.css';

type Loaded = { templates: Template[]; canEdit: boolean };
type Load =
  | { status: 'loading' }
  | { status: 'ready'; data: Loaded }
  | { status: 'error'; message: string };

type Tab = 'on' | 'off';

/** Itens por página, como nos Logs (10, 30 ou 50). */
export const PAGE_SIZES = [10, 30, 50] as const;

export const newPath = (from?: string) =>
  `${CATALOG_PATH}/novo${from ? `?de=${encodeURIComponent(from)}` : ''}`;
export const editPath = (id: string) => `${CATALOG_PATH}/${encodeURIComponent(id)}/editar`;
export const historyPath = (id: string) => `${CATALOG_PATH}/${encodeURIComponent(id)}/historico`;

function Row({
  template,
  open: expanded,
  onOpen,
  canEdit,
  mobile,
  busy,
  go,
  onPreview,
  onToggle,
  onDelete,
}: {
  template: Template;
  open: boolean;
  onOpen: (id: string, open: boolean) => void;
  canEdit: boolean;
  mobile: boolean;
  busy: boolean;
  go: (path: string) => void;
  onPreview: (template: Template, trigger: HTMLElement) => void;
  onToggle: (template: Template) => void;
  onDelete: (template: Template) => void;
}) {
  const [menu, setMenu] = useState(false);
  const [up, setUp] = useState(false); // sem espaço embaixo (barra do celular): o menu abre para cima
  const pop = useRef<HTMLUListElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const popId = useId();

  useLayoutEffect(() => {
    if (!menu) {
      setUp(false);
      return;
    }
    const box = pop.current?.getBoundingClientRect();
    const anchor = wrap.current?.getBoundingClientRect();
    if (!box || !anchor) return;
    const bar = document.querySelector('.app-bottom')?.getBoundingClientRect().height ?? 0;
    const room = window.innerHeight - bar - anchor.bottom;
    setUp(box.height + 8 > room && anchor.top > box.height + 8);
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    // Fora do menu ou Esc: fecha (Esc devolve o foco ao botão ⋯).
    const onDown = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setMenu(false);
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenu(false);
      toggle.current?.focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const name = template.name;
  return (
    <details
      className="care-acc"
      open={expanded}
      onToggle={(event) => onOpen(template.id, event.currentTarget.open)}
    >
      <summary>
        <span className="care-acc-title">{name}</span>
        <span className="care-chev" aria-hidden="true">
          <AppIcon d={CARE_ICON.down} />
        </span>
      </summary>
      <div className="care-acc-body">
        <p className="care-meta">
          <span>
            {fieldsCount(template.fields.length)} · Versão {template.version}
          </span>
          {!template.active && <span className="care-pill is-off">Indisponível</span>}
          {template.usedBy > 0 ? (
            <span className="care-used">
              <AppIcon d={CARE_ICON.users} size={18} />
              Usado por {template.usedBy} {template.usedBy === 1 ? 'residente' : 'residentes'}
            </span>
          ) : (
            <span>Nenhum residente usa</span>
          )}
        </p>
        {template.description && <p className="care-desc">{template.description}</p>}
        <div className="care-fields">
          <FieldSummaryList fields={template.fields} />
        </div>
      <div className="care-acts" ref={wrap}>
        <button
          type="button"
          className="care-btn is-small"
          aria-label={`Prévia de ${name}`}
          onClick={(event) => onPreview(template, event.currentTarget)}
        >
          <AppIcon d={CARE_ICON.eye} />
          Prévia
        </button>
        {canEdit && (
          <>
            <AppLink
              to={editPath(template.id)}
              go={go}
              className="care-btn is-small"
              label={`Editar ${name}`}
            >
              <AppIcon d={CARE_ICON.edit} />
              Editar
            </AppLink>
            {!mobile && (
              <AppLink
                to={newPath(template.id)}
                go={go}
                className="care-btn is-small is-ghost"
                label={`Duplicar ${name}`}
              >
                <AppIcon d={CARE_ICON.copy} />
                Duplicar
              </AppLink>
            )}
          </>
        )}
        <button
          ref={toggle}
          type="button"
          className="care-iconbtn"
          aria-expanded={menu}
          aria-controls={popId}
          aria-label={`Mais ações de ${name}`}
          onClick={() => setMenu((value) => !value)}
        >
          <AppIcon d={CARE_ICON.more} />
        </button>
        {menu && (
          <ul ref={pop} className={`care-pop${up ? ' is-up' : ''}`} id={popId}>
            {canEdit && mobile && (
              <li>
                <AppLink to={newPath(template.id)} go={go} onNavigate={() => setMenu(false)}>
                  <AppIcon d={CARE_ICON.copy} />
                  Duplicar
                </AppLink>
              </li>
            )}
            <li>
              <AppLink to={historyPath(template.id)} go={go} onNavigate={() => setMenu(false)}>
                <AppIcon d={CARE_ICON.history} />
                Histórico
              </AppLink>
            </li>
            {canEdit && (
              <li>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMenu(false);
                    onToggle(template);
                  }}
                >
                  <AppIcon d={template.active ? CARE_ICON.pause : CARE_ICON.play} />
                  {template.active ? 'Desativar' : 'Reativar'}
                </button>
              </li>
            )}
            {canEdit && (template.canDelete || template.used) && (
              <li>
                <button
                  type="button"
                  className="is-danger"
                  disabled={busy}
                  onClick={() => {
                    setMenu(false);
                    onDelete(template);
                  }}
                >
                  <AppIcon d={CARE_ICON.trash} />
                  Excluir
                </button>
              </li>
            )}
          </ul>
        )}
      </div>
      </div>
    </details>
  );
}

export function CatalogPage({ go }: { go: (path: string) => void }) {
  const mobile = useMobile();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [tab, setTab] = useState<Tab>('on');
  const [query, setQuery] = useState('');
  const [size, setSize] = useState<number>(PAGE_SIZES[0]);
  const [page, setPage] = useState(1);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  // O editor deixa "cuidado salvo" aqui ao voltar para a lista.
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(() => {
    const text = takeFlash();
    return text ? { text, error: false } : null;
  });
  const [preview, setPreview] = useState<{ template: Template; trigger: HTMLElement } | null>(null);
  const [ask, setAsk] = useState<{ kind: 'deactivate' | 'in-use'; template: Template } | null>(null);
  const alive = useRef(true);
  const panel = useRef<HTMLDivElement>(null);
  const tabs = useRef<Record<Tab, HTMLButtonElement | null>>({ on: null, off: null });
  const id = useId();

  const reload = useCallback(async () => {
    try {
      const data = await careApi.list();
      if (alive.current) {
        setLoad({
          status: 'ready',
          data: { templates: data.templates, canEdit: data.permissions.canEdit },
        });
      }
    } catch (error) {
      if (!alive.current || handleUnauthenticated(error)) return;
      setLoad({
        status: 'error',
        message:
          error instanceof CareApiError && error.code === 'care-unavailable'
            ? 'O catálogo de cuidados não está disponível agora.'
            : error instanceof NetworkError
              ? 'Sem conexão. Não foi possível carregar os cuidados.'
              : 'Não foi possível carregar os cuidados.',
      });
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    void reload();
    return () => {
      alive.current = false;
    };
  }, [reload]);

  const templates = load.status === 'ready' ? load.data.templates : [];
  const canEdit = load.status === 'ready' && load.data.canEdit;
  const available = useMemo(() => templates.filter((item) => item.active), [templates]);
  const unavailable = useMemo(() => templates.filter((item) => !item.active), [templates]);
  const shown = useMemo(() => {
    const wanted = normalize(query);
    return (tab === 'on' ? available : unavailable).filter(
      (item) => !wanted || normalize(`${item.name} ${item.description ?? ''}`).includes(wanted),
    );
  }, [available, unavailable, tab, query]);
  const pages = Math.max(1, Math.ceil(shown.length / size));
  const current = Math.min(page, pages);
  const from = (current - 1) * size;
  const visible = useMemo(() => shown.slice(from, from + size), [shown, from, size]);
  const allOpen = visible.length > 0 && visible.every((item) => opened.has(item.id));

  function setOpen(itemId: string, open: boolean) {
    setOpened((old) => {
      if (old.has(itemId) === open) return old;
      const next = new Set(old);
      if (open) next.add(itemId);
      else next.delete(itemId);
      return next;
    });
  }

  function toggleAll() {
    setOpened((old) => {
      const next = new Set(old);
      for (const item of visible) {
        if (allOpen) next.delete(item.id);
        else next.add(item.id);
      }
      return next;
    });
  }

  /** Trocar de página leva ao começo da lista e o foco acompanha (a contagem é anunciada). */
  function goToPage(next: number) {
    setPage(next);
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView?.({ block: 'start' });
  }

  async function change(
    run: () => Promise<unknown>,
    done: string,
  ) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await run();
      await reload();
      if (alive.current) {
        setNotice({ text: done, error: false });
        panel.current?.focus();
      }
    } catch (error) {
      if (!alive.current || handleUnauthenticated(error)) return;
      setNotice({ text: actionMessage(error), error: true });
      if (error instanceof CareApiError && error.code === 'not-found') await reload();
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  function toggleActive(template: Template, confirmed = false) {
    const next = !template.active;
    // 011 (FR-024): desativar modelo em uso confirma antes, dizendo quem continua com ele.
    if (!next && template.usedBy > 0 && !confirmed) {
      setAsk({ kind: 'deactivate', template });
      return;
    }
    setAsk(null);
    void change(
      () => careApi.setActive(template.id, newRequestId(), next),
      `${template.name}: ${next ? 'reativado, voltou para Disponíveis' : 'desativado, foi para Indisponíveis'}.`,
    );
  }

  function remove(template: Template) {
    // 011 (FR-023): modelo com associação não é excluído; a janela orienta a desativar.
    if (template.used) {
      setAsk({ kind: 'in-use', template });
      return;
    }
    if (!window.confirm(`Excluir o cuidado “${template.name}”? Essa ação não pode ser desfeita.`)) {
      return;
    }
    void change(() => careApi.remove(template.id, newRequestId()), `${template.name}: excluído.`);
  }

  function closePreview() {
    preview?.trigger.focus();
    setPreview(null);
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next: Tab = tab === 'on' ? 'off' : 'on';
    setTab(next);
    setPage(1);
    tabs.current[next]?.focus();
  }

  const create = canEdit ? (
    mobile ? (
      <AppLink to={newPath()} go={go} className="care-fab" label="Criar cuidado">
        <AppIcon d={APP_ICON.plus} size={26} />
      </AppLink>
    ) : null
  ) : null;

  let body: React.ReactNode = null;
  if (load.status === 'loading') {
    body = <p role="status">Carregando os cuidados…</p>;
  } else if (load.status === 'error') {
    body = (
      <div className="care-empty">
        <h3>Não foi possível abrir o catálogo</h3>
        <p role="alert">{load.message}</p>
        <button
          type="button"
          className="care-btn"
          onClick={() => {
            setLoad({ status: 'loading' });
            void reload();
          }}
        >
          Tentar novamente
        </button>
      </div>
    );
  } else if (templates.length === 0) {
    body = (
      <div className="care-empty">
        <h3>Nenhum cuidado no catálogo</h3>
        <p>
          Os modelos criados aparecem aqui para consulta e, depois, para associação aos residentes.
        </p>
        {canEdit && (
          <AppLink to={newPath()} go={go} className="care-btn is-primary">
            <AppIcon d={APP_ICON.plus} />
            Criar cuidado
          </AppLink>
        )}
      </div>
    );
  } else if (shown.length === 0) {
    body = (
      <div className="care-empty">
        <h3>Nenhum cuidado encontrado</h3>
        <p>
          {query.trim()
            ? `Nada corresponde a “${query.trim()}” nesta aba.`
            : 'Nenhum cuidado nesta aba.'}
        </p>
        {query.trim() && (
          <button
            type="button"
            className="care-btn"
            onClick={() => {
              setQuery('');
              setPage(1);
            }}
          >
            Limpar busca
          </button>
        )}
      </div>
    );
  } else {
    body = visible.map((template) => (
      <Row
        key={template.id}
        template={template}
        open={opened.has(template.id)}
        onOpen={setOpen}
        canEdit={canEdit}
        mobile={mobile}
        busy={busy}
        go={go}
        onPreview={(item, trigger) => setPreview({ template: item, trigger })}
        onToggle={toggleActive}
        onDelete={remove}
      />
    ));
  }

  const ready = load.status === 'ready';
  return (
    <div className="care">
      <div className="care-shead">
        <div>
          <h1 tabIndex={-1} id={`${id}-title`}>
            Cuidados
          </h1>
          <p className="care-lead">
            Modelos de formulário que a equipe associa a cada residente, no perfil dele.
          </p>
        </div>
        {canEdit && (
          <div className="cv-headacts">
            <AppLink to={VARIABLES_PATH} go={go} className="care-btn">
              <AppIcon d={CARE_ICON.list} />
              Variáveis
            </AppLink>
            {!mobile && (
              <AppLink to={newPath()} go={go} className="care-btn is-primary">
                <AppIcon d={APP_ICON.plus} />
                Criar cuidado
              </AppLink>
            )}
          </div>
        )}
      </div>
      <section aria-labelledby={`${id}-title`}>
        <p className="care-note">
          <AppIcon d={CARE_ICON.info} size={18} />
          <span>
            As faixas iniciais são exemplos para revisão. Valide os parâmetros com a equipe antes do
            uso real.
          </span>
        </p>
        {ready && (
          <>
            <div className="care-findrow">
              <div className="care-field">
                <label htmlFor={`${id}-q`}>Buscar cuidado</label>
                <input
                  id={`${id}-q`}
                  type="search"
                  placeholder="Nome ou descrição"
                  autoComplete="off"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>
            <div className="care-seg" role="tablist" aria-label="Situação">
              <button
                ref={(node) => {
                  tabs.current.on = node;
                }}
                role="tab"
                type="button"
                id={`${id}-tab-on`}
                aria-selected={tab === 'on'}
                aria-controls={`${id}-panel`}
                tabIndex={tab === 'on' ? 0 : -1}
                onKeyDown={onTabKey}
                onClick={() => {
                  setTab('on');
                  setPage(1);
                }}
              >
                Disponíveis ({available.length})
              </button>
              <button
                ref={(node) => {
                  tabs.current.off = node;
                }}
                role="tab"
                type="button"
                id={`${id}-tab-off`}
                aria-selected={tab === 'off'}
                aria-controls={`${id}-panel`}
                tabIndex={tab === 'off' ? 0 : -1}
                onKeyDown={onTabKey}
                onClick={() => {
                  setTab('off');
                  setPage(1);
                }}
              >
                Indisponíveis ({unavailable.length})
              </button>
            </div>
            <div className="care-countrow">
              <p className="care-count" role="status">
                {templates.length === 0
                  ? ''
                  : shown.length === 0
                    ? '0 cuidados na lista'
                    : `Mostrando ${from + 1}–${from + visible.length} de ${shown.length} ${shown.length === 1 ? 'cuidado' : 'cuidados'}`}
              </p>
              <div className="care-ctrl">
                <div className="care-field is-inline">
                  <label htmlFor={`${id}-size`}>Por página</label>
                  <select
                    id={`${id}-size`}
                    value={size}
                    onChange={(event) => {
                      setSize(Number(event.target.value));
                      setPage(1);
                    }}
                  >
                    {PAGE_SIZES.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>
                {visible.length > 0 && (
                  <button type="button" className="care-btn is-small is-ghost" onClick={toggleAll}>
                    {allOpen ? 'Recolher todos' : 'Expandir todos'}
                  </button>
                )}
              </div>
            </div>
          </>
        )}
        <div aria-live="polite">
          {notice && (
            <p className={`care-notice${notice.error ? ' is-error' : ''}`}>{notice.text}</p>
          )}
        </div>
        {ready ? (
          <div
            ref={panel}
            className="care-list"
            role="tabpanel"
            id={`${id}-panel`}
            aria-labelledby={`${id}-tab-${tab}`}
            tabIndex={-1}
          >
            {body}
            {visible.length > 0 && (
              <div className="care-pager">
                <Pager
                  label="Paginação dos cuidados"
                  summary={`Página ${current} de ${pages}`}
                  canPrevious={current > 1}
                  canNext={current < pages}
                  onPrevious={() => goToPage(current - 1)}
                  onNext={() => goToPage(current + 1)}
                />
              </div>
            )}
          </div>
        ) : (
          <div className="care-list">{body}</div>
        )}
      </section>
      {create}
      {preview && <PreviewDialog definition={preview.template} onClose={closePreview} />}
      {ask?.kind === 'deactivate' && (
        <ActionDialog
          title={`Desativar ${ask.template.name}?`}
          confirm="Desativar"
          busy={busy}
          onClose={() => setAsk(null)}
          onConfirm={() => toggleActive(ask.template, true)}
        >
          <p>
            {ask.template.usedBy}{' '}
            {ask.template.usedBy === 1 ? 'residente usa' : 'residentes usam'} este cuidado e{' '}
            <strong>{ask.template.usedBy === 1 ? 'continua' : 'continuam'} com ele</strong>, com os
            mesmos horários.
          </p>
          <p>Ele deixa de aparecer na escolha de novas associações.</p>
        </ActionDialog>
      )}
      {ask?.kind === 'in-use' && (
        <ActionDialog
          title="Não é possível excluir"
          confirm={ask.template.active ? 'Desativar' : undefined}
          cancel="Fechar"
          busy={busy}
          onClose={() => setAsk(null)}
          onConfirm={() => setAsk({ kind: 'deactivate', template: ask.template })}
        >
          <p className="care-warn">
            <AppIcon d={CARE_ICON.alert} size={18} />
            <span>
              <strong>{ask.template.name}</strong>{' '}
              {ask.template.usedBy > 0
                ? `é usado por ${ask.template.usedBy} ${ask.template.usedBy === 1 ? 'residente' : 'residentes'}.`
                : 'já foi usado.'}
            </span>
          </p>
          <p>
            {ask.template.active
              ? 'Desative o cuidado para que ele não seja escolhido em novas associações. Quem já usa continua com ele.'
              : 'Ele já está desativado: não aparece em novas associações, e quem já usa continua com ele.'}
          </p>
        </ActionDialog>
      )}
    </div>
  );
}
