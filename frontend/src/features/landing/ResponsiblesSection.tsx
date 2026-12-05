import { ImageWithFallback } from './HeroMedia';
import type { PublicImage } from './types';

const responsibles: Array<{
  id: string;
  title: string;
  image: PublicImage | null;
}> = [
  {
    id: 'primeiro-responsavel',
    title: 'Primeiro responsável',
    image: {
      src: '/media/Responsavel1.jpeg',
      alt: 'Retrato de um dos responsáveis pela casa',
    },
  },
  {
    id: 'segundo-responsavel',
    title: 'Segundo responsável',
    image: null,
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
                label="Foto em breve"
              />
              <div className="responsible-caption">
                <h3 id={`${responsible.id}-title`}>{responsible.title}</h3>
                <p>Nome e apresentação em breve.</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
