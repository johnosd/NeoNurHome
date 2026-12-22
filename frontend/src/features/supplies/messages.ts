// Mensagens de erro dos materiais (018), pelo código estável da API (contracts/supplies-api.md).

import { CareApiError } from '../care/api';

const BY_CODE: Record<string, string> = {
  forbidden: 'Seu perfil não pode fazer esta ação.',
  'not-found': 'Não encontramos este registro. A tela foi atualizada.',
  'item-name-taken': 'Já existe um material com este nome.',
  'item-code-taken': 'Já existe um material com este código.',
  'item-changed': 'O material foi alterado por outra pessoa. A lista foi atualizada: confira e tente de novo.',
  'item-in-use': 'Este material já foi usado: não pode ser excluído, só ficar indisponível.',
  'item-inactive': 'Este material está indisponível. Escolha outro.',
  'resident-archived': 'O residente está arquivado: os materiais ficam só para consulta.',
  'window-closed': 'O prazo para corrigir este uso terminou. Peça a um gestor ou enfermeiro.',
  'use-changed': 'Este uso já foi corrigido ou anulado por outra pessoa.',
  'residents-unavailable': 'O cadastro de residentes está indisponível agora.',
};

const FIELD_REASON: Record<string, string> = {
  required: 'Preencha este campo.',
  'too-long': 'Texto longo demais.',
  invalid: 'Valor inválido.',
  future: 'O horário não pode ser futuro.',
  'too-old': 'Informe um horário a partir de ontem.',
  'bad-month': 'Mês inválido.',
  'bad-date': 'Data inválida.',
};

/** Campos do material na API → chave do campo na tela. */
export const ITEM_FIELD: Record<string, string> = {
  name: 'name',
  code: 'code',
  category: 'category',
  unit: 'unit',
  priceCents: 'price',
};

/** Texto do erro do campo (`invalid-field`), sem ecoar valor. */
export function fieldMessage(field: string | null, reason: string | null): string {
  if (field === 'code' && reason === 'invalid') {
    return 'Use só letras sem acento, números, ponto, hífen e sublinhado.';
  }
  if (field === 'priceCents') return 'Informe o preço em reais, de 0,00 a 9.999,99.';
  return (reason && FIELD_REASON[reason]) || 'Confira este campo.';
}

/** Mensagem geral de uma falha da API (rede, permissão, conflito). */
export function failureMessage(error: unknown): string {
  if (error instanceof CareApiError) {
    if (error.code === 'invalid-field') return fieldMessage(error.field, error.reason);
    return BY_CODE[error.code] ?? 'Não foi possível concluir. Tente de novo.';
  }
  return 'Não foi possível falar com o servidor. Tente de novo.';
}
