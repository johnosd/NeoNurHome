// Anexos do residente (006): documentos e contratos em cartões (D10), fotos da entrada em lista
// compacta que abre a foto inteira (D11) e alerta de remoção definitiva (D8).

import { useEffect, useRef, useState } from 'react';
import { HIDDEN_MASK } from './catalog';
import { formatDateTime, formatSize } from './format';
import type { FileView } from './types';

function kindLabel(file: { contentType: string }): string {
  if (file.contentType === 'application/pdf') return 'PDF';
  if (file.contentType === 'image/png') return 'PNG';
  if (file.contentType === 'image/webp') return 'WEBP';
  return 'JPG';
}

function meta(file: FileView): string {
  return `${formatSize(file.size)} · ${file.uploadedBy.name}, ${formatDateTime(file.uploadedAt)}`;
}

export function HiddenFiles() {
  return (
    <div className="rs-locked-card" role="note">
      <span aria-hidden="true">{HIDDEN_MASK}</span>
      <span className="hint">Oculto para o seu perfil</span>
    </div>
  );
}

/** Diálogo nativo "Remover X? A remoção é definitiva…" (D8). */
export function RemoveDialog({
  name,
  onCancel,
  onConfirm,
  busy,
}: {
  name: string | null;
  onCancel: () => void;
  onConfirm: () => void;
  busy?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (name && !node.open) node.showModal?.();
    if (!name && node.open) node.close?.();
  }, [name]);
  return (
    <dialog
      ref={dialog}
      className="rs-dialog"
      aria-labelledby="rs-remove-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      {name && (
        <>
          <h2 id="rs-remove-title">Remover {name}?</h2>
          <p>A remoção é definitiva e não pode ser desfeita. O registro da remoção fica no histórico.</p>
          <div className="rs-dialog-actions">
            <button type="button" className="button button-outline" onClick={onCancel}>
              Cancelar
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={onConfirm}
              disabled={busy}
            >
              Remover definitivamente
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}

export function DocumentCards({
  files,
  onRemove,
}: {
  files: FileView[];
  onRemove?: (file: FileView) => void;
}) {
  return (
    <ul className="rs-docs">
      {files.map((file) => (
        <li key={file.id} className="rs-doc">
          <div className="rs-doc-preview" aria-hidden="true">
            <div className="rs-sheet">
              <b>{kindLabel(file)}</b>
              <i />
              <i />
              <i />
            </div>
          </div>
          <div className="rs-doc-body">
            <strong>{file.name}</strong>
            <span className="hint">{meta(file)}</span>
          </div>
          <div className="rs-doc-actions">
            <a
              className="button button-outline"
              href={file.url}
              target="_blank"
              rel="noopener"
              aria-label={`Abrir ${file.name}`}
            >
              Abrir
            </a>
            {onRemove && (
              <button
                type="button"
                className="button button-outline"
                aria-label={`Remover ${file.name}`}
                onClick={() => onRemove(file)}
              >
                Remover
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function PhotoList({
  files,
  onRemove,
}: {
  files: FileView[];
  onRemove?: (file: FileView) => void;
}) {
  const [open, setOpen] = useState<FileView | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal?.();
    if (!open && node.open) node.close?.();
  }, [open]);
  return (
    <>
      <ul className="rs-photos">
        {files.map((file) => (
          <li key={file.id} className="rs-photo-row">
            <button
              type="button"
              className="rs-thumb"
              onClick={() => setOpen(file)}
              aria-label={`Ver foto ${file.name}`}
            >
              <img src={file.url} alt="" loading="lazy" />
            </button>
            <div className="rs-photo-main">
              <button type="button" className="rs-linklike" onClick={() => setOpen(file)}>
                {file.name}
              </button>
              <span className="hint">{meta(file)}</span>
            </div>
            {onRemove && (
              <button
                type="button"
                className="button button-outline"
                aria-label={`Remover ${file.name}`}
                onClick={() => onRemove(file)}
              >
                Remover
              </button>
            )}
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        className="rs-dialog rs-viewer"
        aria-label={open ? `Foto ${open.name}` : 'Foto'}
        onCancel={(event) => {
          event.preventDefault();
          setOpen(null);
        }}
      >
        {open && (
          <>
            <div className="rs-viewer-bar">
              <strong>{open.name}</strong>
              <span>
                <a className="button button-outline" href={open.url} download={open.name}>
                  Baixar
                </a>{' '}
                <button type="button" className="button button-outline" onClick={() => setOpen(null)}>
                  Fechar
                </button>
              </span>
            </div>
            <img src={open.url} alt={`Foto da entrada: ${open.name}`} />
          </>
        )}
      </dialog>
    </>
  );
}
