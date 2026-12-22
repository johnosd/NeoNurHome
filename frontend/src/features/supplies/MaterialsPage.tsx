// Menu "Materiais" (018), só gestor e enfermeiro: abas "Fechamento do mês" (`/app/materiais`) e
// "Cadastro" (`/app/materiais/cadastro`), como no protótipo aprovado (.docs/prototipos/insumos/).

import { useState } from 'react';
import { AppLink } from '../access/AppLink';
import { APP_ICON, AppIcon } from '../access/icons';
import { MATERIALS_ITEMS_PATH, MATERIALS_PATH } from '../access/menu';
import { useMobile } from '../residents/mobile';
import { ClosingView } from './ClosingView';
import { ItemsView } from './ItemsView';
import '../../styles/care.css';
import '../../styles/supplies.css';

export function MaterialsPage({
  view,
  go,
}: {
  view: 'closing' | 'items';
  go: (path: string) => void;
}) {
  const mobile = useMobile();
  const [creating, setCreating] = useState(false);

  return (
    <div className="care sp">
      <div className="sp-head">
        <h1 tabIndex={-1}>Materiais</h1>
        {view === 'items' && !mobile && (
          <button type="button" className="care-btn is-primary" onClick={() => setCreating(true)}>
            <AppIcon d={APP_ICON.plus} />
            Cadastrar material
          </button>
        )}
      </div>
      <nav className="sp-tabs" aria-label="Materiais">
        <AppLink to={MATERIALS_PATH} go={go} current={view === 'closing'}>
          Fechamento do mês
        </AppLink>
        <AppLink to={MATERIALS_ITEMS_PATH} go={go} current={view === 'items'}>
          Cadastro
        </AppLink>
      </nav>
      {view === 'items' ? (
        <ItemsView creating={creating} onCreatingChange={setCreating} />
      ) : (
        <ClosingView />
      )}
    </div>
  );
}
