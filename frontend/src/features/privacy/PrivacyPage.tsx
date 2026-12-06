import { useEffect, useRef, useState } from 'react';
import { CookieConsent } from '../consent/CookieConsent';
import { useMeasurement } from '../consent/useMeasurement';
import type { PrivacyNotice, PublicSiteConfiguration } from '../landing/types';
import '../../styles/tokens.css';
import '../../styles/landing.css';

const formatDate = (iso: string) => iso.split('-').reverse().join('/');

export function PrivacyPage({
  site,
  privacy,
}: {
  site: PublicSiteConfiguration;
  privacy: PrivacyNotice;
}) {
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

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <a
            href="/"
            className="brand-link"
            aria-label={`${site.institution.name} — página inicial`}
          >
            <img
              src={site.branding.logoLight}
              alt={site.institution.name}
              width="170"
              height="60"
            />
          </a>
          <a className="text-link" href="/">
            ← Página inicial
          </a>
        </div>
      </header>
      <main id="conteudo" className="section privacy-page">
        <div className="container privacy-content">
          <h1 className="privacy-title">Privacidade</h1>
          <p className="privacy-updated">
            Atualizado em {formatDate(privacy.updatedOn)}
          </p>
          <h2 className="privacy-heading">Quem é o controlador</h2>
          <p className="privacy-text">{privacy.controller}</p>
          <h2 className="privacy-heading">Contato</h2>
          <p className="privacy-text">{privacy.contact}</p>
          {privacy.paragraphs.map((paragraph) => (
            <p key={paragraph} className="privacy-text">
              {paragraph}
            </p>
          ))}
        </div>
      </main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <a href="/" aria-label="Voltar à página inicial">
            <img
              src={site.branding.logoDark}
              alt={site.institution.name}
              width="170"
              height="60"
            />
          </a>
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
