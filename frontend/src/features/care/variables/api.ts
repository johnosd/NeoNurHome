// Cliente das variáveis de cuidado (015). Mesmas regras do catálogo: `requestId` por intenção.

import { NetworkError } from '../../access/api';
import { CareApiError, send } from '../api';
import type { Template } from '../types';
import type { Variable, VariableContent, VariableVersion } from './types';

const enc = encodeURIComponent;
const base = '/api/care/variables';

export const variablesApi = {
  list: () => send<{ variables: Variable[]; permissions: { canEdit: boolean } }>('GET', base),
  create: (requestId: string, variable: VariableContent) =>
    send<{ variable: Variable }>('POST', base, { requestId, variable }),
  save: (code: string, requestId: string, version: number, variable: VariableContent) =>
    send<{ variable: Variable; changed: boolean }>('PUT', `${base}/${enc(code)}`, {
      requestId,
      version,
      variable,
    }),
  setActive: (code: string, requestId: string, version: number, active: boolean) =>
    send<{ variable: Variable }>(
      'POST',
      `${base}/${enc(code)}/${active ? 'activate' : 'deactivate'}`,
      { requestId, version },
    ),
  versions: (code: string) =>
    send<{ versions: VariableVersion[] }>('GET', `${base}/${enc(code)}/versions`),
  link: (
    templateId: string,
    key: string,
    body: { requestId: string; variable: string; unitConfirmed: boolean },
  ) =>
    send<{ template: Template }>(
      'POST',
      `/api/care/templates/${enc(templateId)}/fields/${enc(key)}/link`,
      body,
    ),
};

/** Mensagem dos erros das ações, em português e sem eco de dados. */
export function variableMessage(error: unknown): string {
  if (error instanceof NetworkError) return 'Sem conexão. Nada foi alterado.';
  if (error instanceof CareApiError) {
    switch (error.code) {
      case 'unauthenticated':
        return 'Sua sessão terminou. Entre novamente em outra aba e tente de novo.';
      case 'forbidden':
        return 'Só o gestor cria e altera variáveis.';
      case 'not-found':
        return 'Esta variável não existe mais. Atualize a lista.';
      case 'name-taken':
        return 'Já existe uma variável com este nome. Confira também as desativadas.';
      case 'variable-changed':
        return 'Outra pessoa alterou esta variável. Feche e abra de novo para ver a versão atual.';
      case 'variable-in-use':
        return 'Esta variável já é usada: tipo, unidade e alternativas existentes não mudam. Crie outra variável.';
      case 'care-unavailable':
        return 'O catálogo de variáveis não está disponível agora.';
      case 'link-refused':
        return LINK_MESSAGE[error.reason ?? ''] ?? 'Este campo não pode ser ligado a esta variável.';
      default:
    }
  }
  return 'Não foi possível concluir. Tente novamente.';
}

// O servidor confere todas as versões do cuidado; a tela só vê a atual.
const LINK_MESSAGE: Record<string, string> = {
  'not-free': 'Este campo já usa uma variável em alguma versão do cuidado.',
  inactive: 'Esta variável está desativada.',
  type: 'O tipo de resposta é diferente, nesta ou numa versão anterior do cuidado.',
  duplicate: 'Esta variável já está em outro campo, nesta ou numa versão anterior do cuidado.',
  unit: 'A unidade é diferente, nesta ou numa versão anterior do cuidado.',
  'unit-unconfirmed':
    'Numa versão anterior este campo não tinha unidade. Confirme a unidade dos valores já registrados.',
  options: 'O campo tem alternativas que não existem na variável.',
};
