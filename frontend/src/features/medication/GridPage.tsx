// Grade do mês de um residente (017, US5; print 14): uma linha por medicamento e horário (e uma por
// "se necessário"), uma coluna por dia, como a folha de papel. As marcas vêm prontas do servidor
// (D-008). Tocar numa dose abre o popup da dose; num dia "se necessário", os registros dele.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppLink } from '../access/AppShell';
import { medicationApi } from './api';
import { DoseSheet } from './DoseSheet';
import { brDate, brShort, outcomeText, title } from './format';
import { Icon } from './icons';
import { PrnDialog } from './PrnDialog';
import { SheetShell } from './SheetShell';
import type { AdministrationView, GridCell, GridRow, GridView } from './types';
import '../../styles/care.css';
import '../../styles/medication.css';

const MONTHS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];
const MARKS = {
  given: { sign: '✓', label: 'Administrado' },
  not_given: { sign: '✗', label: 'Não administrado' },
  late: { sign: '!', label: 'Atrasado' },
  pending: { sign: '·', label: 'Pendente' },
  none: { sign: '', label: 'Fora do período' },
} as const;
const HISTORY_MONTHS = 12;

const monthName = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} de ${month.slice(0, 4)}`;

/** O mês de hoje e os anteriores, do mais novo ao mais antigo. */
function monthOptions(today: string): string[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1;
  return Array.from({ length: HISTORY_MONTHS }, (_, i) =>
    new Date(Date.UTC(year, month - i, 1)).toISOString().slice(0, 7),
  );
}

type Open =
  | { kind: 'dose'; taskId: string }
  | { kind: 'day'; row: GridRow; cell: GridCell }
  | { kind: 'correct'; record: AdministrationView };

export function GridPage({ residentId, go }: { residentId: string; go: (path: string) => void }) {
  const [month, setMonth] = useState<string | undefined>(undefined);
  const [data, setData] = useState<GridView | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<Open | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const wrap = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const request = useRef(0);

  const load = useCallback(async () => {
    const mine = ++request.current;
    try {
      const next = await medicationApi.grid(residentId, month);
      if (mine !== request.current) return;
      setData(next);
      setFailed(false);
    } catch {
      if (mine === request.current) setFailed(true);
    }
  }, [residentId, month]);

  useEffect(() => {
    void load();
  }, [load]);

  // No celular a grade abre rolada até o dia de hoje.
  const shown = data?.month;
  useEffect(() => {
    const box = wrap.current;
    const today = box?.querySelector<HTMLElement>('thead th.is-today');
    if (shown && box && today && box.scrollWidth > box.clientWidth) {
      box.scrollLeft = today.offsetLeft - box.clientWidth / 2;
    }
  }, [shown]);

  const close = (message?: string) => {
    setOpen(null);
    if (message) setNotice(message);
    opener.current?.focus();
    void load();
  };

  const show = (next: Open, from: HTMLElement) => {
    opener.current = from;
    setNotice(null);
    setOpen(next);
  };

  const back = `/app/residentes/${residentId}?aba=medicamentos`;
  const first = data?.resident.name.split(' ')[0];
  const month0 = data ? data.month : '';
  const todayDay = data && data.today.slice(0, 7) === data.month ? Number(data.today.slice(8, 10)) : 0;
  const days = data ? Array.from({ length: data.days }, (_, i) => i + 1) : [];
  const weekend = (day: number) => {
    const weekday = new Date(`${month0}-${String(day).padStart(2, '0')}T12:00:00Z`).getUTCDay();
    return weekday === 0 || weekday === 6;
  };
  const dayClass = (day: number) => (day === todayDay ? 'is-today' : weekend(day) ? 'is-weekend' : undefined);

  function cell(row: GridRow, item: GridCell) {
    const today = item.day === todayDay ? ' is-today' : '';
    const date = `${String(item.day).padStart(2, '0')}/${month0.slice(5, 7)}`;
    const name = `${title(row)}, ${row.time ?? 'se necessário'}, ${date}`;
    if (row.kind === 'prn') {
      if (!item.entries) return <td key={item.day} className={today.trim() || undefined} />;
      return (
        <td key={item.day} className={`is-sos${today}`}>
          <button
            type="button"
            className="md-cell"
            aria-label={`${name}: ${item.count} ${item.count === 1 ? 'dose' : 'doses'}`}
            onClick={(event) => show({ kind: 'day', row, cell: item }, event.currentTarget)}
          >
            {item.count}
          </button>
        </td>
      );
    }
    const future = data !== null && `${month0}-${String(item.day).padStart(2, '0')}` > data.today;
    if (item.mark === 'none') {
      return (
        <td key={item.day} className={`is-out${today}`} title="Fora do período ou dia não previsto">
          <span className="care-sr">Fora do período</span>
        </td>
      );
    }
    if (item.mark === 'pending' && future) return <td key={item.day} />;
    const mark = MARKS[item.mark];
    const taskId = item.taskId as string;
    return (
      <td key={item.day} className={`is-${item.mark}${today}`}>
        <button
          type="button"
          className="md-cell"
          title={mark.label}
          aria-label={`${name}: ${mark.label}`}
          onClick={(event) => show({ kind: 'dose', taskId }, event.currentTarget)}
        >
          {mark.sign}
        </button>
      </td>
    );
  }

  return (
    <div className="md md-gridpage">
      <AppLink to={back} go={go} className="md-back">
        <Icon name="back" />
        Medicamentos{first ? ` de ${first}` : ''}
      </AppLink>
      <h1>Grade do mês</h1>
      {data && (
        <p className="md-lead">
          {data.resident.name} · cada linha é um medicamento num horário, como a folha de papel.
        </p>
      )}
      {failed && (
        <div className="care-notice is-error" role="alert">
          <p>Não foi possível carregar a grade.</p>
          <button type="button" className="care-btn is-small" onClick={() => void load()}>
            Tentar de novo
          </button>
        </div>
      )}
      {!data && !failed && <p role="status">Carregando a grade…</p>}
      {notice && (
        <p className="care-notice" role="status">
          {notice}
        </p>
      )}
      {data && (
        <>
          <div className="md-gtools">
            <div className="care-field">
              <label htmlFor="md-month">Mês</label>
              <select id="md-month" value={month ?? data.month} onChange={(e) => setMonth(e.target.value)}>
                {monthOptions(data.today).map((value) => (
                  <option key={value} value={value}>
                    {monthName(value)}
                  </option>
                ))}
              </select>
            </div>
            <button type="button" className="care-btn" disabled title="PDF é a entrega 4">
              <Icon name="print" />
              PDF (entrega 4)
            </button>
          </div>
          {data.rows.length === 0 ? (
            <p className="md-empty">Nenhum medicamento neste mês.</p>
          ) : (
            <section
              ref={wrap}
              className="md-gwrap"
              // biome-ignore lint/a11y/noNoninteractiveTabindex: a grade rola para os lados pelo teclado
              tabIndex={0}
              aria-label={`Grade de ${monthName(data.month).toLowerCase()}, role para os lados`}
            >
              <table className="md-grid">
                <thead>
                  <tr>
                    <th scope="col" className="md-rowhead">
                      Medicamento · horário
                    </th>
                    {days.map((day) => (
                      <th key={day} scope="col" className={dayClass(day)}>
                        {day}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={`${row.medicationId}-${row.time ?? 'prn'}`} data-ended={row.ended || undefined}>
                      <th scope="row" className="md-rowhead">
                        {title(row)}
                        <small className="md-rowsmall">
                          {row.kind === 'prn'
                            ? 'Se necessário (doses no dia)'
                            : `${row.time} · ${row.dose}${row.ended && row.endsOn ? ` · até ${brShort(row.endsOn)}` : ''}`}
                        </small>
                      </th>
                      {row.cells.map((item) => cell(row, item))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          <ul className="md-legend">
            {(['given', 'not_given', 'late', 'pending'] as const).map((mark) => (
              <li key={mark}>
                <i className={`is-${mark}`} aria-hidden="true">
                  {MARKS[mark].sign}
                </i>
                {MARKS[mark].label}
              </li>
            ))}
            <li>
              <i className="is-sos" aria-hidden="true">
                2
              </i>
              Doses “se necessário”
            </li>
            <li>
              <i className="is-out" aria-hidden="true" />
              Fora do período
            </li>
          </ul>
          <p className="md-info">
            <Icon name="alert" small />
            <span>
              Tocar numa célula abre quem registrou, quando e a observação, com “Corrigir” para enfermagem e
              gestor (correção guarda o anterior).
            </span>
          </p>
        </>
      )}

      {open?.kind === 'dose' && (
        <DoseSheet
          taskId={open.taskId}
          backLabel="Voltar à grade"
          onClose={() => {
            setOpen(null);
            opener.current?.focus();
          }}
          onChanged={(message) => {
            if (message) setNotice(message);
            void load();
          }}
        />
      )}
      {open?.kind === 'day' && data && (
        <SheetShell
          heading={`${title(open.row)} em ${brDate(`${data.month}-${String(open.cell.day).padStart(2, '0')}`)}`}
          onClose={() => close()}
          foot={
            <button type="button" className="care-btn is-primary" onClick={() => close()}>
              Voltar à grade
            </button>
          }
        >
          <ul className="md-entries">
            {open.cell.entries?.map((entry) => (
              <li key={entry.id}>
                <span>
                  <b>{entry.givenAt.slice(11, 16)}</b> ·{' '}
                  {outcomeText(entry)} · {entry.by.name}
                  {entry.corrected && ' (corrigido)'}
                  {entry.note && <small className="md-entry-note">{entry.note}</small>}
                </span>
                {entry.canCorrect && (
                  <button
                    type="button"
                    className="care-btn is-small"
                    onClick={() => setOpen({ kind: 'correct', record: entry })}
                  >
                    <Icon name="edit" small />
                    Corrigir
                  </button>
                )}
              </li>
            ))}
          </ul>
        </SheetShell>
      )}
      {open?.kind === 'correct' && data && (
        <PrnDialog
          record={open.record}
          doseUnit={data.rows.find((row) => row.medicationId === open.record.medicationId)?.doseUnit}
          resident={data.resident}
          onClose={() => close()}
          onSaved={close}
        />
      )}
    </div>
  );
}