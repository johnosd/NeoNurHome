import { useEffect, useRef, useState } from 'react';
import { CookieConsent } from '../consent/CookieConsent';
import { useMeasurement } from '../consent/useMeasurement';
import { ArrowIcon } from './ArrowIcon';
import { ContactSection } from './ContactSection';
import { aboutBlocks } from './aboutBlocks';
import { HeroMedia, ImageWithFallback } from './HeroMedia';
import { whatsappUrl } from './links';
import { isValidPhone } from './publication';
import { ResponsiblesSection } from './ResponsiblesSection';
import { ServicesSection } from './ServicesSection';
import { TeamAccessNotice } from './TeamAccessNotice';
import type { PublicSiteConfiguration } from './types';
import { WhatsAppFloat } from './WhatsAppFloat';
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
  // 003/ADR-008: só produção com IDs mede, e só após o aceite. Sem IDs, nada disto aparece.
  const measurement = useMeasurement(site);
  const [reopened, setReopened] = useState(false);
  const preferences = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    // Ao fechar um aviso reaberto, devolve o foco ao botão que o abriu.
    if (wasOpen.current && !measurement.bannerOpen && reopened) {
      preferences.current?.focus();
      setReopened(false);
    }
    wasOpen.current = measurement.bannerOpen;
  }, [measurement.bannerOpen, reopened]);
  // 003: só existe link de WhatsApp com número válido (001 C02); a mensagem vale para topo, cabeçalho e flutuante.
  const whatsappHref = isValidPhone(site.contact.whatsappDigits)
    ? whatsappUrl(site.contact.whatsappDigits, site.contact.whatsappMessage)
    : null;
  const tagline = site.hero.tagline?.trim();
  const about = aboutBlocks(site.institution.about);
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
              width="336"
              height="119"
            />
          </a>
          {whatsappHref && (
            <a
              className="button button-primary header-cta"
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              data-cta="header"
            >
              WhatsApp <ArrowIcon direction="diagonal" />
            </a>
          )}
          <button
            className="menu-toggle"
            type="button"
            aria-expanded={menuOpen}
            aria-controls="public-nav"
            aria-label={menuOpen ? 'Fechar menu' : 'Menu'}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <svg
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              aria-hidden="true"
              focusable="false"
            >
              <path
                d={
                  menuOpen
                    ? 'M6 6l12 12M18 6L6 18'
                    : 'M4 7h16M4 12h16M4 17h16'
                }
              />
            </svg>
          </button>
          <nav
            id="public-nav"
            className={menuOpen ? 'public-nav is-open' : 'public-nav'}
            aria-label="Navegação principal"
          >
            <a className="nav-login" href="/entrar">
              Entrar
            </a>
            <a href="#a-casa">A casa</a>
            <a href="#estrutura">Estrutura</a>
            <a href="#responsaveis">Responsáveis</a>
            <a href="#equipe">Cuidados</a>
            <a href="#servicos">Serviços</a>
            <a href="#contato">Contato</a>
            <a href="#localizacao">Localização</a>
          </nav>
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
              {tagline && <p className="hero-tagline">{tagline}</p>}
              <p className="hero-intro">{site.institution.summary}</p>
              {whatsappHref ? (
                <a
                  className="button button-light"
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-cta="hero"
                >
                  Falar no WhatsApp
                  <ArrowIcon direction="diagonal" />
                </a>
              ) : (
                <a className="button button-light" href="#contato">
                  Falar com a casa
                  <ArrowIcon />
                </a>
              )}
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
              Desde 2016,
              <br />
              cuidado com carinho.
            </h2>
            <div>
              {about.length > 1 ? (
                about.map((block, index) => (
                  <p className={index === 0 ? 'about-kicker' : 'lead'} key={block}>
                    {block}
                  </p>
                ))
              ) : (
                <p className="lead">
                  {about[0] ||
                    `Estamos preparando uma apresentação que conte a história e o jeito da ${site.institution.name}.`}
                </p>
              )}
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
                Conheça os ambientes e alguns momentos do dia a dia na casa.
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
            <h2 id="team-title">
              Cuidado que respeita
              <br />
              cada pessoa.
            </h2>
            <div>
              <p className="lead">
                {site.institution.teamDescription ||
                  `Em breve, conheça as pessoas e o trabalho da equipe da ${site.institution.name}.`}
              </p>
              {!site.institution.teamDescription && (
                <p className="pending-label">
                  Apresentação da equipe aguardando validação.
                </p>
              )}
              <a className="text-link" href="#contato">
                Fale com a casa <ArrowIcon />
              </a>
            </div>
          </div>
        </section>
        <ServicesSection />
        <ContactSection contact={site.contact} name={site.institution.name} />
      </main>
      <footer
        className={
          whatsappHref ? 'site-footer site-footer-with-float' : 'site-footer'
        }
      >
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
          <a
            className="footer-team-button"
            href="https://www.instagram.com/casa_de_repouso_belotti/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Instagram
          </a>
          <TeamAccessNotice footer />
          {site.privacy && (
            <a className="footer-team-button" href="/privacidade">
              Privacidade
            </a>
          )}
          {measurement.active && (
            <button
              ref={preferences}
              type="button"
              className="footer-team-button"
              onClick={() => {
                setReopened(true);
                measurement.reopen();
              }}
            >
              Preferências de cookies
            </button>
          )}
        </div>
      </footer>
      {whatsappHref && <WhatsAppFloat href={whatsappHref} />}
      {measurement.active && measurement.bannerOpen && (
        <CookieConsent
          onAccept={measurement.accept}
          onReject={measurement.reject}
          focusOnMount={reopened}
        />
      )}
    </>
  );
}
