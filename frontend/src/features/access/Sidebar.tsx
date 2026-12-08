// Barra lateral do PC e do tablet (009, FR-001–FR-004). Trilho de ícones × completa é só CSS.

import { type MouseEvent, useEffect, useRef } from 'react';
import { AppLink } from './AppLink';
import { APP_ICON, AppIcon, MENU_ICON } from './icons';
import { confirmLeave } from './leaveGuard';
import { currentKey, currentSub, type NavItem } from './menu';

/** A página institucional é outra aplicação (recarrega): confirma antes de descartar (FR-017). */
export function guardFullPageLink(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
  if (!confirmLeave()) event.preventDefault();
}

export function Brand({ name }: { name: string }) {
  return (
    <>
      <span className="app-mark" aria-hidden="true" />
      <span className="app-brand-name">{name}</span>
    </>
  );
}

export function Sidebar({
  name,
  items,
  path,
  go,
  onSignOut,
  leaving,
}: {
  name: string;
  items: NavItem[];
  path: string;
  go: (path: string) => void;
  onSignOut: () => void;
  leaving: boolean;
}) {
  const current = currentKey(path);
  const sub = currentSub(path);
  const menu = useRef<HTMLElement>(null);

  useEffect(() => {
    // Em telas muito baixas o menu rola: o item (ou subitem) atual fica à vista.
    if (!path) return;
    // Na ordem: primeiro o item, depois o subitem (no trilho ele não aparece e não faz nada).
    for (const marked of menu.current?.querySelectorAll<HTMLElement>('[aria-current="page"]') ?? []) {
      marked.scrollIntoView?.({ block: 'nearest' });
    }
  }, [path]);

  return (
    <aside className="app-side">
      <AppLink to="/app" go={go} className="app-brand" label={`${name} — início da área da equipe`}>
        <Brand name={name} />
      </AppLink>
      <nav className="app-menu" aria-label="Navegação principal" ref={menu}>
        <ul>
          {items.map((item) => (
            <li key={item.key}>
              {'disabled' in item ? (
                <span className="app-menu-item is-off" aria-disabled="true">
                  <AppIcon d={MENU_ICON[item.key]} />
                  <span>{item.label}</span>
                  <span className="visually-hidden"> (indisponível)</span>
                </span>
              ) : (
                <>
                  <AppLink
                    to={item.to}
                    go={go}
                    className={`app-menu-item${item.key === 'settings' && current === 'settings' ? ' is-open' : ''}`}
                    current={current === item.key}
                  >
                    <AppIcon d={MENU_ICON[item.key]} />
                    <span>{item.label}</span>
                    {item.key === 'settings' && (
                      <span className="app-menu-chevron">
                        <AppIcon d={APP_ICON.chevronDown} size={16} />
                      </span>
                    )}
                  </AppLink>
                  {item.key === 'settings' && current === 'settings' && (
                    <ul className="app-submenu">
                      {item.children.map((child) => (
                        <li key={child.to}>
                          <AppLink
                            to={child.to}
                            go={go}
                            className="app-submenu-link"
                            current={sub === child.to}
                          >
                            {child.label}
                          </AppLink>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      </nav>
      <div className="app-side-foot">
        <a href="/" onClick={guardFullPageLink}>
          Ver página institucional
        </a>
        <button type="button" className="app-side-signout" onClick={onSignOut} disabled={leaving}>
          <AppIcon d={APP_ICON.logout} />
          Sair
        </button>
      </div>
    </aside>
  );
}
