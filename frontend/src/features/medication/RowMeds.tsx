// Partes da linha de dose na Rotina (017, US2; prints 10 e 11 do protótipo), usadas pela tabela do
// PC e pelos cartões do celular.

import type { DoseBlock, TaskRow } from '../care/routine/types';
import { appliedText, NO_REASON_TEXT, routeLabel } from './format';
import { Icon } from './icons';
import { REASON_LABEL } from './labels';
import '../../styles/medication.css';

/** Etiquetas "Medicamento" e, com via restrita, "Enfermagem" (FR-016). */
export function MedTags({ med }: { med: DoseBlock }) {
  return (
    <>
      <span className="md-medtag">
        <Icon name="pill" small />
        Medicamento
      </span>
      {med.nurseOnly && (
        <span className="md-medtag">
          <Icon name="lock" small />
          Enfermagem
        </span>
      )}
    </>
  );
}

/** "1 comprimido · oral" e, no "Não", o motivo e a observação; na dose variável registrada, o que
 * foi aplicado no lugar da dose (020). */
export function medLine(med: DoseBlock, task: Pick<TaskRow, 'status' | 'doseRecord'>): string {
  const { applied, reason } = task.doseRecord ?? {};
  const why =
    task.status === 'skipped' ? (reason ? (REASON_LABEL[reason] ?? reason) : NO_REASON_TEXT) : undefined;
  return [applied ? appliedText(applied) : med.dose, routeLabel(med.route).toLowerCase(), why, med.note]
    .filter(Boolean)
    .join(' · ');
}
