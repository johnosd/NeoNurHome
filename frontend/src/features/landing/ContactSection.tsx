import { isValidPhone } from './publication';
import { ArrowIcon } from './ArrowIcon';
import { telHref } from './links';
import type { PublicSiteConfiguration } from './types';

export function ContactSection({
  contact,
  name,
}: {
  contact: PublicSiteConfiguration['contact'];
  name: string;
}) {
  const available = isValidPhone(contact.whatsappDigits);
  const phoneHref = telHref(contact.phoneLabel);
  const address = contact.address?.trim();
  const mapsUrl = address
    ? `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: address })}`
    : null;
  const embeddedMapUrl = address
    ? `https://www.google.com/maps?${new URLSearchParams({ q: address, output: 'embed', hl: 'pt-BR' })}`
    : null;
  return (
    <section
      id="contato"
      className="contact-section location-section section"
      aria-labelledby="contact-title"
    >
      <div id="localizacao" className="container location-content">
        <h2 id="contact-title">Encontre a casa.</h2>
        <div className="location-layout">
          <div className="location-map">
            {embeddedMapUrl ? (
              <iframe
                title={`Localização da ${name} no Google Maps`}
                src={embeddedMapUrl}
                width="600"
                height="430"
                loading="lazy"
                allowFullScreen
                referrerPolicy="no-referrer-when-downgrade"
              />
            ) : (
              <div className="location-pending">
                <strong>Localização em preparação</strong>
                <p>O mapa estará disponível após a confirmação do endereço.</p>
              </div>
            )}
          </div>
          <div className="location-details">
            <h3>{name}</h3>
            <dl className="contact-details">
              <div>
                <dt>Endereço</dt>
                <dd>{contact.address || 'Localização a confirmar'}</dd>
              </div>
              <div>
                <dt>Horário</dt>
                <dd>
                  {contact.hours || 'Horários de atendimento a confirmar'}
                </dd>
              </div>
              <div>
                <dt>WhatsApp</dt>
                <dd>
                  {phoneHref ? (
                    <a href={phoneHref}>{contact.phoneLabel}</a>
                  ) : (
                    contact.phoneLabel || 'Número oficial a confirmar'
                  )}
                </dd>
              </div>
              <div>
                <dt>Instagram</dt>
                <dd>
                  <a
                    href="https://www.instagram.com/casa_de_repouso_belotti/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    @casa_de_repouso_belotti
                  </a>
                </dd>
              </div>
            </dl>
            <div className="location-actions">
              {available ? (
                <a
                  className="button button-primary"
                  href={`https://wa.me/${contact.whatsappDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-cta="contact"
                >
                  Conversar pelo WhatsApp <ArrowIcon direction="diagonal" />
                </a>
              ) : (
                <div className="contact-pending">
                  <strong>Contato em preparação</strong>
                  <p>
                    Estamos confirmando os canais oficiais da casa. Volte em
                    breve para conversar com a equipe.
                  </p>
                </div>
              )}
              {mapsUrl && (
                <a
                  className="button button-outline"
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Abrir no Google Maps <ArrowIcon direction="diagonal" />
                </a>
              )}
            </div>
            {available && (
              <p className="location-note">
                A conversa abre no WhatsApp. Nenhuma mensagem é enviada por esta
                página.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
