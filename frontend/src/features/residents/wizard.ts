// Regras puras do cadastro passo a passo no celular (008, US1): .sdd/specs/008-residentes-celular/
// logic/wizard.md. A tela (ResidentWizardPage) só guarda o estado e fala com a API.

import { ALLERGIES_INFORMED, OPTIONS, UFS } from './catalog';
import {
  cleanAddress,
  dateLimits,
  digits,
  fieldMessage,
  formatCpf,
  formatPhone,
  formatPostalCode,
  isCpfValid,
  isPersonName,
  isPhoneValid,
  NAME_RULE_MESSAGE,
} from './format';
import type { Address, Contact, ResidentData } from './types';

export type StepKey =
  | 'name'
  | 'photo'
  | 'preferredName'
  | 'birthDate'
  | 'sex'
  | 'cpf'
  | 'address'
  | 'room'
  | 'admissionDate'
  | 'dependency'
  | 'allergyStatus'
  | 'contactName'
  | 'contactRelationship'
  | 'contactPhone';

export interface Step {
  key: StepKey;
  /** Item de visibilidade; `null` = sempre visível (nome e foto). */
  item: string | null;
  kind: 'text' | 'date' | 'choice' | 'photo' | 'address';
  /** Pergunta, que é também o rótulo acessível do campo. */
  question: string;
  help?: string;
  options?: readonly string[];
  /** Opção que abre um campo de texto e por isso não avança sozinha. */
  more?: { option: string; label: string };
  inputMode?: 'numeric' | 'tel' | 'text';
}

/** Resposta na tela: cada tipo de passo usa a sua parte. */
export interface Answer {
  text: string;
  /** Texto do "Quais?" (alergias) ou do "Qual?" (vínculo "Outro"). */
  extra: string;
  address: Address;
}

export const EMPTY_ANSWER: Answer = { text: '', extra: '', address: {} };

export const OTHER_RELATIONSHIP = 'Outro';
export const RELATIONSHIPS = ['Filho(a)', 'Cônjuge', 'Neto(a)', 'Sobrinho(a)', OTHER_RELATIONSHIP];

const CONTACT_STEPS: Partial<Record<StepKey, 'name' | 'relationship' | 'phone'>> = {
  contactName: 'name',
  contactRelationship: 'relationship',
  contactPhone: 'phone',
};

export const STEPS: readonly Step[] = [
  {
    key: 'name',
    item: null,
    kind: 'text',
    question: 'Qual é o nome completo do residente?',
    help: 'É a única pergunta obrigatória. Depois dela o cadastro já fica salvo.',
  },
  {
    key: 'photo',
    item: null,
    kind: 'photo',
    question: 'Quer adicionar uma foto de {nome}?',
    help: 'Ajuda a equipe a reconhecer o residente. Se não tiver agora, pule.',
  },
  {
    key: 'preferredName',
    item: 'preferredName',
    kind: 'text',
    question: 'Como {nome} prefere ser chamado(a)?',
    help: 'Apelido ou nome de costume, se houver.',
  },
  { key: 'birthDate', item: 'birthDate', kind: 'date', question: 'Qual é a data de nascimento?' },
  { key: 'sex', item: 'sex', kind: 'choice', question: 'Qual é o sexo?', options: OPTIONS.sex },
  {
    key: 'cpf',
    item: 'cpf',
    kind: 'text',
    inputMode: 'numeric',
    question: 'Qual é o CPF?',
    help: 'Os dígitos são conferidos ao avançar.',
  },
  {
    key: 'address',
    item: 'address',
    kind: 'address',
    question: 'Qual é o CEP do endereço de {nome}?',
    help: 'Rua, bairro e cidade são preenchidos sozinhos.',
  },
  {
    key: 'room',
    item: 'room',
    kind: 'text',
    inputMode: 'numeric',
    question: 'Em qual acomodação {nome} vai ficar?',
  },
  { key: 'admissionDate', item: 'admissionDate', kind: 'date', question: 'Qual é a data de entrada?' },
  {
    key: 'dependency',
    item: 'dependency',
    kind: 'choice',
    question: 'Qual é o grau de dependência?',
    options: OPTIONS.dependency,
  },
  {
    key: 'allergyStatus',
    item: 'allergies',
    kind: 'choice',
    question: '{nome} tem alguma alergia?',
    options: OPTIONS.allergyStatus,
    more: { option: ALLERGIES_INFORMED, label: 'Quais?' },
  },
  {
    key: 'contactName',
    item: 'contactName',
    kind: 'text',
    question: 'Quem é o responsável por {nome}?',
    help: 'Nome de quem a casa deve procurar.',
  },
  {
    key: 'contactRelationship',
    item: 'contactRelationship',
    kind: 'choice',
    question: 'Qual é o vínculo de {responsável} com {nome}?',
    options: RELATIONSHIPS,
    more: { option: OTHER_RELATIONSHIP, label: 'Qual?' },
  },
  {
    key: 'contactPhone',
    item: 'contactPhone',
    kind: 'text',
    inputMode: 'tel',
    question: 'Qual é o telefone de {responsável}?',
  },
];

/** FR-013: some a pergunta de item oculto; sem o nome do responsável, somem as três dele. */
export function visibleSteps(hidden: ReadonlySet<string>): Step[] {
  return STEPS.filter((step) => {
    if (step.key in CONTACT_STEPS && hidden.has('contactName')) return false;
    return step.item === null || !hidden.has(step.item);
  });
}

function contactOf(data: ResidentData): Contact {
  return data.contacts?.[0] ?? {};
}

function hasContactName(data: ResidentData): boolean {
  return Boolean(contactOf(data).name?.trim());
}

/** Vínculo e telefone só existem depois de salvo o nome do responsável. */
function available(step: Step, data: ResidentData): boolean {
  return !(step.key === 'contactRelationship' || step.key === 'contactPhone') || hasContactName(data);
}

/** Próximo passo disponível; `steps.length` = fim. */
export function nextIndex(steps: readonly Step[], from: number, data: ResidentData): number {
  let index = from + 1;
  while (index < steps.length && !available(steps[index], data)) index += 1;
  return index;
}

export function previousIndex(steps: readonly Step[], from: number, data: ResidentData): number {
  let index = from - 1;
  while (index > 0 && !available(steps[index], data)) index -= 1;
  return Math.max(index, 0);
}

/** "{nome}": o nome de preferência inteiro ou o primeiro nome (protótipo aprovado). */
export function displayName(data: ResidentData): string {
  const preferred = String(data.preferredName ?? '').trim();
  if (preferred) return preferred;
  return String(data.name ?? '').trim().split(/\s+/)[0] ?? '';
}

export function fillQuestion(question: string, data: ResidentData): string {
  const contact = String(contactOf(data).name ?? '').trim().split(/\s+/)[0];
  return question
    .replace('{nome}', displayName(data) || 'o residente')
    .replace('{responsável}', contact || 'o responsável');
}

/** O que está salvo para o passo, no formato da tela. */
export function savedAnswer(step: Step, data: ResidentData): Answer {
  const answer: Answer = { text: '', extra: '', address: {} };
  const contact = contactOf(data);
  switch (step.key) {
    case 'photo':
      return answer;
    case 'address': {
      const address = { ...(data.address ?? {}) };
      if (address.postalCode) address.postalCode = formatPostalCode(address.postalCode);
      return { ...answer, address };
    }
    case 'cpf':
      return { ...answer, text: data.cpf ? formatCpf(data.cpf) : '' };
    case 'allergyStatus': {
      const status = String(data.allergyStatus ?? '');
      return {
        ...answer,
        text: status,
        extra: status === ALLERGIES_INFORMED ? String(data.allergies ?? '') : '',
      };
    }
    case 'contactName':
      return { ...answer, text: String(contact.name ?? '') };
    case 'contactRelationship': {
      const relationship = String(contact.relationship ?? '');
      if (!relationship || RELATIONSHIPS.includes(relationship)) return { ...answer, text: relationship };
      return { ...answer, text: OTHER_RELATIONSHIP, extra: relationship };
    }
    case 'contactPhone':
      return { ...answer, text: contact.phone ? formatPhone(contact.phone) : '' };
    default:
      return { ...answer, text: String(data[step.key] ?? '') };
  }
}

/** Nome como o servidor guarda (espaços repetidos viram um). */
export function cleanName(text: string): string {
  return text.trim().split(/\s+/).join(' ');
}

/** Dado a gravar para a resposta: só a chave do passo (o responsável vai inteiro). */
export function payloadOf(step: Step, answer: Answer, data: ResidentData): ResidentData {
  const text = answer.text.trim();
  switch (step.key) {
    case 'name':
      return { name: cleanName(answer.text) };
    case 'cpf':
      return { cpf: digits(text) };
    case 'address':
      return { address: cleanAddress(answer.address) as ResidentData['address'] };
    case 'allergyStatus':
      if (text === ALLERGIES_INFORMED) return { allergyStatus: text, allergies: answer.extra.trim() };
      // Deixou de ter alergias informadas: o texto antigo não fica para trás.
      return data.allergies ? { allergyStatus: text, allergies: '' } : { allergyStatus: text };
    case 'contactName':
    case 'contactRelationship':
    case 'contactPhone': {
      const sub = CONTACT_STEPS[step.key] as 'name' | 'relationship' | 'phone';
      let value = text;
      if (sub === 'name') value = cleanName(answer.text);
      if (sub === 'phone') value = digits(text);
      if (sub === 'relationship' && text === OTHER_RELATIONSHIP && answer.extra.trim()) {
        value = answer.extra.trim();
      }
      if (sub === 'name' && !value) return { contacts: [] }; // sem nome não há responsável
      const { uid: _uid, ...current } = contactOf(data);
      return { contacts: [{ ...current, [sub]: value }] };
    }
    default:
      return { [step.key]: text };
  }
}

export function isEmpty(step: Step, answer: Answer): boolean {
  if (step.kind === 'address') return cleanAddress(answer.address) === '';
  return !answer.text.trim();
}

export function hasSaved(step: Step, data: ResidentData): boolean {
  return !isEmpty(step, savedAnswer(step, data));
}

/** A resposta na tela é diferente do que está salvo (precisa gravar ao avançar). */
export function isChanged(step: Step, answer: Answer, data: ResidentData): boolean {
  if (step.kind === 'photo') return false;
  const now = JSON.stringify(payloadOf(step, answer, data));
  return now !== JSON.stringify(payloadOf(step, savedAnswer(step, data), data));
}

/** FR-009: "Pular esta pergunta" só com a resposta vazia e nada salvo. */
export function mainLabel(
  step: Step,
  answer: Answer,
  data: ResidentData,
  last: boolean,
): 'Continuar' | 'Pular esta pergunta' | 'Concluir' {
  if (step.key === 'name') return 'Continuar';
  if (isEmpty(step, answer) && !hasSaved(step, data)) return 'Pular esta pergunta';
  return last ? 'Concluir' : 'Continuar';
}

/** FR-010: a mesma conferência do formulário; `null` = pode gravar. */
export function checkAnswer(step: Step, answer: Answer, data: ResidentData): string | null {
  const text = answer.text.trim();
  const limits = dateLimits();
  switch (step.key) {
    case 'name':
      if (!text) return fieldMessage('name');
      return isPersonName(text) ? null : NAME_RULE_MESSAGE;
    case 'cpf':
      return text && !isCpfValid(text) ? fieldMessage('cpf') : null;
    case 'birthDate':
    case 'admissionDate': {
      if (!text) return null;
      const { min, max } = limits[step.key];
      const birth = String(data.birthDate ?? '');
      const before = step.key === 'admissionDate' && birth && text < birth;
      return !/^\d{4}-\d{2}-\d{2}$/.test(text) || text < min || text > max || before
        ? fieldMessage(step.key)
        : null;
    }
    case 'address': {
      const postal = answer.address.postalCode?.trim();
      if (postal && digits(postal).length !== 8) return fieldMessage('address.postalCode');
      const uf = answer.address.state?.trim();
      return uf && !UFS.includes(uf) ? fieldMessage('address.state') : null;
    }
    case 'contactName':
      return text && !isPersonName(text) ? NAME_RULE_MESSAGE : null;
    case 'contactPhone':
      return text && !isPhoneValid(text) ? fieldMessage('contacts.0.phone') : null;
    default:
      return null;
  }
}
