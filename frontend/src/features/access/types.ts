// Tipos do acesso da equipe (004). Espelham contracts/access-api.md.

export type Role = 'gestor' | 'enfermeiro' | 'cuidador';

export interface Session {
  username: string;
  name: string;
  role: Role;
  mustChangePassword: boolean;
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
  | 'role_changed';

// Logs centralizados (009, contracts/logs-api.md): acessos e alterações de cadastro.
export type LogKind = 'all' | 'access' | 'residents';

export interface LogEventView {
  id: string; // `a-<n>` (acesso) ou `r-<n>` (residentes)
  at: string;
  kind: 'access' | 'residents';
  type: string; // tipos do registro de acessos ou do histórico dos residentes
  actor: { name: string | null; username: string | null };
  target: { username: string } | null;
  resident: { id: string; name: string | null } | null;
  detail: Record<string, string | number | boolean | null>;
  changes: Record<string, { before: unknown; after: unknown } | 'hidden'>;
}

export interface LogPage {
  events: LogEventView[];
  next: string | null; // cursor opaco
}
