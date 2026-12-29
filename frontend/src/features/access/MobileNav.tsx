// Celular (009, FR-007–FR-009): barra inferior Painel · Residentes · Mais e a folha "Mais".
// Com o módulo de cuidados (012, R-016): Painel · Rotina · Mais, e Residentes dentro da folha.

import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { AppLink } from './AppLink';
import { APP_ICON, AppIcon, MENU_ICON, SETTINGS_ICON } from './icons';
import { roleLabel } from './labels';
import {
  currentKey,
  initials,
  materialsOpen,
  modules,
  reportsAccess,
  ROUTINE_PATH,
  settingsItems,
} from './menu';
import { guardFullPageLink } from './Sidebar';
import type { Session } from './types';

const FOCUSABLE = 'a[href], button:not([disabled])';

/** "Mais" fica marcado quando a tela atual é um destino que só existe dentro da folha. */
function inSheet(current: ReturnType<typeof currentKey>, careOn: boolean): boolean {
  if (current === 'settings' || current === 'care' || current === 'materials') return true;
  if (current === 'history') return true;
  return careOn && current === 'residents';
}

export function MobileNav({
  session,
  path,
  go,
  residentsOn,
  careOn = false,
  suppliesOn = false,
  reportsOn = false,
  onSignOut,
  leaving,
}: {
  session: Session;
  path: string;
  go: (path: string) => void;
  residentsOn: boolean;
  careOn?: boolean;
  suppliesOn?: boolean; // 018: "Materiais" abre para gestor e enfermeiro
  reportsOn?: boolean; // 019: "Relatórios" no lugar de "Histórico"
  onSignOut: () => void;
  leaving: boolean;
}) {
  const [open, setOpen] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  const current = currentKey(path);

  // Voltar/avançar do navegador com a folha aberta: ela fecha junto com a tela. Só quando o caminho
  // muda de fato: na montagem o efeito não pode fechar uma folha que a pessoa já abriu.
  const shownPath = useRef(path);
  useEffect(() => {
    if (path === shownPath.current) return;
    shownPath.current = path;
    setOpen(false);
  }, [path]);

  function close() {
    setOpen(false);
    more.current?.focus();
  }

  return (
    <>
      <nav className="app-bottom" aria-label="Navegação no celular">
        <AppLink to="/app" go={go} current={current === 'home'}>
          <AppIcon d={APP_ICON.home} size={22} />
          Painel
        </AppLink>
        {careOn && (
          <AppLink to={ROUTINE_PATH} go={go} current={current === 'routine'}>
            <AppIcon d={APP_ICON.list} size={22} />
            Rotina
          </AppLink>
        )}
        {/* 012 (R-016): com a Rotina, a barra fica com 3 itens (texto a 200% cabe, 009) e
            "Residentes" vai para a folha "Mais". Sem o módulo, a barra é a da 009. */}
        {residentsOn && !careOn && (
          <AppLink to="/app/residentes" go={go} current={current === 'residents'}>
            <AppIcon d={APP_ICON.users} size={22} />
            Residentes
          </AppLink>
        )}
        <button
          ref={more}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-current={inSheet(current, careOn) ? 'page' : undefined}
          onClick={() => setOpen(true)}
        >
          <AppIcon d={APP_ICON.menu} size={22} />
          Mais
        </button>
      </nav>
      {open && (
        <MoreSheet
          session={session}
          path={path}
          go={go}
          residentsOn={residentsOn}
          careOn={careOn}
          suppliesOn={suppliesOn}
          reportsOn={reportsOn}
          onClose={close}
          onSignOut={onSignOut}
          leaving={leaving}
        />
      )}
    </>
  );
}

function MoreSheet({
  session,
  path,
  go,
  residentsOn,
  careOn,
  suppliesOn,
  reportsOn,
  onClose,
  onSignOut,
  leaving,
}: {
  session: Session;
  path: string;
  go: (path: string) => void;
  residentsOn: boolean;
  careOn: boolean;
  suppliesOn: boolean;
  reportsOn: boolean;
  onClose: () => void;
  onSignOut: () => void;
  leaving: boolean;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const closer = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closer.current?.focus();
    // O conteúdo atrás da folha não rola enquanto ela está aberta.
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    // Foco preso na folha: do último volta ao primeiro, e vice-versa.
    const items = Array.from(sheet.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  const role = roleLabel[session.role];
  return (
    <div className="app-sheet-layer">
      {/* Fundo escurecido: toque fora fecha. Pelo teclado há Esc e o botão "Fechar". */}
      <div className="app-scrim" aria-hidden="true" onClick={onClose} />
      <div
        ref={sheet}
        className="app-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-sheet-title"
        onKeyDown={onKeyDown}
      >
        <div className="app-sheet-grab" aria-hidden="true" />
        <div className="app-sheet-head">
          <h2 id="app-sheet-title">Mais opções</h2>
          <button ref={closer} type="button" aria-label="Fechar" onClick={onClose}>
            <AppIcon d={APP_ICON.close} />
          </button>
        </div>

        <p className="app-sheet-label" id="app-sheet-modules">
          Módulos
        </p>
        <ul className="app-sheet-grid" aria-labelledby="app-sheet-modules">
          {careOn && residentsOn && (
            <li>
              <AppLink
                to="/app/residentes"
                go={go}
                className="app-sheet-tile"
                current={currentKey(path) === 'residents'}
                onNavigate={onClose}
              >
                <AppIcon d={APP_ICON.users} />
                <span>Residentes</span>
              </AppLink>
            </li>
          )}
          {modules(
            careOn,
            materialsOpen(session.role, suppliesOn),
            reportsAccess(session.role, reportsOn),
          ).map((item) => (
            <li key={item.key}>
              {'disabled' in item ? (
                <span className="app-sheet-tile" aria-disabled="true">
                  <AppIcon d={MENU_ICON[item.key]} />
                  <span>{item.label}</span>
                  <span className="visually-hidden"> (indisponível)</span>
                </span>
              ) : (
                <AppLink
                  to={item.to}
                  go={go}
                  className="app-sheet-tile"
                  current={currentKey(path) === item.key}
                  onNavigate={onClose}
                >
                  <AppIcon d={MENU_ICON[item.key]} />
                  <span>{item.label}</span>
                </AppLink>
              )}
            </li>
          ))}
        </ul>

        {session.role === 'gestor' && (
          <>
            <p className="app-sheet-label" id="app-sheet-settings">
              Configurações
            </p>
            <ul className="app-sheet-rows" aria-labelledby="app-sheet-settings">
              {settingsItems(residentsOn, careOn).map((item) => (
                <li key={item.to}>
                  <AppLink
                    to={item.to}
                    go={go}
                    className="app-sheet-row"
                    current={path === item.to}
                    onNavigate={onClose}
                  >
                    <AppIcon d={SETTINGS_ICON[item.to]} />
                    {item.label}
                    <span className="app-sheet-chevron">
                      <AppIcon d={APP_ICON.chevronRight} />
                    </span>
                  </AppLink>
                </li>
              ))}
            </ul>
          </>
        )}

        <p className="app-sheet-label" id="app-sheet-account">
          Sua conta
        </p>
        <div className="app-sheet-me">
          <span className="app-initials" aria-hidden="true">
            {initials(session.name)}
          </span>
          <div>
            <strong>{session.name}</strong>
            <small>{role}</small>
          </div>
        </div>
        <ul className="app-sheet-rows" aria-labelledby="app-sheet-account">
          <li>
            <AppLink to="/app/senha" go={go} className="app-sheet-row" onNavigate={onClose}>
              <AppIcon d={APP_ICON.lock} />
              Alterar senha
            </AppLink>
          </li>
          <li>
            <a href="/" className="app-sheet-row" onClick={guardFullPageLink}>
              <AppIcon d={APP_ICON.home} />
              Ver página institucional
            </a>
          </li>
          <li>
            <button
              type="button"
              className="app-sheet-row app-sheet-signout"
              onClick={onSignOut}
              disabled={leaving}
            >
              <AppIcon d={APP_ICON.logout} />
              Sair
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}
