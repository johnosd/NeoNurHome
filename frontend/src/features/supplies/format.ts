// Formatação dos materiais (018): dinheiro em reais a partir de centavos inteiros e a leitura do preço
// digitado. O servidor valida de novo (limites em backend/app/supplies/models.py).

export const PRICE_MAX_CENTS = 999_999; // R$ 9.999,99
export const NAME_MAX = 100;
export const CODE_MAX = 40;
export const CATEGORY_MAX = 60;
export const UNIT_MAX = 30;

/** `260` → `"R$ 2,60"`; `123456` → `"R$ 1.234,56"`. */
export function brl(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const reais = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}R$ ${reais},${String(abs % 100).padStart(2, '0')}`;
}

/** Valor do campo de preço ao abrir a edição: `260` → `"2,60"`. */
export function priceInput(cents: number): string {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`;
}

/**
 * Preço digitado em reais → centavos. Aceita `2,60`, `2.60`, `2`, `R$ 2,60` e `1.234,56`.
 * Vazio ou fora do formato → `null` (a tela pede um valor válido).
 */
export function parsePrice(raw: string): number | null {
  let text = raw.replace(/\s|R\$/gi, '');
  if (!text) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text)) text = text.replace(/\./g, '');
  const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cents <= PRICE_MAX_CENTS ? cents : null;
}

/** Instante da casa (`YYYY-MM-DDTHH:MM`, já no fuso da casa) → `dd/mm/aaaa HH:MM`. */
export function moment(at: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(at);
  return match ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}` : at;
}

/** Só a data de um instante da casa: `2026-12-01T09:00` → `01/12/2026`. */
export function momentDate(at: string): string {
  return moment(at).slice(0, 10);
}

/** "unidade" com a quantidade: `1 unidade`, `3 unidades`, `2 pares`. */
export function quantityText(quantity: number, unit: string): string {
  if (quantity === 1) return `${quantity} ${unit}`;
  const plural: Record<string, string> = { par: 'pares', unidade: 'unidades' };
  return `${quantity} ${plural[unit] ?? unit}`;
}

const MONTHS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

/** `2026-12` → `Dezembro de 2026`. */
export function monthLabel(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return `${MONTHS[number - 1] ?? month} de ${year}`;
}

/** O mês dado e os `count - 1` anteriores, do mais recente ao mais antigo (`YYYY-MM`). */
export function recentMonths(current: string, count = 12): string[] {
  let [year, number] = current.split('-').map(Number);
  const months: string[] = [];
  for (let index = 0; index < count; index += 1) {
    months.push(`${year}-${String(number).padStart(2, '0')}`);
    number -= 1;
    if (number === 0) {
      number = 12;
      year -= 1;
    }
  }
  return months;
}

export const PERIOD_LABEL = { morning: 'Manhã', afternoon: 'Tarde', night: 'Noite' } as const;

/** Dia anterior de `YYYY-MM-DD` (calendário, sem fuso). */
export function previousDay(day: string): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/** Cabeçalho do dia na aba: `Hoje, 12/12`, `Ontem, 11/12` ou `10/12`. */
export function dayHeading(day: string, today: string): string {
  const short = `${day.slice(8, 10)}/${day.slice(5, 7)}`;
  if (day === today) return `Hoje, ${short}`;
  if (day === previousDay(today)) return `Ontem, ${short}`;
  return short;
}
