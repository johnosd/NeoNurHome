// Formatação e validação do cadastro na tela (006). As mensagens são as do wireframe
// #resident-new; a regra final é do servidor (backend/app/residents/validation.py).

import { MAX_AGE_YEARS } from './catalog';
import type { Address } from './types';

export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim();
}

export function digits(text: string): string {
  return text.replace(/\D/g, '');
}

export function formatCpf(value: unknown): string {
  const d = digits(String(value ?? ''));
  if (d.length !== 11) return String(value ?? '');
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export function formatPostalCode(value: unknown): string {
  const d = digits(String(value ?? ''));
  return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : String(value ?? '');
}

/** "31999990000" -> "(31) 99999-0000"; "3133334444" -> "(31) 3333-4444". */
export function formatPhone(value: unknown): string {
  const d = digits(String(value ?? ''));
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return String(value ?? '');
}

// Máscaras enquanto a pessoa digita: aceitam qualquer texto e devolvem só o formato.
export function maskCpf(text: string): string {
  const d = digits(text).slice(0, 11);
  if (d.length > 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  if (d.length > 6) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  if (d.length > 3) return `${d.slice(0, 3)}.${d.slice(3)}`;
  return d;
}

export function maskPostalCode(text: string): string {
  const d = digits(text).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function maskPhone(text: string): string {
  const d = digits(text).slice(0, 11);
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  const rest = d.slice(2);
  const split = d.length === 11 ? 5 : 4;
  return rest.length > split
    ? `(${d.slice(0, 2)}) ${rest.slice(0, split)}-${rest.slice(split)}`
    : `(${d.slice(0, 2)}) ${rest}`;
}

/** Valor em reais preenchido da direita (centavos): "250000" -> "R$ 2.500,00". */
export function maskFee(text: string): string {
  const d = digits(text).replace(/^0+/, '').slice(0, 9);
  if (!d) return '';
  return `R$ ${(Number(d) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Dígitos verificadores do CPF (mesma regra de `cpf_valid` em validation.py). */
export function isCpfValid(text: string): boolean {
  const d = digits(text);
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const values = [...d].map(Number);
  for (const size of [9, 10]) {
    let total = 0;
    for (let i = 0; i < size; i += 1) total += values[i] * (size + 1 - i);
    if (((total * 10) % 11) % 10 !== values[size]) return false;
  }
  return true;
}

/** Nome e sobrenome: só letras, espaço, apóstrofo, hífen e ponto (regra de `person_name`). */
export function isPersonName(text: string): boolean {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!/^[\p{L}\p{M} '’.-]+$/u.test(clean)) return false;
  return clean.split(' ').filter((word) => /\p{L}/u.test(word)).length >= 2;
}

/** Fixo com DDD (10 dígitos, 2 a 5 após o DDD) ou celular (11 dígitos, 9 após o DDD). */
export function isPhoneValid(text: string): boolean {
  return /^[1-9][1-9]([2-5]\d{7}|9\d{8})$/.test(digits(text));
}

/** Hoje no fuso da casa, como "AAAA-MM-DD". */
export function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Desloca uma data ISO em anos/dias (para os limites dos campos de data). */
export function shiftIso(iso: string, years: number, days = 0): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y + years, m - 1, d + days));
  if (years && date.getUTCDate() !== d && !days) date.setUTCDate(0); // 29/02 -> 28/02
  return date.toISOString().slice(0, 10);
}

/** Limites dos campos de data (mesma regra de `_date` em validation.py). */
export function dateLimits(now = new Date()) {
  const today = todayIso(now);
  const oldest = shiftIso(today, -MAX_AGE_YEARS);
  return {
    birthDate: { min: oldest, max: today },
    admissionDate: { min: oldest, max: today },
    monthlyFeeStart: { min: oldest, max: shiftIso(today, 0, 366) },
  };
}

/** Endereço como vai para a API: sem campos vazios, CEP só com dígitos; `''` se nada sobrar. */
export function cleanAddress(address: Address): Address | '' {
  const out: Address = {};
  for (const [key, value] of Object.entries(address)) {
    if (value?.trim()) out[key] = key === 'postalCode' ? digits(value) : value.trim();
  }
  return Object.keys(out).length ? out : '';
}

/** "2026-12-07" -> "07/12/2026". */
export function formatDate(value: unknown): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ''));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Idade completa em anos na data de hoje (fuso da casa). */
export function ageFrom(birthDate: unknown, today = new Date()): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthDate ?? ''));
  if (!match) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(today)
    .split('-')
    .map(Number);
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  let age = parts[0] - y;
  if (parts[1] < m || (parts[1] === m && parts[2] < d)) age -= 1;
  return age >= 0 ? age : null;
}

/** "2500.00" (API) -> "2.500,00" (tela). */
export function feeToScreen(value: unknown): string {
  if (value == null || value === '') return '';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '';
  return amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** "2.500,00" ou "2500" (tela) -> "2500.00" (API); null se inválido. */
export function feeToApi(text: string): string | null {
  const clean = text.trim().replace(/^R\$\s*/, '');
  if (!clean) return '';
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(clean)) return null;
  const amount = Number(clean.replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(amount) || amount > 9999999.99) return null;
  return amount.toFixed(2);
}

export function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** Mensagem do wireframe para cada campo recusado (pelo formulário ou pelo servidor). */
export function fieldMessage(field: string): string {
  const last = field.split('.').at(-1) ?? field;
  if (field === 'name') return 'Informe o nome completo para salvar o cadastro.';
  if (last === 'cpf') return 'Confira o CPF: o número informado não é válido.';
  if (last === 'postalCode') return 'Confira o CEP: informe 8 dígitos.';
  if (last === 'phone') return 'Informe o telefone com DDD, como (31) 99999-0000.';
  if (last === 'state') return 'Selecione a sigla do estado (UF).';
  if (field === 'birthDate') {
    return 'A data de nascimento não pode ser no futuro nem há mais de 120 anos.';
  }
  if (field === 'admissionDate') {
    return 'A data de entrada não pode ser no futuro nem antes do nascimento.';
  }
  if (field === 'monthlyFeeStart') return 'Informe uma data de vigência válida.';
  if (last === 'email') return 'Confira o e-mail do responsável.';
  if (field === 'monthlyFee') return 'Informe um valor de mensalidade válido, como 2.500,00.';
  if (field === 'paymentDay') return 'O dia de pagamento deve ser um número inteiro de 1 a 31.';
  if (field.startsWith('contacts.') && last === 'name') {
    return 'Informe nome e sobrenome deste responsável (só letras) ou remova o bloco não utilizado.';
  }
  if (field.startsWith('inventory.') && last === 'description') {
    return 'Descreva o pertence ou remova o item não utilizado.';
  }
  if (field.startsWith('inventory.') && last === 'quantity') {
    return 'Informe uma quantidade inteira maior que zero.';
  }
  if (/Date|Start$/.test(last)) return 'Informe uma data válida.';
  return 'Confira este campo.';
}

/** Nome preenchido mas fora da regra (o vazio usa a mensagem do wireframe). */
export const NAME_RULE_MESSAGE = 'Informe nome e sobrenome, só com letras (sem números ou símbolos).';
