// Cliente da API das associações de cuidado (011). Mesmas regras do catálogo: cookies da mesma
// origem, `no-store`, erro tipado com o corpo inteiro (`CareApiError`).

import { send } from '../api';
import type { Assignment, AssignmentInput, AssignmentList } from './types';

const enc = encodeURIComponent;
const one = (id: string) => `/api/care/assignments/${enc(id)}`;

export type AssignmentAction = 'pause' | 'resume' | 'end' | 'reopen' | 'update-version';

export const assignmentsApi = {
  list: (residentId: string) =>
    send<AssignmentList>('GET', `/api/care/residents/${enc(residentId)}/assignments`),
  get: (id: string) => send<{ assignment: Assignment }>('GET', one(id)),
  create: (residentId: string, requestId: string, templateId: string, input: AssignmentInput) =>
    send<{ assignment: Assignment }>('POST', `/api/care/residents/${enc(residentId)}/assignments`, {
      requestId,
      templateId,
      ...input,
    }),
  update: (id: string, requestId: string, version: number, input: AssignmentInput) =>
    send<{ assignment: Assignment }>('PUT', one(id), {
      requestId,
      version,
      ...input,
    }),
  act: (
    id: string,
    action: AssignmentAction,
    requestId: string,
    version: number,
    extra: Record<string, unknown> = {},
  ) =>
    send<{ assignment: Assignment }>('POST', `${one(id)}/${action}`, {
      requestId,
      version,
      ...extra,
    }),
  remove: (id: string, requestId: string) =>
    send<{ deleted: true }>('POST', `${one(id)}/delete`, { requestId }),
};
