// "Enquadrar a foto" (protótipo `perfil-residente-pc`, aprovado em 2026-12-22): depois de escolher a
// imagem, o quadrado-guia ajuda a centralizar o rosto antes de enviar. Arrastar, zoom e setas; o
// círculo tracejado e a miniatura mostram como a foto aparece no cartão do residente.

import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react';
import { cropPhoto, FRAME_MAX_ZOOM, FRAME_RATIO, type FrameState, frameImage } from './photo';

const STEP = 0.02;

export function PhotoFrameDialog({
  file,
  onCancel,
  onConfirm,
}: {
  file: File;
  onCancel: () => void;
  /** A foto recortada; se a imagem não puder ser lida, a escolhida, sem recorte (como era antes). */
  onConfirm: (file: File) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [state, setState] = useState<FrameState>({ zoom: 1, x: 0, y: 0 });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) node.showModal?.();
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);

  const shown = natural ? frameImage(natural.w, natural.h, state) : null;
  const edge = (1 - FRAME_RATIO) / 2;

  function move(dx: number, dy: number) {
    if (!natural) return;
    setState((old) => {
      const next = frameImage(natural.w, natural.h, { ...old, x: old.x + dx, y: old.y + dy });
      return { zoom: next.zoom, x: next.x, y: next.y };
    });
  }

  function zoomTo(zoom: number) {
    if (!natural) return;
    setState((old) => {
      const next = frameImage(natural.w, natural.h, { ...old, zoom });
      return { zoom: next.zoom, x: next.x, y: next.y };
    });
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { px: event.clientX, py: event.clientY, x: state.x, y: state.y };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    const side = area.current?.clientWidth;
    if (!start || !natural || !side) return;
    const next = frameImage(natural.w, natural.h, {
      zoom: state.zoom,
      x: start.x + (event.clientX - start.px) / side,
      y: start.y + (event.clientY - start.py) / side,
    });
    setState({ zoom: next.zoom, x: next.x, y: next.y });
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const keys: Record<string, [number, number]> = {
      ArrowLeft: [STEP, 0],
      ArrowRight: [-STEP, 0],
      ArrowUp: [0, STEP],
      ArrowDown: [0, -STEP],
    };
    const delta = keys[event.key];
    if (delta) {
      event.preventDefault();
      move(delta[0], delta[1]);
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      zoomTo(state.zoom + 0.1);
    } else if (event.key === '-') {
      event.preventDefault();
      zoomTo(state.zoom - 0.1);
    }
  }

  async function confirm() {
    const element = image.current;
    if (!element || !natural || busy) return;
    setBusy(true);
    const cropped = await cropPhoto(element, state);
    setBusy(false);
    onConfirm(cropped ?? file);
  }

  return (
    <dialog
      ref={dialog}
      className="rs-dialog rs-frame"
      aria-labelledby="rs-frame-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id="rs-frame-title">Enquadrar a foto</h2>
      <p className="rs-frame-help" id="rs-frame-help">
        Arraste a imagem para deixar o rosto no centro do quadrado.
      </p>
      {/* biome-ignore lint/a11y/useSemanticElements: área de arrastar com teclado equivalente (setas, + e -) */}
      <div
        ref={area}
        className="rs-frame-area"
        role="group"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: precisa receber foco para mover a foto pelo teclado
        tabIndex={0}
        aria-label="Área de enquadramento: setas movem a foto, + e - mudam o zoom"
        aria-describedby="rs-frame-help"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onKeyDown={onKeyDown}
      >
        {url && (
          <img
            ref={image}
            src={url}
            alt=""
            draggable={false}
            className="rs-frame-img"
            style={
              shown
                ? {
                    left: `${shown.left * 100}%`,
                    top: `${shown.top * 100}%`,
                    width: `${shown.width * 100}%`,
                    height: `${shown.height * 100}%`,
                  }
                : { visibility: 'hidden' }
            }
            onLoad={(event) => {
              const element = event.currentTarget;
              if (element.naturalWidth > 0 && element.naturalHeight > 0) {
                setNatural({ w: element.naturalWidth, h: element.naturalHeight });
              } else {
                onConfirm(file);
              }
            }}
            onError={() => onConfirm(file)}
          />
        )}
        <span className="rs-frame-box" aria-hidden="true" />
        <span className="rs-frame-circle" aria-hidden="true" />
      </div>
      <div className="rs-frame-zoom">
        <label htmlFor="rs-frame-zoom">Zoom</label>
        <input
          id="rs-frame-zoom"
          type="range"
          min={1}
          max={FRAME_MAX_ZOOM}
          step={0.05}
          value={state.zoom}
          disabled={!natural}
          onChange={(event) => zoomTo(Number(event.target.value))}
        />
      </div>
      <div className="rs-frame-prev">
        <span className="rs-frame-thumb" aria-hidden="true">
          {url && shown && (
            <img
              src={url}
              alt=""
              style={{
                left: `${((shown.left - edge) / FRAME_RATIO) * 100}%`,
                top: `${((shown.top - edge) / FRAME_RATIO) * 100}%`,
                width: `${(shown.width / FRAME_RATIO) * 100}%`,
                height: `${(shown.height / FRAME_RATIO) * 100}%`,
              }}
            />
          )}
        </span>
        <span>Assim a foto aparece no cartão do residente.</span>
      </div>
      <div className="rs-dialog-actions">
        <button type="button" className="button button-outline" onClick={onCancel}>
          Cancelar
        </button>
        <button type="button" className="button button-primary" onClick={() => void confirm()} disabled={!natural || busy}>
          Usar esta foto
        </button>
      </div>
    </dialog>
  );
}
