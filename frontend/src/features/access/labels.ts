import type { AuditType, Role } from './types';

export const ROLES: Role[] = ['gestor', 'enfermeiro', 'cuidador'];

export const roleLabel: Record<Role, string> = {
  gestor: 'Gestor(a)',
  enfermeiro: 'Enfermeiro(a)',
  cuidador: 'Cuidador(a)',
};

export const eventLabel: Record<AuditType, string> = {
  login_success: 'Entrada',
  login_failed: 'Entrada recusada',
  logout: 'Saída',
  session_expired: 'Sessão expirada',
  account_locked: 'Conta bloqueada',
  account_unlocked: 'Conta desbloqueada',
  account_created: 'Conta criada',
  account_deactivated: 'Conta desativada',
  account_reactivated: 'Conta reativada',
  password_reset: 'Senha redefinida',
  password_changed: 'Senha alterada',
  role_changed: 'Perfil alterado',
  registration_changed: 'Registro profissional alterado',
};
