// Formatação e validação do cadastro na tela (006). As mensagens são as do wireframe
// #resident-new; a regra final é do servidor (backend/app/residents/validation.py).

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
  if (last === 'cpf') return 'Confira o CPF: informe 11 dígitos.';
  if (last === 'postalCode') return 'Confira o CEP: informe 8 dígitos.';
  if (last === 'email') return 'Confira o e-mail do responsável.';
  if (field === 'monthlyFee') return 'Informe um valor de mensalidade válido, como 2.500,00.';
  if (field === 'paymentDay') return 'O dia de pagamento deve ser um número inteiro de 1 a 31.';
  if (field.startsWith('contacts.') && last === 'name') {
    return 'Informe o nome deste responsável ou remova o bloco não utilizado.';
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
