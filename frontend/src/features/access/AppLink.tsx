// Link interno: troca de tela sem recarregar e confirma antes de descartar alterações (006).

import type { MouseEvent, ReactNode } from 'react';
import { confirmLeave } from './leaveGuard';

export function AppLink({
  to,
  go,
  className,
  children,
  current,
  label,
  role,
  onNavigate,
}: {
  to: string;
  go: (path: string) => void;
  className?: string;
  children: ReactNode;
  current?: boolean;
  label?: string;
  role?: 'menuitem';
  onNavigate?: () => void; // fecha o menu/folha de onde o link veio
}) {
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    if (!confirmLeave()) return;
    onNavigate?.();
    go(to);
  }
  return (
    <a
      href={to}
      className={className}
      onClick={onClick}
      aria-current={current ? 'page' : undefined}
      aria-label={label}
      role={role}
    >
      {children}
    </a>
  );
}
