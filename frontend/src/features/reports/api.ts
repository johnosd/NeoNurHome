// Cliente de `/api/reports/*` (019). Mesma origem, `no-store`; o PDF vem como arquivo e não é
// guardado em lugar nenhum da tela.

import { NetworkError } from '../access/api';
import { CareApiError, send } from '../care/api';
import type { ReportDoc, ReportOptions, ReportQuery, ReportResident } from './types';

const base = '/api/reports';
const enc = encodeURIComponent;

export const reportsApi = {
  search: (text: string) =>
    send<{ residents: ReportResident[] }>('GET', `${base}/residents?q=${enc(text)}`),
  options: () => send<ReportOptions>('GET', `${base}/options`),
  document: (residentId: string, query: ReportQuery) => {
    const params = new URLSearchParams({
      from: query.from,
      to: query.to,
      blocks: query.blocks.join(','),
    });
    if (query.shift) params.set('shift', query.shift);
    return send<ReportDoc>('GET', `${base}/residents/${enc(residentId)}?${params}`);
  },
  async pdf(
    residentId: string,
    requestId: string,
    query: ReportQuery,
  ): Promise<{ blob: Blob; filename: string }> {
    let response: Response;
    try {
      response = await fetch(`${base}/residents/${enc(residentId)}/pdf`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId, ...query }),
      });
    } catch {
      throw new NetworkError();
    }
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: unknown } | null;
      const code = typeof data?.error === 'string' ? data.error : 'request-failed';
      throw new CareApiError(response.status, code, data ?? {});
    }
    const disposition = response.headers.get('Content-Disposition') ?? '';
    const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'relatorio.pdf';
    return { blob: await response.blob(), filename };
  },
};
