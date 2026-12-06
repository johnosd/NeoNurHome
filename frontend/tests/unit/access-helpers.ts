import { vi } from 'vitest';

export type Reply = { status?: number; body?: unknown } | Error;
export type Handler = (
  url: string,
  init: RequestInit | undefined,
) => Reply | Promise<Reply>;

export type PartialHandler = (
  url: string,
  init: RequestInit | undefined,
) => Reply | undefined | Promise<Reply | undefined>;

/** Substitui `fetch` por um tratador síncrono; devolve as chamadas registradas. */
export function mockFetch(handler: Handler) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fake = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    const reply = await handler(url, init);
    if (reply instanceof Error) throw reply;
    const status = reply.status ?? 200;
    if (status === 204) return new Response(null, { status });
    return new Response(JSON.stringify(reply.body ?? {}), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fake);
  return { calls, fake };
}

export const ENFERMEIRA = {
  username: 'ana.souza',
  name: 'Ana Souza',
  role: 'enfermeiro',
  mustChangePassword: false,
};
export const GESTOR = {
  username: 'dr.gestor',
  name: 'Dr Gestor',
  role: 'gestor',
  mustChangePassword: false,
};
