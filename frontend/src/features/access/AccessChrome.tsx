import type { PublicSiteConfiguration } from '../landing/types';
import '../../styles/tokens.css';
import '../../styles/landing.css';
import '../../styles/access.css';

/** Cabeçalho simples das telas anteriores à entrada: logo e volta ao site. */
export function PublicTop({ site }: { site: PublicSiteConfiguration }) {
  return (
    <header className="access-top">
      <div className="container access-top-inner">
        <a
          className="access-brand"
          href="/"
          aria-label={`${site.institution.name} — página inicial`}
        >
          <img
            src={site.branding.logoLight}
            alt={site.institution.name}
            width="140"
            height="52"
          />
        </a>
        <a className="access-back text-link" href="/">
          ‹ Voltar ao site
        </a>
      </div>
    </header>
  );
}
