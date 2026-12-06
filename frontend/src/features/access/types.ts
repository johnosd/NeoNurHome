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

export interface AuditEventView {
  id: number;
  at: string;
  type: AuditType;
  actor: { username: string } | null;
  target: { username: string } | null;
  detail: Record<string, string | number | boolean | null>;
}

export interface AuditPage {
  events: AuditEventView[];
  next: number | null;
}
