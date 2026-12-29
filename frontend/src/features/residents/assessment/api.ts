// Cliente da API de avaliações de enfermagem (020, contracts/api.md).

import { NetworkError } from '../../access/api';
import { ResidentsApiError } from '../api';
import type { Data } from './compare';

export interface By {
  name: string;
  registration?: string;
}

export interface Summary {
  id: string;
  kind: 'admission' | 'reassessment';
  assessedOn: string;
  version: number;
  by: By;
  at: string;
  updatedAt: string;
  updatedBy: By;
}

export interface ListItem extends Summary {
  data: Data;
}

export interface List {
  assessments: ListItem[];
  permissions: { canCreate: boolean };
  author?: By;
}

export interface Version {
  version: number;
  at: string;
  by: By;
  assessedOn: string;
  data: Data;
  reason?: string;
}

export interface Detail extends Summary {
  data: Data;
  versions: Version[];
  previous: { id: string; assessedOn: string; data: Data } | null;
  permissions: { canCorrect: boolean };
}

async function send<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new NetworkError();
  }
  const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!response.ok) {
    const code = typeof data?.error === 'string' ? data.error : 'request-failed';
    throw new ResidentsApiError(response.status, code, data ?? {});
  }
  return data as T;
}

const base = (resident: string) => `/api/residents/${encodeURIComponent(resident)}/assessments`;

export const assessmentsApi = {
  list: (resident: string) => send<List>(base(resident)),
  get: (resident: string, id: string) =>
    send<{ assessment: Detail }>(`${base(resident)}/${encodeURIComponent(id)}`),
  create: (resident: string, body: unknown) =>
    send<{ assessment: Detail }>(base(resident), body),
  correct: (resident: string, id: string, body: unknown) =>
    send<{ assessment: Detail }>(`${base(resident)}/${encodeURIComponent(id)}/correct`, body),
};

let notice: string | null = null;

/** Aviso que a tela seguinte mostra uma vez (só em memória). */
export const leaveNotice = (text: string) => {
  notice = text;
};
export const takeNotice = () => {
  const text = notice;
  notice = null;
  return text;
};
