// Controles e prévia do relatório de um residente (019), como no protótipo aprovado: usado pela aba
// "Relatório" do perfil e pela página "Relatórios".

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { APP_ICON, AppIcon } from '../access/icons';
import { handleUnauthenticated } from '../access/useSession';
import { newRequestId } from '../care/api';
import { reportsApi } from './api';
import {
  addDays,
  br,
  daysBetween,
  periodProblem,
  rangeOf,
  SHORTCUTS,
  shiftProblem,
  type Shortcut,
} from './period';
import { ReportDocument } from './ReportDocument';
import type { ReportDoc, ReportOptions, ReportQuery, ReportShift } from './types';
import '../../styles/reports.css';

const CONTENT_BLOCKS = ['measures', 'care', 'medication', 'supplies'];
const DOWNLOAD = 'M12 3v12m0 0-5-5m5 5 5-5M4 21h16';

/** O plantão que o atalho abre: o que vira a meia-noite (o noturno) ou, sem ele, o último. */
function defaultShift(shifts: ReportShift[]): ReportShift {
  return shifts.find((shift) => shift.end <= shift.start) ?? shifts[shifts.length - 1];
}

function save(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Apagar já cancelaria o download em alguns celulares, que só leem o endereço depois.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function ReportPanel({
  residentId,
  residentName,
  onDocument,
}: {
  residentId: string;
  /** Sem ele (página "Relatórios" aberta pelo endereço), vem do documento. */
  residentName?: string;
  onDocument?: (doc: ReportDoc) => void;
}) {
  const id = useId();
  const [options, setOptions] = useState<ReportOptions | null>(null);
  const [shortcut, setShortcut] = useState<Shortcut | null>('week');
  const [query, setQuery] = useState<ReportQuery | null>(null); // o último período válido
  const [dates, setDates] = useState({ from: '', to: '' }); // o que está nos campos
  // O documento na tela e o pedido que o gerou: o cabeçalho descreve sempre o que está à vista.
  const [shown, setShown] = useState<{ doc: ReportDoc; query: ReportQuery } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pdf, setPdf] = useState<'idle' | 'busy' | 'failed'>('idle');
  const busy = useRef(false);
  const request = useRef<{ key: string; id: string } | null>(null);

  const loadOptions = useCallback(async () => {
    try {
      const found = await reportsApi.options();
      const [from, to] = rangeOf('week', found.today);
      setOptions(found);
      setDates({ from, to });
      setQuery({ from, to, blocks: found.blocks.map((block) => block.key) });
      setLoadFailed(false);
    } catch (error) {
      if (!handleUnauthenticated(error)) setLoadFailed(true);
    }
  }, []);

  useEffect(() => {
    void loadOptions();
  }, [loadOptions]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` só pede outra leitura.
  useEffect(() => {
    if (!query) return;
    let alive = true;
    setLoadFailed(false);
    reportsApi
      .document(residentId, query)
      .then((found) => {
        if (!alive) return;
        setShown({ doc: found, query });
        onDocument?.(found);
      })
      .catch((error) => {
        if (alive && !handleUnauthenticated(error)) setLoadFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [residentId, query, attempt, onDocument]);

  if (!options || !query) {
    return loadFailed ? (
      <div className="rpt-msg is-error" role="alert">
        <span>Não foi possível abrir o relatório.</span>
        <button type="button" className="button button-outline" onClick={() => void loadOptions()}>
          Tentar de novo
        </button>
      </div>
    ) : (
      <p role="status">Carregando o relatório…</p>
    );
  }

  const { today, shifts } = options;
  const onShift = shortcut === 'shift';
  const problem = onShift
    ? shiftProblem(dates.from, today)
    : periodProblem(dates.from, dates.to, today);
  const doc = shown && shown.doc.resident.id === residentId ? shown.doc : null;
  const name = residentName ?? doc?.resident.name ?? '';
  const first = name.trim().split(/\s+/)[0] || 'quem você escolheu';

  function change(next: Partial<ReportQuery>) {
    setPdf('idle');
    setQuery((current) => (current ? { ...current, ...next } : current));
  }

  function pick(next: Shortcut) {
    setShortcut(next);
    if (next === 'shift') {
      const day = addDays(today, -1);
      setDates({ from: day, to: day });
      change({ from: day, to: day, shift: defaultShift(shifts).key });
      return;
    }
    const [from, to] = rangeOf(next, today);
    setDates({ from, to });
    change({ from, to, shift: undefined });
  }

  function typeDate(field: 'from' | 'to', value: string) {
    const next = { ...dates, [field]: value };
    setDates(next);
    setShortcut(null);
    // Período recusado: a prévia continua com o anterior.
    if (!periodProblem(next.from, next.to, today)) change({ ...next, shift: undefined });
  }

  function typeShiftDay(value: string) {
    setDates({ from: value, to: value });
    if (!shiftProblem(value, today)) change({ from: value, to: value });
  }

  function toggle(key: string, checked: boolean) {
    if (!query || !options) return;
    const blocks = options.blocks
      .map((block) => block.key)
      .filter((block) => (block === key ? checked : query.blocks.includes(block)));
    if (!blocks.some((block) => CONTENT_BLOCKS.includes(block))) {
      window.alert('Escolha ao menos um bloco.');
      return;
    }
    change({ blocks });
  }

  async function download() {
    if (!query || busy.current) return;
    busy.current = true;
    setPdf('busy');
    // Repetir depois de um erro usa o mesmo id: uma geração, um evento nos Logs.
    const key = JSON.stringify([residentId, query]);
    if (request.current?.key !== key) request.current = { key, id: newRequestId() };
    try {
      const file = await reportsApi.pdf(residentId, request.current.id, query);
      save(file.blob, file.filename);
      request.current = null;
      setPdf('idle');
    } catch (error) {
      if (!handleUnauthenticated(error)) setPdf('failed');
    } finally {
      busy.current = false;
    }
  }

  const described = shown?.query ?? query;
  const included = options.blocks
    .filter((block) => described.blocks.includes(block.key))
    .map((block) => block.label)
    .join(', ');
  const days = daysBetween(described.from, described.to);

  return (
    <div className="rpt-panel">
      <section className="rpt-controls" aria-labelledby={`${id}-t`}>
        <div className="rpt-top">
          <div>
            <h2 id={`${id}-t`}>Relatório</h2>
            <p>Cuidados, medicação e materiais de {first} no período. O PDF sai igual a esta prévia.</p>
          </div>
          <button
            type="button"
            className="button button-primary rpt-download"
            disabled={pdf === 'busy' || problem !== null}
            aria-busy={pdf === 'busy'}
            onClick={() => void download()}
          >
            {pdf === 'busy' ? (
              'Gerando PDF…'
            ) : (
              <>
                <AppIcon d={DOWNLOAD} /> Baixar PDF
              </>
            )}
          </button>
        </div>
        {pdf === 'busy' && (
          <p className="rpt-msg" role="status">
            Montando o PDF com os registros de agora. Pode levar alguns segundos; o arquivo baixa
            sozinho.
          </p>
        )}
        {pdf === 'failed' && !problem && (
          <div className="rpt-msg is-error" role="alert">
            <span>
              <b>Não foi possível gerar o PDF.</b>
              <br />
              Nenhum arquivo foi baixado. Tente de novo em instantes.
            </span>
            <button type="button" className="button button-outline" onClick={() => void download()}>
              Tentar de novo
            </button>
          </div>
        )}

        <fieldset className="rpt-field">
          <legend>Período</legend>
          <div className="rpt-seg">
            {SHORTCUTS.filter(([key]) => key !== 'shift' || shifts.length > 0).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={shortcut === key} onClick={() => pick(key)}>
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="rpt-row">
          <div className="rpt-dates">
            {onShift ? (
              <>
                <label>
                  Dia em que começa
                  <input
                    type="date"
                    value={dates.from}
                    max={today}
                    aria-invalid={problem !== null}
                    onChange={(event) => typeShiftDay(event.target.value)}
                  />
                </label>
                <label>
                  Plantão
                  <select value={query.shift ?? ''} onChange={(event) => change({ shift: event.target.value })}>
                    {shifts.map((shift) => (
                      <option key={shift.key} value={shift.key}>
                        {shift.name} ({shift.start}–{shift.end})
                      </option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              (['from', 'to'] as const).map((field) => (
                <label key={field}>
                  {field === 'from' ? 'De' : 'Até'}
                  <input
                    type="date"
                    value={dates[field]}
                    max={today}
                    aria-invalid={problem !== null}
                    onChange={(event) => typeDate(field, event.target.value)}
                  />
                </label>
              ))
            )}
          </div>
          <fieldset className="rpt-field">
            <legend>Blocos</legend>
            <div className="rpt-checks">
              {options.blocks.map((block) => (
                <label key={block.key}>
                  <input
                    type="checkbox"
                    checked={query.blocks.includes(block.key)}
                    onChange={(event) => toggle(block.key, event.target.checked)}
                  />
                  {block.label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        {onShift && (
          <p className="rpt-hint">
            Os plantões são os configurados pelo gestor em Configurações. O noturno pertence ao dia em
            que começa.
          </p>
        )}
        {problem && (
          <div className="rpt-msg is-error" role="alert">
            <AppIcon d={APP_ICON.alert} />
            <span>
              <b>{problem[0]}</b> {problem[1]} A prévia abaixo continua com o período anterior.
            </span>
          </div>
        )}
      </section>

      <div className="rpt-preview-head" aria-busy={shown?.query !== query}>
        <h2>Prévia</h2>
        {doc && (
          <span>
            {doc.period.label}
            {described.shift ? '' : ` · ${days} ${days === 1 ? 'dia' : 'dias'}`} · {included} · registros
            até {br(doc.generatedAt.slice(0, 10)).slice(0, 5)} às {doc.generatedAt.slice(11, 16)}
          </span>
        )}
      </div>
      {loadFailed ? (
        <div className="rpt-msg is-error" role="alert">
          <span>Não foi possível montar a prévia.</span>
          <button type="button" className="button button-outline" onClick={() => setAttempt((n) => n + 1)}>
            Tentar de novo
          </button>
        </div>
      ) : doc ? (
        <ReportDocument doc={doc} />
      ) : (
        <p role="status">Montando a prévia…</p>
      )}
    </div>
  );
}
