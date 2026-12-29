// Cliente da API de acesso (contracts/access-api.md). Cookies da mesma origem; o navegador
// envia o `Origin` sozinho nos POST. Nenhum dado interno vai para localStorage/sessionStorage.

import type { Registration } from './RegistrationDialog';
import type {
  AccountView,
  LogKind,
  LogPage,
  Role,
  Session,
} from './types';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

/** Falha de rede: o servidor não respondeu. Nada foi alterado no estado da tela. */
export class NetworkError extends Error {
  constructor() {
    super('network');
  }
}

async function call<T>(
  method: 'GET' | 'POST' | 'PUT',
  path: string,
  body?: unknown,
): Promise<T> {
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
  if (response.status === 204) return undefined as T;
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const code =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : 'request-failed';
    throw new ApiError(response.status, code);
  }
  return data as T;
}

const enc = encodeURIComponent;

export const api = {
  me: () => call<Session>('GET', '/api/access/me'),
  login: (username: string, password: string) =>
    call<Session>('POST', '/api/access/login', { username, password }),
  logout: () => call<void>('POST', '/api/access/logout'),
  changePassword: (currentPassword: string, newPassword: string) =>
    call<void>('POST', '/api/access/password', { currentPassword, newPassword }),
  accounts: () => call<{ accounts: AccountView[] }>('GET', '/api/access/accounts'),
  createAccount: (input: {
    username: string;
    name: string;
    role: Role;
    temporaryPassword: string;
    registration?: Registration;
  }) => call<{ account: AccountView }>('POST', '/api/access/accounts', input),
  resetPassword: (id: string, temporaryPassword: string) =>
    call<void>('POST', `/api/access/accounts/${enc(id)}/password`, {
      temporaryPassword,
    }),
  deactivate: (id: string) =>
    call<void>('POST', `/api/access/accounts/${enc(id)}/deactivate`),
  activate: (id: string) =>
    call<void>('POST', `/api/access/accounts/${enc(id)}/activate`),
  unlock: (id: string) =>
    call<void>('POST', `/api/access/accounts/${enc(id)}/unlock`),
  /** `previous` = rótulo que a tela mostrava; se mudou no servidor, `409 registration-changed`. */
  setRegistration: (id: string, registration: Registration | null, previous: string | null) =>
    call<{ account: AccountView }>('PUT', `/api/access/accounts/${enc(id)}/registration`, {
      registration,
      previous,
    }),
  setRole: (id: string, role: Role) =>
    call<void>('POST', `/api/access/accounts/${enc(id)}/role`, { role }),
  logs: (query: {
    kind?: LogKind;
    account?: string;
    resident?: string;
    since?: string;
    until?: string;
    before?: string | null;
    limit?: number;
  }) => {
    const params = new URLSearchParams();
    if (query.kind && query.kind !== 'all') params.set('kind', query.kind);
    if (query.account) params.set('account', query.account);
    if (query.resident) params.set('resident', query.resident);
    if (query.since) params.set('since', query.since);
    if (query.until) params.set('until', query.until);
    if (query.before) params.set('before', query.before);
    if (query.limit) params.set('limit', String(query.limit));
    const text = params.toString();
    return call<LogPage>('GET', `/api/logs${text ? `?${text}` : ''}`);
  },
};
