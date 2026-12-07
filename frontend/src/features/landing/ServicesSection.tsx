import { ArrowIcon } from './ArrowIcon';
import { ImageWithFallback } from './HeroMedia';
import type { PublicImage } from './types';

// Textos enviados pela casa (.docs/ajustes-landing-login.md). O espelho em backend/app/seo.py
// (SERVICES, SERVICES_LABEL) é comparado com este arquivo por test_seo.py.
const OFFER_LABEL = 'O que oferecemos:';

const services: Array<{
  id: string;
  title: string;
  intro: string;
  items: string[];
  closing: string[];
}> = [
  {
    id: 'moradia-permanente',
    title: 'Moradia permanente',
    intro:
      'Um novo lar com cuidado integral, conforto, segurança e qualidade de vida, oferecendo assistência individualizada conforme as necessidades de cada idoso.',
    items: [
      'Acompanhamento médico e nutricional;',
      'Enfermagem e cuidadores 24 horas;',
      'Fisioterapia, terapia ocupacional e musicoterapia;',
      'Seis refeições diárias;',
      'Administração de medicamentos e cuidados pessoais;',
      'Atividades recreativas e de socialização;',
      'Serviços de lavanderia e limpeza.',
    ],
    closing: [
      'Mais do que uma moradia, um lar onde o cuidado, o respeito e o carinho estão presentes todos os dias.',
    ],
  },
  {
    id: 'moradia-temporaria',
    title: 'Moradia temporária',
    intro:
      'Cuidado e acolhimento por um período determinado, ideal para idosos que necessitam de reabilitação, recuperação pós-cirúrgica ou assistência durante viagens e compromissos familiares.',
    items: [
      'Acompanhamento médico e nutricional;',
      'Enfermagem e cuidadores 24 horas;',
      'Fisioterapia, terapia ocupacional e musicoterapia;',
      'Seis refeições diárias;',
      'Reabilitação física e funcional;',
      'Cuidados pessoais e administração de medicamentos;',
      'Atividades recreativas e de socialização;',
      'Serviços de lavanderia e limpeza.',
    ],
    closing: [
      'O período de permanência é definido conforme as necessidades do idoso e mediante consulta à disponibilidade de vagas.',
      'Todo o cuidado da moradia permanente, pelo tempo que você precisar.',
    ],
  },
  {
    id: 'day-use',
    title: 'Day Use',
    intro:
      'Cuidado, acolhimento e qualidade de vida durante o dia, proporcionando ao idoso momentos de convivência, socialização e bem-estar, enquanto a família realiza seus compromissos com tranquilidade.',
    items: [
      'Assistência de enfermagem e cuidadores;',
      'Administração de medicamentos;',
      'Fisioterapia, terapia ocupacional e musicoterapia;',
      'Seis refeições diárias;',
      'Atividades recreativas e de socialização;',
      'Estímulos físicos e cognitivos.',
    ],
    closing: [
      'As atividades terapêuticas são realizadas conforme a programação semanal da instituição.',
      'Um dia de cuidado, carinho e novas experiências, com segurança e qualidade de vida.',
    ],
  },
];

const photo: PublicImage = {
  src: '/media/area-externa.webp',
  alt: 'Área externa da casa, com mesas, poltronas, plantas e uma televisão na parede de madeira.',
};

// Lista que abre e fecha com `details` nativo: funciona sem JavaScript e com teclado.
// O mesmo `name` faz o navegador manter um item aberto por vez; o primeiro já vem aberto.
export function ServicesSection() {
  return (
    <section
      id="servicos"
      className="section services-section"
      aria-labelledby="services-title"
    >
      <div className="container">
        <p className="services-eyebrow">Serviços</p>
        <h2 id="services-title">Como podemos cuidar.</h2>
        <p className="services-intro">
          Escolha o formato que combina com a rotina da sua família.
        </p>
        <div className="services-layout">
          <div className="services-list">
            {services.map((service, index) => (
              <details
                className="service-item"
                key={service.id}
                name="servicos"
                open={index === 0}
              >
                <summary className="service-summary">
                  <span className="service-number" aria-hidden="true">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <h3>{service.title}</h3>
                  <span className="service-toggle" aria-hidden="true">
                    <span className="service-toggle-open">Abrir</span>
                    <span className="service-toggle-close">Fechar</span>
                    <span className="service-toggle-icon" />
                  </span>
                </summary>
                <div className="service-body">
                  <p className="service-intro">{service.intro}</p>
                  <p className="service-label">{OFFER_LABEL}</p>
                  <ul>
                    {service.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  {service.closing.map((text) => (
                    <p className="service-closing" key={text}>
                      {text}
                    </p>
                  ))}
                </div>
              </details>
            ))}
            <a className="text-link" href="#contato">
              Tirar dúvidas sobre os serviços <ArrowIcon />
            </a>
          </div>
          <div className="services-photo">
            <ImageWithFallback image={photo} label="Área externa da casa" />
          </div>
        </div>
      </div>
    </section>
  );
}
