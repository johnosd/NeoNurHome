import { createRoot } from 'react-dom/client';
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
    if (window.location.pathname === '/privacidade' && site.privacy) {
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
