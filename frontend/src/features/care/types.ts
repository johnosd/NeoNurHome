// Tipos do catálogo de cuidados (010). Espelham .sdd/specs/010-catalogo-cuidados/contracts/care-api.md.

export type FieldType =
  | 'text'
  | 'textarea'
  | 'integer'
  | 'decimal'
  | 'single'
  | 'multiple'
  | 'yesno'
  | 'time';

export interface CareField {
  key: string;
  label: string;
  type: FieldType;
  unit: string | null;
  group: string | null;
  required: boolean;
  min: number | null; // só integer/decimal
  max: number | null;
  options: string[]; // só single/multiple
  variable?: string; // 015: código da variável; sem a chave = campo livre
  linkedFrom?: string; // 015: a variável veio de vínculo; nome do campo livre de origem
}

export interface Definition {
  name: string;
  description: string | null;
  fields: CareField[];
}

export interface Template extends Definition {
  id: string;
  active: boolean;
  version: number;
  builtIn: boolean;
  used: boolean;
  usedBy: number; // 011: residentes com associação a este modelo
  canDelete: boolean; // canEdit && !used
  updatedAt: string;
  updatedBy: string;
}

export type VersionSummary =
  | { created: true }
  | {
      added: string[];
      removed: string[];
      changed: string[];
      reordered: boolean;
      renamed: boolean;
      description: boolean;
    };

export interface VersionView {
  number: number;
  at: string;
  actorName: string;
  summary: VersionSummary;
  definition?: Definition;
}

export interface TemplateList {
  templates: Template[];
  permissions: { canEdit: boolean };
}

export const FIELD_TYPES: ReadonlyArray<{ value: FieldType; label: string }> = [
  { value: 'text', label: 'Texto curto' },
  { value: 'textarea', label: 'Texto longo' },
  { value: 'integer', label: 'Número inteiro' },
  { value: 'decimal', label: 'Número decimal' },
  { value: 'single', label: 'Escolha única' },
  { value: 'multiple', label: 'Múltipla escolha' },
  { value: 'yesno', label: 'Sim/Não' },
  { value: 'time', label: 'Horário' },
];

export const TYPE_LABEL: Record<FieldType, string> = Object.fromEntries(
  FIELD_TYPES.map((item) => [item.value, item.label]),
) as Record<FieldType, string>;

export const isNumeric = (type: FieldType) => type === 'integer' || type === 'decimal';
export const isChoice = (type: FieldType) => type === 'single' || type === 'multiple';
