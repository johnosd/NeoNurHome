import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import type { PublicSiteConfiguration } from '../landing/types';
import { api } from './api';
import { roleLabel } from './labels';
import { confirmLeave } from './leaveGuard';
import { replaceTo } from './navigation';
import { visibleMenu } from './routes';
import type { Session } from './types';
import '../../styles/tokens.css';
import '../../styles/landing.css';
import '../../styles/access.css';

export function AppLink({
  to,
  go,
  className,
  children,
  current,
}: {
  to: string;
  go: (path: string) => void;
  className?: string;
  children: ReactNode;
  current?: boolean;
}) {
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    if (confirmLeave()) go(to);
  }
  return (
    <a
      href={to}
      className={className}
      onClick={onClick}
      aria-current={current ? 'page' : undefined}
    >
      {children}
    </a>
  );
}

/** Moldura de toda tela interna: nome, perfil e **Sair** sempre visíveis (FR-018/FR-021). */
export function AppShell({
  site,
  session,
  path,
  go,
  limited = false,
  hiddenMenu = [],
  children,
}: {
  site: PublicSiteConfiguration;
  session: Session;
  path: string;
  go: (path: string) => void;
  limited?: boolean; // troca de senha obrigatória: sem menu nem outros links
  hiddenMenu?: string[]; // rotas fora do ar (ex.: residentes desligados na produção)
  children: ReactNode;
}) {
  const [leaving, setLeaving] = useState(false);
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    // A cada troca de tela, o foco volta ao conteúdo (leitor de tela anuncia o título).
    if (path) main.current?.querySelector<HTMLElement>('h1')?.focus();
  }, [path]);

  async function signOut() {
    if (leaving || !confirmLeave()) return;
    setLeaving(true);
    try {
      await api.logout();
    } catch {
      // Mesmo sem rede, a tela interna é descartada; o servidor expira a sessão sozinho.
    }
    replaceTo('/entrar'); // recarrega: limpa todo o estado em memória
  }

  const menu = limited ? [] : visibleMenu(session.role, hiddenMenu);
  return (
    <div className="access-page">
      <a className="skip-link" href="#conteudo">
        Ir para o conteúdo
      </a>
      <header className="app-header">
        <div className="container app-header-inner">
          <a
            className="access-brand"
            href="/app"
            onClick={(event) => {
              if (limited) event.preventDefault();
              else if (event.button === 0 && !event.ctrlKey && !event.metaKey) {
                event.preventDefault();
                if (confirmLeave()) go('/app');
              }
            }}
            aria-label={`${site.institution.name} — início da área da equipe`}
          >
            <img
              src={site.branding.logoLight}
              alt=""
              width="140"
              height="52"
            />
          </a>
          {menu.length > 0 && (
            <nav className="app-nav" aria-label="Área da equipe">
              {menu.map((route) => (
                <AppLink
                  key={route.path}
                  to={route.path}
                  go={go}
                  current={path === route.path || path.startsWith(`${route.path}/`)}
                >
                  {route.menu}
                </AppLink>
              ))}
            </nav>
          )}
          <span className="app-user">
            <strong>{session.name}</strong>
            <span className="app-role"> · {roleLabel[session.role]}</span>
          </span>
          <button
            type="button"
            className="button button-outline"
            onClick={signOut}
            disabled={leaving}
          >
            Sair
          </button>
        </div>
      </header>
      <main id="conteudo" className="container app-main" ref={main}>
        {children}
      </main>
    </div>
  );
}
