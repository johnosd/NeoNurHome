// Cliente da API dos materiais (018). Mesmas regras de `/api/care` (`send`: mesma origem, `no-store`,
// erro tipado). Nenhum dado pessoal vai na URL.

import { send } from '../care/api';
import type {
  ClosingFilters,
  ClosingView,
  ItemEvent,
  ItemFields,
  ItemView,
  TabView,
  UseView,
} from './types';

/** Filtros do fechamento na query, só os preenchidos (ids e nome de categoria, nada pessoal). */
function query(base: Record<string, string>, filters: ClosingFilters): string {
  const params = new URLSearchParams(base);
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  return params.toString();
}

const enc = encodeURIComponent;
const items = '/api/supplies/items';
const item = (id: string) => `${items}/${enc(id)}`;

export const suppliesApi = {
  items: () => send<{ items: ItemView[] }>('GET', items),
  create: (requestId: string, fields: ItemFields) =>
    send<{ item: ItemView }>('POST', items, { requestId, ...fields }),
  update: (id: string, requestId: string, version: number, fields: ItemFields) =>
    send<{ item: ItemView }>('POST', item(id), { requestId, version, ...fields }),
  setActive: (id: string, requestId: string, version: number, active: boolean) =>
    send<{ item: ItemView }>('POST', `${item(id)}/active`, { requestId, version, active }),
  remove: (id: string, requestId: string, version: number) =>
    send<{ item: ItemView }>('POST', `${item(id)}/delete`, { requestId, version }),
  history: (id: string) => send<{ events: ItemEvent[] }>('GET', `${item(id)}/history`),
  /** Aba do residente; sem mês, o atual. */
  tab: (residentId: string, month?: string) =>
    send<TabView>(
      'GET',
      `/api/supplies/residents/${enc(residentId)}${month ? `?month=${enc(month)}` : ''}`,
    ),
  record: (
    residentId: string,
    body: { requestId: string; itemId: string; quantity: number; usedAt: string },
  ) => send<{ use: UseView }>('POST', `/api/supplies/residents/${enc(residentId)}/uses`, body),
  correct: (
    useId: string,
    body: { requestId: string; itemId?: string; quantity?: number; usedAt?: string },
  ) => send<{ use: UseView }>('POST', `/api/supplies/uses/${enc(useId)}/correct`, body),
  void: (useId: string, body: { requestId: string; reason: string | null }) =>
    send<{ use: UseView }>('POST', `/api/supplies/uses/${enc(useId)}/void`, body),
  closing: (month: string, filters: ClosingFilters = {}) =>
    send<ClosingView>('GET', `/api/supplies/closing?${query({ month }, filters)}`),
  closingDay: (date: string, filters: ClosingFilters = {}) =>
    send<{ date: string; uses: UseView[] }>('GET', `/api/supplies/closing/day?${query({ date }, filters)}`),
};
