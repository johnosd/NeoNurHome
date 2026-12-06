import { createRoot } from 'react-dom/client';
import { AccessApp } from './features/access/AccessApp';
import { LoginPage } from './features/access/LoginPage';
import { LandingPage } from './features/landing/LandingPage';
import type { PublicSiteConfiguration } from './features/landing/types';
import { PrivacyPage } from './features/privacy/PrivacyPage';

const element = document.getElementById('root');
if (!element) throw new Error('Application root missing');
const root = createRoot(element);

async function start() {
  try {
    const response = await fetch('/api/public/site', { cache: 'no-store' });
    if (!response.ok) throw new Error('Configuration unavailable');
    const site: PublicSiteConfiguration = await response.json();
    const suffix = site.preview ? ' — Prévia de validação' : '';
    const path = window.location.pathname;
    // 004: a entrada e a área interna não dependem do conteúdo da landing além de marca e nome.
    if (path === '/entrar') {
      root.render(
        <LoginPage
          site={site}
          onMustChangePassword={() => {
            // Sem recarregar: a senha temporária digitada segue só em memória para a troca.
            window.history.pushState(null, '', '/app/senha');
            root.render(<AccessApp site={site} />);
          }}
        />,
      );
      return;
    }
    if (path === '/app' || path.startsWith('/app/')) {
      root.render(<AccessApp site={site} />);
      return;
    }
    if (path === '/privacidade' && site.privacy) {
      document.title = `Privacidade — ${site.institution.name}${suffix}`;
      root.render(<PrivacyPage site={site} privacy={site.privacy} />);
      return;
    }
    document.title = `${site.seo?.title ?? site.institution.name}${suffix}`;
    root.render(<LandingPage site={site} />);
  } catch {
    // Com o conteúdo já entregue pelo servidor (003/FR-018), a falha da API não apaga a página.
    if (element?.querySelector('main')) return;
    document.title = 'Apresentação indisponível';
    root.render(
      <main className="load-error">
        <h1>Não foi possível carregar a apresentação</h1>
        <p>Tente novamente em alguns instantes.</p>
        <button type="button" onClick={() => window.location.reload()}>
          Tentar novamente
        </button>
      </main>,
    );
  }
}

void start();
