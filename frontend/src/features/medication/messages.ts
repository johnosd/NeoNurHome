// Mensagens de erro da medicação (017), pelo código estável da API (contracts/medication-api.md).

import { CareApiError } from '../care/api';

const BY_CODE: Record<string, string> = {
  forbidden: 'Seu perfil não pode fazer esta ação.',
  'not-found': 'Não encontramos este registro. A tela foi atualizada.',
  'medication-changed': 'O medicamento foi alterado por outra pessoa. Atualize e tente de novo.',
  'prescription-changed': 'A receita foi alterada por outra pessoa. Atualize e tente de novo.',
  'administration-changed': 'Este registro já foi corrigido por outra pessoa.',
  'medication-ended': 'Este medicamento já foi encerrado ou substituído.',
  'prescription-in-use': 'A receita está ligada a um medicamento e não pode ser excluída.',
  'resident-archived': 'O residente está arquivado: os medicamentos ficam só para consulta.',
  'task-taken': 'Outra pessoa está registrando esta dose agora.',
  'task-closed': 'Esta dose já foi registrada.',
  'window-closed': 'O prazo para registrar ou corrigir esta dose terminou.',
  'file-too-large': 'O arquivo passa de 10 MB.',
  'unsupported-type': 'Envie uma foto (JPG ou PNG) ou um PDF.',
  'files-unavailable': 'O envio de arquivos está indisponível agora. Tente mais tarde.',
  'residents-unavailable': 'O cadastro de residentes está indisponível agora.',
};

const FIELD_REASON: Record<string, string> = {
  required: 'Preencha este campo.',
  'too-long': 'Texto longo demais.',
  invalid: 'Valor inválido.',
  'before-start': 'O término não pode ser antes do início.',
  'before-today': 'Escolha hoje ou uma data futura.',
  'before-issue': 'A validade não pode ser antes da emissão.',
  future: 'A data não pode ser futura.',
  'too-old': 'Informe um horário das últimas 24 horas.',
  'before-med-start': 'Neste horário o medicamento ainda não tinha começado.',
  'after-replacement': 'Escolha uma data até o início da nova dose.',
  'no-times': 'Adicione pelo menos um horário.',
  'duplicate-time': 'Este horário já está na lista.',
  'too-many-times': 'No máximo 12 horários.',
  'no-days': 'Escolha pelo menos um dia.',
  'invalid-time': 'Horário inválido.',
  'not-found': 'Não encontrado.',
  'not-variable': 'Este medicamento não tem dose variável. Atualize a tela.',
  'not-allowed': 'Este campo não se aplica a este registro.',
};

/** Texto do erro do campo (`invalid-field`), sem ecoar valor. */
export function fieldMessage(reason: string | null): string {
  return (reason && FIELD_REASON[reason]) || 'Confira este campo.';
}

/** Mensagem geral de uma falha da API (rede, permissão, conflito). */
export function failureMessage(error: unknown): string {
  if (error instanceof CareApiError) {
    if (error.code === 'invalid-field') return fieldMessage(error.reason);
    return BY_CODE[error.code] ?? 'Não foi possível concluir. Tente de novo.';
  }
  if (error instanceof Error && BY_CODE[error.message]) return BY_CODE[error.message];
  return 'Não foi possível falar com o servidor. Tente de novo.';
}
