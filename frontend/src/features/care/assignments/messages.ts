// Mensagens das associações (011), em português e sem eco de dados.

import { NetworkError } from '../../access/api';
import { CareApiError } from '../api';

const REASONS: Record<string, string> = {
  invalid: 'Valor inválido.',
  'before-start': 'O término não pode ser antes do início.',
  'too-long': 'Use no máximo 500 caracteres.',
  'no-schedules': 'Adicione pelo menos um agendamento.',
  'too-many-schedules': 'Use no máximo 10 agendamentos.',
  'no-days': 'Escolha pelo menos um dia.',
  required: 'Informe a data.',
  'past-date': 'A data não pode ser anterior a hoje.',
  'no-times': 'Adicione pelo menos um horário.',
  'too-many-times': 'Use no máximo 12 horários por agendamento.',
  'invalid-time': 'Informe um horário válido, de 00:00 a 23:59.',
  'duplicate-time': 'Esse horário já está neste agendamento.',
  'before-pause': 'A retomada precisa ser depois de hoje.',
};

/** Mensagem de um erro de campo (`schedules.1.times` → "Agendamento 2: …"). */
export function fieldMessage(field: string, reason: string): string {
  const text = REASONS[reason] ?? 'Confira este campo.';
  const match = /^schedules\.(\d+)/.exec(field);
  if (field === 'startsOn') return `Início: ${text}`;
  if (field === 'endsOn') return `Término: ${text}`;
  if (field === 'notes') return `Observações: ${text}`;
  if (field === 'templateId') return 'Escolha o cuidado.';
  if (match) return `Agendamento ${Number(match[1]) + 1}: ${text}`;
  return text;
}

export function assignmentError(error: unknown): string {
  if (error instanceof NetworkError) return 'Sem conexão. Nada foi alterado.';
  if (error instanceof CareApiError) {
    switch (error.code) {
      case 'forbidden':
        return 'Seu perfil pode consultar os cuidados, mas não alterá-los.';
      case 'not-found':
        return 'Este cuidado não existe mais para o residente. A lista foi atualizada.';
      case 'already-assigned':
        return 'Este residente já tem esse cuidado. Edite os horários dele na lista.';
      case 'template-unavailable':
        return 'Este cuidado foi desativado no catálogo e não pode ser associado.';
      case 'assignment-changed':
        return 'Outra pessoa alterou este cuidado. Recarregue para ver a versão mais recente.';
      case 'resident-archived':
        return 'O residente está arquivado: os cuidados podem ser consultados, mas não alterados.';
      case 'care-unavailable':
        return 'O módulo de cuidados não está disponível agora.';
      case 'residents-unavailable':
        return 'O cadastro de residentes não está disponível agora.';
      case 'invalid-field':
        return fieldMessage(error.field ?? '', error.reason ?? '');
      default:
    }
  }
  return 'Não foi possível concluir. Tente novamente.';
}
