// Tipos das associações de cuidado (011). Espelham
// .sdd/specs/011-associacao-cuidados/contracts/assignments-api.md.

export type ScheduleKind = 'daily' | 'weekly' | 'monthly' | 'once';
export type AssignmentStatus = 'future' | 'active' | 'paused' | 'ended';

export interface Schedule {
  kind: ScheduleKind;
  times: string[]; // "HH:MM", crescentes, sem repetir
  weekdays: number[]; // só weekly: 1 = segunda … 7 = domingo
  monthDays: number[]; // só monthly: 1..31
  onDate: string | null; // só once: "YYYY-MM-DD"
}

export interface Assignment {
  id: string;
  residentId: string;
  template: {
    id: string;
    name: string;
    version: number;
    latestVersion: number;
    active: boolean;
  };
  startsOn: string;
  endsOn: string | null;
  notes: string | null;
  pausedOn: string | null;
  resumeOn: string | null;
  ended: boolean;
  status: AssignmentStatus;
  schedules: Schedule[];
  summary: string;
  next: string[]; // "YYYY-MM-DDTHH:MM" no fuso da casa
  version: number;
  updatedAt: string;
  updatedBy: string;
}

export interface AssignmentList {
  assignments: Assignment[];
  permissions: { canEdit: boolean };
}

/** O que a tela manda ao criar e editar (o servidor normaliza e valida de novo). */
export interface AssignmentInput {
  startsOn: string;
  endsOn: string | null;
  notes: string | null;
  schedules: Schedule[];
}

export const STATUS_LABEL: Record<AssignmentStatus, string> = {
  active: 'Ativo',
  paused: 'Pausado',
  future: 'Futuro',
  ended: 'Encerrado',
};
