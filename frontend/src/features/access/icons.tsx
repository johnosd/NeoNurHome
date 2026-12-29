// Traços da moldura (009), como no protótipo aprovado. Decorativos: o rótulo é sempre texto.

import { LineIcon } from '../residents/icons';
import type { ModuleKey, SettingsPath } from './menu';

export const APP_ICON = {
  home: 'm3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1z',
  users:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M16 3a4 4 0 0 1 0 8M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  clipboard: 'M7 2h10v4H7zM7 4H4v18h16V4h-3M8 11h8M8 16h5',
  pill: 'm8 16 8-8m-9-4a5 5 0 0 1 7 7l-3 3-4 4a5 5 0 0 1-7-7z',
  droplet: 'M12 2S4 11 4 16a8 8 0 0 0 16 0c0-5-8-14-8-14z',
  history: 'M3 10a9 9 0 1 1 1 8M3 4v6h6M12 7v5l3 2',
  settings:
    'm10 2-.7 3-2.6 1-2.7-.8-2 3.5L4 11v3l-2 2.2 2 3.5 2.7-.8 2.6 1 .7 2.1h4l.7-2.1 2.6-1 2.7.8 2-3.5-2-2.2v-3l2-2.3-2-3.5-2.7.8-2.6-1L14 2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  plus: 'M12 5v14M5 12h14',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM16 16l5 5',
  chevronDown: 'm6 9 6 6 6-6',
  chevronRight: 'm9 6 6 6-6 6',
  close: 'm6 6 12 12M6 18 18 6',
  logout: 'M9 21H3V3h6m5 4 5 5-5 5M7 12h14',
  lock: 'M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  shield: 'M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6zM8 12l3 3 5-6',
  filter: 'M4 5h16l-6 8v6l-4-2v-4z',
  alert: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 5v5m0 3h.01',
  list: 'M9 6h11M9 12h11M9 18h11m-17-12 1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17',
} as const;

export const MENU_ICON: Record<'home' | 'routine' | 'residents' | 'settings' | ModuleKey, string> = {
  home: APP_ICON.home,
  routine: APP_ICON.list,
  residents: APP_ICON.users,
  care: APP_ICON.clipboard,
  medication: APP_ICON.pill,
  materials: APP_ICON.droplet,
  history: APP_ICON.history,
  settings: APP_ICON.settings,
};

export const SETTINGS_ICON: Record<SettingsPath, string> = {
  '/app/equipe': APP_ICON.users,
  '/app/equipe/visibilidade': APP_ICON.shield,
  '/app/equipe/plantoes': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  '/app/logs': APP_ICON.history,
};

export function AppIcon({ d, size = 20 }: { d: string; size?: number }) {
  return <LineIcon d={d} size={size} />;
}
