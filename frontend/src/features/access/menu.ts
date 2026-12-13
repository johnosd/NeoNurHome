// Regras da navegação da área da equipe (009, logic/navigation.md). Funções puras: as telas só
// renderizam. O servidor continua decidindo quem acessa; esconder um item não é permissão.

import type { Role } from './types';

export type SettingsPath = '/app/equipe' | '/app/equipe/visibilidade' | '/app/logs';
export type SubItem = { label: 'Contas' | 'Perfis de acesso' | 'Logs'; to: SettingsPath };
export type ModuleKey = 'care' | 'medication' | 'materials' | 'history';

export type NavItem =
  | { key: 'home' | 'routine' | 'residents' | 'care'; label: string; to: string }
  | { key: ModuleKey; label: string; disabled: true }
  | { key: 'settings'; label: 'Configurações'; to: '/app/equipe'; children: SubItem[] };

/** Módulos que ainda não existem: visíveis, acinzentados e sem destino (FR-003). */
export const MODULES: ReadonlyArray<{ key: ModuleKey; label: string; disabled: true }> = [
  { key: 'care', label: 'Cuidados', disabled: true },
  { key: 'medication', label: 'Medicação', disabled: true },
  { key: 'materials', label: 'Materiais', disabled: true },
  { key: 'history', label: 'Histórico', disabled: true },
];

export const CARE_PATH = '/app/cuidados';
export const ROUTINE_PATH = '/app/rotina';
export const CATALOG_PATH = '/app/cuidados/catalogo';
export const VARIABLES_PATH = '/app/cuidados/variaveis'; // 015: gestor e enfermeiro

type ModuleItem =
  | { key: ModuleKey; label: string; disabled: true }
  | { key: 'care'; label: string; to: string };

/**
 * Os quatro módulos do wireframe, na mesma ordem. "Cuidados" ganha destino quando o servidor diz
 * que o módulo está ligado (010, `Session.modules.care`); os outros seguem desativados.
 */
export function modules(careOn: boolean): ModuleItem[] {
  return MODULES.map((item) =>
    item.key === 'care' && careOn ? { key: 'care', label: item.label, to: CARE_PATH } : item,
  );
}

/** Subitens de Configurações. Sem residentes, "Perfis de acesso" não tem o que controlar. */
export function settingsItems(residentsOn: boolean): SubItem[] {
  const all: SubItem[] = [
    { label: 'Contas', to: '/app/equipe' },
    { label: 'Perfis de acesso', to: '/app/equipe/visibilidade' },
    { label: 'Logs', to: '/app/logs' },
  ];
  return residentsOn ? all : all.filter((item) => item.to !== '/app/equipe/visibilidade');
}

export function mainMenu(role: Role, residentsOn: boolean, careOn = false): NavItem[] {
  const items: NavItem[] = [{ key: 'home', label: 'Visão geral', to: '/app' }];
  // 012 (D-010): a Rotina só existe com o módulo ligado; desligado, o menu fica como na 009.
  if (careOn) items.push({ key: 'routine', label: 'Rotina', to: ROUTINE_PATH });
  if (residentsOn) items.push({ key: 'residents', label: 'Residentes', to: '/app/residentes' });
  items.push(...modules(careOn));
  if (role === 'gestor') {
    items.push({
      key: 'settings',
      label: 'Configurações',
      to: '/app/equipe',
      children: settingsItems(residentsOn),
    });
  }
  return items;
}

export function currentSub(path: string): SettingsPath | null {
  if (path === '/app/equipe' || path === '/app/equipe/visibilidade' || path === '/app/logs') {
    return path;
  }
  return null;
}

export function currentKey(
  path: string,
): 'home' | 'routine' | 'residents' | 'care' | 'settings' | null {
  if (path === '/app') return 'home';
  if (path === ROUTINE_PATH) return 'routine';
  if (path === '/app/residentes' || path.startsWith('/app/residentes/')) return 'residents';
  if (path === CARE_PATH || path.startsWith(`${CARE_PATH}/`)) return 'care';
  return currentSub(path) ? 'settings' : null;
}

/** A barra inferior some nos formulários e na troca de senha obrigatória (FR-009, FR-018). */
export function showBottomBar(path: string, limited: boolean): boolean {
  if (limited) return false;
  if (path === '/app/senha' || path === '/app/residentes/novo') return false;
  // 010: o editor do cuidado é formulário, como o cadastro de residente.
  if (path === `${CATALOG_PATH}/novo` || /^\/app\/cuidados\/catalogo\/[^/]+\/editar$/.test(path)) {
    return false;
  }
  // 011: associar e editar um cuidado do residente também são formulário.
  if (/^\/app\/residentes\/[^/]+\/cuidados\/[^/]+$/.test(path)) return false;
  // 017: cadastrar, editar e trocar a dose de um medicamento também.
  if (/^\/app\/residentes\/[^/]+\/medicamentos\/(?!grade$)[^/]+(\/trocar)?$/.test(path)) return false;
  return !/^\/app\/residentes\/[^/]+\/editar$/.test(path);
}

/** Primeira letra das duas primeiras palavras do nome. */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('')
    .toLocaleUpperCase('pt-BR');
}
