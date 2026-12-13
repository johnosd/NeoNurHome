// Adicionar ou editar receita (017, US1, print 08). O arquivo sobe primeiro, cru, com o `requestId`
// na query; os dados vão depois em JSON com o `fileId` (D-009: nada de dado pessoal na URL).

import { useRef, useState } from 'react';
import { CareApiError, newRequestId } from '../care/api';
import { ActionDialog } from '../care/ActionDialog';
import { medicationApi } from './api';
import { Icon } from './icons';
import { failureMessage, fieldMessage } from './messages';
import type { PrescriptionView } from './types';

const FILE_MAX = 10 * 1024 * 1024;
const ACCEPT = 'image/jpeg,image/png,application/pdf';

function localToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function PrescriptionDialog({
  residentId,
  current,
  onClose,
}: {
  residentId: string;
  current?: PrescriptionView;
  onClose: (message?: string) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [doctor, setDoctor] = useState(current?.doctor ?? '');
  const [crm, setCrm] = useState(current?.crm ?? '');
  const [issuedOn, setIssuedOn] = useState(current?.issuedOn ?? localToday());
  const [validUntil, setValidUntil] = useState(current?.validUntil ?? '');
  const [notes, setNotes] = useState(current?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  // Um id por intenção: reenviar o mesmo arquivo ou os mesmos dados não duplica.
  const upload = useRef<{ file: File; requestId: string; fileId?: string } | null>(null);
  const save = useRef<{ key: string; requestId: string } | null>(null);

  function pick(next: File | undefined) {
    if (!next) return;
    if (next.size > FILE_MAX) {
      setFields((f) => ({ ...f, fileId: 'O arquivo passa de 10 MB.' }));
      return;
    }
    setFields(({ fileId: _drop, ...rest }) => rest);
    setFile(next);
  }

  async function fileId(): Promise<string | null> {
    if (!file) return current?.fileId ?? null;
    if (upload.current?.file !== file) upload.current = { file, requestId: newRequestId() };
    if (!upload.current.fileId) {
      const sent = await medicationApi.uploadFile(residentId, upload.current.requestId, file);
      upload.current.fileId = sent.id;
    }
    return upload.current.fileId ?? null;
  }

  async function confirm() {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const id = await fileId();
      if (!id) {
        setFields({ fileId: 'Escolha a foto ou o PDF da receita.' });
        setBusy(false);
        return;
      }
      const body = {
        fileId: id,
        doctor,
        crm: crm.trim() || null,
        issuedOn: issuedOn || null,
        validUntil: validUntil || null,
        notes: notes.trim() || null,
      };
      const key = JSON.stringify(body);
      if (save.current?.key !== key) save.current = { key, requestId: newRequestId() };
      if (current) {
        await medicationApi.updatePrescription(current.id, {
          ...body,
          requestId: save.current.requestId,
          version: current.version,
        });
        onClose('Receita atualizada.');
      } else {
        await medicationApi.addPrescription(residentId, { ...body, requestId: save.current.requestId });
        onClose('Receita adicionada.');
      }
    } catch (failure) {
      if (failure instanceof CareApiError && failure.code === 'invalid-field' && failure.field) {
        setFields({ [failure.field]: fieldMessage(failure.reason) });
      } else {
        setError(failureMessage(failure));
      }
      setBusy(false);
    }
  }

  const invalid = (key: string) => (fields[key] ? true : undefined);
  const hint = (key: string) =>
    fields[key] ? (
      <p className="care-error" id={`md-rx-${key}-err`}>
        {fields[key]}
      </p>
    ) : null;

  return (
    <ActionDialog
      title={current ? 'Editar receita' : 'Adicionar receita'}
      confirm="Salvar receita"
      busy={busy}
      error={error}
      onConfirm={() => void confirm()}
      onClose={() => onClose()}
    >
      <div className="md-drop">
        <Icon name="camera" />
        <p>
          {file
            ? `Arquivo escolhido: ${file.name}`
            : current
              ? 'O arquivo atual continua. Escolha outro só se quiser trocar.'
              : 'Foto ou PDF da receita. JPG, PNG ou PDF, até 10 MB.'}
        </p>
        <div className="md-drop-acts">
          <label className="care-btn is-small md-mob">
            <Icon name="camera" />
            Tirar foto
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="care-sr"
              onChange={(event) => pick(event.target.files?.[0])}
            />
          </label>
          <label className="care-btn is-small">
            <Icon name="file" />
            Escolher arquivo
            <input
              type="file"
              accept={ACCEPT}
              className="care-sr"
              aria-invalid={invalid('fileId')}
              onChange={(event) => pick(event.target.files?.[0])}
            />
          </label>
        </div>
        {hint('fileId')}
      </div>
      <div className="md-g2">
        <div className="care-field">
          <label htmlFor="md-rx-doctor">
            Médico(a) <span className="care-req">*</span>
          </label>
          <input
            id="md-rx-doctor"
            maxLength={100}
            value={doctor}
            placeholder="Ex.: Dr. Paulo Mendes"
            aria-invalid={invalid('doctor')}
            onChange={(event) => setDoctor(event.target.value)}
          />
          {hint('doctor')}
        </div>
        <div className="care-field">
          <label htmlFor="md-rx-crm">
            CRM <span className="care-opt">(opcional)</span>
          </label>
          <input
            id="md-rx-crm"
            maxLength={30}
            value={crm}
            placeholder="Ex.: CRM-SP 123456"
            aria-invalid={invalid('crm')}
            onChange={(event) => setCrm(event.target.value)}
          />
          {hint('crm')}
        </div>
      </div>
      <div className="md-g2">
        <div className="care-field">
          <label htmlFor="md-rx-date">
            Data da receita <span className="care-req">*</span>
          </label>
          <input
            id="md-rx-date"
            type="date"
            value={issuedOn}
            aria-invalid={invalid('issuedOn')}
            onChange={(event) => setIssuedOn(event.target.value)}
          />
          {hint('issuedOn')}
        </div>
        <div className="care-field">
          <label htmlFor="md-rx-until">
            Válida até <span className="care-opt">(opcional)</span>
          </label>
          <input
            id="md-rx-until"
            type="date"
            value={validUntil}
            aria-invalid={invalid('validUntil')}
            onChange={(event) => setValidUntil(event.target.value)}
          />
          <small>Mostra “vence em N dias” na aba. Não envia aviso.</small>
          {hint('validUntil')}
        </div>
      </div>
      <div className="care-field">
        <label htmlFor="md-rx-note">
          Observação <span className="care-opt">(opcional)</span>
        </label>
        <input
          id="md-rx-note"
          maxLength={500}
          value={notes}
          placeholder="Ex.: receita de controle especial"
          aria-invalid={invalid('notes')}
          onChange={(event) => setNotes(event.target.value)}
        />
        {hint('notes')}
      </div>
      {!current && (
        <p className="md-info">
          <Icon name="pill" small />
          <span>Depois de salvar, cadastre os medicamentos da receita ou ligue os que já existem.</span>
        </p>
      )}
    </ActionDialog>
  );
}
