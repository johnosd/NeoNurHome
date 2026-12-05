import { useEffect, useState } from 'react';
import { ArrowIcon } from './ArrowIcon';
import { ContactSection } from './ContactSection';
import { HeroMedia, ImageWithFallback } from './HeroMedia';
import { ResponsiblesSection } from './ResponsiblesSection';
import { TeamAccessNotice } from './TeamAccessNotice';
import type { PublicSiteConfiguration } from './types';
import '../../styles/tokens.css';
import '../../styles/landing.css';

export interface LandingPageProps {
  site: PublicSiteConfiguration;
}

export function LandingPage({ site }: LandingPageProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const close = () => setMenuOpen(false);
    window.addEventListener('hashchange', close);
    return () => window.removeEventListener('hashchange', close);
  }, []);
  return (
    <>
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      {site.preview && (
        <aside
          className="preview-banner"
          aria-label="Estado desta apresentação"
        >
          <strong>Prévia de validação</strong>
          <span>Textos, contatos e mídias aguardam aprovação da casa.</span>
        </aside>
      )}
      <header className="site-header">
        <div className="container header-inner">
          <a
            href="#inicio"
            className="brand-link"
            aria-label={`${site.institution.name} — início`}
          >
            <img
              src={site.branding.logoLight}
              alt={site.institution.name}
              width="170"
              height="60"
            />
          </a>
          <button
            className="menu-toggle"
            type="button"
            aria-expanded={menuOpen}
            aria-controls="public-nav"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? 'Fechar menu' : 'Menu'}
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d={menuOpen ? 'M3 8h10' : 'M3 8h10M8 3v10'} />
            </svg>
          </button>
          <nav
            id="public-nav"
            className={menuOpen ? 'public-nav is-open' : 'public-nav'}
            aria-label="Navegação principal"
          >
            <a href="#a-casa">A casa</a>
            <a href="#estrutura">Estrutura</a>
            <a href="#responsaveis">Responsáveis</a>
            <a href="#equipe">Equipe</a>
            <a href="#contato">Contato</a>
            <a href="#localizacao">Localização</a>
          </nav>
          <TeamAccessNotice />
        </div>
      </header>
      <main id="conteudo">
        <section
          id="inicio"
          className={site.hero.video ? 'hero hero-with-video' : 'hero'}
          aria-labelledby="hero-title"
        >
          <div className="container hero-layout">
            <div className="hero-copy">
              <h1 id="hero-title">{site.institution.name}</h1>
              <p className="hero-intro">{site.institution.summary}</p>
              <a className="button button-light" href="#contato">
                Falar com a {site.institution.name}
                <ArrowIcon />
              </a>
              <a className="hero-secondary" href="#a-casa">
                Conheça a casa <ArrowIcon direction="down" />
              </a>
            </div>
            <HeroMedia
              hero={site.hero}
              preview={site.preview}
              symbol="/brand/belotti-simbolo.png"
            />
          </div>
        </section>
        <section
          id="a-casa"
          className="section about-section"
          aria-labelledby="about-title"
        >
          <div className="container about-layout">
            <h2 id="about-title">
              Uma casa para
              <br />
              conhecer de perto.
            </h2>
            <div>
              <p className="lead">
                {site.institution.about ||
                  `Estamos preparando uma apresentação que conte a história e o jeito da ${site.institution.name}.`}
              </p>
              {!site.institution.about && (
                <p className="pending-label">
                  Texto institucional aguardando validação.
                </p>
              )}
              <a className="text-link" href="#estrutura">
                Um olhar para os espaços <ArrowIcon />
              </a>
            </div>
          </div>
        </section>
        <section
          id="estrutura"
          className="section spaces-section"
          aria-labelledby="spaces-title"
        >
          <div className="container">
            <div className="section-intro">
              <h2 id="spaces-title">Por dentro da casa.</h2>
              <p>
                {site.preview
                  ? `Aqui você poderá conhecer os ambientes da ${site.institution.name}. As imagens reais serão incluídas após validação.`
                  : 'Conheça os espaços da nossa instituição.'}
              </p>
            </div>
            <div className="spaces-grid">
              {site.spaces.map((space) => (
                <article className="space" key={space.id}>
                  <ImageWithFallback
                    key={space.image?.src ?? space.id}
                    image={space.image}
                    label={space.title}
                  />
                  <h3>{space.title}</h3>
                  <p>
                    {space.description ||
                      'Apresentação deste espaço aguardando validação.'}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <ResponsiblesSection />
        <section
          id="equipe"
          className="section team-section"
          aria-labelledby="team-title"
        >
          <div className="container team-layout">
            <ImageWithFallback
              key={site.teamImage?.src ?? 'team'}
              image={site.teamImage}
              label="Nossa equipe"
            />
            <div>
              <h2 id="team-title">
                Pessoas que fazem
                <br />
                parte da casa.
              </h2>
              <p className="lead">
                {site.institution.teamDescription ||
                  `Em breve, conheça as pessoas e o trabalho da equipe da ${site.institution.name}.`}
              </p>
              {!site.institution.teamDescription && (
                <p className="pending-label">
                  Apresentação e foto da equipe aguardando validação.
                </p>
              )}
              <a className="text-link" href="#contato">
                Fale com a casa <ArrowIcon />
              </a>
            </div>
          </div>
        </section>
        <ContactSection contact={site.contact} name={site.institution.name} />
      </main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <a href="#inicio" aria-label="Voltar ao início">
            <img
              src={site.branding.logoDark}
              alt={site.institution.name}
              width="170"
              height="60"
            />
          </a>
          <p>
            {site.institution.name}
            <br />
            <span>
              Apresentação institucional{site.preview ? ' · prévia' : ''}
            </span>
          </p>
          <TeamAccessNotice footer />
        </div>
      </footer>
    </>
  );
}
