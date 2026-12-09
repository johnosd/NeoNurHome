// Catálogo de cuidados (010, protótipo aprovado .docs/prototipos/catalogo-cuidados/). A lista vem
// numa chamada só; busca e abas filtram na memória. Quem não pode editar (cuidador) só consulta.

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
import { CATALOG_PATH } from '../access/menu';
import { handleUnauthenticated } from '../access/useSession';
import { useMobile } from '../residents/mobile';
import { CareApiError, careApi, newRequestId } from './api';
import { CareTabs } from './CareTabs';
import { takeFlash } from './flash';
import { FieldSummaryList } from './FieldSummaryList';
import { fieldsCount } from './format';
import { CARE_ICON } from './icons';
import { actionMessage } from './messages';
import { normalize } from './definition';
import { PreviewDialog } from './PreviewDialog';
import type { Template } from './types';
import '../../styles/care.css';

type Loaded = { templates: Template[]; canEdit: boolean };
type Load =
  | { status: 'loading' }
  | { status: 'ready'; data: Loaded }
  | { status: 'error'; message: string };

type Tab = 'on' | 'off';

export const newPath = (from?: string) =>
  `${CATALOG_PATH}/novo${from ? `?de=${encodeURIComponent(from)}` : ''}`;
export const editPath = (id: string) => `${CATALOG_PATH}/${encodeURIComponent(id)}/editar`;
export const historyPath = (id: string) => `${CATALOG_PATH}/${encodeURIComponent(id)}/historico`;

function Row({
  template,
  canEdit,
  mobile,
  busy,
  go,
  onPreview,
  onToggle,
  onDelete,
}: {
  template: Template;
  canEdit: boolean;
  mobile: boolean;
  busy: boolean;
  go: (path: string) => void;
  onPreview: (template: Template, trigger: HTMLElement) => void;
  onToggle: (template: Template) => void;
  onDelete: (template: Template) => void;
}) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false); // sem espaço embaixo (barra do celular): o menu abre para cima
  const pop = useRef<HTMLUListElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const popId = useId();

  useLayoutEffect(() => {
    if (!open) {
      setUp(false);
      return;
    }
    const box = pop.current?.getBoundingClientRect();
    const anchor = wrap.current?.getBoundingClientRect();
    if (!box || !anchor) return;
    const bar = document.querySelector('.app-bottom')?.getBoundingClientRect().height ?? 0;
    const room = window.innerHeight - bar - anchor.bottom;
    setUp(box.height + 8 > room && anchor.top > box.height + 8);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    // Fora do menu ou Esc: fecha (Esc devolve o foco ao botão ⋯).
    const onDown = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const name = template.name;
  return (
    <article className="care-tpl">
      <div>
        <h3>{name}</h3>
        <p className="care-meta">
          <span>
            {fieldsCount(template.fields.length)} · Versão {template.version}
          </span>
          {!template.active && <span className="care-pill is-off">Indisponível</span>}
        </p>
        {template.description && <p className="care-desc">{template.description}</p>}
        <details className="care-fields">
          <summary>Ver campos</summary>
          <FieldSummaryList fields={template.fields} />
        </details>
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
          aria-expanded={open}
          aria-controls={popId}
          aria-label={`Mais ações de ${name}`}
          onClick={() => setOpen((value) => !value)}
        >
          <AppIcon d={CARE_ICON.more} />
        </button>
        {open && (
          <ul ref={pop} className={`care-pop${up ? ' is-up' : ''}`} id={popId}>
            {canEdit && mobile && (
              <li>
                <AppLink to={newPath(template.id)} go={go} onNavigate={() => setOpen(false)}>
                  <AppIcon d={CARE_ICON.copy} />
                  Duplicar
                </AppLink>
              </li>
            )}
            <li>
              <AppLink to={historyPath(template.id)} go={go} onNavigate={() => setOpen(false)}>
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
                    setOpen(false);
                    onToggle(template);
                  }}
                >
                  <AppIcon d={template.active ? CARE_ICON.pause : CARE_ICON.play} />
                  {template.active ? 'Desativar' : 'Reativar'}
                </button>
              </li>
            )}
            {canEdit && template.canDelete && (
              <li>
                <button
                  type="button"
                  className="is-danger"
                  disabled={busy}
                  onClick={() => {
                    setOpen(false);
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
    </article>
  );
}

export function CatalogPage({ go }: { go: (path: string) => void }) {
  const mobile = useMobile();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [tab, setTab] = useState<Tab>('on');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  // O editor deixa "cuidado salvo" aqui ao voltar para a lista.
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(() => {
    const text = takeFlash();
    return text ? { text, error: false } : null;
  });
  const [preview, setPreview] = useState<{ template: Template; trigger: HTMLElement } | null>(null);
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

  function toggleActive(template: Template) {
    const next = !template.active;
    void change(
      () => careApi.setActive(template.id, newRequestId(), next),
      `${template.name}: ${next ? 'reativado, voltou para Disponíveis' : 'desativado, foi para Indisponíveis'}.`,
    );
  }

  function remove(template: Template) {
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
          <button type="button" className="care-btn" onClick={() => setQuery('')}>
            Limpar busca
          </button>
        )}
      </div>
    );
  } else {
    body = shown.map((template) => (
      <Row
        key={template.id}
        template={template}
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
      <h1 tabIndex={-1}>Cuidados</h1>
      <p className="care-lead">Modelos de formulário que serão associados aos residentes.</p>
      <CareTabs go={go} />
      <section aria-labelledby={`${id}-title`}>
        <div className="care-shead">
          <div>
            <h2 className="care-sec" id={`${id}-title`}>
              Modelos de cuidado
            </h2>
            <p className="care-lead">
              Use um modelo pronto ou crie um cuidado com os campos necessários.
            </p>
          </div>
          {canEdit && !mobile && (
            <AppLink to={newPath()} go={go} className="care-btn is-primary">
              <AppIcon d={APP_ICON.plus} />
              Criar cuidado
            </AppLink>
          )}
        </div>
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
                  onChange={(event) => setQuery(event.target.value)}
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
                onClick={() => setTab('on')}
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
                onClick={() => setTab('off')}
              >
                Indisponíveis ({unavailable.length})
              </button>
            </div>
            <p className="care-count" role="status">
              {templates.length === 0
                ? ''
                : `${shown.length} ${shown.length === 1 ? 'cuidado na lista' : 'cuidados na lista'}`}
            </p>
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
          </div>
        ) : (
          <div className="care-list">{body}</div>
        )}
      </section>
      {create}
      {preview && <PreviewDialog definition={preview.template} onClose={closePreview} />}
    </div>
  );
}
