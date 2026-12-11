// Variáveis de cuidado (015). Espelham .sdd/specs/015-variaveis-cuidado/contracts/variables-api.md.

import type { FieldType } from '../types';

export interface VariableOption {
  label: string;
  active: boolean;
}

/** O que a tela envia e o histórico guarda; o `code` nunca vem da tela. */
export interface VariableContent {
  name: string;
  type: FieldType;
  unit: string | null;
  min: number | null;
  max: number | null;
  options: VariableOption[];
}

export interface Variable extends VariableContent {
  code: string;
  active: boolean;
  version: number;
  builtIn: boolean;
  used: boolean; // em alguma versão de modelo ou vínculo: tipo, unidade e alternativas presos
  usedBy: number; // cuidados que a usam hoje
  updatedAt: string;
  updatedBy: string;
}

export type VariableSummary = { created: true } | { active: boolean } | { changed: string[] };

export interface VariableVersion {
  number: number;
  at: string;
  actorName: string;
  summary: VariableSummary;
  active: boolean;
  variable: VariableContent;
}
