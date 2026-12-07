// Aviso antes de descartar alterações não salvas (006, edge case "Saída da tela").
// Só as saídas pedidas pela pessoa perguntam (links, logo, "Sair", voltar do navegador e
// fechar/recarregar a aba); a navegação feita pelo próprio app depois de salvar não pergunta.

import { useEffect } from 'react';

export const LEAVE_MESSAGE = 'Há alterações não salvas. Sair mesmo assim?';

let pending = false;

/** A tela informa se há alterações não salvas; desfeito sozinho quando ela sai. */
export function useUnsavedChanges(unsaved: boolean): void {
  useEffect(() => {
    pending = unsaved;
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (pending) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      pending = false;
      window.removeEventListener('beforeunload', warn);
    };
  }, [unsaved]);
}

/** Antes de sair: `true` se não há o que perder ou se a pessoa confirmou o descarte. */
export function confirmLeave(): boolean {
  if (!pending) return true;
  if (!window.confirm(LEAVE_MESSAGE)) return false;
  pending = false; // já confirmado: a recarga do "Sair" não pergunta de novo
  return true;
}
