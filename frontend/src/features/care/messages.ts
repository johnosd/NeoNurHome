// Mensagens de erro das ações do catálogo (010), em português e sem eco de dados.

import { NetworkError } from '../access/api';
import { CareApiError } from './api';

export function actionMessage(error: unknown): string {
  if (error instanceof NetworkError) return 'Sem conexão. Nada foi alterado.';
  if (error instanceof CareApiError) {
    switch (error.code) {
      case 'forbidden':
        return 'Seu perfil não pode alterar os cuidados.';
      case 'not-found':
        return 'Este cuidado não existe mais. A lista foi atualizada.';
      case 'template-in-use':
        return 'Este cuidado já foi usado e não pode ser excluído. Desative-o para tirá-lo da lista.';
      case 'care-unavailable':
        return 'O catálogo de cuidados não está disponível agora.';
      default:
    }
  }
  return 'Não foi possível concluir. Tente novamente.';
}
