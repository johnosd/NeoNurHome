import { useCallback, useEffect, useRef, useState } from 'react';
import type { PublicSiteConfiguration } from '../landing/types';
import { AccountsPage } from './AccountsPage';
import { AppLink, AppShell } from './AppShell';
import { AuditPage } from './AuditPage';
import { takeTemporaryPassword } from './handoff';
import { HomePage } from './HomePage';
import { PasswordPage } from './PasswordPage';
import { APP_ROUTES } from './routes';
import { useSession } from './useSession';
import '../../styles/tokens.css';
import '../../styles/landing.css';
import '../../styles/access.css';

/** Roteamento por caminho da área interna (`/app/**`); o servidor já exige a sessão. */
export function AccessApp({ site }: { site: PublicSiteConfiguration }) {
  const { state, refresh } = useSession();
  const [path, setPath] = useState(window.location.pathname.replace(/\/+$/, '') || '/app');
  const [notice, setNotice] = useState<string | null>(null);
  // Senha temporária vinda da entrada (só memória): preenche "Senha atual" na troca obrigatória.
  const handed = useRef<string | null | undefined>(undefined);
  if (handed.current === undefined) handed.current = takeTemporaryPassword();

  const go = useCallback((to: string) => {
    window.history.pushState(null, '', to);
    setPath(to.replace(/\/+$/, ''));
  }, []);

  useEffect(() => {
    const onPop = () =>
      setPath(window.location.pathname.replace(/\/+$/, '') || '/app');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const mustChange = state.status === 'ready' && state.session.mustChangePassword;
  useEffect(() => {
    // Senha temporária: nenhuma outra tela até trocá-la (o servidor também bloqueia a API).
    if (mustChange && path !== '/app/senha') {
      window.history.replaceState(null, '', '/app/senha');
      setPath('/app/senha');
    }
  }, [mustChange, path]);

  const title = APP_ROUTES.find((route) => route.path === path)?.title;
  useEffect(() => {
    document.title = `${title ?? 'Área da equipe'} — ${site.institution.name}`;
  }, [title, site.institution.name]);

  if (state.status === 'unavailable') {
    return (
      <main className="access-page">
        <div className="container status-page">
          <h1>Acesso da equipe</h1>
          <p role="status">
            O acesso da equipe ainda não está disponível. Tente mais tarde.
          </p>
          <a className="button button-primary" href="/">
            Voltar ao site
          </a>
        </div>
      </main>
    );
  }
  if (state.status === 'offline') {
    return (
      <main className="access-page">
        <div className="container status-page">
          <h1>Sem conexão</h1>
          <p role="status">Não foi possível falar com o servidor.</p>
          <button type="button" className="button button-primary" onClick={refresh}>
            Tentar novamente
          </button>
        </div>
      </main>
    );
  }
  if (state.status !== 'ready') {
    return (
      <main className="access-page">
        <div className="container status-page">
          <p role="status">Verificando o acesso…</p>
        </div>
      </main>
    );
  }

  const { session } = state;
  let content: React.ReactNode;
  if (path === '/app') {
    content = <HomePage session={session} go={go} notice={notice} />;
  } else if (path === '/app/senha') {
    content = (
      <PasswordPage
        mandatory={session.mustChangePassword}
        initialCurrent={session.mustChangePassword ? (handed.current ?? '') : ''}
        onCancel={() => go('/app')}
        onChanged={async () => {
          setNotice('Senha alterada com sucesso.');
          await refresh();
          go('/app');
        }}
      />
    );
  } else if (path === '/app/equipe' && session.role === 'gestor') {
    content = <AccountsPage session={session} />;
  } else if (path === '/app/acessos' && session.role === 'gestor') {
    content = <AuditPage />;
  } else {
    content = (
      <>
        <h1 tabIndex={-1}>Página não encontrada</h1>
        <p>Esta tela não existe na área da equipe.</p>
        <AppLink to="/app" go={go} className="button button-primary">
          Ir para o início
        </AppLink>
      </>
    );
  }
  return (
    <AppShell
      site={site}
      session={session}
      path={path}
      go={go}
      limited={session.mustChangePassword}
    >
      {content}
    </AppShell>
  );
}
