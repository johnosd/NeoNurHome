// Percentual de preenchimento e o que falta (008, desenho D5 aprovado:
// .docs/prototipos/residentes-celular/4-percentual.html). O número vem sempre do servidor.
// Nunca nomeia um item que o perfil não vê: só a quantidade (`missingHidden`).

import type { ReactNode } from 'react';
import type { SectionKey } from './catalog';
import type { Completion, ResidentView } from './types';

/** Rótulos curtos dos essenciais (protótipo 4; tasks T017). */
export const ESSENTIAL_LABELS: Record<string, string> = {
  photo: 'Foto',
  name: 'Nome completo',
  birthDate: 'Data de nascimento',
  cpf: 'CPF',
  address: 'Endereço',
  room: 'Acomodação',
  admissionDate: 'Data de entrada',
  dependency: 'Grau de dependência',
  allergies: 'Alergias',
  contact: 'Responsável com telefone',
};

/** "A", "A e B", "A, B e C". */
export function joinList(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`;
}

function hiddenText(count: number, afterList: boolean): string {
  const items = count === 1 ? '1 item' : `${count} itens`;
  if (afterList) {
    return count === 1
      ? 'e mais 1 item que seu perfil não vê.'
      : `e outros ${items} que seu perfil não vê.`;
  }
  return `${count === 1 ? 'Falta' : 'Faltam'} ${items} que seu perfil não vê.`;
}

/** Frase do que falta, sem o ponto final quando seguida da parte oculta. */
export function missingText(completion: Completion): { visible: string; hidden: string } {
  const names = completion.missing.map((key) => ESSENTIAL_LABELS[key] ?? key);
  const hiddenCount = completion.missingHidden;
  if (!names.length) return { visible: '', hidden: hiddenCount ? hiddenText(hiddenCount, false) : '' };
  const list = `Faltam: ${joinList(names)}`;
  return hiddenCount
    ? { visible: list, hidden: hiddenText(hiddenCount, true) }
    : { visible: `${list}.`, hidden: '' };
}

export function CompletionSummary({
  completion,
  action,
}: {
  completion: Completion;
  /** "Completar cadastro" no perfil (só para quem edita); o fim do passo a passo não tem. */
  action?: ReactNode;
}) {
  const { percent, incomplete } = completion;
  const { visible, hidden } = missingText(completion);
  return (
    <section
      className={`rs-fill ${incomplete ? 'is-warn' : 'is-done'}`}
      aria-label="Preenchimento do cadastro"
    >
      <div className="rs-fill-top">
        <strong>{incomplete ? 'Cadastro incompleto' : 'Cadastro preenchido'}</strong>
        <span className="rs-fill-pct">{percent}%</span>
      </div>
      <div className="rs-fill-bar" aria-hidden="true">
        <i style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} />
      </div>
      {incomplete ? (
        <p>
          {visible}
          {visible && hidden ? ' ' : ''}
          {hidden && <span className="rs-fill-hint">{hidden}</span>}
        </p>
      ) : (
        <p className="rs-fill-hint">O essencial está completo.</p>
      )}
      {action}
    </section>
  );
}

/** Seção do cadastro de cada essencial (FR-017). */
const ESSENTIAL_SECTION: Record<string, SectionKey> = {
  photo: 'personal',
  name: 'personal',
  birthDate: 'personal',
  cpf: 'personal',
  address: 'personal',
  dependency: 'health',
  allergies: 'health',
  contact: 'contacts',
  room: 'admission',
  admissionDate: 'admission',
};

/** "Editar" do topo: abre na primeira seção com essencial faltando que o perfil vê. */
export function editPath(resident: Pick<ResidentView, 'id' | 'completion'>): string {
  const base = `/app/residentes/${resident.id}/editar`;
  const first = resident.completion?.missing.find((key) => ESSENTIAL_SECTION[key]);
  return first ? `${base}?secao=${ESSENTIAL_SECTION[first]}` : base;
}

export type SectionState = 'empty' | 'part' | 'full';

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Pertences e anexos não têm itens que contam: mostra o que tem (FR-026a). */
export function filesProgress(
  inventory: number,
  photos: number,
  documents: number,
): { text: string; state: SectionState } {
  const parts: string[] = [];
  if (inventory) parts.push(plural(inventory, 'item no inventário', 'itens no inventário'));
  if (photos) parts.push(plural(photos, 'foto da entrada', 'fotos da entrada'));
  if (documents) parts.push(plural(documents, 'documento', 'documentos'));
  return parts.length
    ? { text: parts.join(' · '), state: 'part' }
    : { text: 'Nada adicionado ainda', state: 'empty' };
}

/**
 * FR-026a: "x de y preenchidos" só com os itens que contam; Pertences e anexos (sem itens que
 * contam) mostra o que tem.
 */
export function sectionProgress(
  key: SectionKey,
  resident: Pick<ResidentView, 'data' | 'files' | 'completion'>,
): { text: string; state: SectionState } {
  if (key === 'files') {
    return filesProgress(
      resident.data.inventory?.length ?? 0,
      resident.files.admissionPhotos?.length ?? 0,
      resident.files.documents?.length ?? 0,
    );
  }
  const section = resident.completion?.sections[key];
  if (!section?.filled) return { text: 'Nada preenchido ainda', state: 'empty' };
  return {
    text: `${section.filled} de ${section.total} preenchidos`,
    state: section.filled >= section.total ? 'full' : 'part',
  };
}
