// Traços da medicação (017), os do protótipo aprovado `.docs/prototipos/medicacao/`. Decorativos:
// o rótulo é sempre texto.

import { CARE_ICON } from '../care/icons';

const MED_ICON = {
  pill: 'm8.5 15.5 7-7m-9.9 9.9a5 5 0 0 1 0-7.07l4.95-4.95a5 5 0 0 1 7.07 7.07l-4.95 4.95a5 5 0 0 1-7.07 0z',
  syringe: 'm18 2 4 4m-6-2 4 4m-3-1L8 16l-4 1 1-4 9-9m-5 5 2 2m1-5 2 2M4 20l-2 2',
  drop: 'M12 2S5 10 5 15a7 7 0 0 0 14 0c0-5-7-13-7-13z',
  swap: 'M4 8h13l-3-3m6 11H7l3 3',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  file: 'M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h4',
  camera: 'M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  grid: 'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',
  print: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M6 14h12v7H6z',
  back: 'm15 6-6 6 6 6',
} as const;

export type IconName = keyof typeof MED_ICON | keyof typeof CARE_ICON;

/** O traço sozinho, para quem desenha com outro componente de ícone (a Rotina). */
export const iconPath = (name: IconName): string =>
  (MED_ICON as Record<string, string>)[name] ?? (CARE_ICON as Record<string, string>)[name];

export function Icon({ name, small = false }: { name: IconName; small?: boolean }) {
  const d = iconPath(name);
  return (
    <svg className={small ? 'md-ico is-small' : 'md-ico'} viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/** Ícone pela forma do medicamento (seringa, gotas ou comprimido). */
export function formIcon(form: string): IconName {
  if (form === 'injetavel') return 'syringe';
  if (form === 'gotas' || form === 'colirio' || form === 'solucao_oral' || form === 'xarope') return 'drop';
  return 'pill';
}
