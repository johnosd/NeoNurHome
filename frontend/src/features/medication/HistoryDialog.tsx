// Histórico do medicamento (017, FR-025): cadastro, edições (antes e depois), trocas, agendamento,
// registros e correções de dose, do mais recente ao mais antigo.

import { useEffect, useState } from 'react';
import { ActionDialog } from '../care/ActionDialog';
import { medicationApi } from './api';
import { brMoment, title } from './format';
import { failureMessage } from './messages';
import type { HistoryEntry, MedicationView } from './types';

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
  kind: 'Tipo',
  schedule: 'Horários',
  inRoutine: 'Agendamento na Rotina',
  prnWhen: 'Quando usar',
  prnLimit: 'Intervalo',
  startsOn: 'Início',
  endsOn: 'Término',
  guidance: 'Orientações',
  prescriptionId: 'Receita',
};

function valueText(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (key === 'inRoutine') return value ? 'ativado' : 'desativado';
  if (key === 'prescriptionId') return 'ligada';
  if (key === 'schedule' && typeof value === 'object') {
    const schedule = value as { times?: string[] };
    return (schedule.times ?? []).join(', ');
  }
  return String(value);
}

function describe(entry: HistoryEntry): string {
  const parts = [EVENT_TEXT[entry.type] ?? entry.type];
  const admin = entry.administration;
  if (admin) {
    const when = admin.scheduledAt ? `dose das ${admin.scheduledAt.slice(11, 16)}` : 'se necessário';
    parts.push(`${when} · ${admin.outcome === 'given' ? 'Administrado' : 'Não administrado'}`);
    if (admin.note) parts.push(`“${admin.note}”`);
  }
  if (entry.changes) {
    const changed = Object.entries(entry.changes).map(
      ([key, change]) =>
        `${FIELD_TEXT[key] ?? key}: ${valueText(key, change.before)} → ${valueText(key, change.after)}`,
    );
    if (changed.length) parts.push(changed.join('; '));
  }
  if (entry.detail) parts.push(`motivo: ${entry.detail}`);
  parts.push(entry.by.name);
  return parts.join(' · ');
}

export function HistoryDialog({ med, onClose }: { med: MedicationView; onClose: () => void }) {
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
              <span>{describe(entry)}</span>
            </li>
          ))}
        </ul>
      )}
    </ActionDialog>
  );
}
