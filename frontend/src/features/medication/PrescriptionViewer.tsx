// Ver receita (017, US1, print 09): o arquivo (imagem na tela, PDF para abrir), os dados e os
// medicamentos ligados. Os três perfis veem (FR-003); só gestor e enfermeiro editam.

import { ActionDialog } from '../care/ActionDialog';
import { brDate, brMoment, title } from './format';
import { Icon, formIcon } from './icons';
import { Validity } from './MedicationTab';
import type { MedicationView, PrescriptionView } from './types';

export function PrescriptionViewer({
  rx,
  medications,
  canEdit,
  onEdit,
  onClose,
}: {
  rx: PrescriptionView;
  medications: MedicationView[];
  canEdit: boolean;
  onEdit: () => void;
  onClose: (message?: string) => void;
}) {
  const image = rx.file?.contentType.startsWith('image/');
  return (
    <ActionDialog title={`Receita · ${rx.doctor}`} onClose={() => onClose()}>
      {rx.fileUrl && image && <img className="md-rx-image" src={rx.fileUrl} alt={`Receita de ${rx.doctor}`} />}
      {rx.fileUrl && !image && (
        <p>
          <a className="care-btn is-small" href={rx.fileUrl} target="_blank" rel="noopener">
            <Icon name="file" />
            Abrir o PDF da receita
          </a>
        </p>
      )}
      <dl className="md-kv is-two">
        <div>
          <dt>CRM</dt>
          <dd>{rx.crm ?? '—'}</dd>
        </div>
        <div>
          <dt>Emitida em</dt>
          <dd>{brDate(rx.issuedOn)}</dd>
        </div>
        <div>
          <dt>Validade</dt>
          <dd>
            <Validity rx={rx} />
          </dd>
        </div>
      </dl>
      {rx.notes && <p>{rx.notes}</p>}
      <div>
        <h3 className="md-sech is-inline">Medicamentos desta receita ({medications.length})</h3>
        {medications.length ? (
          <ul className="md-hist">
            {medications.map((med) => (
              <li key={med.id}>
                <span>
                  <Icon name={formIcon(med.form)} small />
                </span>
                <span>
                  <strong>{title(med)}</strong> · {med.dose} · {med.kind === 'prn' ? 'Se necessário' : med.summary}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="md-empty">Nenhum medicamento ligado.</p>
        )}
      </div>
      <p className="md-hint">
        Adicionada por {rx.createdBy.name} em {brMoment(rx.createdAt)}
      </p>
      {canEdit && (
        <p>
          <button type="button" className="care-btn is-small" onClick={onEdit}>
            <Icon name="edit" />
            Editar dados
          </button>
        </p>
      )}
    </ActionDialog>
  );
}
