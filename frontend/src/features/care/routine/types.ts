// Tipos da Rotina (012). Espelham .sdd/specs/012-rotina-cuidados/contracts/routine-api.md.

import type { CareField } from '../types';
import type { RecordValue, SkipReason } from './record';

export type TaskStatus = 'pending' | 'late' | 'in_progress' | 'done' | 'skipped' | 'cancelled';

export interface DoseBlock {
  id: string;
  name: string;
  strength: string;
  dose: string;
  route: string;
  form: string;
  nurseOnly: boolean;
  mayRecord?: boolean;
  note: string | null; // a observação do "Não"
}

export interface TaskRow {
  id: string | null; // null na previsão
  date: string;
  time: string;
  resident: { id: string; name: string; photo?: string | null }; // foto: Rotina no celular
  assignmentId: string | null;
  kind: 'scheduled' | 'adhoc' | 'medication';
  /** 017: só nas linhas de dose; mayRecord falta na previsão de dias futuros. */
  medication?: DoseBlock | null;
  /** 020: plantão da hora prevista e o DIA dele; só com plantões configurados. */
  shift?: { key: string; day: string };
  /** 020: dose aplicada e motivo do registro, só quando há. */
  doseRecord?: { applied?: { amount: string; unit: string }; reason?: string };
  template: { id: string | null; name: string; version: number } | null;
  title: string | null;
  period: string | null;
  notes: string | null; // a observação que vale: a deste horário (013), senão a da associação
  /** 013: existe só com observação deste horário; `replaces` = a associação também tem uma. */
  taskNote: { by: { name: string }; at: string; replaces: boolean } | null;
  status: TaskStatus;
  alert: boolean;
  lateRecord: boolean;
  holder: { name: string; since: string } | null;
  mine: boolean;
  canStart: boolean;
  addedBy: { name: string } | null;
  cancelReason: string | null;
}

export interface Correction {
  at: string;
  by: { name: string };
  changes: Array<{ key: string; label: string; before: unknown; after: unknown }>;
}

export interface TaskDetail extends TaskRow {
  id: string;
  version: number;
  fields: CareField[];
  record: {
    values: Record<string, RecordValue>;
    alerts: Record<string, 'low' | 'high'>;
    by: { name: string };
    at: string;
    lateRecord: boolean;
  } | null;
  skip: { reason: SkipReason; note: string | null; by: { name: string }; at: string } | null;
  corrections: Correction[];
  noteVersion: number; // 013: versão da observação deste horário
  /** 013 (FR-012): a orientação que valia ao concluir ou marcar não realizado. */
  guidance: { text: string; source: 'task' | 'assignment' } | null;
  permissions: {
    canStart: boolean;
    canComplete: boolean;
    canSkip: boolean;
    canRelease: boolean;
    canCorrect: boolean;
    canUndoSkip: boolean;
    canCancel: boolean;
    canEditNote: boolean; // 013: gestor e enfermeiro, antes de concluir, hoje ou ontem
  };
}

export interface RoutinePause {
  active: boolean; // vale agora (Phase 9): escolhe entre "Pausar" e "Retomar"
  since: string;
  by: { name: string };
  reason: string;
  resumeOn: string | null;
}

export interface RoutineDay {
  date: string;
  today: string;
  forecast: boolean;
  tasks: TaskRow[];
  counts: Record<'pending' | 'late' | 'inProgress' | 'done' | 'skipped' | 'cancelled', number>;
  pause: RoutinePause | null;
  notGenerated: boolean;
  canPause: boolean; // fora de `permissions` (R-015)
  permissions: { canRelease: boolean; canAssign: boolean };
  /** 020: os plantões configurados, na ordem do início; vazio = Manhã, Tarde e Noite. */
  shifts?: Array<{ key: string; name: string; start: string; end: string }>;
}

export interface RecordItem {
  taskId: string;
  date: string;
  time: string;
  kind: 'scheduled' | 'adhoc';
  template: { id: string | null; name: string; version: number } | null;
  title: string | null;
  status: 'done' | 'skipped';
  alert: boolean;
  alerts: Record<string, 'low' | 'high'>;
  by: { name: string };
  at: string;
  lateRecord: boolean;
  skip: { reason: SkipReason; note: string | null } | null;
}

export interface RoutineOptions {
  residents: Array<{ id: string; name: string }>;
  templates: Array<{ id: string; name: string; version: number }>;
}

export type When = 'now' | { date: string; time: string };

// 014: resumo do dia para o painel da Visão geral. Espelha
// .sdd/specs/014-painel-rotinas-visao-geral/contracts/summary-api.md. O servidor decide as
// situações; a tela só desenha (nunca recalcula).
export type SummaryDay = 'today' | 'yesterday';
export type SummaryStatus = 'done' | 'open' | 'late' | 'skipped';

export interface HourColumn extends Record<SummaryStatus, number> {
  hour: number;
}

export interface DaySummary {
  day: SummaryDay;
  date: string;
  today: string;
  nowAt: string | null; // HH:MM local; null em "ontem"
  total: number;
  counts: Record<SummaryStatus | 'cancelled', number>;
  hours: HourColumn[];
  pause: { since: string } | null;
  previousLate: number | null; // só em "hoje": tarefas de ontem ainda atrasadas
}
