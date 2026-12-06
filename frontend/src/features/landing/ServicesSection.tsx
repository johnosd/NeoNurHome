import { ArrowIcon } from './ArrowIcon';
import { ImageWithFallback } from './HeroMedia';
import type { PublicImage } from './types';

// Textos da própria Belotti (.docs/brainstorm/casa-repouso-belotti/sobre.md). O espelho em
// backend/app/seo.py (SERVICES) é comparado com este arquivo por test_seo.py.
const services: Array<{
  id: string;
  title: string;
  summary: string;
  items: string[];
}> = [
  {
    id: 'moradia-permanente',
    title: 'Moradia permanente',
    summary: 'Um lar com acompanhamento completo todos os dias.',
    items: [
      'Médico especialista, nutricionista, fisioterapeuta e terapeuta ocupacional',
      'Enfermeiros e cuidadores',
      '6 refeições por dia',
      'Lavanderia e limpeza',
    ],
  },
  {
    id: 'hospedagem-temporaria',
    title: 'Hospedagem temporária',
    summary:
      'Para reabilitação de curto prazo, como após uma cirurgia, ou enquanto a família viaja.',
    items: [
      'Período combinado conforme a recuperação',
      'Atividades incluídas',
      'Profissionais capacitados',
      'Refeições supervisionadas por nutricionista',
    ],
  },
  {
    id: 'diaria',
    title: 'Diária',
    summary: 'Um dia a dia em ambiente acolhedor.',
    items: [
      'Alimentação balanceada',
      'Atividades planejadas de bem-estar e convivência',
      'Cuidado e atenção da equipe',
    ],
  },
  {
    id: 'day-use',
    title: 'Day Use',
    summary:
      'Um dia de atenção e atividades, enquanto a família trabalha ou resolve compromissos.',
    items: [
      'Fisioterapia em grupo',
      'Terapia ocupacional',
      'Musicoterapia',
      'Alimentação completa e acompanhamento da enfermagem',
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
                  <p>{service.summary}</p>
                  <ul>
                    {service.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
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
