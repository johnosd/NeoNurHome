// Cliente da API do catálogo de cuidados (010). Cookies da mesma origem; nada vai para localStorage.

import { ApiError, NetworkError } from '../access/api';
import type { Definition, Template, TemplateList, VersionView } from './types';

/** Erro da API com o corpo inteiro (`field`, `reason`, `version`...). */
export class CareApiError extends ApiError {
  readonly body: Record<string, unknown>;
  constructor(status: number, code: string, body: Record<string, unknown>) {
    super(status, code);
    this.body = body;
  }
  get field(): string | null {
    return typeof this.body.field === 'string' ? this.body.field : null;
  }
  get reason(): string | null {
    return typeof this.body.reason === 'string' ? this.body.reason : null;
  }
}

export async function send<T>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new NetworkError();
  }
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const record = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    const code = typeof record.error === 'string' ? record.error : 'request-failed';
    throw new CareApiError(response.status, code, record);
  }
  return data as T;
}

/** Um id por intenção de salvar: reenviar o mesmo envio não duplica (contracts/care-api.md). */
export function newRequestId(): string {
  return crypto.randomUUID();
}

const enc = encodeURIComponent;
const base = '/api/care/templates';

export const careApi = {
  list: () => send<TemplateList>('GET', base),
  get: (id: string) => send<{ template: Template }>('GET', `${base}/${enc(id)}`),
  create: (requestId: string, definition: Definition) =>
    send<{ template: Template }>('POST', base, { requestId, definition }),
  update: (id: string, requestId: string, version: number, definition: Definition) =>
    send<{ template: Template; changed: boolean }>('PUT', `${base}/${enc(id)}`, {
      requestId,
      version,
      definition,
    }),
  setActive: (id: string, requestId: string, active: boolean) =>
    send<{ template: Template }>(
      'POST',
      `${base}/${enc(id)}/${active ? 'activate' : 'deactivate'}`,
      { requestId },
    ),
  remove: (id: string, requestId: string) =>
    send<{ deleted: true }>('POST', `${base}/${enc(id)}/delete`, { requestId }),
  versions: (id: string) => send<{ versions: VersionView[] }>('GET', `${base}/${enc(id)}/versions`),
  version: (id: string, number: number) =>
    send<{ version: VersionView }>('GET', `${base}/${enc(id)}/versions/${number}`),
};
