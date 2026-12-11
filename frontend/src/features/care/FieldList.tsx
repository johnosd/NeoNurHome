// Lista de campos do editor (010): sanfona no PC e no tablet, lista compacta no celular. Reordena
// pela alça ⠿ (Pointer Events, sem dependência), por Subir/Descer e pelas setas na alça (FR-018).

import { type ReactNode, useRef, useState } from 'react';
import { AppIcon } from '../access/icons';
import type { DraftField } from './draft';
import { previewFields } from './draft';
import { fieldMeta } from './format';
import { CARE_ICON } from './icons';
import { dropIndex } from './reorder';

export function FieldList({
  uid,
  fields,
  open,
  mobile,
  invalid,
  onToggle,
  onMove,
  summaryRef,
  renderBody,
}: {
  uid: string;
  fields: DraftField[];
  open: number | null;
  mobile: boolean;
  invalid: ReadonlySet<number>;
  onToggle: (index: number) => void;
  onMove: (from: number, to: number) => void;
  summaryRef: (key: string, node: HTMLButtonElement | null) => void;
  renderBody: (index: number) => ReactNode;
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  const items = useRef<Array<HTMLLIElement | null>>([]);
  const view = previewFields({ name: '', description: '', fields });

  function drop(from: number, y: number) {
    const rects = items.current
      .slice(0, fields.length)
      .map((node) => node?.getBoundingClientRect() ?? { top: 0, height: 0 });
    const to = dropIndex(rects, y, from);
    setDragging(null);
    if (to !== from) onMove(from, to);
  }

  return (
    <ul className="care-flist">
      {fields.map((field, index) => {
        const isOpen = !mobile && open === index;
        const name = field.label.trim() || `campo ${index + 1}`;
        const meta = [fieldMeta(view[index], true), field.group.trim()].filter(Boolean).join(' · ');
        return (
          <li
            key={field.key}
            ref={(node) => {
              items.current[index] = node;
            }}
            className="care-fi"
            data-open={isOpen}
            data-drag={dragging === index}
          >
            <div className="care-fh">
              <button
                type="button"
                className="care-grip"
                aria-label={`Arrastar ${name} para reordenar`}
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture?.(event.pointerId);
                  setDragging(index);
                }}
                onPointerUp={(event) => dragging === index && drop(index, event.clientY)}
                onPointerCancel={() => setDragging(null)}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    onMove(index, index - 1);
                  } else if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    onMove(index, index + 1);
                  }
                }}
              >
                <AppIcon d={CARE_ICON.grip} />
              </button>
              <span className="care-num" aria-hidden="true">
                {index + 1}
              </span>
              <button
                type="button"
                className="care-fsum"
                ref={(node) => summaryRef(field.key, node)}
                aria-expanded={mobile ? undefined : isOpen}
                aria-haspopup={mobile ? 'dialog' : undefined}
                aria-controls={mobile ? undefined : `${uid}-body-${index}`}
                onClick={() => onToggle(index)}
              >
                <strong>{field.label.trim() || 'Campo sem nome'}</strong>
                <span className="care-fsum-meta">
                  {!field.variable && <em className="cv-tag">Campo livre</em>}
                  {meta}
                  {invalid.has(index) && <b className="care-fsum-error"> · confira este campo</b>}
                </span>
              </button>
              <span className="care-mv">
                <button
                  type="button"
                  className="care-iconbtn"
                  aria-label={`Subir ${name}`}
                  disabled={index === 0}
                  onClick={() => onMove(index, index - 1)}
                >
                  <AppIcon d={CARE_ICON.up} />
                </button>
                <button
                  type="button"
                  className="care-iconbtn"
                  aria-label={`Descer ${name}`}
                  disabled={index === fields.length - 1}
                  onClick={() => onMove(index, index + 1)}
                >
                  <AppIcon d={CARE_ICON.down} />
                </button>
              </span>
              {mobile && <AppIcon d={CARE_ICON.right} />}
            </div>
            {isOpen && (
              <div className="care-fb" id={`${uid}-body-${index}`}>
                {renderBody(index)}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
