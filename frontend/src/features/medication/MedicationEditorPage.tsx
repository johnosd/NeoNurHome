// Cadastrar, editar e trocar a dose de um medicamento (017, US1), numa tela só, fiel aos prints 05,
// 06, 07 e 16 do protótipo `.docs/prototipos/medicacao/`. Rascunho só em memória; alterações não
// salvas pedem confirmação ao sair (`leaveGuard`). O servidor valida de novo e devolve o erro por
// campo (sem eco do valor); a tela só mostra.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '../access/api';
import { AppLink } from '../access/AppShell';
import { useUnsavedChanges } from '../access/leaveGuard';
import { CareApiError, newRequestId } from '../care/api';
import { houseNow, summarizeSchedule, WEEKDAY_SHORT } from '../care/assignments/schedule';
import { setFlash } from '../care/flash';
import { initials } from '../residents/format';
import { medicationApi } from './api';
import { brDate, title } from './format';
import { Icon } from './icons';
import { FORM_LABELS, ROUTE_LABELS } from './labels';
import { failureMessage, fieldMessage } from './messages';
import { DoseRule } from './OutcomeFields';
import { PrescriptionDialog } from './PrescriptionDialog';
import type { MedicationTab, MedicationView } from './types';
import '../../styles/care.css';
import '../../styles/medication.css';

type Mode = 'new' | 'edit' | 'replace';

interface Draft {
  name: string;
  strength: string;
  form: string;
  route: string;
  dose: string;
  doseVariable: boolean;
  doseUnit: string;
  doseRule: string;
  kind: 'scheduled' | 'prn';
  repeat: 'daily' | 'weekly';
  weekdays: number[];
  times: string[];
  inRoutine: boolean;
  prnWhen: string;
  prnLimit: string;
  startsOn: string;
  endsOn: string;
  guidance: string;
  prescriptionId: string;
  // trocar dose
  from: string;
  reason: string;
}

const addDay = (day: string, amount = 1) => {
  const at = new Date(`${day}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + amount);
  return at.toISOString().slice(0, 10);
};

function draftOf(med: MedicationView | null, mode: Mode, today: string, kind: 'scheduled' | 'prn'): Draft {
  if (!med) {
    return {
      name: '',
      strength: '',
      form: 'comprimido',
      route: 'oral',
      dose: '',
      doseVariable: false,
      doseUnit: '',
      doseRule: '',
      kind,
      repeat: 'daily',
      weekdays: [],
      times: [],
      inRoutine: true,
      prnWhen: '',
      prnLimit: '',
      startsOn: today,
      endsOn: '',
      guidance: '',
      prescriptionId: '',
      from: addDay(today),
      reason: '',
    };
  }
  return {
    name: med.name,
    strength: mode === 'replace' ? '' : med.strength,
    form: med.form,
    route: med.route,
    dose: mode === 'replace' ? '' : med.dose,
    doseVariable: med.doseVariable ?? false,
    doseUnit: med.doseUnit ?? '',
    doseRule: med.doseRule ?? '',
    kind: med.kind,
    repeat: med.schedule?.kind ?? 'daily',
    weekdays: med.schedule?.weekdays ?? [],
    times: med.schedule?.times ?? [],
    inRoutine: med.inRoutine,
    prnWhen: med.prnWhen ?? '',
    prnLimit: med.prnLimit ?? '',
    startsOn: med.startsOn,
    endsOn: med.endsOn ?? '',
    guidance: med.guidance ?? '',
    prescriptionId: med.prescriptionId ?? '',
    from: addDay(today),
    reason: '',
  };
}

function sentence(draft: Draft): string {
  if (draft.kind === 'prn') return 'Se necessário';
  if (!draft.times.length) return '';
  return summarizeSchedule({
    kind: draft.repeat,
    times: draft.times,
    weekdays: draft.repeat === 'weekly' ? draft.weekdays : [],
    monthDays: [],
    onDate: null,
  });
}

/** Campo da API -> campo da tela (`schedule.times.1` -> `times`). */
function fieldKey(field: string): string {
  if (field.startsWith('schedule.times')) return 'times';
  if (field.startsWith('schedule.weekdays')) return 'weekdays';
  if (field.startsWith('schedule')) return 'times';
  return field;
}

export function MedicationEditorPage({
  residentId,
  medicationId,
  mode,
  go,
}: {
  residentId: string;
  medicationId?: string;
  mode: Mode;
  go: (path: string) => void;
}) {
  const today = houseNow().slice(0, 10);
  const [tab, setTab] = useState<MedicationTab | null>(null);
  const [med, setMed] = useState<MedicationView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const initial = useRef<string>('');
  const [newTime, setNewTime] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const intent = useRef<{ key: string; requestId: string } | null>(null);
  const back = `/app/residentes/${residentId}?aba=medicamentos`;
  const [addingRx, setAddingRx] = useState(false);

  /** Receita criada daqui mesmo: recarrega a lista e já a deixa escolhida. */
  async function receiptAdded(message?: string) {
    setAddingRx(false);
    if (!message) return;
    try {
      const data = await medicationApi.tab(residentId);
      const known = new Set(tab?.prescriptions.map((rx) => rx.id));
      const added = data.prescriptions.find((rx) => !known.has(rx.id));
      setTab(data);
      if (added) set('prescriptionId', added.id);
    } catch (failure) {
      setMessage(failureMessage(failure));
    }
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await medicationApi.tab(residentId);
        const found = medicationId ? data.medications.find((m) => m.id === medicationId) ?? null : null;
        if (!alive) return;
        if (medicationId && !found) {
          setLoadError('Não encontramos este medicamento.');
          return;
        }
        if (found && found.group === 'ended') {
          setLoadError('Este medicamento já foi encerrado ou substituído: não pode ser alterado.');
          return;
        }
        if (!data.permissions.canEdit) {
          setLoadError('Seu perfil não cadastra nem altera medicamentos.');
          return;
        }
        const kind = new URLSearchParams(window.location.search).get('modo') === 'prn' ? 'prn' : 'scheduled';
        const start = draftOf(found, mode, today, kind);
        initial.current = JSON.stringify(start);
        setTab(data);
        setMed(found);
        setDraft(start);
      } catch (failure) {
        if (alive) setLoadError(failureMessage(failure));
      }
    })();
    return () => {
      alive = false;
    };
  }, [residentId, medicationId, mode, today]);

  const dirty = !saved && draft !== null && JSON.stringify(draft) !== initial.current;
  useUnsavedChanges(dirty);

  const nurseOnly = useMemo(
    () => (draft && tab ? !tab.permissions.caregiverRoutes.includes(draft.route) : false),
    [draft, tab],
  );

  const heading = mode === 'replace' ? 'Trocar dose' : mode === 'edit' ? 'Editar medicamento' : 'Cadastrar medicamento';
  const firstName = tab?.resident.name.split(/\s+/)[0] ?? '';
  const backLink = (
    <AppLink to={back} go={go} className="care-back">
      <Icon name="back" />
      {firstName ? `Medicamentos de ${firstName}` : 'Medicamentos'}
    </AppLink>
  );

  if (loadError) {
    return (
      <div className="care md">
        {backLink}
        <h1 tabIndex={-1}>{heading}</h1>
        <div className="care-empty">
          <p role="alert">{loadError}</p>
          <AppLink to={back} go={go} className="care-btn is-primary">
            Voltar aos medicamentos
          </AppLink>
        </div>
      </div>
    );
  }
  if (!draft || !tab) {
    return (
      <div className="care md">
        {backLink}
        <h1 tabIndex={-1}>{heading}</h1>
        <p role="status">Carregando…</p>
      </div>
    );
  }

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
    setErrors(({ [key as string]: _drop, ...rest }) => rest);
  };
  const err = (key: string) =>
    errors[key] ? (
      <p className="care-error" id={`md-e-${key}`}>
        {errors[key]}
      </p>
    ) : null;
  const inv = (key: string) => (errors[key] ? true : undefined);
  const desc = (key: string) => (errors[key] ? `md-e-${key}` : undefined);

  function addTime() {
    if (!draft || !newTime) {
      document.getElementById('md-f-nt')?.focus();
      return;
    }
    if (draft.times.includes(newTime)) {
      setErrors((e) => ({ ...e, times: 'Este horário já está na lista.' }));
      return;
    }
    if (draft.times.length >= 12) {
      setErrors((e) => ({ ...e, times: 'No máximo 12 horários.' }));
      return;
    }
    set('times', [...draft.times, newTime].sort());
    setNewTime('');
    document.getElementById('md-f-nt')?.focus();
  }

  function body(): Record<string, unknown> {
    if (!draft) return {};
    const schedule =
      draft.kind === 'scheduled'
        ? { kind: draft.repeat, times: draft.times, weekdays: draft.repeat === 'weekly' ? draft.weekdays : [] }
        : null;
    if (mode === 'replace') {
      return {
        from: draft.from,
        strength: draft.strength,
        ...(draft.doseVariable ? { doseRule: draft.doseRule } : { dose: draft.dose }),
        ...(draft.kind === 'scheduled' ? { schedule, inRoutine: draft.inRoutine } : {}),
        prescriptionId: draft.prescriptionId || null,
        reason: draft.reason.trim() || null,
      };
    }
    return {
      name: draft.name,
      strength: draft.strength,
      form: draft.form,
      route: draft.route,
      ...(draft.doseVariable
        ? { doseVariable: true, doseUnit: draft.doseUnit, doseRule: draft.doseRule }
        : { doseVariable: false, dose: draft.dose }),
      kind: draft.kind,
      schedule,
      inRoutine: draft.kind === 'scheduled' ? draft.inRoutine : false,
      prnWhen: draft.kind === 'prn' ? draft.prnWhen : null,
      prnLimit: draft.kind === 'prn' ? draft.prnLimit.trim() || null : null,
      startsOn: draft.startsOn || null,
      endsOn: draft.endsOn || null,
      guidance: draft.guidance.trim() || null,
      prescriptionId: draft.prescriptionId || null,
    };
  }

  async function save() {
    if (!draft) return;
    const payload = { ...body(), ...(med ? { version: med.version } : {}) };
    const key = JSON.stringify(payload);
    if (intent.current?.key !== key) intent.current = { key, requestId: newRequestId() };
    const requestId = intent.current.requestId;
    setSaving(true);
    setMessage(null);
    setErrors({});
    try {
      if (mode === 'replace' && med) {
        await medicationApi.replace(med.id, { ...payload, requestId });
        setFlash(`Dose trocada. ${title(med)} ficou como “Substituído”.`);
      } else if (mode === 'edit' && med) {
        await medicationApi.update(med.id, { ...payload, requestId });
        setFlash(`${draft.name} ${draft.strength}: alterações salvas.`);
      } else {
        await medicationApi.create(residentId, { ...payload, requestId });
        setFlash(`${draft.name} ${draft.strength}: medicamento cadastrado.`);
      }
      setSaved(true);
      go(back);
    } catch (failure) {
      setSaving(false);
      if (failure instanceof ApiError && failure.status === 401) {
        setMessage('Sua sessão terminou. Entre novamente em outra aba e salve de novo: o que você digitou continua aqui.');
        return;
      }
      if (failure instanceof CareApiError && failure.code === 'invalid-field' && failure.field) {
        const target = fieldKey(failure.field);
        setErrors({ [target]: fieldMessage(failure.reason) });
        window.setTimeout(() => document.getElementById(`md-f-${target}`)?.focus(), 0);
        return;
      }
      setMessage(`${failureMessage(failure)} O que você digitou continua aqui.`);
    }
  }

  const replace = mode === 'replace';
  const editing = mode === 'edit';
  const phrase = sentence(draft);
  const doseText = draft.doseVariable ? `Dose variável (${draft.doseUnit.trim() || '…'})` : draft.dose;
  const ruleField = (
    <div className="care-field">
      <label htmlFor="md-f-doseRule">
        Regra da dose <span className="care-req">*</span>
      </label>
      <textarea
        id="md-f-doseRule"
        rows={3}
        maxLength={500}
        value={draft.doseRule}
        placeholder="Ex.: conforme glicemia, ver tabela da prescrição"
        aria-invalid={inv('doseRule')}
        aria-describedby={desc('doseRule')}
        onChange={(event) => set('doseRule', event.target.value)}
      />
      <small>
        {draft.doseRule.length} de 500 caracteres. Aparece para quem registra a dose. O sistema não calcula a dose.
      </small>
      {err('doseRule')}
    </div>
  );
  const saveLabel = saving ? 'Salvando…' : replace ? 'Trocar dose' : editing ? 'Salvar alterações' : 'Cadastrar medicamento';
  const rxSelect = (
    <div className="care-field">
      <label htmlFor="md-f-prescriptionId">
        Receita <span className="care-opt">(opcional)</span>
      </label>
      <div className="md-rxrow">
        <select
          id="md-f-prescriptionId"
          value={draft.prescriptionId}
          aria-invalid={inv('prescriptionId')}
          aria-describedby={desc('prescriptionId')}
          onChange={(event) => set('prescriptionId', event.target.value)}
        >
          <option value="">Sem receita</option>
          {tab.prescriptions.map((rx) => (
            <option key={rx.id} value={rx.id}>
              {rx.doctor} · {brDate(rx.issuedOn)}
            </option>
          ))}
        </select>
        <button type="button" className="care-btn" onClick={() => setAddingRx(true)}>
          <Icon name="plus" />
          Nova receita
        </button>
      </div>
      <small>
        {tab.prescriptions.length
          ? 'Escolha a receita ou adicione uma nova. Pode ser ligada depois.'
          : 'Este residente ainda não tem receita. Adicione uma nova ou ligue depois.'}
      </small>
      {err('prescriptionId')}
    </div>
  );

  const identity = replace && med ? (
    <section className="care-blk md-blk" aria-labelledby="md-b-cmp">
      <h2 id="md-b-cmp">O que muda</h2>
      <p className="care-help">
        O medicamento atual é encerrado na véspera da data escolhida e fica no histórico como “Substituído”. O
        novo começa na data, ligado a ele. Os horários vêm do atual e podem ser ajustados.
      </p>
      <div className="md-cmp">
        <div>
          <h3>Atual</h3>
          <p>
            <strong>{title(med)}</strong>
          </p>
          <p>
            {med.dose} · {med.kind === 'prn' ? 'Se necessário' : med.summary}
          </p>
          {draft.from && (
            <p className="care-help">
              {draft.from > today ? `Último dia: ${brDate(addDay(draft.from, -1))}` : 'Último dia: hoje, até agora'}
            </p>
          )}
        </div>
        <div className="is-new">
          <h3>Novo</h3>
          <p>
            <strong>
              {med.name} {draft.strength || '…'}
            </strong>
          </p>
          <p>
            {doseText || '…'} · {phrase || '…'}
          </p>
          <p className="care-help">A partir de {brDate(draft.from)}</p>
        </div>
      </div>
      <div className="md-g3">
        <div className="care-field">
          <label htmlFor="md-f-strength">
            Nova concentração <span className="care-req">*</span>
          </label>
          <input
            id="md-f-strength"
            maxLength={100}
            value={draft.strength}
            placeholder="Ex.: 100 mg"
            aria-invalid={inv('strength')}
            aria-describedby={desc('strength')}
            onChange={(event) => set('strength', event.target.value)}
          />
          <small>Atual: {med.strength}</small>
          {err('strength')}
        </div>
        {!med.doseVariable && (
        <div className="care-field">
          <label htmlFor="md-f-dose">
            Nova dose <span className="care-req">*</span>
          </label>
          <input
            id="md-f-dose"
            maxLength={100}
            value={draft.dose}
            placeholder="Ex.: 1 comprimido"
            aria-invalid={inv('dose')}
            aria-describedby={desc('dose')}
            onChange={(event) => set('dose', event.target.value)}
          />
          <small>Atual: {med.dose}</small>
          {err('dose')}
        </div>
        )}
        <div className="care-field">
          <label htmlFor="md-f-from">
            A partir de <span className="care-req">*</span>
          </label>
          <input
            id="md-f-from"
            type="date"
            min={today}
            value={draft.from}
            aria-invalid={inv('from')}
            aria-describedby={desc('from')}
            onChange={(event) => set('from', event.target.value)}
          />
          {err('from')}
        </div>
      </div>
      {med.doseVariable && ruleField}
      <div className="care-field">
        <label htmlFor="md-f-reason">
          Motivo da troca <span className="care-opt">(opcional)</span>
        </label>
        <input
          id="md-f-reason"
          maxLength={200}
          value={draft.reason}
          placeholder="Ex.: dose aumentada na consulta"
          aria-invalid={inv('reason')}
          onChange={(event) => set('reason', event.target.value)}
        />
        {err('reason')}
      </div>
      {rxSelect}
    </section>
  ) : (
    <section className="care-blk md-blk" aria-labelledby="md-b-id">
      <h2 id="md-b-id">Medicamento</h2>
      <div className="md-g2">
        <div className="care-field">
          <label htmlFor="md-f-name">
            Nome <span className="care-req">*</span>
          </label>
          <input
            id="md-f-name"
            maxLength={100}
            value={draft.name}
            placeholder="Ex.: Losartana potássica"
            aria-invalid={inv('name')}
            aria-describedby={desc('name')}
            onChange={(event) => set('name', event.target.value)}
          />
          <small>Nome do princípio ativo ou comercial, como está na caixa.</small>
          {err('name')}
        </div>
        <div className="care-field">
          <label htmlFor="md-f-strength">
            Concentração <span className="care-req">*</span>
          </label>
          <input
            id="md-f-strength"
            maxLength={100}
            value={draft.strength}
            placeholder="Ex.: 50 mg, 2,5 mg/mL, 100 UI/mL"
            aria-invalid={inv('strength')}
            aria-describedby={desc('strength')}
            onChange={(event) => set('strength', event.target.value)}
          />
          {err('strength')}
        </div>
      </div>
      <div className={draft.doseVariable ? 'md-g2' : 'md-g3'}>
        <div className="care-field">
          <label htmlFor="md-f-form">Forma</label>
          <select id="md-f-form" value={draft.form} onChange={(event) => set('form', event.target.value)}>
            {Object.entries(FORM_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="care-field">
          <label htmlFor="md-f-route">
            Via <span className="care-req">*</span>
          </label>
          <select id="md-f-route" value={draft.route} onChange={(event) => set('route', event.target.value)}>
            {Object.entries(ROUTE_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {!draft.doseVariable && (
        <div className="care-field">
          <label htmlFor="md-f-dose">
            Dose <span className="care-req">*</span>
          </label>
          <input
            id="md-f-dose"
            maxLength={100}
            value={draft.dose}
            placeholder="Ex.: 1 comprimido, ½ comprimido, 10 UI"
            aria-invalid={inv('dose')}
            aria-describedby={desc('dose')}
            onChange={(event) => set('dose', event.target.value)}
          />
          {err('dose')}
        </div>
        )}
      </div>
      {nurseOnly ? (
        <p className="md-note">
          <Icon name="lock" />
          <span>
            Via {ROUTE_LABELS[draft.route]?.toLowerCase()}: nesta casa, só enfermagem e gestor registram a dose. O
            cuidador vê o horário na Rotina, mas não marca.
          </span>
        </p>
      ) : (
        <p className="md-info">
          <Icon name="users" small />
          <span>Via {ROUTE_LABELS[draft.route]?.toLowerCase()}: cuidador, enfermagem e gestor registram a dose.</span>
        </p>
      )}
      <label className="md-sw">
        <input
          type="checkbox"
          checked={draft.doseVariable}
          onChange={(event) => set('doseVariable', event.target.checked)}
        />
        <span className="md-sw-track" aria-hidden="true" />
        <span>
          <strong className="md-sw-title">Dose variável</strong>
          <small className="md-sw-text">
            {draft.doseVariable
              ? 'Ligado: a dose muda a cada vez (por exemplo, conforme a glicemia). Quem registra informa a dose aplicada.'
              : 'Desligado: a dose é sempre a mesma, e o registro copia a dose prescrita.'}
          </small>
        </span>
      </label>
      {draft.doseVariable && (
        <div className="cr-varbox">
          <div className="care-field cr-unit">
            <label htmlFor="md-f-doseUnit">
              Unidade da dose <span className="care-req">*</span>
            </label>
            <input
              id="md-f-doseUnit"
              maxLength={20}
              value={draft.doseUnit}
              placeholder="Ex.: UI, mL, gotas"
              aria-invalid={inv('doseUnit')}
              aria-describedby={desc('doseUnit')}
              onChange={(event) => set('doseUnit', event.target.value)}
            />
            <small>É a unidade pedida no registro da dose. Até 20 caracteres.</small>
            {err('doseUnit')}
          </div>
          {ruleField}
        </div>
      )}
      {rxSelect}
    </section>
  );

  const scheduleFields = draft.kind === 'scheduled' && (
    <>
      <fieldset className="md-kinds">
        <legend>Repetição</legend>
        {(['daily', 'weekly'] as const).map((value) => (
          <label key={value}>
            <input
              type="radio"
              name="md-repeat"
              value={value}
              checked={draft.repeat === value}
              onChange={() => {
                set('repeat', value);
                if (value === 'weekly' && !draft.weekdays.length) set('weekdays', [1]);
              }}
            />
            {value === 'daily' ? 'Todos os dias' : 'Dias da semana'}
          </label>
        ))}
      </fieldset>
      {draft.repeat === 'weekly' && (
        <fieldset className="care-field md-days-set">
          <legend className="care-lab">Dias</legend>
          <div className="md-days" id="md-f-weekdays">
            {WEEKDAY_SHORT.map((label, index) => {
              const day = index + 1;
              const on = draft.weekdays.includes(day);
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    set(
                      'weekdays',
                      on ? draft.weekdays.filter((d) => d !== day) : [...draft.weekdays, day].sort((a, b) => a - b),
                    )
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>
          {err('weekdays')}
        </fieldset>
      )}
      <div className="care-field">
        <span className="care-lab">
          Horários <span className="care-req">*</span>
        </span>
        <ul className="md-times" id="md-f-times" tabIndex={-1}>
          {draft.times.length ? (
            draft.times.map((time) => (
              <li key={time} className="md-tchip">
                {time}
                <button
                  type="button"
                  aria-label={`Remover ${time}`}
                  onClick={() => set('times', draft.times.filter((t) => t !== time))}
                >
                  <Icon name="x" small />
                </button>
              </li>
            ))
          ) : (
            <li className="care-help">Nenhum horário ainda.</li>
          )}
        </ul>
        {err('times')}
      </div>
      <div className="md-addt">
        <div className="care-field">
          <label htmlFor="md-f-nt">Novo horário</label>
          <input
            id="md-f-nt"
            type="time"
            value={newTime}
            onChange={(event) => setNewTime(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addTime();
              }
            }}
          />
        </div>
        <button type="button" className="care-btn" onClick={addTime}>
          <Icon name="plus" />
          Adicionar horário
        </button>
      </div>
      <p className="md-ssum" role="status">
        {phrase || 'Adicione pelo menos um horário.'}
      </p>
      <label className="md-sw">
          <input
            type="checkbox"
            checked={draft.inRoutine}
            onChange={(event) => set('inRoutine', event.target.checked)}
          />
          <span className="md-sw-track" aria-hidden="true" />
          <span>
            <strong className="md-sw-title">Agendamento na Rotina</strong>
            <small className="md-sw-text">
              {draft.inRoutine
                ? 'Ativado: cada horário vira uma dose para registrar na Rotina.'
                : 'Desativado: os horários ficam só para consulta na aba. Nada aparece na Rotina.'}
            </small>
          </span>
        </label>
    </>
  );

  const when = (
    <section className="care-blk md-blk" aria-labelledby="md-b-when">
      <h2 id="md-b-when">Quando dar</h2>
      {!replace && (
        <fieldset className="md-kinds">
          <legend>Tipo</legend>
          {(['scheduled', 'prn'] as const).map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="md-kind"
                value={value}
                checked={draft.kind === value}
                onChange={() => set('kind', value)}
              />
              {value === 'scheduled' ? 'Horários fixos' : 'Se necessário'}
              <small>{value === 'scheduled' ? 'Com horários definidos' : 'Sem horário, registro quando der'}</small>
            </label>
          ))}
        </fieldset>
      )}
      {draft.kind === 'prn' && !replace ? (
        <>
          <div className="care-field">
            <label htmlFor="md-f-prnWhen">
              Quando usar <span className="care-req">*</span>
            </label>
            <input
              id="md-f-prnWhen"
              maxLength={500}
              value={draft.prnWhen}
              placeholder="Ex.: febre acima de 37,8 °C ou dor"
              aria-invalid={inv('prnWhen')}
              aria-describedby={desc('prnWhen')}
              onChange={(event) => set('prnWhen', event.target.value)}
            />
            {err('prnWhen')}
          </div>
          <div className="care-field">
            <label htmlFor="md-f-prnLimit">
              Intervalo e limite, como está na receita <span className="care-opt">(opcional)</span>
            </label>
            <input
              id="md-f-prnLimit"
              maxLength={500}
              value={draft.prnLimit}
              placeholder="Ex.: de 6 em 6 horas, no máximo 4 vezes ao dia"
              aria-invalid={inv('prnLimit')}
              onChange={(event) => set('prnLimit', event.target.value)}
            />
            <small>Fica visível para quem registra. O sistema não calcula nem bloqueia.</small>
            {err('prnLimit')}
          </div>
          <p className="md-info">
            <Icon name="list" small />
            <span>Não aparece na Rotina. A equipe registra pela aba Medicamentos do residente.</span>
          </p>
        </>
      ) : (
        scheduleFields
      )}
      {!replace && (
        <div className="md-g2">
          <div className="care-field">
            <label htmlFor="md-f-startsOn">
              Início <span className="care-req">*</span>
            </label>
            <input
              id="md-f-startsOn"
              type="date"
              value={draft.startsOn}
              aria-invalid={inv('startsOn')}
              aria-describedby={desc('startsOn')}
              onChange={(event) => set('startsOn', event.target.value)}
            />
            {err('startsOn')}
          </div>
          <div className="care-field">
            <label htmlFor="md-f-endsOn">
              Término <span className="care-opt">(opcional)</span>
            </label>
            <input
              id="md-f-endsOn"
              type="date"
              value={draft.endsOn}
              aria-invalid={inv('endsOn')}
              aria-describedby={desc('endsOn')}
              onChange={(event) => set('endsOn', event.target.value)}
            />
            <small>Ex.: antibiótico por 7 dias.</small>
            {err('endsOn')}
          </div>
        </div>
      )}
    </section>
  );

  const notes = !replace && (
    <section className="care-blk md-blk" aria-labelledby="md-b-n">
      <div className="care-field">
        <label htmlFor="md-f-guidance" id="md-b-n">
          Orientações para a equipe <span className="care-opt">(opcional)</span>
        </label>
        <textarea
          id="md-f-guidance"
          rows={3}
          maxLength={500}
          value={draft.guidance}
          placeholder="Ex.: em jejum; não triturar; diluir em água"
          aria-invalid={inv('guidance')}
          onChange={(event) => set('guidance', event.target.value)}
        />
        <small>{draft.guidance.length} de 500 caracteres. Aparece para quem registra a dose.</small>
        {err('guidance')}
      </div>
    </section>
  );

  const shownName = replace && med ? med.name : draft.name;
  const aside = (
    <aside className="care-blk md-blk md-aside" aria-labelledby="md-b-pv">
      <h2 id="md-b-pv">Como a equipe vai ver</h2>
      <div className="md-medcard">
        <strong>
          {shownName || 'Nome do medicamento'} {draft.strength}
        </strong>
        <div className="md-ln">
          <span>
            <b>{doseText || 'dose'}</b>
          </span>
          <span>{ROUTE_LABELS[draft.route] ?? draft.route}</span>
        </div>
        <div className="md-ln">
          <span>
            {draft.kind === 'prn'
              ? 'Se necessário'
              : phrase
                ? `${phrase}${draft.inRoutine ? '' : ' · fora da Rotina'}`
                : 'sem horários'}
          </span>
        </div>
        {draft.doseVariable && <DoseRule rule={draft.doseRule.trim()} />}
        {draft.guidance && (
          <div className="md-ln">
            <span>{draft.guidance}</span>
          </div>
        )}
      </div>
      <p className="md-info">
        <Icon name="alert" small />
        <span>O sistema registra o que a casa informa. Não calcula, recomenda nem confere doses.</span>
      </p>
    </aside>
  );

  return (
    <div className="care md md-editor">
      <div className="md-ehead">
        {backLink}
        <h1 tabIndex={-1}>{heading}</h1>
        <p className="md-who">
          <span className="md-ini" aria-hidden="true">
            {initials(tab.resident.name)}
          </span>
          {tab.resident.name}
        </p>
      </div>
      {message && (
        <div className="care-notice is-error" role="alert">
          <p>{message}</p>
        </div>
      )}
      <div className="md-eg">
        <div className="md-eg-form">
          {identity}
          {when}
          {notes}
        </div>
        {aside}
      </div>
      <div className="care-savebar">
        <div className="care-st">
          <strong>{replace && med ? title(med) : editing ? `${draft.name} ${draft.strength}` : 'Novo medicamento'}</strong>
          <span className="care-st-text" role="status">
            {dirty ? 'Ainda não salvo' : editing ? 'Sem alterações' : 'Ainda não salvo'}
          </span>
        </div>
        <div className="care-bs">
          <AppLink to={back} go={go} className="care-btn is-ghost">
            Descartar
          </AppLink>
          <button type="button" className="care-btn is-primary" disabled={saving} onClick={() => void save()}>
            {saveLabel}
          </button>
        </div>
      </div>
      {addingRx && <PrescriptionDialog residentId={residentId} onClose={(message) => void receiptAdded(message)} />}
    </div>
  );
}
