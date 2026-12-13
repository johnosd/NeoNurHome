// Cliente da API da medicação (017). Mesmas regras de `/api/care` (`send`: mesma origem,
// `no-store`, erro tipado). Nenhum dado pessoal vai na URL (D-009).

import { send } from '../care/api';
import type {
  AdministrationView,
  DoseView,
  GridView,
  HistoryEntry,
  MedicationTab,
  MedicationView,
  PrescriptionView,
} from './types';

const enc = encodeURIComponent;
const med = (id: string) => `/api/medication/medications/${enc(id)}`;
type Body = Record<string, unknown>;

export const medicationApi = {
  tab: (residentId: string) => send<MedicationTab>('GET', `/api/medication/residents/${enc(residentId)}`),
  get: (id: string) => send<{ medication: MedicationView }>('GET', med(id)),
  create: (residentId: string, body: Body) =>
    send<{ medication: MedicationView }>('POST', `/api/medication/residents/${enc(residentId)}/medications`, body),
  update: (id: string, body: Body) => send<{ medication: MedicationView }>('POST', med(id), body),
  replace: (id: string, body: Body) =>
    send<{ medication: MedicationView; replaced: MedicationView }>('POST', `${med(id)}/replace`, body),
  end: (id: string, body: Body) => send<{ medication: MedicationView }>('POST', `${med(id)}/end`, body),
  routine: (id: string, body: Body) => send<{ medication: MedicationView }>('POST', `${med(id)}/routine`, body),
  prn: (id: string, body: Body) => send<{ administration: AdministrationView }>('POST', `${med(id)}/prn`, body),
  history: (id: string) => send<{ events: HistoryEntry[] }>('GET', `${med(id)}/history`),
  addPrescription: (residentId: string, body: Body) =>
    send<{ prescription: PrescriptionView }>(
      'POST',
      `/api/medication/residents/${enc(residentId)}/prescriptions`,
      body,
    ),
  updatePrescription: (id: string, body: Body) =>
    send<{ prescription: PrescriptionView }>('POST', `/api/medication/prescriptions/${enc(id)}`, body),
  deletePrescription: (id: string, body: Body) =>
    send<{ prescription: PrescriptionView }>('POST', `/api/medication/prescriptions/${enc(id)}/delete`, body),
  /** Grade do mês (US5); sem mês, o de hoje. */
  grid: (residentId: string, month?: string) =>
    send<GridView>(
      'GET',
      `/api/medication/residents/${enc(residentId)}/grid${month ? `?month=${enc(month)}` : ''}`,
    ),
  dose: (taskId: string) => send<{ dose: DoseView }>('GET', `/api/medication/doses/${enc(taskId)}`),
  record: (taskId: string, body: Body) =>
    send<{ dose: DoseView }>('POST', `/api/medication/doses/${enc(taskId)}/record`, body),
  correct: (administrationId: string, body: Body) =>
    send<{ administration: AdministrationView; dose: DoseView | null }>(
      'POST',
      `/api/medication/administrations/${enc(administrationId)}/correct`,
      body,
    ),
  /** Passo 1 da receita: bytes crus, `requestId` na query (sem dado pessoal). */
  async uploadFile(residentId: string, requestId: string, file: Blob) {
    const response = await fetch(
      `/api/medication/residents/${enc(residentId)}/prescription-files?requestId=${enc(requestId)}`,
      { method: 'POST', body: file, credentials: 'same-origin', cache: 'no-store' },
    );
    const data = (await response.json().catch(() => ({}))) as {
      file?: { id: string; contentType: string; size: number };
      error?: string;
    };
    if (!response.ok || !data.file) throw new Error(data.error ?? 'request-failed');
    return data.file;
  },
};
