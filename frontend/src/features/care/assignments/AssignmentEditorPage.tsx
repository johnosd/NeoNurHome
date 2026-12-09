// Associar e editar um cuidado do residente (011, protótipo aprovado .docs/prototipos/cuidados-residente/).
// Uma versão no DOM em todas as larguras: o bloco "Conferir antes de salvar" fica ao lado a partir de
// 1200 px (CSS) e abaixo do formulário nas outras. Sem barra inferior no celular (menu.ts).

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AppLink } from '../../access/AppLink';
import { ApiError } from '../../access/api';
import { AppIcon } from '../../access/icons';
import { useUnsavedChanges } from '../../access/leaveGuard';
import { handleUnauthenticated } from '../../access/useSession';
import { ResidentsApiError, residentsApi } from '../../residents/api';
import { CareApiError, careApi, newRequestId } from '../api';
import { normalize } from '../definition';
import { setFlash } from '../flash';
import { fieldsCount } from '../format';
import { CARE_ICON } from '../icons';
import type { Template } from '../types';
import { assignmentsApi } from './api';
import { assignmentError, fieldMessage } from './messages';
import { type DraftSchedule, ScheduleEditor, scheduleControlId } from './ScheduleEditor';
import {
  houseNow,
  MAX_NOTES,
  MAX_SCHEDULES,
  nextLabel,
  nextOccurrences,
  overlaps,
  parseAssignmentInput,
  ScheduleError,
  summary,
} from './schedule';
import type { Assignment } from './types';
import '../../../styles/care.css';

// Volta para a aba Cuidados do perfil (abas aprovadas: o perfil abre em Cadastro).
const profilePath = (residentId: string) =>
  `/app/residentes/${encodeURIComponent(residentId)}?aba=cuidados`;

let uidCounter = 0;
const uid = () => {
  uidCounter += 1;
  return `s${uidCounter}`;
};
const draftOf = (schedule: Assignment['schedules'][number]): DraftSchedule => ({
  ...schedule,
  uid: uid(),
});
const blank = (): DraftSchedule => ({
  uid: uid(),
  kind: 'daily',
  times: [],
  weekdays: [],
  monthDays: [],
  onDate: null,
});

interface Draft {
  templateId: string;
  startsOn: string;
  endsOn: string;
  notes: string;
  schedules: DraftSchedule[];
}

type Loaded = {
  residentName: string;
  room: string | null;
  templates: Template[]; // disponíveis e que o residente ainda não tem (US1/AC2)
  assignment: Assignment | null;
};

function strip(draft: Draft) {
  return {
    startsOn: draft.startsOn,
    endsOn: draft.endsOn || null,
    notes: draft.notes,
    schedules: draft.schedules.map(({ uid: _uid, ...schedule }) => schedule),
  };
}

export function AssignmentEditorPage({
  residentId,
  assignmentId,
  go,
}: {
  residentId: string;
  assignmentId?: string;
  go: (path: string) => void;
}) {
  const base = useId();
  const editing = Boolean(assignmentId);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(() => ({
    templateId: '',
    startsOn: houseNow().slice(0, 10),
    endsOn: '',
    notes: '',
    schedules: [blank()],
  }));
  const [initial, setInitial] = useState<string>('');
  const [query, setQuery] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [live, setLive] = useState('');
  const attempt = useRef<{ fingerprint: string; requestId: string } | null>(null);
  const alive = useRef(true);
  const today = houseNow().slice(0, 10);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const load = useCallback(async () => {
    try {
      const [{ resident }, list, catalog] = await Promise.all([
        residentsApi.get(residentId),
        assignmentsApi.list(residentId),
        careApi.list(),
      ]);
      if (!alive.current) return;
      const assignment = assignmentId
        ? (list.assignments.find((item) => item.id === assignmentId) ?? null)
        : null;
      if (assignmentId && !assignment) {
        setLoadError('Este cuidado não existe mais para o residente.');
        return;
      }
      const taken = new Set(list.assignments.map((item) => item.template.id));
      const room = resident.data.room;
      setLoaded({
        residentName: resident.name,
        room: typeof room === 'string' && room.trim() ? room : null,
        templates: catalog.templates.filter((t) => t.active && !taken.has(t.id)),
        assignment,
      });
      if (assignment) {
        const next: Draft = {
          templateId: assignment.template.id,
          startsOn: assignment.startsOn,
          endsOn: assignment.endsOn ?? '',
          notes: assignment.notes ?? '',
          schedules: assignment.schedules.map(draftOf),
        };
        setDraft(next);
        setInitial(JSON.stringify(strip(next)));
      } else {
        setInitial((old) => old || JSON.stringify(strip(draftRef.current)));
      }
      setLoadError(null);
    } catch (failure) {
      if (!alive.current || handleUnauthenticated(failure)) return;
      setLoadError(
        failure instanceof ResidentsApiError && failure.code === 'not-found'
          ? 'Residente não encontrado.'
          : assignmentError(failure),
      );
    }
  }, [residentId, assignmentId]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  const dirty =
    !saved &&
    loaded !== null &&
    (JSON.stringify(strip(draft)) !== initial || (!editing && draft.templateId !== ''));
  useUnsavedChanges(dirty);

  useEffect(() => {
    if (!focusId) return;
    const element = document.getElementById(focusId);
    if (element) {
      element.focus();
      setFocusId(null);
    }
  });

  // A barra de salvar não pode cobrir o controle com foco (mesma regra do editor da 010).
  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target || target.closest('[role="dialog"]')) return;
      requestAnimationFrame(() => {
        const bar = document.querySelector<HTMLElement>('.care-savebar');
        if (!bar || bar.contains(target)) return;
        const t = target.getBoundingClientRect();
        const b = bar.getBoundingClientRect();
        if (t.bottom > b.top && t.top < b.bottom) {
          window.scrollBy({ top: t.bottom - b.top + 16, behavior: 'instant' });
        }
      });
    };
    document.addEventListener('focusin', onFocus);
    return () => document.removeEventListener('focusin', onFocus);
  }, []);

  const template = useMemo(() => {
    if (!loaded) return null;
    if (loaded.assignment) return null;
    return loaded.templates.find((t) => t.id === draft.templateId) ?? null;
  }, [loaded, draft.templateId]);

  const ready = editing || Boolean(template);
  const usable = draft.schedules.filter(
    (s) =>
      s.times.length > 0 &&
      (s.kind === 'daily' ||
        (s.kind === 'weekly' && s.weekdays.length > 0) ||
        (s.kind === 'monthly' && s.monthDays.length > 0) ||
        (s.kind === 'once' && Boolean(s.onDate))),
  );
  const sentence = summary(usable);
  const repeated = overlaps(usable);
  const assignment = loaded?.assignment ?? null;
  const next = nextOccurrences(
    {
      startsOn: draft.startsOn || today,
      endsOn: draft.endsOn || null,
      ended: assignment?.ended ?? false,
      pausedOn: assignment?.pausedOn ?? null,
      resumeOn: assignment?.resumeOn ?? null,
      schedules: usable,
    },
    houseNow(),
  );

  function clear(...paths: string[]) {
    setErrors((old) => {
      if (!paths.some((path) => path in old)) return old;
      const copy = { ...old };
      for (const path of paths) delete copy[path];
      return copy;
    });
  }

  function patch(change: Partial<Draft>) {
    setDraft((old) => ({ ...old, ...change }));
  }

  function changeSchedule(index: number, value: DraftSchedule, focus?: string) {
    setDraft((old) => ({
      ...old,
      schedules: old.schedules.map((item, i) => (i === index ? value : item)),
    }));
    setErrors((old) =>
      Object.fromEntries(
        Object.entries(old).filter(
          ([path]) => !path.startsWith(`schedules.${index}`) && path !== 'schedules',
        ),
      ),
    );
    if (focus) setFocusId(focus);
  }

  /** Erro junto ao campo e foco nele (FR-026); o que foi digitado fica. */
  function showError(path: string, reason: string) {
    const text = fieldMessage(path, reason);
    setErrors({ [path]: text });
    setMessage(null);
    const match = /^schedules\.(\d+)(?:\.(\w+))?/.exec(path);
    if (path === 'startsOn') setFocusId(`${base}-start`);
    else if (path === 'endsOn') setFocusId(`${base}-end`);
    else if (path === 'notes') setFocusId(`${base}-notes`);
    else if (path === 'templateId') setFocusId(`${base}-q`);
    else if (match) {
      const index = Number(match[1]);
      const part = match[2];
      const schedule = draft.schedules[index];
      if (part === 'weekdays') setFocusId(scheduleControlId(base, index, 'w1'));
      else if (part === 'monthDays') setFocusId(scheduleControlId(base, index, 'm1'));
      else if (part === 'onDate') setFocusId(scheduleControlId(base, index, 'od'));
      else if (part === 'kind')
        setFocusId(scheduleControlId(base, index, `k-${schedule?.kind ?? 'daily'}`));
      else setFocusId(scheduleControlId(base, index, 'nt'));
    } else setFocusId(`${base}-adds`);
  }

  function scheduleError(index: number): { part: string; text: string } | null {
    for (const [path, text] of Object.entries(errors)) {
      const match = /^schedules\.(\d+)\.(\w+)/.exec(path);
      if (!match || Number(match[1]) !== index) continue;
      const part =
        match[2] === 'weekdays' || match[2] === 'monthDays'
          ? 'days'
          : match[2] === 'onDate'
            ? 'od'
            : 'nt';
      return { part, text };
    }
    return null;
  }

  function intent(fingerprint: string): string {
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, requestId: newRequestId() };
    }
    return attempt.current.requestId;
  }

  async function save() {
    if (saving || !loaded) return;
    setMessage(null);
    setConflict(false);
    if (!editing && !template) {
      showError('templateId', 'invalid');
      return;
    }
    let input: ReturnType<typeof parseAssignmentInput>;
    try {
      input = parseAssignmentInput(strip(draft), today);
    } catch (failure) {
      if (failure instanceof ScheduleError) {
        showError(failure.field, failure.reason);
        return;
      }
      throw failure;
    }
    setErrors({});
    // O mesmo conteúdo repete o `requestId` (reenvio não duplica); outro conteúdo ganha um novo.
    const fingerprint = JSON.stringify([
      assignment?.id ?? draft.templateId,
      assignment?.version ?? 0,
      input,
    ]);
    const requestId = intent(fingerprint);
    setSaving(true);
    try {
      if (assignment) {
        await assignmentsApi.update(assignment.id, requestId, assignment.version, input);
        setFlash(`${assignment.template.name}: alterações salvas. Valem a partir de agora.`);
      } else if (template) {
        await assignmentsApi.create(residentId, requestId, template.id, input);
        setFlash(`${template.name}: cuidado associado a ${loaded.residentName}.`);
      }
      setSaved(true);
      go(profilePath(residentId));
    } catch (failure) {
      if (!alive.current) return;
      setSaving(false);
      if (failure instanceof ApiError && failure.status === 401) {
        setMessage(
          'Sua sessão terminou. Entre novamente em outra aba e salve de novo: o que você digitou continua aqui.',
        );
        return;
      }
      if (failure instanceof CareApiError) {
        if (failure.code === 'invalid-field' && failure.field && failure.field !== 'requestId') {
          showError(failure.field, failure.reason ?? 'invalid');
          return;
        }
        if (failure.code === 'assignment-changed') {
          setConflict(true);
          setFocusId(`${base}-reload`);
          return;
        }
      }
      setMessage(`${assignmentError(failure)} O que você digitou continua aqui.`);
    }
  }

  const back = (
    <AppLink to={profilePath(residentId)} go={go} className="care-back">
      <AppIcon d={CARE_ICON.back} />
      {loaded ? loaded.residentName.split(/\s+/).slice(0, 2).join(' ') : 'Residente'}
    </AppLink>
  );
  const title = editing ? 'Editar cuidado' : 'Associar cuidado';

  if (loadError) {
    return (
      <div className="care">
        {back}
        <h1 tabIndex={-1}>{title}</h1>
        <div className="care-empty">
          <p role="alert">{loadError}</p>
          <AppLink to={profilePath(residentId)} go={go} className="care-btn is-primary">
            Voltar ao residente
          </AppLink>
        </div>
      </div>
    );
  }
  if (!loaded) {
    return (
      <div className="care">
        {back}
        <h1 tabIndex={-1}>{title}</h1>
        <p role="status">Carregando…</p>
      </div>
    );
  }

  const shown = loaded.templates.filter(
    (t) => !query.trim() || normalize(t.name).includes(normalize(query)),
  );
  let templateBlock: React.ReactNode;
  if (assignment) {
    templateBlock = (
      <section className="care-blk" aria-labelledby={`${base}-bt`}>
        <h2 id={`${base}-bt`}>Cuidado</h2>
        <div className="care-chosen">
          <div>
            <strong className="care-chosen-name">{assignment.template.name}</strong>
            <span className="care-help">Versão {assignment.template.version} do modelo</span>
          </div>
        </div>
      </section>
    );
  } else if (template) {
    templateBlock = (
      <section className="care-blk" aria-labelledby={`${base}-bt`}>
        <h2 id={`${base}-bt`}>Cuidado</h2>
        <div className="care-chosen">
          <div>
            <strong className="care-chosen-name">{template.name}</strong>
            <span className="care-help">
              Versão {template.version} · {template.fields.map((f) => f.label).join(', ')}
            </span>
          </div>
          <button
            type="button"
            className="care-btn is-small"
            id={`${base}-swap`}
            onClick={() => {
              patch({ templateId: '' });
              setFocusId(`${base}-q`);
            }}
          >
            Trocar cuidado
          </button>
        </div>
      </section>
    );
  } else {
    const firstName = loaded.residentName.split(/\s+/)[0];
    templateBlock = (
      <section className="care-blk" aria-labelledby={`${base}-bt`}>
        <h2 id={`${base}-bt`}>
          Escolha o cuidado <span className="care-req">*</span>
        </h2>
        {loaded.templates.length === 0 ? (
          <div className="care-empty">
            <p>
              Nenhum cuidado disponível para associar: {firstName} já tem todos os cuidados
              disponíveis, ou eles estão desativados no catálogo.
            </p>
            <AppLink to="/app/cuidados/catalogo" go={go} className="care-btn">
              Abrir o catálogo
            </AppLink>
          </div>
        ) : (
          <>
            <span className="care-help">
              Só aparecem cuidados disponíveis que {firstName} ainda não tem.
            </span>
            <div className="care-field">
              <label htmlFor={`${base}-q`}>Buscar cuidado</label>
              <input
                id={`${base}-q`}
                type="search"
                autoComplete="off"
                placeholder="Nome do cuidado"
                value={query}
                aria-invalid={errors.templateId ? true : undefined}
                aria-describedby={errors.templateId ? `${base}-q-e` : undefined}
                onChange={(event) => setQuery(event.target.value)}
              />
              {errors.templateId && (
                <p className="care-ferr" id={`${base}-q-e`}>
                  <AppIcon d={CARE_ICON.alert} size={16} />
                  {errors.templateId}
                </p>
              )}
            </div>
            {shown.length ? (
              <fieldset className="care-tpick">
                <legend className="care-sr">Cuidados disponíveis</legend>
                {shown.map((item) => (
                  <label key={item.id} className="care-tpick-opt">
                    <input
                      type="radio"
                      name={`${base}-tpl`}
                      className="care-tpick-radio"
                      value={item.id}
                      checked={draft.templateId === item.id}
                      onChange={() => {
                        patch({ templateId: item.id });
                        clear('templateId');
                        setFocusId(`${base}-swap`);
                      }}
                    />
                    <strong>{item.name}</strong>
                    <span className="care-tpick-meta">
                      {fieldsCount(item.fields.length)} ·{' '}
                      {item.fields.map((f) => f.label).join(', ')}
                    </span>
                  </label>
                ))}
              </fieldset>
            ) : (
              <p className="care-help">Nenhum cuidado encontrado para “{query.trim()}”.</p>
            )}
          </>
        )}
      </section>
    );
  }

  const form = (
    <div className="care-eg-form">
      {templateBlock}
      {ready && (
        <>
          <section className="care-blk" aria-labelledby={`${base}-bv`}>
            <h2 id={`${base}-bv`}>Vigência</h2>
            <div className="care-g2">
              <div className="care-field">
                <label htmlFor={`${base}-start`}>
                  Início <span className="care-req">*</span>
                </label>
                <input
                  id={`${base}-start`}
                  type="date"
                  value={draft.startsOn}
                  aria-invalid={errors.startsOn ? true : undefined}
                  aria-describedby={errors.startsOn ? `${base}-start-e` : undefined}
                  onChange={(event) => {
                    patch({ startsOn: event.target.value });
                    clear('startsOn', 'endsOn');
                  }}
                />
                {errors.startsOn && (
                  <p className="care-ferr" id={`${base}-start-e`}>
                    {errors.startsOn}
                  </p>
                )}
              </div>
              <div className="care-field">
                <label htmlFor={`${base}-end`}>
                  Término <span className="care-opt">(opcional)</span>
                </label>
                <input
                  id={`${base}-end`}
                  type="date"
                  min={draft.startsOn || undefined}
                  value={draft.endsOn}
                  aria-invalid={errors.endsOn ? true : undefined}
                  aria-describedby={`${base}-end-h${errors.endsOn ? ` ${base}-end-e` : ''}`}
                  onChange={(event) => {
                    patch({ endsOn: event.target.value });
                    clear('endsOn');
                  }}
                />
                <small id={`${base}-end-h`}>Em branco: sem término.</small>
                {errors.endsOn && (
                  <p className="care-ferr" id={`${base}-end-e`}>
                    {errors.endsOn}
                  </p>
                )}
              </div>
            </div>
          </section>
          <section className="care-blk care-sblk" aria-labelledby={`${base}-bs`}>
            <h2 id={`${base}-bs`}>Agendamentos</h2>
            <span className="care-help">
              Combine quantos precisar: por exemplo, todos os dias às 07:00 e, só na sexta, às
              20:00.
            </span>
            {errors.schedules && (
              <p className="care-ferr">
                <AppIcon d={CARE_ICON.alert} size={16} />
                {errors.schedules}
              </p>
            )}
            {draft.schedules.map((schedule, index) => (
              <ScheduleEditor
                key={schedule.uid}
                base={base}
                index={index}
                schedule={schedule}
                count={draft.schedules.length}
                today={today}
                error={scheduleError(index)}
                onChange={(value, focus) => changeSchedule(index, value, focus)}
                onRemove={() => {
                  setDraft((old) => ({
                    ...old,
                    schedules: old.schedules.filter((_, i) => i !== index),
                  }));
                  setErrors({});
                  setLive(`Agendamento ${index + 1} removido.`);
                  setFocusId(`${base}-adds`);
                }}
                onAnnounce={setLive}
              />
            ))}
            {draft.schedules.length < MAX_SCHEDULES && (
              <button
                type="button"
                className="care-btn care-adds"
                id={`${base}-adds`}
                onClick={() => {
                  const index = draft.schedules.length;
                  setDraft((old) => ({
                    ...old,
                    schedules: [...old.schedules, { ...blank(), kind: 'weekly' }],
                  }));
                  clear('schedules');
                  setLive(`Agendamento ${index + 1} adicionado.`);
                  setFocusId(scheduleControlId(base, index, 'k-weekly'));
                }}
              >
                <AppIcon d={CARE_ICON.plus} />
                Adicionar agendamento
              </button>
            )}
          </section>
          <div className="care-blk">
            <div className="care-field">
              <label htmlFor={`${base}-notes`}>
                Observações <span className="care-opt">(opcional)</span>
              </label>
              <textarea
                id={`${base}-notes`}
                rows={3}
                maxLength={MAX_NOTES}
                placeholder="Orientação para a equipe, ex.: aferir sentada"
                value={draft.notes}
                aria-describedby={`${base}-notes-h${errors.notes ? ` ${base}-notes-e` : ''}`}
                aria-invalid={errors.notes ? true : undefined}
                onChange={(event) => {
                  patch({ notes: event.target.value });
                  clear('notes');
                }}
              />
              <small id={`${base}-notes-h`}>
                {Array.from(draft.notes).length} de {MAX_NOTES} caracteres
              </small>
              {errors.notes && (
                <p className="care-ferr" id={`${base}-notes-e`}>
                  {errors.notes}
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );

  const check = ready ? (
    <aside className="care-check" aria-labelledby={`${base}-ck`}>
      <h2 id={`${base}-ck`}>Conferir antes de salvar</h2>
      {sentence ? (
        <p className="care-sent">{sentence}</p>
      ) : (
        <p className="care-help">Escolha os dias e os horários para ver o resumo.</p>
      )}
      {repeated.map((time) => (
        <p key={time} className="care-warn">
          <AppIcon d={CARE_ICON.alert} size={18} />
          <span>O horário {time} aparece em dois agendamentos; ele conta uma vez.</span>
        </p>
      ))}
      <div>
        <p className="care-help">Próximos 5 horários</p>
        {next.length ? (
          <ol className="care-next">
            {next.map((value) => {
              const label = nextLabel(value);
              return (
                <li key={value} className="care-next-item">
                  <b>{label.day}</b> · {label.time}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="care-help">Nenhum horário previsto nesta vigência.</p>
        )}
      </div>
      {editing && (
        <p className="care-note">
          <AppIcon d={CARE_ICON.info} size={18} />
          <span>As mudanças valem a partir de agora. O que já passou não muda.</span>
        </p>
      )}
    </aside>
  ) : null;

  const name = assignment?.template.name ?? template?.name ?? 'Novo cuidado';
  const status = dirty ? 'Alterações não salvas' : editing ? 'Sem alterações' : 'Ainda não salvo';

  return (
    <div className="care care-assign">
      {back}
      <h1 tabIndex={-1}>{title}</h1>
      <p className="care-who">
        {loaded.residentName}
        {loaded.room ? ` · ${loaded.room}` : ''}
      </p>
      {conflict && (
        <div className="care-notice is-error" role="alert">
          <p>
            Outra pessoa alterou este cuidado. Recarregar mostra a versão atual e descarta as
            alterações que você ainda não salvou.
          </p>
          <button
            type="button"
            id={`${base}-reload`}
            className="care-btn is-small"
            onClick={() => {
              setConflict(false);
              void load();
            }}
          >
            Recarregar
          </button>
        </div>
      )}
      {message && (
        <p className="care-notice is-error" role="alert">
          {message}
        </p>
      )}
      <div className="care-eg">
        {form}
        {check}
      </div>
      <p className="care-sr" aria-live="polite">
        {live}
      </p>
      <div className="care-savebar">
        <div className="care-st">
          <strong>{name}</strong>
          <span className="care-st-text" role="status">
            {status}
          </span>
        </div>
        <div className="care-bs">
          <AppLink to={profilePath(residentId)} go={go} className="care-btn is-ghost">
            Descartar
          </AppLink>
          <button
            type="button"
            className="care-btn is-primary"
            disabled={saving || !ready}
            onClick={() => void save()}
          >
            {saving ? 'Salvando…' : editing ? 'Salvar alterações' : 'Associar cuidado'}
          </button>
        </div>
      </div>
    </div>
  );
}
