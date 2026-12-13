// Partes da linha de dose na Rotina (017, US2; prints 10 e 11 do protótipo), usadas pela tabela do
// PC e pelos cartões do celular.

import type { DoseBlock } from '../care/routine/types';
import { routeLabel } from './format';
import { Icon } from './icons';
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

/** "1 comprimido · oral" e, no "Não", a observação. */
export function medLine(med: DoseBlock): string {
  return [med.dose, routeLabel(med.route).toLowerCase(), med.note].filter(Boolean).join(' · ');
}
