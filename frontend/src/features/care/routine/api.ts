// Cliente da API da Rotina (012). Cookies da mesma origem; nada vai para localStorage.

import { send } from '../api';
import type { RecordValue, SkipReason } from './record';
import type {
  DaySummary,
  RecordItem,
  RoutineDay,
  RoutineOptions,
  SummaryDay,
  TaskDetail,
  When,
} from './types';

const enc = encodeURIComponent;
type One = { task: TaskDetail };
const act = (id: string, action: string, body: unknown = {}) =>
  send<One>('POST', `/api/care/tasks/${enc(id)}/${action}`, body);

export const routineApi = {
  day: (date?: string) =>
    send<RoutineDay>('GET', `/api/care/routine${date ? `?date=${enc(date)}` : ''}`),
  /** 014: números e colunas por hora do painel da Visão geral. */
  summary: (day: SummaryDay = 'today') =>
    send<DaySummary>('GET', `/api/care/routine/summary?day=${day}`),
  task: (id: string) => send<One>('GET', `/api/care/tasks/${enc(id)}`),
  start: (id: string) => act(id, 'start'),
  /** Libera a reserva de quem estiver com ela (dono, enfermeiro ou gestor). */
  release: (id: string) => act(id, 'release'),
  /** Fechar o popup: só a própria reserva; se já é de outra pessoa, nada muda. */
  leave: (id: string) => act(id, 'leave'),
  complete: (id: string, requestId: string, values: Record<string, RecordValue>) =>
    act(id, 'complete', { requestId, values }),
  skip: (id: string, requestId: string, reason: SkipReason, note: string | null) =>
    act(id, 'skip', { requestId, reason, note }),
  undoSkip: (id: string, requestId: string, version: number) =>
    act(id, 'undo-skip', { requestId, version }),
  correct: (id: string, requestId: string, version: number, values: Record<string, RecordValue>) =>
    act(id, 'correct', { requestId, version, values }),
  cancel: (id: string, requestId: string, reason: string) =>
    act(id, 'cancel', { requestId, reason }),
  /** 013: observação só deste horário; `null` ou vazio remove. */
  note: (id: string, requestId: string, version: number, text: string | null) =>
    act(id, 'note', { requestId, version, text }),
  records: (residentId: string, before?: string | null) =>
    send<{ records: RecordItem[]; next: string | null }>(
      'GET',
      `/api/care/residents/${enc(residentId)}/records${before ? `?before=${enc(before)}` : ''}`,
    ),
  options: () => send<RoutineOptions>('GET', '/api/care/routine/options'),
  add: (
    requestId: string,
    residentId: string,
    what: { templateId: string } | { title: string },
    when: When,
  ) => send<One>('POST', '/api/care/tasks', { requestId, residentId, ...what, when }),
  pause: (requestId: string, reason: string, resumeOn: string | null) =>
    send<RoutineDay>('POST', '/api/care/routine/pause', { requestId, reason, resumeOn }),
  resume: (requestId: string) =>
    send<RoutineDay>('POST', '/api/care/routine/resume', { requestId }),
};
