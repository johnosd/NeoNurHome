// Editor de um modelo de cuidado (010, logic/editor.md §3): criar, editar e duplicar. O rascunho vive
// só em memória; o servidor decide (a validação da tela é um aviso cedo, com as mesmas mensagens).
// Uma versão por largura no DOM: PC largo com prévia ao lado, estreito com alternador e, no
// celular, cada campo em tela própria.

import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ApiError } from '../access/api';
import { AppLink } from '../access/AppLink';
import { AppIcon } from '../access/icons';
import { useUnsavedChanges } from '../access/leaveGuard';
import { CATALOG_PATH } from '../access/menu';
import { useMediaQuery } from '../access/useMediaQuery';
import { useMobile } from '../residents/mobile';
import { CareApiError, careApi, newRequestId } from './api';
import { MAX_DESCRIPTION, MAX_FIELDS, MAX_NAME, reasonMessage, validate } from './definition';
import {
  type Draft,
  type DraftField,
  blankDraft,
  blankField,
  copyOf,
  fromDefinition,
  groupsOf,
  lostOnChange,
  previewFields,
  toRaw,
} from './draft';
import { FieldEditor, fieldControlId } from './FieldEditor';
import { FieldList } from './FieldList';
import { FieldSheet } from './FieldSheet';
import { setFlash } from './flash';
import { FormPreview } from './FormPreview';
import { CARE_ICON } from './icons';
import { actionMessage } from './messages';
import { move } from './reorder';
import type { FieldType, Template } from './types';
import '../../styles/care.css';

const NARROW_QUERY = '(max-width: 1199.98px)';

type Source =
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'error'; message: string };

export function TemplateEditorPage({
  mode,
  id,
  fromId,
  canEdit,
  go,
}: {
  mode: 'new' | 'edit';
  id?: string; // modo edit
  fromId?: string | null; // modo new: duplicar a partir deste modelo
  canEdit: boolean;
  go: (path: string) => void;
}) {
  const uid = useId();
  const mobile = useMobile();
  const narrow = useMediaQuery(NARROW_QUERY);
  const initial = useRef<Draft | null>(null);
  if (initial.current === null) initial.current = blankDraft();

  const [source, setSource] = useState<Source>(
    mode === 'edit' || fromId ? { status: 'loading' } : { status: 'ready' },
  );
  const [template, setTemplate] = useState<Template | null>(null);
  const [draft, setDraft] = useState<Draft>(initial.current);
  const [baseline, setBaseline] = useState(() => JSON.stringify(toRaw(initial.current as Draft)));
  const [open, setOpen] = useState<number | null>(0);
  const [sheet, setSheet] = useState<number | null>(null);
  const [view, setView] = useState<'fields' | 'pv'>('fields');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [live, setLive] = useState('');
  const [focusId, setFocusId] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const summaries = useRef<Record<string, HTMLButtonElement | null>>({});
  const attempt = useRef<{ fingerprint: string; requestId: string } | null>(null);
  const alive = useRef(true);

  const dirty = !saved && (baseline === '' || JSON.stringify(toRaw(draft)) !== baseline);
  useUnsavedChanges(dirty);

  const load = useCallback(async () => {
    const from = mode === 'edit' ? id : fromId;
    if (!from) return;
    try {
      const { template: found } = await careApi.get(from);
      if (!alive.current) return;
      if (mode === 'edit') {
        const next = fromDefinition(found);
        setTemplate(found);
        setDraft(next);
        setBaseline(JSON.stringify(toRaw(next)));
      } else {
        setDraft(copyOf(found));
        setBaseline(''); // já nasce com alterações a salvar
      }
      setOpen(0);
      setSheet(null);
      setErrors({});
      setSource({ status: 'ready' });
    } catch (error) {
      if (!alive.current) return;
      setSource({
        status: 'error',
        message:
          error instanceof CareApiError && error.code === 'not-found'
            ? 'Este cuidado não existe mais.'
            : actionMessage(error),
      });
    }
  }, [mode, id, fromId]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  // Girar o aparelho: a folha vira campo aberto na sanfona, e o contrário, sem perder o rascunho.
  useEffect(() => {
    if (!mobile && sheet !== null) {
      setOpen(sheet);
      setSheet(null);
    }
  }, [mobile, sheet]);

  useEffect(() => {
    if (!focusId) return;
    const element = document.getElementById(focusId);
    if (element) {
      element.focus();
      setFocusId(null);
    }
  });
  useEffect(() => {
    if (!focusKey) return;
    summaries.current[focusKey]?.focus();
    setFocusKey(null);
  }, [focusKey]);

  // A barra de salvar fixa não pode cobrir o controle que recebe foco: o navegador só rola quando o
  // controle sai da tela, e ele pode estar à vista, mas por baixo da barra (tela baixa, texto grande).
  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target || target.closest('.care-fsheet, [role="dialog"]')) return;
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

  const groups = useMemo(() => groupsOf(draft), [draft]);
  const shown = useMemo(() => previewFields(draft), [draft]);
  const invalid = useMemo(() => {
    const set = new Set<number>();
    for (const path of Object.keys(errors)) {
      const match = /^fields\.(\d+)/.exec(path);
      if (match) set.add(Number(match[1]));
    }
    return set;
  }, [errors]);

  const clear = (...paths: string[]) =>
    setErrors((old) => {
      if (!paths.some((path) => path in old)) return old;
      const next = { ...old };
      for (const path of paths) delete next[path];
      return next;
    });

  const patchField = (index: number, patch: Partial<DraftField>) => {
    setDraft((old) => ({
      ...old,
      fields: old.fields.map((field, i) => (i === index ? { ...field, ...patch } : field)),
    }));
    clear(...Object.keys(patch).map((prop) => `fields.${index}.${prop}`));
  };

  const changeType = (index: number, type: FieldType) => {
    const field = draft.fields[index];
    patchField(index, { type, lost: lostOnChange(field, type) });
    clear(`fields.${index}.type`, `fields.${index}.options`, `fields.${index}.min`, `fields.${index}.max`);
  };

  function openField(index: number) {
    setView('fields');
    if (mobile) setSheet(index);
    else setOpen(index);
  }

  function addField() {
    if (draft.fields.length >= MAX_FIELDS) return;
    const field = blankField();
    const index = draft.fields.length;
    setDraft((old) => ({ ...old, fields: [...old.fields, field] }));
    clear('fields');
    openField(index);
    setFocusId(fieldControlId(uid, index, 'label'));
  }

  function removeField(index: number) {
    setDraft((old) => ({ ...old, fields: old.fields.filter((_, i) => i !== index) }));
    setErrors({});
    setOpen(null);
    setSheet(null);
    setFocusId(`${uid}-add`);
  }

  function moveField(from: number, to: number) {
    if (to < 0 || to >= draft.fields.length || from === to) return;
    const field = draft.fields[from];
    setDraft((old) => ({ ...old, fields: move(old.fields, from, to) }));
    setOpen((current) => (current === from ? to : current));
    setLive(`Campo ${field.label.trim() || 'sem nome'} movido para a posição ${to + 1}.`);
    setFocusKey(field.key);
  }

  function toggle(index: number) {
    if (mobile) setSheet(index);
    else setOpen((current) => (current === index ? null : index));
  }

  /** Mostra o erro junto ao campo, abre o campo (ou a folha) e leva o foco ao controle (FR-022). */
  function showError(path: string, text: string) {
    setErrors({ [path]: text });
    setMessage(null);
    if (path === 'name' || path === 'description') {
      setFocusId(`${uid}-${path}`);
      return;
    }
    const match = /^fields\.(\d+)(?:\.(\w+))?$/.exec(path);
    if (!match) {
      setFocusId(`${uid}-add`);
      return;
    }
    const index = Number(match[1]);
    const prop = match[2] === 'options' ? 'options-add' : !match[2] || match[2] === 'key' ? 'label' : match[2];
    openField(index);
    setFocusId(fieldControlId(uid, index, prop));
  }

  function intent(fingerprint: string): string {
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, requestId: newRequestId() };
    }
    return attempt.current.requestId;
  }

  async function save() {
    if (saving) return;
    setMessage(null);
    setConflict(false);
    const result = validate(toRaw(draft));
    if (!result.ok) {
      showError(result.field, reasonMessage(result.reason, result.field));
      return;
    }
    setErrors({});
    // O mesmo conteúdo sobre a mesma versão repete o `requestId` (reenvio não duplica); outro
    // conteúdo ganha um novo (R-009).
    const fingerprint = JSON.stringify([template?.id ?? null, template?.version ?? null, result.definition]);
    const requestId = intent(fingerprint);
    setSaving(true);
    try {
      if (mode === 'edit' && template) {
        const reply = await careApi.update(template.id, requestId, template.version, result.definition);
        setFlash(
          reply.changed
            ? `${reply.template.name}: versão ${reply.template.version} salva.`
            : `${reply.template.name}: nada mudou, nenhuma versão nova foi criada.`,
        );
      } else {
        const reply = await careApi.create(requestId, result.definition);
        setFlash(`${reply.template.name}: cuidado criado.`);
      }
      setSaved(true);
      go(CATALOG_PATH);
    } catch (error) {
      if (!alive.current) return;
      handleSaveError(error);
      setSaving(false);
    }
  }

  function handleSaveError(error: unknown) {
    // Sessão vencida ou perfil alterado: explica e mantém o que foi digitado (edge case da spec).
    if (error instanceof ApiError && error.status === 401) {
      setMessage(
        'Sua sessão terminou. Entre novamente em outra aba e salve de novo: o que você digitou continua aqui.',
      );
      return;
    }
    if (error instanceof CareApiError) {
      if (error.code === 'invalid-field' && error.field && error.field !== 'requestId') {
        showError(error.field, reasonMessage(error.reason, error.field));
        return;
      }
      if (error.code === 'name-taken') {
        showError('name', 'Já existe um cuidado com este nome. Use outro nome.');
        return;
      }
      if (error.code === 'template-changed') {
        setConflict(true);
        setFocusId(`${uid}-reload`);
        return;
      }
      if (error.code === 'forbidden') {
        setMessage('Seu perfil não pode alterar os cuidados. O que você digitou continua aqui.');
        return;
      }
    }
    setMessage(actionMessage(error));
  }

  const title = mode === 'edit' ? 'Editar cuidado' : fromId ? 'Duplicar cuidado' : 'Novo cuidado';
  const back = (
    <AppLink to={CATALOG_PATH} go={go} className="care-back">
      <AppIcon d={CARE_ICON.back} />
      Cuidados
    </AppLink>
  );

  if (!canEdit) {
    return (
      <div className="care">
        {back}
        <h1 tabIndex={-1}>{title}</h1>
        <p role="alert">Seu perfil pode consultar os cuidados, mas não criar nem editar.</p>
      </div>
    );
  }
  if (source.status === 'loading') {
    return (
      <div className="care">
        {back}
        <h1 tabIndex={-1}>{title}</h1>
        <p role="status">Carregando o cuidado…</p>
      </div>
    );
  }
  if (source.status === 'error') {
    return (
      <div className="care">
        {back}
        <h1 tabIndex={-1}>{title}</h1>
        <p role="alert">{source.message}</p>
        <button
          type="button"
          className="care-btn"
          onClick={() => {
            setSource({ status: 'loading' });
            void load();
          }}
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  const editorOf = (index: number, remove: boolean): ReactNode => (
    <FieldEditor
      uid={uid}
      index={index}
      field={draft.fields[index]}
      groups={groups}
      errors={errors}
      onChange={(patch) => patchField(index, patch)}
      onType={(type) => changeType(index, type)}
      onRemove={remove ? () => removeField(index) : undefined}
    />
  );

  const basics = (
    <div className="care-basics">
      <div className="care-field">
        <label htmlFor={`${uid}-name`}>
          Nome do cuidado <span className="care-req">*</span>
        </label>
        <input
          id={`${uid}-name`}
          value={draft.name}
          maxLength={MAX_NAME}
          placeholder="Ex.: Curativo"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? `${uid}-name-error` : undefined}
          onChange={(event) => {
            setDraft((old) => ({ ...old, name: event.target.value }));
            clear('name');
          }}
        />
        {errors.name && (
          <p className="care-error" id={`${uid}-name-error`}>
            {errors.name}
          </p>
        )}
      </div>
      <div className="care-field">
        <label htmlFor={`${uid}-description`}>
          Descrição <span className="care-opt">(opcional)</span>
        </label>
        <textarea
          id={`${uid}-description`}
          rows={2}
          value={draft.description}
          maxLength={MAX_DESCRIPTION}
          placeholder="Explique o que será registrado"
          aria-invalid={errors.description ? true : undefined}
          onChange={(event) => {
            setDraft((old) => ({ ...old, description: event.target.value }));
            clear('description');
          }}
        />
        {errors.description && <p className="care-error">{errors.description}</p>}
      </div>
    </div>
  );

  const fieldsBlock = (
    <div>
      <div className="care-flhead">
        <h2>Campos do formulário</h2>
        <span className="care-flhead-count">
          {draft.fields.length} {draft.fields.length === 1 ? 'campo' : 'campos'}
        </span>
      </div>
      <p className="care-help">
        {mobile
          ? 'Toque num campo para editar. Arraste pela alça ⠿ para mudar a ordem.'
          : 'Abra um campo para editar. Arraste pela alça ⠿ ou use Subir/Descer para mudar a ordem.'}
      </p>
      <FieldList
        uid={uid}
        fields={draft.fields}
        open={open}
        mobile={mobile}
        invalid={invalid}
        onToggle={toggle}
        onMove={moveField}
        summaryRef={(key, node) => {
          summaries.current[key] = node;
        }}
        renderBody={(index) => editorOf(index, true)}
      />
      {errors.fields && (
        <p className="care-error" role="alert">
          {errors.fields}
        </p>
      )}
      <button
        type="button"
        id={`${uid}-add`}
        className="care-btn care-addf"
        disabled={draft.fields.length >= MAX_FIELDS}
        onClick={addField}
      >
        <AppIcon d={CARE_ICON.plus} />
        Adicionar campo
      </button>
      <p className="visually-hidden" aria-live="polite">
        {live}
      </p>
    </div>
  );

  const preview = (
    <aside className="care-pvside" aria-labelledby={`${uid}-pv-title`}>
      <h2 id={`${uid}-pv-title`}>Prévia do formulário</h2>
      <p className="care-help">Atualiza enquanto você edita.</p>
      <FormPreview fields={shown} idPrefix={`${uid}-pv`} />
    </aside>
  );

  let content: ReactNode;
  if (!narrow) {
    content = (
      <div className="care-ed is-wide">
        <div>
          {basics}
          {fieldsBlock}
        </div>
        {preview}
      </div>
    );
  } else {
    content = (
      <>
        <div role="tablist" className="care-etabs" aria-label="Editor">
          {(['fields', 'pv'] as const).map((item) => (
            <button
              key={item}
              type="button"
              className="care-etab"
              role="tab"
              id={`${uid}-tab-${item}`}
              aria-selected={view === item}
              aria-controls={`${uid}-view`}
              onClick={() => setView(item)}
            >
              {item === 'fields' ? 'Campos' : 'Prévia'}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`${uid}-view`} aria-labelledby={`${uid}-tab-${view}`}>
          {view === 'fields' ? (
            <>
              {basics}
              {fieldsBlock}
            </>
          ) : (
            preview
          )}
        </div>
      </>
    );
  }

  const status = dirty
    ? 'Alterações não salvas'
    : template
      ? `Versão ${template.version} · sem alterações`
      : 'Ainda não salvo';
  const sub =
    mode === 'edit'
      ? 'Ao salvar, uma nova versão é criada; a anterior fica guardada no histórico.'
      : 'Comece pelo nome e adicione as respostas que deseja registrar.';
  const sheeted = mobile && sheet !== null && draft.fields[sheet] ? sheet : null;

  return (
    <div className="care">
      {back}
      <h1 tabIndex={-1}>{title}</h1>
      <p className="care-lead care-sub">{sub}</p>
      {conflict && (
        <div className="care-notice is-error" role="alert">
          <p>
            Este cuidado recebeu uma versão mais recente. Recarregar mostra a versão atual e descarta
            as alterações que você ainda não salvou.
          </p>
          <button
            type="button"
            id={`${uid}-reload`}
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
      {content}
      <div className="care-savebar">
        <div className="care-st">
          <strong>{draft.name.trim() || 'Novo cuidado'}</strong>
          <span className="care-st-text" role="status">
            {status}
          </span>
        </div>
        <div className="care-bs">
          <AppLink to={CATALOG_PATH} go={go} className="care-btn is-ghost">
            Descartar
          </AppLink>
          <button type="button" className="care-btn is-primary" disabled={saving} onClick={save}>
            {saving ? 'Salvando…' : 'Salvar cuidado'}
          </button>
        </div>
      </div>
      {sheeted !== null && (
        <FieldSheet
          title={draft.fields[sheeted].label.trim() || 'Campo sem nome'}
          position={sheeted + 1}
          total={draft.fields.length}
          onDone={() => {
            setFocusKey(draft.fields[sheeted].key);
            setSheet(null);
          }}
          onRemove={() => removeField(sheeted)}
        >
          {editorOf(sheeted, false)}
        </FieldSheet>
      )}
    </div>
  );
}
