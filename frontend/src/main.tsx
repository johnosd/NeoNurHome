import { createRoot } from 'react-dom/client';
import { LandingPage } from './features/landing/LandingPage';
import type { PublicSiteConfiguration } from './features/landing/types';

const element = document.getElementById('root');
if (!element) throw new Error('Application root missing');
const root = createRoot(element);

async function start() {
  try {
    const response = await fetch('/api/public/site', { cache: 'no-store' });
    if (!response.ok) throw new Error('Configuration unavailable');
    const site: PublicSiteConfiguration = await response.json();
    document.title = `${site.institution.name}${site.preview ? ' — Prévia de validação' : ''}`;
    root.render(<LandingPage site={site} />);
  } catch {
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
