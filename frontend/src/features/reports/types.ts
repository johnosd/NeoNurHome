// Documento do relatório (019), como o servidor o monta (contracts/api.md). A tela só desenha: toda
// regra, total e formatação vem pronta, e o PDF sai do mesmo documento.

export interface ReportResident {
  id: string;
  name: string;
  recordNumber: number;
  archived: boolean;
}

export type Tone = 'ok' | 'alert' | 'warn' | 'info' | 'out' | 'ng';

export interface ReportCell {
  text: string;
  sub?: string;
  note?: string;
  tone?: Tone;
}

export type ReportUnit =
  | { type: 'cards'; key: string; cards: Array<{ key: string; title: string; text: string }> }
  | {
      type: 'table';
      key: string;
      title?: string;
      note?: string;
      columns: string[];
      rows: ReportCell[][];
    }
  | { type: 'empty'; text: string }
  | { type: 'legend'; text: string };

export interface ReportBlock {
  key: string;
  title: string;
  note?: string;
  units: ReportUnit[];
}

export interface ReportDoc {
  resident: ReportResident;
  period: { from: string; to: string; label: string; shift?: { key: string } };
  generatedAt: string;
  empty: boolean;
  blocks: ReportBlock[];
}

export interface ReportShift {
  key: string;
  name: string;
  start: string;
  end: string;
}

export interface ReportOptions {
  today: string;
  blocks: Array<{ key: string; label: string }>;
  shifts: ReportShift[];
}

/** O que se pede ao servidor: `shift` só no atalho "Plantão" (aí `from` é o dia em que começa). */
export interface ReportQuery {
  from: string;
  to: string;
  blocks: string[];
  shift?: string;
}
