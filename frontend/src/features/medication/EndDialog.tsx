// Encerrar medicamento (017, US1): hoje ou numa data futura, com motivo opcional (D-006).

import { useRef, useState } from 'react';
import { newRequestId } from '../care/api';
import { ActionDialog } from '../care/ActionDialog';
import { medicationApi } from './api';
import { title } from './format';
import { Icon } from './icons';
import { failureMessage } from './messages';
import type { MedicationView } from './types';

export function EndDialog({ med, onClose }: { med: MedicationView; onClose: (message?: string) => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(newRequestId());

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await medicationApi.end(med.id, {
        requestId: requestId.current,
        version: med.version,
        reason: reason.trim() || null,
      });
      onClose('Medicamento encerrado.');
    } catch (failure) {
      setError(failureMessage(failure));
      setBusy(false);
    }
  }

  return (
    <ActionDialog
      title="Encerrar medicamento?"
      confirm="Encerrar"
      danger
      busy={busy}
      error={error}
      onConfirm={() => void confirm()}
      onClose={() => onClose()}
    >
      <p>
        <strong>{title(med)}</strong> deixa de gerar doses na Rotina a partir de agora. O histórico e os
        registros continuam guardados.
      </p>
      <div className="care-field">
        <label htmlFor="md-end-why">
          Motivo <span className="care-opt">(opcional)</span>
        </label>
        <input
          id="md-end-why"
          maxLength={200}
          value={reason}
          placeholder="Ex.: suspenso pelo médico"
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
      <p className="md-info">
        <Icon name="swap" small />
        <span>Se é só mudança de dose, use “Trocar dose”: o novo fica ligado a este.</span>
      </p>
    </ActionDialog>
  );
}
