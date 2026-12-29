// Histórico do medicamento (017, FR-025): cadastro, edições (antes e depois), trocas, agendamento,
// registros e correções de dose, do mais recente ao mais antigo.

import { useEffect, useState } from 'react';
import { ActionDialog } from '../care/ActionDialog';
import { summarizeSchedule } from '../care/assignments/schedule';
import { medicationApi } from './api';
import { brDate, brMoment, brShort, formLabel, outcomeText, routeLabel, title } from './format';
import { failureMessage } from './messages';
import type { HistoryEntry, MedicationView, MedSchedule, PrescriptionView } from './types';

const EVENT_TEXT: Record<string, string> = {
  medication_created: 'Cadastrado',
  medication_updated: 'Editado',
  medication_replaced: 'Substituído (troca de dose)',
  medication_ended: 'Encerrado',
  medication_routine_on: 'Agendamento na Rotina ativado',
  medication_routine_off: 'Agendamento na Rotina desativado',
  dose_recorded: 'Dose registrada',
  dose_corrected: 'Registro de dose corrigido',
  prn_recorded: 'Dose “se necessário” registrada',
};

const FIELD_TEXT: Record<string, string> = {
  name: 'Nome',
  strength: 'Concentração',
  form: 'Forma',
  route: 'Via',
  dose: 'Dose',
  doseVariable: 'Dose variável',
  doseUnit: 'Unidade da dose',
  doseRule: 'Regra da dose',
  kind: 'Tipo',
  schedule: 'Horários',
  inRoutine: 'Agendamento na Rotina',
  prnWhen: 'Quando usar',
  prnLimit: 'Intervalo',
  startsOn: 'Início',
  endsOn: 'Término',
  endedAt: 'Encerrado em',
  endReason: 'Motivo do encerramento',
  guidance: 'Orientações',
  prescriptionId: 'Receita',
};

function valueText(key: string, value: unknown, prescriptions: PrescriptionView[]): string {
  if (value === null || value === undefined || value === '') return '—';
  if (key === 'inRoutine') return value ? 'ativado' : 'desativado';
  if (key === 'doseVariable') return value ? 'sim' : 'não';
  if (key === 'kind') return value === 'prn' ? 'Se necessário' : 'Horários fixos';
  if (key === 'form') return formLabel(String(value));
  if (key === 'route') return routeLabel(String(value));
  if (key === 'startsOn' || key === 'endsOn') return brDate(String(value));
  if (key === 'endedAt') return brMoment(String(value));
  if (key === 'prescriptionId') {
    const rx = prescriptions.find((item) => item.id === value);
    return rx ? `${rx.doctor} · ${brShort(rx.issuedOn)}` : 'receita que não está mais na lista';
  }
  if (key === 'schedule' && typeof value === 'object') {
    const schedule = value as MedSchedule;
    return summarizeSchedule({ ...schedule, monthDays: [], onDate: null });
  }
  return String(value);
}

function describe(entry: HistoryEntry, prescriptions: PrescriptionView[]): string {
  const parts = [EVENT_TEXT[entry.type] ?? entry.type];
  const admin = entry.administration;
  if (admin) {
    const when = admin.scheduledAt ? `dose das ${admin.scheduledAt.slice(11, 16)}` : 'se necessário';
    parts.push(`${when} · ${outcomeText(admin)}`);
    if (admin.note) parts.push(`“${admin.note}”`);
  }
  if (entry.changes) {
    const changed = Object.entries(entry.changes)
      // o motivo do encerramento já sai como "motivo: …"
      .filter(([key, change]) => !(key === 'endReason' && change.after === entry.detail))
      .map(
        ([key, change]) =>
          `${FIELD_TEXT[key] ?? key}: ${valueText(key, change.before, prescriptions)} → ${valueText(key, change.after, prescriptions)}`,
      );
    if (changed.length) parts.push(changed.join('; '));
  }
  if (entry.detail) parts.push(`motivo: ${entry.detail}`);
  parts.push(entry.by.name);
  return parts.join(' · ');
}

export function HistoryDialog({
  med,
  prescriptions,
  onClose,
}: {
  med: MedicationView;
  prescriptions: PrescriptionView[];
  onClose: () => void;
}) {
  const [events, setEvents] = useState<HistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    medicationApi
      .history(med.id)
      .then((data) => alive && setEvents(data.events))
      .catch((failure) => alive && setError(failureMessage(failure)));
    return () => {
      alive = false;
    };
  }, [med.id]);

  return (
    <ActionDialog title={`Histórico · ${title(med)}`} error={error} onClose={onClose}>
      {!events && !error && <p role="status">Carregando o histórico…</p>}
      {events && events.length === 0 && <p>Nenhum registro ainda.</p>}
      {events && events.length > 0 && (
        <ul className="md-hist">
          {events.map((entry) => (
            <li key={`${entry.at}-${entry.type}-${entry.administration?.id ?? ''}-${entry.by.name}`}>
              <time>{brMoment(entry.at)}</time>
              <span>{describe(entry, prescriptions)}</span>
            </li>
          ))}
        </ul>
      )}
    </ActionDialog>
  );
}
