import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { PublicSiteConfiguration } from '../landing/types';
import { useMobile } from '../residents/mobile';
import { AppLink } from './AppLink';
import { api } from './api';
import { roleLabel } from './labels';
import { confirmLeave } from './leaveGuard';
import { mainMenu, showBottomBar } from './menu';
import { MobileNav } from './MobileNav';
import { replaceTo } from './navigation';
import { ProfileChip } from './ProfileChip';
import { titleFor } from './routes';
import { Brand, Sidebar } from './Sidebar';
import type { Session } from './types';
import '../../styles/tokens.css';
import '../../styles/landing.css';
import '../../styles/access.css';

export { AppLink };

/**
 * Moldura de toda tela interna (009). PC e tablet: barra lateral, topo com o contexto da tela e o
 * chip do perfil. Celular: topo compacto, barra inferior e folha "Mais". Uma só versão no DOM,
 * escolhida pela largura. Na troca de senha obrigatória não há menu: só a identificação e "Sair".
 */
export function AppShell({
  site,
  session,
  path,
  go,
  limited = false,
  residentsOn = true,
  careOn = false,
  suppliesOn = false,
  reportsOn = false,
  children,
}: {
  site: PublicSiteConfiguration;
  session: Session;
  path: string;
  go: (path: string) => void;
  limited?: boolean; // troca de senha obrigatória: sem menu nem outros links
  residentsOn?: boolean; // residentes desligados (produção) somem do menu
  careOn?: boolean; // 010: o módulo Cuidados só abre quando o servidor o liga (`session.modules`)
  suppliesOn?: boolean; // 018: idem para Materiais (só gestor e enfermeiro)
  reportsOn?: boolean; // 019
  children: ReactNode;
}) {
  const [leaving, setLeaving] = useState(false);
  const main = useRef<HTMLElement>(null);
  const name = site.institution.name;
  const mobile = useMobile();
  const bottomBar = mobile && showBottomBar(path, limited);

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

  return (
    <div
      className={`access-page app-shell${limited ? ' is-limited' : ''}${bottomBar ? ' has-bottom-bar' : ''}`}
    >
      <a className="skip-link" href="#conteudo">
        Ir para o conteúdo
      </a>
      {!limited && !mobile && (
        <Sidebar
          name={name}
          items={mainMenu(session.role, residentsOn, careOn, suppliesOn, reportsOn)}
          path={path}
          go={go}
          onSignOut={signOut}
          leaving={leaving}
        />
      )}
      <div className="app-work">
        <header className="app-top">
          {limited ? (
            <>
              <div className="app-brand">
                <Brand name={name} />
              </div>
              <div className="app-identity">
                <span>
                  <strong>{session.name}</strong>
                  <span className="app-identity-role"> · {roleLabel[session.role]}</span>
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
            </>
          ) : (
            <>
              {mobile ? (
                <AppLink
                  to="/app"
                  go={go}
                  className="app-brand"
                  label={`${name} — início da área da equipe`}
                >
                  <Brand name={name} />
                </AppLink>
              ) : (
                <div className="app-context">
                  <strong>{name}</strong>
                  <span>
                    {path === '/app' ? 'Painel administrativo' : (titleFor(path) ?? 'Área da equipe')}
                  </span>
                </div>
              )}
              <ProfileChip
                session={session}
                go={go}
                compact={mobile}
                onSignOut={signOut}
                leaving={leaving}
              />
            </>
          )}
        </header>
        <main id="conteudo" className="app-main" ref={main}>
          {children}
        </main>
      </div>
      {bottomBar && (
        <MobileNav
          session={session}
          path={path}
          go={go}
          residentsOn={residentsOn}
          careOn={careOn}
          suppliesOn={suppliesOn}
          reportsOn={reportsOn}
          onSignOut={signOut}
          leaving={leaving}
        />
      )}
    </div>
  );
}
