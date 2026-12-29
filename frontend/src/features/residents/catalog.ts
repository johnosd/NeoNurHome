// Catálogo do cadastro de residentes (006). ESPELHO de backend/app/residents/catalog.py:
// chaves, rótulos e opções iguais (conferido por backend/tests/test_residents_catalog_mirror.py).
// Rótulos e opções do wireframe #resident-new; não alterar sem permissão do usuário.

export type SectionKey = 'personal' | 'health' | 'contacts' | 'admission' | 'files';

export const SECTIONS: [SectionKey, string, string][] = [
  ['personal', 'Dados pessoais', 'Identificação e endereço'],
  ['health', 'Saúde', 'Dependência e informações de saúde'],
  ['contacts', 'Responsáveis', 'Contatos e vínculos'],
  ['admission', 'Admissão e contrato', 'Entrada, mensalidade e contratos'],
  ['files', 'Pertences e anexos', 'Inventário, fotos da entrada e documentos'],
];

export const ITEMS: Record<string, [SectionKey, string]> = {
  photo: ['personal', 'Foto de identificação'],
  name: ['personal', 'Nome completo'],
  preferredName: ['personal', 'Nome de preferência'],
  birthDate: ['personal', 'Data de nascimento'],
  cpf: ['personal', 'CPF'],
  rg: ['personal', 'RG'],
  sex: ['personal', 'Sexo'],
  maritalStatus: ['personal', 'Estado civil'],
  nationality: ['personal', 'Nacionalidade'],
  birthplace: ['personal', 'Naturalidade'],
  profession: ['personal', 'Profissão'],
  address: ['personal', 'Endereço do residente'],
  dependency: ['health', 'Grau de dependência'],
  healthStatus: ['health', 'Estado de saúde informado'],
  allergies: ['health', 'Alergias'],
  medicalNotes: ['health', 'Observações médicas'],
  diagnosis: ['health', 'Diagnóstico médico'],
  previousTreatments: ['health', 'Tratamentos anteriores'],
  clinicalHistory: ['health', 'Antecedentes clínicos'],
  surgeries: ['health', 'Cirurgias anteriores'],
  prostheses: ['health', 'Uso de prótese(s)'],
  substanceUse: ['health', 'Tabagismo, etilismo e drogas'],
  sleep: ['health', 'Sono e repouso'],
  eatingHabits: ['health', 'Hábitos alimentares'],
  swallowingDifficulty: ['health', 'Dificuldade na deglutição'],
  physicalActivity: ['health', 'Atividade física'],
  religiousPractices: ['health', 'Práticas religiosas'],
  nursingAssessment: ['health', 'Avaliações de enfermagem'],
  contactName: ['contacts', 'Nome do responsável'],
  contactRelationship: ['contacts', 'Parentesco / vínculo'],
  contactPhone: ['contacts', 'Telefone'],
  contactEmail: ['contacts', 'E-mail'],
  contactAddress: ['contacts', 'Endereço do responsável'],
  admissionDate: ['admission', 'Data de entrada'],
  room: ['admission', 'Acomodação'],
  origin: ['admission', 'Procedência'],
  arrival: ['admission', 'Como chegou'],
  informant: ['admission', 'Responsável pelas informações'],
  admissionReason: ['admission', 'Motivo da hospedagem'],
  monthlyFee: ['admission', 'Mensalidade vigente'],
  monthlyFeeStart: ['admission', 'Vigência da mensalidade'],
  paymentDay: ['admission', 'Dia de pagamento'],
  admissionContracts: ['admission', 'Contratos de admissão'],
  inventory: ['files', 'Inventário de pertences na entrada'],
  admissionPhotos: ['files', 'Fotos da entrada'],
  documents: ['files', 'Documentos digitalizados'],
};

export const OPTIONS: Record<string, string[]> = {
  sex: ['Feminino', 'Masculino', 'Outro', 'Não informado'],
  maritalStatus: [
    'Solteiro(a)',
    'Casado(a)',
    'União estável',
    'Divorciado(a)',
    'Separado(a)',
    'Viúvo(a)',
    'Não informado',
  ],
  dependency: ['Grau I', 'Grau II', 'Grau III', 'Em avaliação', 'Não informado'],
  allergyStatus: ['Não informado', 'Nenhuma alergia relatada', 'Alergias informadas'],
  origin: [
    'Residência (sozinho)',
    'Residência com a família',
    'Instituição de saúde',
    'Outros',
  ],
  arrival: ['Deambulando', 'Muleta', 'Maca', 'Cadeira de rodas'],
  informant: ['Residente', 'Acompanhante'],
  clinicalHistory: [
    'DM',
    'Neuropatia',
    'Quedas',
    'Nefropatias',
    'HAS',
    'TBC',
    'Câncer',
    'Hepatopatia',
    'Cardiopatias',
    'Doenças pulmonares',
  ],
  swallowingDifficulty: ['Sim', 'Não', 'Não informado'],
  condition: ['Novo', 'Bom estado', 'Com marcas de uso', 'Danificado', 'Não informado'],
};

export const ADDRESS_FIELDS: [string, string][] = [
  ['postalCode', 'CEP'],
  ['street', 'Logradouro'],
  ['number', 'Número'],
  ['complement', 'Complemento'],
  ['neighborhood', 'Bairro'],
  ['city', 'Cidade'],
  ['state', 'Estado / UF'],
  ['country', 'País'],
];

/** Siglas das 27 unidades da federação (espelho de `UFS` em catalog.py). */
export const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA',
  'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
];
export const MAX_AGE_YEARS = 120;

export const HIDDEN_MASK = '***********';
export const MAX_FILES_PER_CATEGORY = 20;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const ALLERGIES_INFORMED = 'Alergias informadas';

/** Item de visibilidade que cobre uma chave de `data` (espelho de visibility.item_of). */
export function itemOf(key: string): string {
  if (key === 'allergyStatus' || key === 'allergies') return 'allergies';
  if (key === 'originDetails') return 'origin';
  if (key === 'informantName') return 'informant';
  if (key === 'clinicalHistoryNotes') return 'clinicalHistory';
  return key;
}

/** Subchave do responsável -> item de visibilidade (espelho de visibility.CONTACT_FIELDS). */
export const CONTACT_ITEMS: Record<string, string> = {
  name: 'contactName',
  relationship: 'contactRelationship',
  phone: 'contactPhone',
  email: 'contactEmail',
  address: 'contactAddress',
  cpf: 'cpf',
};
