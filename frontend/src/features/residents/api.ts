// Cliente da API de residentes (006). Cookies da mesma origem; nada vai para localStorage.

import { ApiError, NetworkError } from '../access/api';
import type { CepResult } from './cep';
import type {
  FileCategory,
  FileView,
  HistoryPage,
  ResidentData,
  ResidentList,
  ResidentView,
  VisibilityState,
} from './types';

/** Erro da API com o corpo inteiro (`field`, `existing`, `resident`...). */
export class ResidentsApiError extends ApiError {
  readonly body: Record<string, unknown>;
  constructor(status: number, code: string, body: Record<string, unknown>) {
    super(status, code);
    this.body = body;
  }
}

async function send<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
  raw?: Blob,
  signal?: AbortSignal,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers:
        raw !== undefined
          ? { 'Content-Type': raw.type || 'application/octet-stream' }
          : body === undefined
            ? undefined
            : { 'Content-Type': 'application/json' },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
      signal,
    });
  } catch {
    throw new NetworkError();
  }
  if (response.status === 204) return undefined as T;
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const record = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    const code = typeof record.error === 'string' ? record.error : 'request-failed';
    throw new ResidentsApiError(response.status, code, record);
  }
  return data as T;
}

/** Um id por ação do usuário: reenviar a mesma ação não duplica (FR-037). */
export function newRequestId(): string {
  return crypto.randomUUID();
}

const enc = encodeURIComponent;

export const residentsApi = {
  list: (archived = false) =>
    send<ResidentList>('GET', `/api/residents${archived ? '?status=archived' : ''}`),
  get: (id: string) => send<{ resident: ResidentView }>('GET', `/api/residents/${enc(id)}`),
  create: (requestId: string, data: ResidentData) =>
    send<{ resident: ResidentView }>('POST', '/api/residents', { requestId, data }),
  update: (id: string, requestId: string, version: number, data: ResidentData) =>
    send<{ resident: ResidentView }>('PATCH', `/api/residents/${enc(id)}`, {
      requestId,
      version,
      data,
    }),
  setArchived: (id: string, requestId: string, version: number, archived: boolean) =>
    send<{ resident: ResidentView }>(
      'POST',
      `/api/residents/${enc(id)}/${archived ? 'archive' : 'reactivate'}`,
      { requestId, version },
    ),
  history: (id: string, before?: number | null, limit?: number) => {
    const query = [before ? `before=${before}` : '', limit ? `limit=${limit}` : '']
      .filter(Boolean)
      .join('&');
    return send<HistoryPage>('GET', `/api/residents/${enc(id)}/history${query ? `?${query}` : ''}`);
  },
  upload: (id: string, category: FileCategory, file: Blob, name: string, requestId: string) =>
    send<{ file: FileView }>(
      'POST',
      `/api/residents/${enc(id)}/files?category=${enc(category)}&name=${enc(name)}&requestId=${enc(requestId)}`,
      undefined,
      file,
    ),
  removeFile: (url: string, requestId: string) =>
    send<void>('DELETE', `${url}?requestId=${enc(requestId)}`),
  /** 007: o CEP vai no corpo (nunca na URL); quem consulta o fornecedor é o servidor. */
  lookupCep: (cep: string, target: 'resident' | 'contact', signal?: AbortSignal) =>
    send<{ address?: CepResult } | null>(
      'POST',
      '/api/residents/cep-lookup',
      { cep, target },
      undefined,
      signal,
    ),
  qrUrl: (id: string) => `/api/residents/${enc(id)}/qr.png`,
  visibility: () => send<VisibilityState>('GET', '/api/residents/visibility'),
  setVisibility: (requestId: string, role: string, item: string, visible: boolean) =>
    send<VisibilityState>('PUT', '/api/residents/visibility', {
      requestId,
      role,
      item,
      visible,
    }),
};
