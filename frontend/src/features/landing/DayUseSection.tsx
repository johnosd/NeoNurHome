import { ArrowIcon } from './ArrowIcon';

// Textos do bloco "Day Use" de .docs/brainstorm/casa-repouso-belotti/sobre.md. O espelho em
// backend/app/seo.py (DAYUSE_*) é comparado com este arquivo por test_seo.py.
const activities = [
  'Fisioterapia em grupo',
  'Terapia ocupacional',
  'Musicoterapia',
  'Alimentação completa e balanceada',
  'Acompanhamento da equipe de enfermagem',
  'Ambiente seguro, acolhedor e humanizado',
];

export function DayUseSection() {
  return (
    <section
      id="day-use"
      className="section dayuse-section"
      aria-labelledby="dayuse-title"
    >
      <div className="container">
        <p className="dayuse-eyebrow">Day Use</p>
        <h2 id="dayuse-title">Um dia de cuidado, enquanto a família trabalha.</h2>
        <p className="dayuse-intro">
          Um dia repleto de atenção, acolhimento e atividades que promovem saúde,
          bem-estar e qualidade de vida.
        </p>
        <p className="dayuse-lead">Durante o dia, nossos idosos contam com:</p>
        <ul className="dayuse-list">
          {activities.map((activity) => (
            <li key={activity}>{activity}</li>
          ))}
        </ul>
        <p className="dayuse-closing">
          Mais do que um lugar para passar o dia, oferecemos momentos de convivência,
          estímulos, carinho e cuidados que fazem a diferença na saúde física e
          emocional de cada idoso.
        </p>
        <a className="text-link" href="#contato">
          Falar sobre o Day Use <ArrowIcon />
        </a>
      </div>
    </section>
  );
}
