// Textos da Rotina (012): situações, motivos do Não realizado, erros da API e formatação.

import { NetworkError } from '../../access/api';
import { CareApiError } from '../api';
import { rangeLabel } from '../format';
import type { CareField } from '../types';
import type { RecordValue, SkipReason } from './record';
import type { TaskRow, TaskStatus } from './types';

export const STATUS_LABEL: Record<TaskStatus, string> = {
  pending: 'Pendente',
  late: 'Atrasado',
  in_progress: 'Em atendimento',
  done: 'Concluído',
  skipped: 'Não realizado',
  cancelled: 'Cancelado',
};

export const STATUS_CLASS: Record<TaskStatus, string> = {
  pending: 'is-pend',
  late: 'is-late',
  in_progress: 'is-prog',
  done: 'is-done',
  skipped: 'is-skip',
  cancelled: 'is-canc',
};

export const SKIP_LABEL: Record<SkipReason, string> = {
  refused: 'Recusou',
  away: 'Ausente/fora da casa',
  hospital: 'Hospitalizado',
  asleep: 'Dormindo',
  other: 'Outro',
};

/** Nome que aparece na linha e no título do popup. */
export function taskName(task: Pick<TaskRow, 'template' | 'title' | 'medication'>): string {
  if (task.medication) return `${task.medication.name} ${task.medication.strength}`;
  if (task.title) return `Atividade livre: ${task.title}`;
  return task.template?.name || 'Cuidado';
}

/** "2026-12-09" -> "quarta, 09/12/2026". */
export function dayLabel(day: string): string {
  const [year, month, date] = day.split('-');
  const weekday = new Date(`${day}T12:00:00Z`).toLocaleDateString('pt-BR', {
    weekday: 'long',
    timeZone: 'UTC',
  });
  return `${weekday.replace('-feira', '')}, ${date}/${month}/${year}`;
}

/** "2026-12-09T07:06" -> "07:06" no mesmo dia, ou "09/12 07:06". */
export function momentLabel(at: string, day?: string): string {
  const [date, time] = at.split('T');
  if (date === day) return time;
  const [, month, dd] = date.split('-');
  return `${dd}/${month} ${time}`;
}

export function alertText(field: CareField, kind: 'low' | 'high'): string {
  const range = rangeLabel(field);
  return `${kind === 'high' ? 'Acima' : 'Abaixo'} da faixa${range ? ` (${range})` : ''}`;
}

/** Valor salvo para leitura: Sim/Não, lista, decimal com vírgula, unidade. */
export function valueText(field: CareField, value: RecordValue | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (Array.isArray(value)) return value.join(', ');
  const text = field.type === 'decimal' ? String(value).replace('.', ',') : String(value);
  return field.unit && (field.type === 'integer' || field.type === 'decimal')
    ? `${text} ${field.unit}`
    : text;
}

const ERRORS: Record<string, string> = {
  'task-closed': 'Este atendimento já foi encerrado por outra pessoa. A lista foi atualizada.',
  'window-closed': 'O prazo para registrar este horário terminou (até o fim do dia seguinte).',
  'task-changed': 'O registro mudou enquanto você editava. Recarregue para ver a versão atual.',
  forbidden: 'Seu perfil não pode fazer esta ação.',
  'not-found': 'Este atendimento não existe mais.',
  'resident-archived': 'O residente foi arquivado. Não é possível incluir atividades.',
  'template-unavailable': 'Este cuidado não está mais disponível. Escolha outro.',
  'care-unavailable': 'O módulo de cuidados está desligado.',
  'residents-unavailable': 'O cadastro de residentes está desligado.',
  unauthenticated: 'Sua sessão terminou. Entre de novo para continuar.',
};

const FIELD_REASON: Record<string, string> = {
  required: 'Preencha este campo.',
  invalid: 'Valor inválido.',
  'too-long': 'Texto longo demais.',
  'past-date': 'Escolha uma data a partir de hoje.',
  'too-far': 'Escolha uma data em até 60 dias.',
  'invalid-time': 'Use o formato 00:00.',
};

export function fieldMessage(reason: string | null | undefined): string {
  return FIELD_REASON[reason ?? ''] ?? 'Valor inválido.';
}

export function errorMessage(error: unknown): string {
  if (error instanceof NetworkError) {
    return 'Sem conexão. O que você digitou continua aqui; tente de novo.';
  }
  if (error instanceof CareApiError) {
    if (error.code === 'task-taken') {
      const holder = error.body.holder as { name?: string } | undefined;
      return `Em atendimento por ${holder?.name ?? 'outra pessoa'}. O que você digitou continua aqui.`;
    }
    if (error.code === 'invalid-field') return fieldMessage(error.reason);
    return ERRORS[error.code] ?? 'Não foi possível concluir. Tente de novo.';
  }
  return 'Não foi possível concluir. Tente de novo.';
}
