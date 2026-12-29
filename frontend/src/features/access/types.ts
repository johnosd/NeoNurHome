// Tipos do acesso da equipe (004). Espelham contracts/access-api.md.

export type Role = 'gestor' | 'enfermeiro' | 'cuidador';

export interface Session {
  username: string;
  name: string;
  role: Role;
  mustChangePassword: boolean;
  // 010: só `GET /me` informa o módulo; a resposta do login não muda. Ausente vale "desligado".
  // 017: `medication` só aparece com a medicação ligada (o contrato 010 compara por igualdade).
  // 018: `supplies` idem, só com os materiais ligados.
  modules?: { care?: boolean; medication?: boolean; supplies?: boolean; reports?: boolean };
}

export interface AccountView {
  id: string;
  username: string;
  name: string;
  role: Role;
  active: boolean;
  locked: boolean;
  lockedUntil: string | null;
  mustChangePassword: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  /** 020: só vem quando o servidor tem o registro profissional ligado. */
  registration?: { council: string; number: string; uf: string; other?: string; label: string } | null;
}

export type AuditType =
  | 'login_success'
  | 'login_failed'
  | 'logout'
  | 'session_expired'
  | 'account_locked'
  | 'account_unlocked'
  | 'account_created'
  | 'account_deactivated'
  | 'account_reactivated'
  | 'password_reset'
  | 'password_changed'
  | 'role_changed'
  | 'registration_changed';

// Logs centralizados (009, contracts/logs-api.md): acessos e alterações de cadastro; a 010 soma
// o catálogo de cuidados.
// 018: a origem `supplies` (materiais), só com o módulo ligado.
export type LogKind = 'all' | 'access' | 'residents' | 'care' | 'supplies' | 'reports';

export interface LogEventView {
  id: string; // `a-<n>` (acesso) ou `r-<n>` (residentes)
  at: string;
  kind: 'access' | 'residents' | 'care' | 'supplies' | 'reports';
  type: string; // tipos do registro de acessos ou do histórico dos residentes
  actor: { name: string | null; username: string | null };
  target: { username: string } | null;
  resident: { id: string; name: string | null } | null;
  detail: Record<string, string | number | boolean | null>;
  changes: Record<string, { before: unknown; after: unknown } | 'hidden'>;
  // 010: o cuidado do evento (nome na hora do evento); `null` nas outras origens.
  template?: { id: string; name: string; version: number | null } | null;
  // 013: dia e horário do atendimento, nos eventos da Rotina ligados a um.
  task?: { date: string; time: string } | null;
  // 018: o material do evento (nome da época); só na origem `supplies`.
  supply?: { itemId: string | null; name: string | null };
}

export interface LogPage {
  events: LogEventView[];
  next: string | null; // cursor opaco
}
