// Rótulos da medicação (017). As chaves espelham `FORMS`/`ROUTES` de
// `backend/app/medication/models.py` (teste de espelho `test_medication_lists_mirror.py`, T028).

export const FORM_LABELS: Record<string, string> = {
  comprimido: 'Comprimido',
  capsula: 'Cápsula',
  gotas: 'Gotas',
  solucao_oral: 'Solução oral',
  xarope: 'Xarope',
  injetavel: 'Injetável',
  pomada_creme: 'Pomada / creme',
  adesivo: 'Adesivo',
  colirio: 'Colírio',
  inalacao: 'Inalação',
  supositorio: 'Supositório',
  outra: 'Outra',
};

export const ROUTE_LABELS: Record<string, string> = {
  oral: 'Oral',
  sublingual: 'Sublingual',
  topica: 'Tópica',
  ocular: 'Ocular',
  nasal: 'Nasal',
  inalatoria: 'Inalatória',
  retal: 'Retal',
  sonda: 'Sonda',
  subcutanea: 'Subcutânea',
  intramuscular: 'Intramuscular',
  endovenosa: 'Endovenosa',
};

/** Etiquetas calculadas pelo servidor (D-008); o front só traduz. */
export const TAG_LABELS: Record<string, string> = {
  prn: 'Se necessário',
  outOfRoutine: 'Fora da Rotina',
  startsOn: 'Começa em',
  nurseOnly: 'Só enfermagem',
  noPrescription: 'Sem receita anexada',
  replaced: 'Substituído',
};

export const DOSE_STATUS_LABELS: Record<string, string> = {
  pending: 'Previsto',
  late: 'Atrasado',
  in_progress: 'Em atendimento',
  done: 'Administrado',
  skipped: 'Não administrado',
  cancelled: 'Cancelado',
};

/** Motivos da dose não administrada (020), na ordem da tela; espelham `REASONS` do servidor. */
export const REASON_LABEL: Record<string, string> = {
  refused: 'Recusou',
  away: 'Ausente',
  hospital: 'Em hospital',
  asleep: 'Dormindo',
  held: 'Retida por orientação',
  out_of_stock: 'Medicamento em falta',
  other: 'Outro',
};
