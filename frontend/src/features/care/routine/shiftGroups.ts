// Grupos da Rotina por plantão (020, FR-023). O servidor diz o plantão e o dia dele em cada linha;
// aqui só se agrupa: primeiro o plantão que começou ontem, depois os do dia pela hora do início.

import { CARE_ICON } from '../icons';
import type { RoutineDay, TaskRow } from './types';

export interface ShiftGroup {
  key: string;
  title: string;
  range: string;
  icon: string;
  tasks: TaskRow[];
}

export function shiftGroups(
  tasks: TaskRow[],
  shifts: NonNullable<RoutineDay['shifts']>,
  date: string,
): ShiftGroup[] {
  const groups: ShiftGroup[] = [];
  const add = (
    key: string,
    title: string,
    range: string,
    night: boolean,
    found: TaskRow[],
  ) => {
    const icon = night ? CARE_ICON.moon : CARE_ICON.sun;
    if (found.length) groups.push({ key, title, range, icon, tasks: found });
  };
  for (const shift of shifts) {
    const found = tasks.filter((t) => t.shift?.key === shift.key && t.shift.day < date);
    if (found.length) {
      const [, month, day] = found[0].shift?.day.split('-') ?? [];
      add(`${shift.key}-ontem`, `${shift.name} de ${day}/${month}`, `até ${shift.end}`, true, found);
    }
  }
  for (const shift of shifts) {
    add(
      shift.key,
      shift.name,
      `${shift.start}–${shift.end}`,
      shift.end <= shift.start,
      tasks.filter((t) => t.shift?.key === shift.key && t.shift.day >= date),
    );
  }
  return groups;
}
