// Chip do perfil no topo (009, FR-006): iniciais, nome, perfil e o menu "Alterar senha"/"Sair".

import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { AppLink } from './AppLink';
import { APP_ICON, AppIcon } from './icons';
import { roleLabel } from './labels';
import { initials } from './menu';
import type { Session } from './types';

export function ProfileChip({
  session,
  go,
  compact,
  onSignOut,
  leaving,
}: {
  session: Session;
  go: (path: string) => void;
  compact: boolean; // celular: só o círculo das iniciais
  onSignOut: () => void;
  leaving: boolean;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const items = () =>
    Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const outside = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  function onKeyDown(event: KeyboardEvent) {
    if (!open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      button.current?.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const list = items();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const at = list.indexOf(document.activeElement as HTMLElement);
      list[(at + step + list.length) % list.length]?.focus();
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  }

  const role = roleLabel[session.role];
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: só repassa as teclas do botão e do menu
    <div className="app-chip-box" ref={box} onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        className="app-chip"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Conta de ${session.name}, ${role}`}
        onClick={() => setOpen(!open)}
      >
        <span className="app-initials" aria-hidden="true">
          {initials(session.name)}
        </span>
        {!compact && (
          <>
            <span className="app-chip-who">
              <strong>{session.name}</strong>
              <small>{role}</small>
            </span>
            <AppIcon d={APP_ICON.chevronDown} size={18} />
          </>
        )}
      </button>
      {open && (
        <div className="app-chip-menu" ref={menu} role="menu" aria-label="Sua conta">
          <div className="app-chip-head" role="presentation">
            <strong>{session.name}</strong>
            <small>
              {role} · {session.username}
            </small>
          </div>
          <AppLink
            to="/app/senha"
            go={go}
            className="app-chip-item"
            role="menuitem"
            onNavigate={() => setOpen(false)}
          >
            <AppIcon d={APP_ICON.lock} />
            Alterar senha
          </AppLink>
          <button
            type="button"
            className="app-chip-item"
            role="menuitem"
            disabled={leaving}
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
          >
            <AppIcon d={APP_ICON.logout} />
            Sair
          </button>
        </div>
      )}
    </div>
  );
}
