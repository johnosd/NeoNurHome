// Nova avaliação, reavaliação e correção (020, prints 05b, 05c, 05d2). Uma versão de DOM; a
// largura só muda o CSS e quais seções começam abertas.

import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { AppLink } from '../../access/AppLink';
import { useUnsavedChanges } from '../../access/leaveGuard';
import { handleUnauthenticated } from '../../access/useSession';
import { newRequestId, ResidentsApiError, residentsApi } from '../api';
import { useMobile } from '../mobile';
import type { ResidentView } from '../types';
import { AssessmentControl } from './AssessmentControl';
import { assessmentsApi, type Detail, leaveNotice, type List } from './api';
import { type Data, fieldOf, formatDay, get, rowText, set, shows, toApi, toForm } from './compare';
import { FLAT, ROWS, type Row, SECTIONS, UNITS } from './schema';
import '../../../styles/complementos.css';

const REASONS: Record<string, string> = {
  required: 'Preencha este campo.',
  future: 'A data não pode ser no futuro.',
  'out-of-range': 'Valor fora do intervalo aceito.',
  paired: 'Informe as duas pressões.',
  'too-long': 'Texto longo demais.',
};

export function todayLocal(): string {
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

interface Loaded {
  resident: ResidentView;
  list: List;
  current: Detail | null;
}

export function AssessmentEditorPage({
  residentId,
  assessmentId,
  go,
}: {
  residentId: string;
  assessmentId?: string;
  go: (path: string) => void;
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([
      residentsApi.get(residentId),
      assessmentsApi.list(residentId),
      assessmentId ? assessmentsApi.get(residentId, assessmentId) : null,
    ]).then(
      ([{ resident }, list, found]) => {
        if (alive) setLoaded({ resident, list, current: found?.assessment ?? null });
      },
      (failure) => {
        if (alive && !handleUnauthenticated(failure)) setFailed(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [residentId, assessmentId]);

  const allowed =
    loaded &&
    (loaded.current
      ? loaded.current.permissions.canCorrect
      : loaded.list.permissions.canCreate);
  if (loaded && allowed) {
    return <Editor {...loaded} go={go} />;
  }
  return (
    <div className="rs-page">
      <AppLink to={`/app/residentes/${residentId}`} go={go} className="rs-pback">
        ‹ Voltar ao perfil
      </AppLink>
      <h1 tabIndex={-1}>Avaliação de enfermagem</h1>
      {failed || loaded ? (
        <p className="form-alert" role="alert">
          {failed ? 'Não foi possível abrir a avaliação.' : 'Seu perfil não pode registrar aqui.'}
        </p>
      ) : (
        <p role="status">Carregando…</p>
      )}
    </div>
  );
}

function Editor({ resident, list, current, go }: Loaded & { go: (path: string) => void }) {
  const mobile = useMobile();
  const profile = `/app/residentes/${resident.id}`;
  const previous = current ? null : (list.assessments[0] ?? null);
  const oldest = list.assessments.at(-1) ?? null;
  const before = useMemo(() => (previous ? toForm(previous.data) : null), [previous]);
  const [initial] = useState(() => ({
    data: current ? toForm(current.data) : ({} as Data),
    date: current?.assessedOn ?? todayLocal(),
  }));
  const [data, setData] = useState<Data>(initial.data);
  const [date, setDate] = useState(initial.date);
  const [reason, setReason] = useState('');
  const [copied, setCopied] = useState<string[]>([]);
  const [open, setOpen] = useState<string[]>(() =>
    mobile ? Object.keys(ROWS).slice(0, 2) : Object.keys(ROWS),
  );
  const [error, setError] = useState<{ field: string; message: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [saved, setSaved] = useState(false);
  const request = useRef<{ content: string; id: string } | null>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const content = JSON.stringify({ assessedOn: date, data: toApi(data), reason: reason.trim() });
  const dirty =
    !saved && (date !== initial.date || reason !== '' || JSON.stringify(toApi(data)) !== JSON.stringify(toApi(initial.data)));
  useUnsavedChanges(dirty);

  useEffect(() => {
    if (error) alert.current?.focus();
  }, [error]);

  const admission = current
    ? current.kind === 'admission'
    : !oldest || date < oldest.assessedOn;
  const kind = admission ? 'Admissão' : 'Reavaliação';
  const title = current
    ? `Corrigir ${kind.toLowerCase()} de ${formatDay(current.assessedOn)}`
    : admission && !oldest
      ? 'Avaliação de admissão'
      : 'Nova avaliação de enfermagem';

  function toggle(section: string, on: boolean) {
    setOpen((now) =>
      on ? [...new Set([...now, section])] : now.filter((key) => key !== section),
    );
  }
  function jump(section: string) {
    toggle(section, true);
    requestAnimationFrame(() =>
      document.getElementById(`ev-${section}`)?.scrollIntoView?.({ block: 'start' }),
    );
  }
  function change(next: Data) {
    setData(next);
    setError(null);
  }
  function copy(section: string) {
    if (!before) return;
    const next = { ...data };
    if (before[section] === undefined) delete next[section];
    else next[section] = structuredClone(before[section]);
    change(next);
    setCopied((now) => [...now, section]);
  }

  function status(section: string) {
    const rows = ROWS[section];
    const texts = rows.map((row) => rowText(section, row, data, UNITS));
    const filled = texts.filter(Boolean).length;
    const changed = before
      ? rows.filter((row, i) => texts[i] && texts[i] !== rowText(section, row, before, UNITS)).length
      : 0;
    const changedText = changed ? (changed === 1 ? '1 mudou' : `${changed} mudaram`) : '';
    return {
      filled,
      changed,
      short: changedText || (filled ? `${filled} de ${rows.length}` : '—'),
      full: `Preenchidos: ${filled} de ${rows.length}${changedText ? ` · ${changedText}` : ''}`,
    };
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    if (!date) {
      setError({ field: 'assessedOn', message: 'Informe a data da avaliação.' });
      return;
    }
    if (request.current?.content !== content) {
      request.current = { content, id: newRequestId() };
    }
    setSending(true);
    setError(null);
    const body = { requestId: request.current.id, assessedOn: date, data: toApi(data) };
    try {
      const { assessment } = current
        ? await assessmentsApi.correct(resident.id, current.id, {
            ...body,
            version: current.version,
            reason: reason.trim(),
          })
        : await assessmentsApi.create(resident.id, body);
      setSaved(true);
      leaveNotice(current ? 'Correção salva.' : 'Avaliação salva.');
      go(`${profile}/avaliacoes/${assessment.id}`);
    } catch (failure) {
      setSending(false);
      if (handleUnauthenticated(failure)) return;
      if (failure instanceof ResidentsApiError && failure.code === 'invalid-field') {
        const field = String(failure.body.field ?? '');
        const section = field.split('.')[0];
        if (ROWS[section]) toggle(section, true);
        setError({
          field,
          message: REASONS[String(failure.body.reason)] ?? 'Valor inválido. Confira o campo.',
        });
      } else if (failure instanceof ResidentsApiError && failure.code === 'assessment-changed') {
        setError({
          field: '',
          message: 'Outra pessoa corrigiu esta avaliação. Reabra a tela para ver a versão atual.',
        });
      } else {
        setError({ field: '', message: 'Não foi possível salvar. Tente de novo.' });
      }
    }
  }

  const badRow = (section: string, row: Row) =>
    row.keys.some((key) => {
      const path = FLAT.includes(section) ? section : `${section}.${key}`;
      return error?.field === path || error?.field.startsWith(`${path}.`);
    });
  const sectionsWithData = Object.keys(ROWS).filter((key) => status(key).filled > 0).length;
  const person = resident.name.split(' ').slice(0, 2).join(' ');
  const author = list.author;

  return (
    <form className="rs-page cr-ev" onSubmit={submit} noValidate>
      <AppLink to={profile} go={go} className="rs-pback">
        ‹ {person}
      </AppLink>
      <h1 tabIndex={-1}>{title}</h1>
      <p className="cr-who">
        {resident.name}
        {resident.recordNumber ? <b> · Prontuário {resident.recordNumber}</b> : null}
      </p>
      <div className="cr-evgrid">
        <nav className="cr-evnav" aria-label="Seções da avaliação">
          <h2>Seções</h2>
          <ol>
            {Object.keys(ROWS).map((key) => {
              const state = status(key);
              return (
                <li key={key}>
                  <button type="button" onClick={() => jump(key)}>
                    <span>{SECTIONS[key].title}</span>
                    <small className={state.changed ? 'is-changed' : undefined}>{state.short}</small>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
        <div className={`cr-evmain${before ? ' is-compare' : ''}`}>
          <section className="cr-evid" aria-label="Identificação da avaliação">
            <div className="cr-kvs">
              <div>
                <small>Tipo</small>
                <span className={`cr-kind is-${admission ? 'admission' : 'reassessment'}`}>
                  {kind}
                </span>
                {!current && (
                  <small>
                    {admission || !oldest
                      ? `É a primeira avaliação de ${person.split(' ')[0]}.`
                      : `Já existe a admissão de ${formatDay(oldest.assessedOn)}.`}
                  </small>
                )}
              </div>
              <label className="field">
                <span>Data da avaliação *</span>
                <input
                  type="date"
                  required
                  value={date}
                  max={todayLocal()}
                  aria-invalid={error?.field === 'assessedOn'}
                  onChange={(event) => {
                    setDate(event.target.value);
                    setError(null);
                  }}
                />
                <small>Pode ser no passado (para transcrever o papel), nunca no futuro.</small>
              </label>
              {author && (
                <div>
                  <small>{current ? 'Correção por' : 'Registrada por'}</small>
                  <b>{author.name}</b>
                  <small>{author.registration ?? 'sem registro profissional'} · automático</small>
                </div>
              )}
            </div>
            {previous && (
              <p className="cr-note">
                Comparando com a{' '}
                <b>
                  {previous.kind === 'admission' ? 'admissão' : 'reavaliação'} de{' '}
                  {formatDay(previous.assessedOn)}
                </b>{' '}
                ({previous.by.name}). Nada é copiado sem você confirmar: use “Igual à anterior” na
                seção que não mudou ou preencha o que mudou. Campo vazio fica como “não avaliado”.
              </p>
            )}
            {current && (
              <>
                <p className="cr-note">
                  A versão atual fica guardada no histórico desta avaliação e nos Logs.{' '}
                  <AppLink to={`${profile}/avaliacoes/${current.id}`} go={go}>
                    Ver histórico
                  </AppLink>
                </p>
                <label className="field">
                  <span>Motivo da correção (opcional)</span>
                  <input
                    value={reason}
                    maxLength={200}
                    placeholder="Ex.: peso digitado errado"
                    onChange={(event) => setReason(event.target.value)}
                  />
                </label>
              </>
            )}
            {!previous && !current && (
              <p className="hint">
                Só a data é obrigatória. As medidas entram nos relatórios junto das medições da
                Rotina, com a origem “avaliação de enfermagem”.
              </p>
            )}
          </section>

          {Object.entries(ROWS).map(([section, rows]) => {
            const state = status(section);
            return (
              <details
                key={section}
                id={`ev-${section}`}
                className="cr-evg"
                open={open.includes(section)}
                onToggle={(event) => toggle(section, event.currentTarget.open)}
              >
                <summary>
                  <h2>{SECTIONS[section].title}</h2>
                  <span>{state.full}</span>
                </summary>
                {before && (
                  <button type="button" className="button button-outline cr-same" onClick={() => copy(section)}>
                    {copied.includes(section) ? 'Copiado da anterior' : 'Igual à anterior'}
                    <span className="visually-hidden">: {SECTIONS[section].title}</span>
                  </button>
                )}
                {section === 'dependency' && (
                  <p className="cr-legend">
                    <b>Legenda:</b> 0 = independente · 1 = aparelho · 2 = ajuda de pessoas · 3 =
                    dependente. Sem soma.
                  </p>
                )}
                <div className={`cr-evrows${section === 'vitals' ? ' is-grid' : ''}`}>
                  {rows.map((row) => {
                    const now = rowText(section, row, data, UNITS);
                    const was = before ? rowText(section, row, before, UNITS) : '';
                    const bad = badRow(section, row);
                    return (
                      <div className="cr-evr" key={row.keys[0]}>
                        <div className="cr-rl">
                          {row.label}
                          {row.help && <small>{row.help}</small>}
                        </div>
                        <div className={`cr-rc${row.keys[0] === 'systolic' ? ' is-pair' : ''}`}>
                          {row.keys.map((key) => {
                            const field = fieldOf(section, key);
                            if (!shows(data, section, field)) return null;
                            return (
                              <AssessmentControl
                                key={key}
                                field={field}
                                label={row.keys[0] === 'systolic' ? field.label : row.label}
                                value={get(data, section, key)}
                                today={todayLocal()}
                                invalid={bad}
                                onChange={(value) => change(set(data, section, key, value))}
                              />
                            );
                          })}
                          {bad && <p className="cr-ferr">{error?.message}</p>}
                        </div>
                        {before && (
                          <p className={`cr-prev${now && now !== was ? ' is-changed' : ''}`}>
                            {now && <span className="cr-tag">{now === was ? 'igual' : 'mudou'}</span>}
                            <span>
                              Anterior ({formatDay(previous?.assessedOn ?? '').slice(0, 5)}):{' '}
                              <b>{was || 'não avaliado'}</b>
                            </span>
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </details>
            );
          })}
        </div>
      </div>
      {error && (
        <p ref={alert} className="form-alert" role="alert" tabIndex={-1}>
          {error.message}
        </p>
      )}
      <div className="cr-savebar">
        <div>
          <strong>
            {current ? 'Correção' : kind} de {person}
          </strong>
          <span role="status">
            {dirty ? 'Não salva' : 'Sem alterações'} · {sectionsWithData} de{' '}
            {Object.keys(ROWS).length} seções com dados
          </span>
        </div>
        <div className="cr-bs">
          <AppLink to={profile} go={go} className="button button-outline">
            Descartar
          </AppLink>
          <button type="submit" className="button button-primary" disabled={sending}>
            {sending ? 'Salvando…' : current ? 'Salvar correção' : 'Salvar avaliação'}
          </button>
        </div>
      </div>
    </form>
  );
}
