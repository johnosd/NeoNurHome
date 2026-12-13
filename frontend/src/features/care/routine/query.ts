// A Rotina abre no dia e no filtro pedidos pela URL (014, P2, D-008): `?data=AAAA-MM-DD` e
// `?mostrar=<filtro>`. Valor inválido é ignorado: a Rotina abre como sempre (hoje, "Todos").

export interface RoutineQuery<Show extends string> {
  date: string | null;
  show: Show | 'all';
}

function validDate(raw: string | null): string | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const parsed = new Date(`${raw}T12:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw ? null : raw;
}

export function readRoutineQuery<Show extends string>(
  search: string,
  allowed: readonly Show[],
): RoutineQuery<Show> {
  const params = new URLSearchParams(search);
  const show = params.get('mostrar');
  return {
    date: validDate(params.get('data')),
    show: allowed.find((key) => key === show) ?? 'all',
  };
}

/** 017 (FR-028): "Tipo" da Rotina. `?tipo=cuidados|medicamentos`; o resto vale "Todos". */
export type TypeFilter = 'all' | 'care' | 'medication';

export function readTypeFilter(search: string): TypeFilter {
  const raw = new URLSearchParams(search).get('tipo');
  return raw === 'cuidados' ? 'care' : raw === 'medicamentos' ? 'medication' : 'all';
}
