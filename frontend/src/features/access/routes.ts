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
  { path: '/app/residentes', title: 'Residentes', menu: 'Residentes' },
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
  {
    path: '/app/equipe/visibilidade',
    title: 'Visibilidade dos campos',
    managerOnly: true,
  },
];

export function visibleMenu(role: Role, hide: string[] = []): AppRoute[] {
  return APP_ROUTES.filter(
    (route) =>
      route.menu && !hide.includes(route.path) && (!route.managerOnly || role === 'gestor'),
  );
}

/** Título da tela, inclusive das rotas com id (`/app/residentes/<id>/…`). */
export function titleFor(path: string): string | undefined {
  const exact = APP_ROUTES.find((route) => route.path === path)?.title;
  if (exact) return exact;
  if (path === '/app/residentes/novo') return 'Cadastrar residente';
  if (/^\/app\/residentes\/[^/]+\/editar$/.test(path)) return 'Editar residente';
  if (/^\/app\/residentes\/[^/]+\/qr$/.test(path)) return 'QR do residente';
  if (/^\/app\/residentes\/[^/]+$/.test(path)) return 'Perfil do residente';
  return undefined;
}

export function managerShortcuts(role: Role): AppRoute[] {
  return role === 'gestor' ? APP_ROUTES.filter((route) => route.managerOnly) : [];
}
