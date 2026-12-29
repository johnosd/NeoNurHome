/** Títulos das telas internas (aba do navegador e topo da moldura). O menu fica em `menu.ts`. */
const TITLES: Record<string, string> = {
  '/app': 'Visão geral',
  '/app/residentes': 'Residentes',
  '/app/residentes/novo': 'Cadastrar residente',
  '/app/senha': 'Alterar senha',
  '/app/equipe': 'Contas',
  '/app/equipe/visibilidade': 'Perfis de acesso',
  '/app/logs': 'Logs',
  '/app/rotina': 'Rotina',
  '/app/cuidados': 'Cuidados',
  '/app/cuidados/catalogo': 'Cuidados',
  '/app/cuidados/catalogo/novo': 'Novo cuidado',
  '/app/cuidados/variaveis': 'Variáveis',
  '/app/materiais': 'Materiais',
  '/app/materiais/cadastro': 'Materiais',
  '/app/relatorios': 'Relatórios',
};

/** Título da tela, inclusive das rotas com id (`/app/residentes/<id>/…`). */
export function titleFor(path: string): string | undefined {
  if (TITLES[path]) return TITLES[path];
  if (/^\/app\/residentes\/[^/]+\/editar$/.test(path)) return 'Editar residente';
  if (/^\/app\/residentes\/[^/]+\/qr$/.test(path)) return 'QR do residente';
  if (/^\/app\/residentes\/[^/]+\/cuidados\/novo$/.test(path)) return 'Associar cuidado';
  if (/^\/app\/residentes\/[^/]+\/cuidados\/[^/]+$/.test(path)) return 'Editar cuidado do residente';
  if (/^\/app\/residentes\/[^/]+\/medicamentos\/grade$/.test(path)) return 'Grade do mês';
  if (/^\/app\/residentes\/[^/]+\/medicamentos\/novo$/.test(path)) return 'Cadastrar medicamento';
  if (/^\/app\/residentes\/[^/]+\/medicamentos\/[^/]+\/trocar$/.test(path)) return 'Trocar dose';
  if (/^\/app\/residentes\/[^/]+\/medicamentos\/[^/]+$/.test(path)) return 'Editar medicamento';
  if (/^\/app\/residentes\/[^/]+$/.test(path)) return 'Perfil do residente';
  if (/^\/app\/cuidados\/catalogo\/[^/]+\/editar$/.test(path)) return 'Editar cuidado';
  if (/^\/app\/cuidados\/catalogo\/[^/]+\/historico$/.test(path)) return 'Histórico do cuidado';
  return undefined;
}
