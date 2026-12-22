// Tipos dos materiais (018). Espelham .sdd/specs/018-insumos-fechamento-mensal/contracts/supplies-api.md.
// Dinheiro em centavos inteiros; as chaves de dinheiro só chegam para gestor e enfermeiro (FR-022).

export interface ItemView {
  id: string;
  version: number;
  name: string;
  code: string | null;
  category: string;
  unit: string;
  priceCents: number;
  active: boolean;
  createdBy: { name: string };
  createdAt: string;
  updatedBy: { name: string };
  updatedAt: string;
}

/** Campos editáveis de um material, como vão no corpo de criar e editar. */
export interface ItemFields {
  name: string;
  code: string | null;
  category: string;
  unit: string;
  priceCents: number;
}

export type ItemEventType =
  | 'supply_item_created'
  | 'supply_item_updated'
  | 'supply_item_activated'
  | 'supply_item_deactivated';

export interface ItemEvent {
  type: ItemEventType;
  at: string;
  by: { name: string };
  changes: Record<string, { before: unknown; after: unknown }> | null;
}

export interface Choice {
  id: string;
  name: string;
  code?: string;
  category: string;
  unit: string;
  priceCents?: number;
}

export type Period = 'morning' | 'afternoon' | 'night';

export interface UseView {
  id: string;
  residentId: string;
  itemId: string;
  item: { name: string; category: string; unit: string; code?: string };
  quantity: number;
  usedAt: string;
  recordedAt: string;
  day: string;
  period: Period;
  by: { name: string };
  corrected: boolean;
  voided: boolean;
  canCorrect: boolean;
  unitPriceCents?: number;
  valueCents?: number;
  residentName?: string;
}

export interface TabTotal {
  itemId: string;
  name: string;
  unit: string;
  quantity: number;
  valueCents?: number;
}

/** Aba "Materiais" do residente (`GET /api/supplies/residents/{rid}?month=`). */
export interface TabView {
  resident: { id: string; name: string; archived: boolean };
  month: string; // YYYY-MM
  choices: Choice[];
  suggested: string | null;
  totals: TabTotal[];
  uses: UseView[];
  permissions: { canRecord: boolean; canSeeValues: boolean; canBackdate: boolean };
}

export interface Amount {
  quantity: number;
  valueCents: number;
}

export interface ClosingRow {
  residentId: string;
  residentName: string;
  itemId: string;
  itemName: string;
  category: string;
  unit: string;
  morning: Amount;
  afternoon: Amount;
  night: Amount;
  total: Amount;
}

/** Fechamento do mês (`GET /api/supplies/closing`), só gestor e enfermeiro. */
export interface ClosingView {
  month: string;
  days: number;
  rows: ClosingRow[];
  totals: { morning: Amount; afternoon: Amount; night: Amount; total: Amount };
  byDay: Array<{ date: string } & Amount>;
  categories: string[];
}

export interface ClosingFilters {
  item?: string;
  category?: string;
  resident?: string;
}
