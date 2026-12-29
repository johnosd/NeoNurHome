// Tipos dos residentes (006). Espelham .sdd/specs/006-residentes-cadastro-qr/contracts/residents-api.md.

export type Address = Partial<Record<string, string>>;

export interface Contact {
  id?: string;
  /** Identidade do bloco na tela (007). Nunca é enviada ao servidor. */
  uid?: string;
  name?: string;
  relationship?: string;
  cpf?: string;
  phone?: string;
  email?: string;
  primary?: boolean;
  address?: Address;
}

export interface Belonging {
  id?: string;
  description?: string;
  quantity?: number | string;
  condition?: string;
  notes?: string;
}

/** Cadastro como a API devolve: chaves ausentes = não informado (ou oculto, ver `hidden`). */
export type ResidentData = {
  name?: string;
  contacts?: Contact[];
  inventory?: Belonging[];
  address?: Address;
  clinicalHistory?: string[];
  paymentDay?: number;
} & Record<string, unknown>;

export type FileCategory = 'photo' | 'admissionPhotos' | 'documents' | 'admissionContracts';

export interface FileView {
  id: string;
  category: FileCategory;
  name: string;
  contentType: string;
  size: number;
  uploadedAt: string;
  uploadedBy: { name: string };
  url: string;
}

/** 008: percentual e essencial, calculados no servidor (contracts/residents-api-008.md). */
export interface SectionCompletion {
  filled: number;
  total: number;
  hiddenFilled: number;
}

export interface Completion {
  percent: number;
  incomplete: boolean;
  missing: string[];
  missingHidden: number;
  sections: Record<'personal' | 'health' | 'contacts' | 'admission' | 'files', SectionCompletion>;
}

export interface ResidentView {
  /** 020: prontuário, sequencial e imutável. */
  recordNumber?: number;
  id: string;
  version: number;
  archived: boolean;
  name: string;
  photo: string | null;
  data: ResidentData;
  hidden: string[];
  files: Partial<Record<Exclude<FileCategory, 'photo'>, FileView[]>>;
  qrUrl: string;
  createdAt: string;
  createdBy: { name: string };
  updatedAt: string;
  updatedBy: { name: string };
  permissions: { canEdit: boolean; canArchive: boolean; canViewHistory: boolean };
  /** 008. Opcional só para tolerar fixtures antigas dos testes; o servidor sempre envia. */
  completion?: Completion;
}

export interface ResidentSummary {
  recordNumber?: number;
  id: string;
  name: string;
  archived: boolean;
  photo: string | null;
  /** 008: presentes só quando há valor e o perfil vê o item. */
  room?: string;
  birthDate?: string;
  completion?: Pick<Completion, 'percent' | 'incomplete'>;
}

export interface ResidentList {
  residents: ResidentSummary[];
  permissions: { canCreate: boolean };
  hidden: string[];
}

export interface HistoryEvent {
  id: number;
  at: string;
  type:
    | 'resident_created'
    | 'resident_updated'
    | 'resident_archived'
    | 'resident_reactivated'
    | 'file_added'
    | 'file_removed'
    | 'assessment_recorded'
    | 'assessment_corrected';
  actor: { name: string };
  changes: Record<string, { before: unknown; after: unknown } | 'hidden'>;
}

export interface HistoryPage {
  events: HistoryEvent[];
  next: number | null;
}

export interface VisibilityState {
  items: { key: string; label: string; section: string }[];
  hidden: { enfermeiro: string[]; cuidador: string[] };
  changes: { at: string; actor: { name: string }; role: string; item: string; visible: boolean }[];
}
