// Ativar ou desativar o "Agendamento na Rotina" (017, US4, prints 15 e 16): pede confirmação,
// porque desativar tira da Rotina as doses de hoje ainda sem registro (FR-013).

import { useRef, useState } from 'react';
import { ActionDialog } from '../care/ActionDialog';
import { newRequestId } from '../care/api';
import { medicationApi } from './api';
import { title } from './format';
import { failureMessage } from './messages';
import type { MedicationView } from './types';

export function RoutineToggleDialog({
  med,
  onClose,
}: {
  med: MedicationView;
  onClose: (message?: string) => void;
}) {
  const enabled = !med.inRoutine;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(newRequestId());

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await medicationApi.routine(med.id, {
        requestId: requestId.current,
        version: med.version,
        enabled,
      });
      onClose(enabled ? 'Agendamento ativado.' : 'Agendamento desativado.');
    } catch (failure) {
      setError(failureMessage(failure));
      setBusy(false);
    }
  }

  return (
    <ActionDialog
      title={enabled ? 'Ativar agendamento?' : 'Desativar agendamento?'}
      confirm={enabled ? 'Ativar' : 'Desativar'}
      busy={busy}
      error={error}
      onConfirm={() => void confirm()}
      onClose={() => onClose()}
    >
      <p>
        <strong>{title(med)}</strong>
        {enabled
          ? ' volta a aparecer na Rotina a partir do próximo horário.'
          : ' sai da Rotina: as doses de hoje sem registro, inclusive as atrasadas, são canceladas. O que já foi registrado continua guardado.'}
      </p>
    </ActionDialog>
  );
}