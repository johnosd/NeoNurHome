import type { Role } from './types';

/** Telas internas. `managerOnly` mostra o link só ao perfil gestor (o servidor também confere). */
export interface AppRoute {
  path: string;
  title: string;
  menu?: string; // texto no menu do cabeçalho; ausente = fora do menu
  managerOnly?: boolean;
}

export const APP_ROUTES: AppRoute[] = [
  { path: '/app', title: 'Início' },
  { path: '/app/senha', title: 'Alterar senha' },
  {
    path: '/app/equipe',
    title: 'Gestão da equipe',
    menu: 'Equipe',
    managerOnly: true,
  },
  {
    path: '/app/acessos',
    title: 'Registro de acessos',
    menu: 'Acessos',
    managerOnly: true,
  },
];

export function visibleMenu(role: Role): AppRoute[] {
  return APP_ROUTES.filter(
    (route) => route.menu && (!route.managerOnly || role === 'gestor'),
  );
}

export function managerShortcuts(role: Role): AppRoute[] {
  return role === 'gestor' ? APP_ROUTES.filter((route) => route.managerOnly) : [];
}
