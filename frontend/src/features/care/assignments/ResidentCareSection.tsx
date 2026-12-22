// Aba "Cuidados" do perfil do residente (011, protótipos aprovados .docs/prototipos/cuidados-residente/
// index.html e abas.html): painel próprio, separado do cadastro. Todos os perfis veem; só gestor e enfermeiro alteram (o servidor
// confere). Cada cuidado é uma linha que abre: situação, versão, agendamentos, próximos horários e ações.

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { AppLink } from '../../access/AppLink';
import { AppIcon } from '../../access/icons';
import { handleUnauthenticated } from '../../access/useSession';
import { formatDateTime } from '../../residents/format';
import { useMobile } from '../../residents/mobile';
import { ActionDialog } from '../ActionDialog';
import { CareApiError, careApi, newRequestId } from '../api';
import { takeFlash } from '../flash';
import { summaryText } from '../format';
import { CARE_ICON } from '../icons';
import { PreviewDialog } from '../PreviewDialog';
import type { Definition } from '../types';
import { assignmentsApi } from './api';
import { assignmentError } from './messages';
import { addDays, brDate, houseNow, nextLabel, summarizeSchedule } from './schedule';
import { type Assignment, STATUS_LABEL } from './types';
import '../../../styles/care.css';
import { RecordsList } from '../routine/RecordsList';

export const assignmentNewPath = (residentId: string) =>
  `/app/residentes/${encodeURIComponent(residentId)}/cuidados/novo`;
export const assignmentEditPath = (residentId: string, id: string) =>
  `/app/residentes/${encodeURIComponent(residentId)}/cuidados/${encodeURIComponent(id)}`;

type Dialog =
  | { kind: 'pause' | 'end' | 'delete'; item: Assignment; requestId: string }
  | {
      kind: 'version';
      item: Assignment;
      requestId: string;
      changes: string[] | null;
    }
  | { kind: 'preview'; definition: Definition; trigger: HTMLElement };

/** O que mudou nas versões do modelo depois da versão da associação (o mesmo texto do histórico). */
async function changesSince(templateId: string, from: number): Promise<string[]> {
  const { versions } = await careApi.versions(templateId);
  return versions
    .filter((version) => version.number > from)
    .sort((a, b) => a.number - b.number)
    .map((version) => `Versão ${version.number}: ${summaryText(version.summary)}`);
}

function situation(item: Assignment): string {
  if (item.status === 'paused') {
    return `Pausado desde ${brDate(item.pausedOn ?? '')}${item.resumeOn ? ` · retoma em ${brDate(item.resumeOn)}` : ' · sem data para retomar'}`;
  }
  if (item.status === 'future') return `Começa em ${brDate(item.startsOn)}`;
  if (item.status === 'ended') {
    return item.ended ? 'Encerrado' : `Encerrado em ${brDate(item.endsOn ?? '')}`;
  }
  return `Desde ${brDate(item.startsOn)}${item.endsOn ? ` até ${brDate(item.endsOn)}` : ', sem término'}`;
}

function Row({
  item,
  residentId,
  canEdit,
  open,
  onOpen,
  go,
  onAction,
  onPreview,
}: {
  item: Assignment;
  residentId: string;
  canEdit: boolean;
  open: boolean;
  onOpen: (id: string, open: boolean) => void;
  go: (path: string) => void;
  onAction: (
    kind: 'pause' | 'resume' | 'end' | 'reopen' | 'delete' | 'version',
    item: Assignment,
  ) => void;
  onPreview: (item: Assignment, trigger: HTMLElement) => void;
}) {
  const [menu, setMenu] = useState(false);
  const [up, setUp] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLUListElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const popId = useId();
  const name = item.template.name;
  const outdated = item.template.latestVersion > item.template.version;
  // FR-020: o resumo do que mudou aparece no próprio aviso, para todos os perfis.
  const [changes, setChanges] = useState<string[] | null>(null);
  useEffect(() => {
    if (!open || !outdated || changes !== null) return;
    let alive = true;
    changesSince(item.template.id, item.template.version)
      .then((list) => {
        if (alive) setChanges(list);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [open, outdated, changes, item.template.id, item.template.version]);

  useLayoutEffect(() => {
    if (!menu) {
      setUp(false);
      return;
    }
    // Sem espaço embaixo (barra inferior do celular): o menu abre para cima.
    const box = pop.current?.getBoundingClientRect();
    const anchor = wrap.current?.getBoundingClientRect();
    if (!box || !anchor) return;
    const bar = document.querySelector('.app-bottom')?.getBoundingClientRect().height ?? 0;
    setUp(box.height + 8 > window.innerHeight - bar - anchor.bottom && anchor.top > box.height + 8);
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onDown = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setMenu(false);
    };
    const onKey = (event: KeyboardEvent) => {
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

  const pick = (kind: Parameters<typeof onAction>[0]) => () => {
    setMenu(false);
    onAction(kind, item);
  };

  return (
    <li className="care-ra-item">
      <details
        className="care-ra"
        data-ended={item.status === 'ended'}
        open={open}
        onToggle={(event) => onOpen(item.id, event.currentTarget.open)}
      >
        <summary className="care-ra-head">
          <span className="care-ra-name">
            <strong className={`care-ra-title${item.status === 'ended' ? ' is-ended' : ''}`}>
              {name}
            </strong>
            <span className={`care-stp is-${item.status}`}>{STATUS_LABEL[item.status]}</span>
            {outdated && (
              <span className="care-stp is-paused">
                <AppIcon d={CARE_ICON.alert} size={14} />
                Versão nova
              </span>
            )}
          </span>
          <span className="care-ra-sum">{item.summary}</span>
          <span className={`care-chev care-ra-chev${open ? ' is-open' : ''}`} aria-hidden="true">
            <AppIcon d={CARE_ICON.down} />
          </span>
        </summary>
        <div className="care-ra-body">
          {outdated && (
            <div className="care-vbox">
              <p>
                <strong>Há uma versão mais nova do modelo ({item.template.latestVersion}).</strong>{' '}
                Este residente continua na versão {item.template.version} até alguém atualizar.
              </p>
              {changes && changes.length > 0 && (
                <p>
                  O que mudou: {changes.join(' · ')}
                </p>
              )}
              {canEdit && (
                <button type="button" className="care-btn is-small" onClick={pick('version')}>
                  <AppIcon d={CARE_ICON.refresh} />
                  Atualizar para a versão {item.template.latestVersion}
                </button>
              )}
            </div>
          )}
          <dl className="care-kv">
            <div>
              <dt>Situação</dt>
              <dd>{situation(item)}</dd>
            </div>
            <div>
              <dt>Modelo</dt>
              <dd>
                Versão {item.template.version}
                {item.template.active ? '' : ' · modelo indisponível no catálogo'}
              </dd>
            </div>
            {item.notes && (
              <div className="is-wide">
                <dt>Observações</dt>
                <dd>{item.notes}</dd>
              </div>
            )}
          </dl>
          <div>
            <h3 className="care-ra-h">Agendamentos ({item.schedules.length})</h3>
            <ul className="care-sched">
              {item.schedules.map((schedule, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: a ordem gravada é a identidade
                <li key={index} className="care-sched-item">
                  <AppIcon d={CARE_ICON.cal} />
                  <span>{summarizeSchedule(schedule)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="care-ra-h">Próximos horários</h3>
            {item.next.length ? (
              <ol className="care-next">
                {item.next.map((value) => {
                  const label = nextLabel(value);
                  return (
                    <li key={value} className="care-next-item">
                      <b>{label.day}</b> · {label.time}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="care-help">
                {item.status === 'ended'
                  ? 'Nenhum horário previsto: cuidado encerrado.'
                  : 'Nenhum horário previsto nesta vigência.'}
              </p>
            )}
          </div>
          <p className="care-help">
            Alterado por {item.updatedBy} em {formatDateTime(item.updatedAt)}
          </p>
          <div className="care-acts" ref={wrap}>
            <button
              type="button"
              className="care-btn is-small"
              aria-label={`Prévia de ${name}`}
              onClick={(event) => onPreview(item, event.currentTarget)}
            >
              <AppIcon d={CARE_ICON.eye} />
              Prévia
            </button>
            {canEdit && item.status !== 'ended' && (
              <AppLink
                to={assignmentEditPath(residentId, item.id)}
                go={go}
                className="care-btn is-small"
                label={`Editar ${name}`}
              >
                <AppIcon d={CARE_ICON.edit} />
                Editar
              </AppLink>
            )}
            {canEdit && (
              <>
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
                    {item.status === 'ended' ? (
                      <li>
                        <button type="button" onClick={pick('reopen')}>
                          <AppIcon d={CARE_ICON.refresh} />
                          Reabrir
                        </button>
                      </li>
                    ) : (
                      <>
                        <li>
                          {item.status === 'paused' ? (
                            <button type="button" onClick={pick('resume')}>
                              <AppIcon d={CARE_ICON.play} />
                              Retomar agora
                            </button>
                          ) : (
                            <button type="button" onClick={pick('pause')}>
                              <AppIcon d={CARE_ICON.pause} />
                              Pausar
                            </button>
                          )}
                        </li>
                        <li>
                          <button type="button" onClick={pick('end')}>
                            <AppIcon d={CARE_ICON.stop} />
                            Encerrar
                          </button>
                        </li>
                      </>
                    )}
                    <li>
                      <button type="button" className="is-danger" onClick={pick('delete')}>
                        <AppIcon d={CARE_ICON.trash} />
                        Excluir associação
                      </button>
                    </li>
                  </ul>
                )}
              </>
            )}
          </div>
        </div>
      </details>
    </li>
  );
}

export function ResidentCareSection({
  residentId,
  residentName,
  archived,
  go,
  onCount,
  onOwnFab,
}: {
  residentId: string;
  residentName: string;
  archived: boolean;
  go: (path: string) => void;
  /** Cuidados não encerrados, para o contador da aba (a lista é a fonte). */
  onCount?: (live: number) => void;
  /** Diz ao perfil se a aba tem a própria bolinha "+" no celular (uma bolinha por tela). */
  onOwnFab?: (has: boolean) => void;
}) {
  const mobile = useMobile(); // celular: "Associar cuidado" vira a bolinha "+" (padrão do projeto)
  const [items, setItems] = useState<Assignment[] | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(() => {
    const text = takeFlash();
    return text ? { text, error: false } : null;
  });
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [resumeOn, setResumeOn] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const alive = useRef(true);
  const id = useId();

  const reload = useCallback(async () => {
    try {
      const data = await assignmentsApi.list(residentId);
      if (!alive.current) return;
      setItems(data.assignments);
      setCanEdit(data.permissions.canEdit);
      onCount?.(data.assignments.filter((item) => item.status !== 'ended').length);
      setError(null);
    } catch (failure) {
      if (!alive.current || handleUnauthenticated(failure)) return;
      setError(assignmentError(failure));
    }
  }, [residentId, onCount]);

  useEffect(() => {
    alive.current = true;
    void reload();
    return () => {
      alive.current = false;
    };
  }, [reload]);

  const editable = canEdit && !archived;
  // A bolinha só aparece com a lista carregada e não vazia: vazia, o convite do aviso basta.
  const fab = mobile && editable && items !== null && items.length > 0;
  useEffect(() => {
    if (items !== null) onOwnFab?.(fab);
  }, [items, fab, onOwnFab]);
  const live = (items ?? []).filter((item) => item.status !== 'ended');
  const ended = (items ?? []).filter((item) => item.status === 'ended');

  function setOpen(itemId: string, open: boolean) {
    setOpened((old) => {
      if (old.has(itemId) === open) return old;
      const next = new Set(old);
      if (open) next.add(itemId);
      else next.delete(itemId);
      return next;
    });
  }

  async function run(work: () => Promise<unknown>, done: string) {
    if (busy) return;
    setBusy(true);
    setDialogError(null);
    try {
      await work();
      await reload();
      if (!alive.current) return;
      setDialog(null);
      setNotice({ text: done, error: false });
    } catch (failure) {
      if (!alive.current || handleUnauthenticated(failure)) return;
      const message = assignmentError(failure);
      if (dialog) setDialogError(message);
      else setNotice({ text: message, error: true });
      // FR-025: dado desatualizado (ou sumido) recarrega a lista; a janela oferece "Recarregar".
      if (
        failure instanceof CareApiError &&
        (failure.code === 'not-found' || failure.code === 'assignment-changed')
      ) {
        await reload();
        if (dialog && alive.current) setStale(true);
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  function onAction(
    kind: 'pause' | 'resume' | 'end' | 'reopen' | 'delete' | 'version',
    item: Assignment,
  ) {
    setNotice(null);
    setDialogError(null);
    setStale(false);
    const name = item.template.name;
    if (kind === 'resume' || kind === 'reopen') {
      void run(
        () => assignmentsApi.act(item.id, kind, newRequestId(), item.version),
        `${name}: ${kind === 'resume' ? 'retomado' : 'reaberto'}.`,
      );
      return;
    }
    if (kind === 'version') {
      setDialog({ kind, item, requestId: newRequestId(), changes: null });
      changesSince(item.template.id, item.template.version)
        .then((changes) => {
          setDialog((current) =>
            current?.kind === 'version' && current.item.id === item.id
              ? { ...current, changes }
              : current,
          );
        })
        .catch(() => undefined);
      return;
    }
    setResumeOn('');
    setDialog({ kind, item, requestId: newRequestId() });
  }

  function onPreview(item: Assignment, trigger: HTMLElement) {
    careApi
      .version(item.template.id, item.template.version)
      .then(({ version }) => {
        if (alive.current && version.definition) {
          setDialog({
            kind: 'preview',
            definition: version.definition,
            trigger,
          });
        }
      })
      .catch((failure) => {
        if (alive.current && !handleUnauthenticated(failure)) {
          setNotice({ text: 'Não foi possível abrir a prévia.', error: true });
        }
      });
  }

  function closeDialog() {
    setStale(false);
    if (dialog?.kind === 'preview') dialog.trigger.focus();
    setDialog(null);
    setDialogError(null);
  }

  let body: React.ReactNode;
  if (error) {
    body = (
      <div className="care-empty">
        <p role="alert">{error}</p>
        <button type="button" className="care-btn" onClick={() => void reload()}>
          Tentar novamente
        </button>
      </div>
    );
  } else if (items === null) {
    body = <p role="status">Carregando os cuidados…</p>;
  } else if (items.length === 0) {
    body = (
      <div className="care-empty">
        <h3>Nenhum cuidado associado</h3>
        <p>
          {editable
            ? 'Associe um cuidado do catálogo e defina os dias e horários deste residente.'
            : 'Quando a enfermagem associar um cuidado, ele aparece aqui com os horários.'}
        </p>
        {editable && (
          <AppLink to={assignmentNewPath(residentId)} go={go} className="care-btn is-primary">
            <AppIcon d={CARE_ICON.plus} />
            Associar cuidado
          </AppLink>
        )}
      </div>
    );
  } else {
    const rows = (list: Assignment[]) => (
      <ul className="care-ralist">
        {list.map((item) => (
          <Row
            key={item.id}
            item={item}
            residentId={residentId}
            canEdit={editable}
            open={opened.has(item.id)}
            onOpen={setOpen}
            go={go}
            onAction={onAction}
            onPreview={onPreview}
          />
        ))}
      </ul>
    );
    body = (
      <>
        {rows(live)}
        {ended.length > 0 && (
          <>
            <h3 className="care-ended-h">Encerrados ({ended.length})</h3>
            {rows(ended)}
          </>
        )}
      </>
    );
  }

  const today = houseNow().slice(0, 10);
  let dialogView: React.ReactNode = null;
  if (dialog?.kind === 'preview') {
    dialogView = <PreviewDialog definition={dialog.definition} onClose={closeDialog} />;
  } else if (dialog) {
    const { item, requestId } = dialog;
    const name = item.template.name;
    if (dialog.kind === 'pause') {
      dialogView = (
        <ActionDialog
          title={`Pausar ${name}`}
          confirm="Pausar"
          busy={busy}
          error={dialogError}
          onReload={stale ? closeDialog : undefined}
          onClose={closeDialog}
          onConfirm={() =>
            void run(
              () =>
                assignmentsApi.act(item.id, 'pause', requestId, item.version, {
                  resumeOn: resumeOn || null,
                }),
              `${name}: pausado${resumeOn ? `, retoma em ${brDate(resumeOn)}` : ''}.`,
            )
          }
        >
          <p>
            Durante a pausa nenhum horário deste cuidado vai para a Rotina. Os agendamentos e o
            histórico ficam guardados.
          </p>
          <div className="care-field">
            <label htmlFor={`${id}-resume`}>
              Retomar em <span className="care-opt">(opcional)</span>
            </label>
            <input
              id={`${id}-resume`}
              type="date"
              min={addDays(today, 1)}
              value={resumeOn}
              aria-describedby={`${id}-resume-h`}
              onChange={(event) => setResumeOn(event.target.value)}
            />
            <small id={`${id}-resume-h`}>Em branco: fica pausado até alguém retomar.</small>
          </div>
        </ActionDialog>
      );
    } else if (dialog.kind === 'end') {
      dialogView = (
        <ActionDialog
          title={`Encerrar ${name}?`}
          confirm="Encerrar hoje"
          busy={busy}
          error={dialogError}
          onReload={stale ? closeDialog : undefined}
          onClose={closeDialog}
          onConfirm={() =>
            void run(
              () => assignmentsApi.act(item.id, 'end', requestId, item.version),
              `${name}: encerrado.`,
            )
          }
        >
          <p>
            O cuidado deixa de gerar horários a partir de agora e continua visível como{' '}
            <strong>Encerrado</strong>. Dá para reabrir depois.
          </p>
          <p className="care-help">Para programar um fim em outra data, use Editar › Término.</p>
        </ActionDialog>
      );
    } else if (dialog.kind === 'delete') {
      dialogView = (
        <ActionDialog
          title="Excluir a associação?"
          confirm="Excluir"
          danger
          busy={busy}
          error={dialogError}
          onReload={stale ? closeDialog : undefined}
          onClose={closeDialog}
          onConfirm={() =>
            void run(
              () => assignmentsApi.remove(item.id, requestId),
              `${name}: associação excluída.`,
            )
          }
        >
          <p>
            <strong>{name}</strong> sai da lista de cuidados de <strong>{residentName}</strong>. Use
            para associações feitas por engano; para um cuidado que acabou, prefira Encerrar.
          </p>
          <p className="care-help">A exclusão fica registrada em Configurações › Logs.</p>
        </ActionDialog>
      );
    } else if (dialog.kind === 'version') {
      const latest = item.template.latestVersion;
      dialogView = (
        <ActionDialog
          title={`Atualizar para a versão ${latest}?`}
          confirm="Atualizar"
          busy={busy}
          error={dialogError}
          onReload={stale ? closeDialog : undefined}
          onClose={closeDialog}
          onConfirm={() =>
            void run(
              () => assignmentsApi.act(item.id, 'update-version', requestId, item.version),
              `${name}: atualizado para a versão ${latest}.`,
            )
          }
        >
          <p>
            {residentName} passa a usar a versão {latest} de <strong>{name}</strong>.
          </p>
          <p>
            <strong>O que mudou:</strong>
          </p>
          {dialog.changes === null ? (
            <p role="status">Carregando as mudanças…</p>
          ) : (
            <ul className="care-chglist">
              {dialog.changes.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          )}
          <p className="care-help">Os horários e a vigência não mudam.</p>
        </ActionDialog>
      );
    }
  }

  const firstName = residentName.split(/\s+/)[0];
  return (
    <section className="care-rsec care-panel" aria-labelledby={`${id}-title`}>
      <div className="care-panel-head">
        <div>
          <h2 className="care-panel-title" id={`${id}-title`}>
            Cuidados
          </h2>
          <p className="care-panel-sub">Dias e horários dos cuidados de {firstName}.</p>
        </div>
        {editable && items !== null && items.length > 0 && !mobile && (
          <AppLink
            to={assignmentNewPath(residentId)}
            go={go}
            className="care-btn is-primary care-rsec-add"
            label={`Associar cuidado a ${residentName}`}
          >
            <AppIcon d={CARE_ICON.plus} />
            Associar cuidado
          </AppLink>
        )}
      </div>
      <div aria-live="polite">
        {notice && (
          <p className={`care-notice${notice.error ? ' is-error' : ''}`}>{notice.text}</p>
        )}
      </div>
      {body}
      <RecordsList residentId={residentId} />
      {fab && (
        <AppLink
          to={assignmentNewPath(residentId)}
          go={go}
          className="care-fab"
          label={`Associar cuidado a ${residentName}`}
        >
          <AppIcon d={CARE_ICON.plus} size={26} />
        </AppLink>
      )}
      {dialogView}
    </section>
  );
}
