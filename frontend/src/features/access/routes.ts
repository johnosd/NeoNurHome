/** Títulos das telas internas (aba do navegador e topo da moldura). O menu fica em `menu.ts`. */
const TITLES: Record<string, string> = {
  '/app': 'Visão geral',
  '/app/residentes': 'Residentes',
  '/app/residentes/novo': 'Cadastrar residente',
  '/app/senha': 'Alterar senha',
  '/app/equipe': 'Contas',
  '/app/equipe/visibilidade': 'Perfis de acesso',
  '/app/logs': 'Logs',
};

/** Título da tela, inclusive das rotas com id (`/app/residentes/<id>/…`). */
export function titleFor(path: string): string | undefined {
  if (TITLES[path]) return TITLES[path];
  if (/^\/app\/residentes\/[^/]+\/editar$/.test(path)) return 'Editar residente';
  if (/^\/app\/residentes\/[^/]+\/qr$/.test(path)) return 'QR do residente';
  if (/^\/app\/residentes\/[^/]+$/.test(path)) return 'Perfil do residente';
  return undefined;
}
