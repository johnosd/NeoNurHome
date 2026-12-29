// Vistas da API da medicação (017), contracts/medication-api.md.

export type MedKind = 'scheduled' | 'prn';
export type MedStatus = 'future' | 'active' | 'ended' | 'replaced';
export type MedGroup = 'scheduled' | 'prn' | 'ended';

export interface MedSchedule {
  kind: 'daily' | 'weekly';
  times: string[];
  weekdays: number[];
}

export interface MedLink {
  id: string;
  name: string;
  strength: string;
  startsOn: string;
  endsOn: string | null;
}

export interface MedicationView {
  id: string;
  version: number;
  residentId: string;
  name: string;
  strength: string;
  form: string;
  route: string;
  dose: string;
  /** 020: dose variável, com a unidade e a regra. */
  doseVariable?: boolean;
  doseUnit?: string | null;
  doseRule?: string | null;
  kind: MedKind;
  schedule: MedSchedule | null;
  summary: string | null;
  inRoutine: boolean;
  /** Quem desativou o agendamento (só nos desativados e não encerrados). */
  routineOff?: { by: { name: string }; at: string } | null;
  prnWhen: string | null;
  prnLimit: string | null;
  startsOn: string;
  endsOn: string | null;
  endedAt: string | null;
  endReason: string | null;
  guidance: string | null;
  prescriptionId: string | null;
  status: MedStatus;
  group: MedGroup;
  /** Substituído com troca agendada: último dia em que ainda vale (R-018). */
  inUseUntil?: string | null;
  tags: string[];
  replaces: MedLink | null;
  replacedBy: MedLink | null;
  today: { time: string; taskId: string; status: string }[] | null;
  lastDose: { at: string; by: { name: string }; note: string | null; outcome: string } | null;
  dosesToday: number | null;
  createdBy: { name: string };
  createdAt: string;
  updatedBy: { name: string };
  updatedAt: string;
}

export interface PrescriptionView {
  id: string;
  version: number;
  doctor: string;
  crm: string | null;
  issuedOn: string;
  validUntil: string | null;
  notes: string | null;
  validity: { state: 'valid' | 'expiring' | 'expired' | 'none'; days: number | null };
  inUse: number;
  deleted: boolean;
  fileId: string;
  file: { contentType: string; size: number } | null;
  fileUrl: string | null;
  createdBy: { name: string };
  createdAt: string;
}

export interface MedicationTab {
  resident: { id: string; name: string; archived: boolean };
  today: { recorded: number; total: number; late: number };
  medications: MedicationView[];
  prescriptions: PrescriptionView[];
  permissions: { canEdit: boolean; caregiverRoutes: string[] };
}

export interface AppliedDose {
  amount: string;
  unit: string;
}

export interface AdministrationView {
  id: string;
  medicationId: string;
  taskId: string | null;
  outcome: 'given' | 'not_given';
  note: string | null;
  by: { name: string };
  at: string;
  givenAt: string;
  scheduledAt: string | null;
  snapshot: { name: string; strength: string; form: string; route: string; dose: string };
  corrected: boolean;
  /** 020: só quando há valor. */
  applied?: AppliedDose;
  reason?: string;
}

export interface DoseView {
  taskId: string;
  date: string;
  time: string;
  status: string;
  version: number;
  resident: { id: string; name: string; photo: string | null; room: string | null };
  medication: {
    id: string;
    name: string;
    strength: string;
    form: string;
    route: string;
    dose: string;
    doseVariable?: boolean;
    doseUnit?: string | null;
    doseRule?: string | null;
    guidance: string | null;
    nurseOnly: boolean;
  };
  holder: { name: string; since: string } | null;
  mine: boolean;
  record: AdministrationView | null;
  previous: AdministrationView[];
  permissions: {
    mayRecord: boolean;
    canStart: boolean;
    canRecord: boolean;
    canCorrect: boolean;
    canRelease: boolean;
  };
}

export type GridMark = 'given' | 'not_given' | 'late' | 'pending' | 'none';

export interface GridCell {
  day: number;
  mark: GridMark;
  taskId?: string;
  administrationId?: string;
  /** Só "se necessário": doses dadas no dia e os registros vigentes dele. */
  count?: number;
  entries?: (AdministrationView & { canCorrect: boolean })[];
}

export interface GridRow {
  medicationId: string;
  name: string;
  strength: string;
  dose: string;
  /** 020: só na dose variável. */
  doseUnit?: string | null;
  kind: MedKind;
  time: string | null;
  ended: boolean;
  endsOn: string | null;
  cells: GridCell[];
}

export interface GridView {
  month: string;
  days: number;
  today: string;
  resident: { id: string; name: string; photo: string | null; room: string | null };
  rows: GridRow[];
}

export interface HistoryEntry {
  type: string;
  at: string;
  by: { name: string };
  detail: string | null;
  changes: Record<string, { before: unknown; after: unknown }> | null;
  administration: AdministrationView | null;
}
