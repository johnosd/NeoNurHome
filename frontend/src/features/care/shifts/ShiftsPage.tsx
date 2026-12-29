// Configurações › Plantões (020, prints 06, 06b e 06c): só o gestor.

import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ConfigTabs } from '../../access/ConfigTabs';
import { APP_ICON, AppIcon } from '../../access/icons';
import { useUnsavedChanges } from '../../access/leaveGuard';
import { handleUnauthenticated } from '../../access/useSession';
import { CareApiError, newRequestId, send } from '../api';
import { CARE_ICON } from '../icons';
import {
  clock,
  hours,
  MAX_SHIFTS,
  messages,
  NAME_MAX,
  parseShifts,
  problems,
  type ShiftConfig,
  type ShiftDraft,
} from './shifts';
import '../../../styles/care.css';
import '../../../styles/complementos.css';

const COLORS = ['#a7784f', '#352018', '#2f6b3a', '#1f4f7a'];

interface Row extends ShiftDraft {
  uid: string;
}

const rows = (config: ShiftConfig): Row[] =>
  config.shifts.map(({ name, start, end }) => ({ uid: newRequestId(), name, start, end }));
const content = (list: ShiftDraft[]) =>
  JSON.stringify(list.map(({ name, start, end }) => ({ name, start, end })));

export function ShiftsPage({
  go,
  residentsOn = true,
}: {
  go: (path: string) => void;
  residentsOn?: boolean;
}) {
  const [config, setConfig] = useState<ShiftConfig | null>(null);
  const [list, setList] = useState<Row[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const request = useRef<{ content: string; id: string } | null>(null);
  const alert = useRef<HTMLDivElement>(null);

  const apply = useCallback((found: ShiftConfig) => {
    setConfig(found);
    setList(rows(found));
  }, []);
  useEffect(() => {
    send<ShiftConfig>('GET', '/api/care/shifts').then(apply, (failure) => {
      if (handleUnauthenticated(failure)) return;
      setFailed(
        failure instanceof CareApiError && failure.status === 404
          ? 'Os plantões não estão disponíveis.'
          : 'Não foi possível carregar os plantões.',
      );
    });
  }, [apply]);

  const dirty = config !== null && content(list) !== content(config.shifts);
  useUnsavedChanges(dirty);

  async function save(next: ShiftDraft[], done: string) {
    if (!config || sending) return;
    const body = content(next);
    if (request.current?.content !== `${config.version}${body}`) {
      request.current = { content: `${config.version}${body}`, id: newRequestId() };
    }
    setSending(true);
    setNotice(null);
    setFailed(null);
    try {
      apply(
        await send<ShiftConfig>('PUT', '/api/care/shifts', {
          requestId: request.current.id,
          version: config.version,
          shifts: JSON.parse(body),
        }),
      );
      setNotice(done);
    } catch (failure) {
      if (handleUnauthenticated(failure)) return;
      if (failure instanceof CareApiError && failure.code === 'shifts-changed') {
        apply(failure.body.current as ShiftConfig);
        setFailed('Outra pessoa mudou os plantões. A tela mostra a versão atual.');
      } else {
        setFailed('Não foi possível salvar. Tente de novo.');
      }
    } finally {
      setSending(false);
    }
  }

  const found = messages(list);
  const ok = found.length === 0 && 'ok' in parseShifts(list);
  const bad = new Set<number>();
  for (const run of problems(list)) {
    if (run.shifts.length) for (const index of run.shifts) bad.add(index);
    else {
      list.forEach((shift, index) => {
        if (shift.end === clock(run.from) || shift.start === clock(run.to)) bad.add(index);
      });
    }
  }
  const change = (uid: string, key: keyof ShiftDraft, value: string) => {
    setNotice(null);
    setList((now) => now.map((row) => (row.uid === uid ? { ...row, [key]: value } : row)));
  };
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!ok) {
      alert.current?.focus();
      return;
    }
    save(list, 'Plantões salvos. A mudança foi para os Logs.');
  }

  const segments = (from: number, to: number): Array<[number, number]> =>
    to > 1440
      ? [
          [from, 1440],
          [0, to - 1440],
        ]
      : [[from, to]];
  const minute = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const place = (from: number, to: number) => ({
    left: `${from / 14.4}%`,
    width: `${(to - from) / 14.4}%`,
  });
  const complete = list.filter((s) => s.start && s.end);

  return (
    <form className="cr-shifts" onSubmit={submit} noValidate>
      <h1 tabIndex={-1}>Plantões</h1>
      <ConfigTabs current="/app/equipe/plantoes" go={go} residentsOn={residentsOn} careOn />
      <p className="cr-lead">
        Os plantões agrupam a Rotina e servem de filtro no relatório. São só horários: não abrem nem
        fecham turno de ninguém. Entre 1 e 4 plantões, cobrindo as 24 horas sem sobrepor; um plantão
        pode virar a meia-noite.
      </p>
      {notice && (
        <p className="form-notice" role="status">
          {notice}
        </p>
      )}
      {failed && (
        <p className="form-alert" role="alert">
          {failed}
        </p>
      )}
      {config && (
        <>
          <div className="cr-shcols">
            <section className="cr-evid" aria-labelledby="cr-sh-t">
              <h2 id="cr-sh-t">Plantões da casa</h2>
              {list.length === 0 && (
                <p className="hint">Sem plantões: a Rotina agrupa por Manhã, Tarde e Noite.</p>
              )}
              <ul className="cr-shl">
                {list.map((shift, index) => (
                  <li key={shift.uid} className={`cr-shr${bad.has(index) ? ' is-bad' : ''}`}>
                    <label className="field cr-nm">
                      <span>
                        <i style={{ background: COLORS[index] }} aria-hidden="true" />
                        Nome do plantão
                      </span>
                      <input
                        value={shift.name}
                        maxLength={NAME_MAX}
                        onChange={(e) => change(shift.uid, 'name', e.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span>Início</span>
                      <input
                        type="time"
                        value={shift.start}
                        aria-invalid={bad.has(index)}
                        onChange={(e) => change(shift.uid, 'start', e.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span>Fim</span>
                      <input
                        type="time"
                        value={shift.end}
                        aria-invalid={bad.has(index)}
                        onChange={(e) => change(shift.uid, 'end', e.target.value)}
                      />
                    </label>
                    <button
                      type="button"
                      className="button button-outline cr-shrm"
                      aria-label={`Remover ${shift.name || `plantão ${index + 1}`}`}
                      disabled={list.length < 2}
                      onClick={() => setList((now) => now.filter((r) => r.uid !== shift.uid))}
                    >
                      <AppIcon d={CARE_ICON.trash} />
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="button button-outline cr-shadd"
                disabled={list.length >= MAX_SHIFTS}
                onClick={() =>
                  setList((now) => [
                    ...now,
                    { uid: newRequestId(), name: `Plantão ${now.length + 1}`, start: '', end: '' },
                  ])
                }
              >
                <AppIcon d={APP_ICON.plus} /> Adicionar plantão
              </button>
              {list.length >= MAX_SHIFTS && <p className="hint">Máximo de 4 plantões.</p>}
            </section>
            <section className="cr-evid" aria-labelledby="cr-cv-t">
              <h2 id="cr-cv-t">Cobertura das 24 horas</h2>
              <div
                className="cr-bar24"
                role="img"
                aria-label={
                  list.length === 0
                    ? 'Nenhum plantão'
                    : ok
                      ? 'Cobertura completa, sem sobreposição'
                      : found.join(' ')
                }
              >
                {complete.flatMap((shift) => {
                  const first = minute(shift.start);
                  const last = minute(shift.end);
                  const index = list.indexOf(shift);
                  return segments(first, last <= first ? last + 1440 : last)
                    .filter(([a, b]) => b > a)
                    .map(([a, b]) => (
                      <i
                        key={`${shift.uid}-${a}`}
                        style={{ ...place(a, b), background: COLORS[index] }}
                        title={shift.name}
                      >
                        {b - a >= 180 ? shift.name : ''}
                      </i>
                    ));
                })}
                {list.length > 0 &&
                  problems(list).flatMap((run) =>
                    segments(run.from, run.to).map(([a, b]) => (
                      <i
                        key={`p-${a}`}
                        className={run.shifts.length ? 'is-over' : 'is-hole'}
                        style={place(a, b)}
                        title={run.shifts.length ? 'Sobreposição' : 'Sem plantão'}
                      />
                    )),
                  )}
              </div>
              <div className="cr-ticks" aria-hidden="true">
                {['00:00', '06:00', '12:00', '18:00', '24:00'].map((text, index) => (
                  <span key={text} style={{ left: `${index * 25}%` }}>
                    {text}
                  </span>
                ))}
              </div>
              <ul className="cr-covl">
                {complete.map((shift) => (
                  <li key={shift.uid}>
                    <i style={{ background: COLORS[list.indexOf(shift)] }} aria-hidden="true" />
                    {shift.name} {shift.start}–{shift.end} ({hours(shift)})
                  </li>
                ))}
              </ul>
              {list.length > 0 &&
                (ok ? (
                  <p className="cr-ok">Cobertura completa: 24 horas, sem sobreposição.</p>
                ) : (
                  <div ref={alert} className="form-alert" role="alert" tabIndex={-1}>
                    <b>Não dá para salvar.</b>
                    {found.map((text) => (
                      <span key={text} className="cr-line">
                        {text}
                      </span>
                    ))}
                  </div>
                ))}
              <p className="hint">
                A configuração vale para todos os dias que a Rotina e o relatório mostrarem,
                inclusive os passados. Cada mudança fica em Logs.
              </p>
            </section>
          </div>
          <div className="cr-savebar">
            <div>
              <strong>Plantões</strong>
              <span role="status">
                {!ok && list.length > 0
                  ? 'Corrija a cobertura para salvar'
                  : dirty
                    ? 'Alterações não salvas'
                    : 'Sem alterações'}
              </span>
            </div>
            <div className="cr-bs">
              <button
                type="button"
                className="button button-outline cr-remove"
                disabled={sending || config.shifts.length === 0}
                onClick={() =>
                  save([], 'Plantões removidos: a Rotina volta a Manhã, Tarde e Noite.')
                }
              >
                Remover todos
              </button>
              <button
                type="submit"
                className="button button-primary"
                disabled={sending || !dirty}
              >
                {sending ? 'Salvando…' : 'Salvar plantões'}
              </button>
            </div>
          </div>
        </>
      )}
      {!config && !failed && <p role="status">Carregando…</p>}
    </form>
  );
}
