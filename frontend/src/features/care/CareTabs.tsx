// Abas do módulo Cuidados (wireframe #care-catalog): Rotina e Residente ainda não existem.

import { AppLink } from '../access/AppLink';
import { CATALOG_PATH } from '../access/menu';

export function CareTabs({ go }: { go: (path: string) => void }) {
  return (
    <nav className="care-tabs" aria-label="Abas de cuidados">
      <span aria-disabled="true">
        Rotina
        <small>Em breve</small>
      </span>
      <span aria-disabled="true">
        Residente
        <small>Em breve</small>
      </span>
      <AppLink to={CATALOG_PATH} go={go} current>
        Cuidados
      </AppLink>
    </nav>
  );
}
