import { ImageWithFallback } from './HeroMedia';
import type { PublicImage } from './types';

const responsibles: Array<{
  id: string;
  title: string;
  description: string;
  image: PublicImage | null;
}> = [
  {
    id: 'douglas-alexandre',
    title: 'Douglas Alexandre',
    description: 'Cofundador e gestor da Belotti. Ao lado de Daiane, transformou o sonho da casa em realidade.',
    image: {
      src: '/media/Responsavel1.jpeg',
      alt: 'Douglas Alexandre, cofundador e gestor da Casa de Repouso Belotti.',
    },
  },
  {
    id: 'daiane-belotti',
    title: 'Daiane Belotti',
    description: 'Enfermeira e cofundadora da Belotti. Sua experiência no cuidado de pessoas idosas deu origem à casa.',
    image: {
      src: '/media/Responsavel2.jpeg',
      alt: 'Daiane Belotti, enfermeira e cofundadora da Casa de Repouso Belotti.',
    },
  },
];

export function ResponsiblesSection() {
  return (
    <section
      id="responsaveis"
      className="section responsibles-section"
      aria-labelledby="responsibles-title"
    >
      <div className="container responsibles-content">
        <h2 id="responsibles-title">Quem está à frente da casa.</h2>
        <div className="responsibles-grid">
          {responsibles.map((responsible) => (
            <article
              className="responsible-card"
              key={responsible.id}
              aria-labelledby={`${responsible.id}-title`}
            >
              <ImageWithFallback
                image={responsible.image}
                label={`Foto de ${responsible.title} em breve`}
              />
              <div className="responsible-caption">
                <h3 id={`${responsible.id}-title`}>{responsible.title}</h3>
                <p>{responsible.description}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
