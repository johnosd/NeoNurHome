// Atalhos de período do relatório (019), calculados a partir do "hoje" da casa que o servidor manda.
// As mesmas regras valem no servidor (`reports/period.py`); aqui só evitam um pedido que ele recusaria.

export const MAX_DAYS = 93;
const DAY = 86_400_000;

export type Shortcut = 'today' | 'yesterday' | 'week' | 'month' | 'lastMonth' | 'shift';

export const SHORTCUTS: ReadonlyArray<[Shortcut, string]> = [
  ['today', 'Hoje'],
  ['yesterday', 'Ontem'],
  ['week', 'Últimos 7 dias'],
  ['month', 'Este mês'],
  ['lastMonth', 'Mês passado'],
  ['shift', 'Plantão'],
];

const stamp = (day: string) => Date.parse(`${day}T00:00:00Z`);
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

export const addDays = (day: string, count: number) => iso(stamp(day) + count * DAY);
export const daysBetween = (from: string, to: string) =>
  Math.round((stamp(to) - stamp(from)) / DAY) + 1;
export const br = (day: string) => day.split('-').reverse().join('/');

export function rangeOf(shortcut: Exclude<Shortcut, 'shift'>, today: string): [string, string] {
  const yesterday = addDays(today, -1);
  const first = `${today.slice(0, 7)}-01`;
  switch (shortcut) {
    case 'today':
      return [today, today];
    case 'yesterday':
      return [yesterday, yesterday];
    case 'month':
      return [first, today];
    case 'lastMonth': {
      const last = addDays(first, -1);
      return [`${last.slice(0, 7)}-01`, last];
    }
    default:
      return [addDays(today, -6), today];
  }
}

/** O mesmo para o dia em que o plantão começa. */
export function shiftProblem(day: string, today: string): [string, string] | null {
  // O ano sendo digitado passa por 0002, 0020…: ainda não é um dia.
  if (!day || day < '1900') return ['Informe o dia do plantão.', 'Preencha o dia em que ele começa.'];
  if (day > today) return ['O plantão não pode começar depois de hoje.', 'Escolha um dia até hoje.'];
  return null;
}

/** Mensagem do período recusado, ou `null` quando ele vale. */
export function periodProblem(from: string, to: string, today: string): [string, string] | null {
  if (!from || !to) return ['Informe o período.', 'Preencha as duas datas.'];
  if (from > today || to > today) {
    return ['O período não pode passar de hoje.', 'Escolha datas até hoje.'];
  }
  if (to < from) return ['A data final é anterior à inicial.', 'Troque as datas.'];
  const days = daysBetween(from, to);
  if (days > MAX_DAYS) {
    return [
      `O período pode ter no máximo ${MAX_DAYS} dias.`,
      `De ${br(from).slice(0, 5)} a ${br(to).slice(0, 5)} são ${days} dias. Escolha um intervalo menor.`,
    ];
  }
  return null;
}
