// Rascunho do registro (012, D-011): SÓ em memória da página, por id da tarefa. Nunca em
// localStorage/sessionStorage (dado clínico). Recarregar a página perde o rascunho.

export type FormValue = string | string[] | boolean | null;
export type FormValues = Record<string, FormValue>;

const drafts = new Map<string, FormValues>();

export const keepDraft = (taskId: string, values: FormValues) => {
  if (Object.values(values).some((v) => v !== null && v !== '' && !(Array.isArray(v) && !v.length))) {
    drafts.set(taskId, { ...values });
  }
};
export const takeDraft = (taskId: string): FormValues | null => drafts.get(taskId) ?? null;
export const dropDraft = (taskId: string) => {
  drafts.delete(taskId);
};
/** Só para os testes: começa cada caso sem rascunho. */
export const clearDrafts = () => drafts.clear();
