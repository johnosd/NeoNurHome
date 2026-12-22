// Histórico de um material (018, FR-005): cadastro, alterações (antes → depois) e disponibilidade,
// o mais recente primeiro. Só leitura.

import { useEffect, useState } from 'react';
import { ActionDialog } from '../care/ActionDialog';
import { suppliesApi } from './api';
import { brl, moment } from './format';
import { failureMessage } from './messages';
import type { ItemEvent, ItemView } from './types';

const LABEL: Record<string, string> = {
  name: 'Nome',
  code: 'Código',
  category: 'Categoria',
  unit: 'Unidade',
  priceCents: 'Preço',
};

function value(key: string, raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return 'sem código';
  if (key === 'priceCents' && typeof raw === 'number') return brl(raw);
  return String(raw);
}

/** Uma linha do histórico em português, sem jargão. */
export function eventText(event: ItemEvent): string {
  const by = event.by.name;
  if (event.type === 'supply_item_created') return `Cadastrado por ${by}`;
  if (event.type === 'supply_item_activated') return `Voltou a ficar disponível · ${by}`;
  if (event.type === 'supply_item_deactivated') return `Ficou indisponível · ${by}`;
  const parts = Object.entries(event.changes ?? {})
    .filter(([key]) => key in LABEL)
    .map(([key, change]) => `${LABEL[key]}: ${value(key, change.before)} → ${value(key, change.after)}`);
  return `Alterado por ${by}${parts.length ? `: ${parts.join('; ')}` : ''}`;
}

export function ItemHistoryDialog({ item, onClose }: { item: ItemView; onClose: () => void }) {
  const [events, setEvents] = useState<ItemEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    suppliesApi
      .history(item.id)
      .then(({ events: found }) => alive && setEvents(found))
      .catch((failure) => alive && setError(failureMessage(failure)));
    return () => {
      alive = false;
    };
  }, [item.id]);

  return (
    <ActionDialog title={`Histórico · ${item.name}`} error={error} onClose={onClose}>
      {!events && !error && <p role="status">Carregando o histórico…</p>}
      {events && (
        <ul className="sp-hist">
          {events.map((event) => (
            <li key={`${event.type}-${event.at}-${eventText(event)}`}>
              <time>{moment(event.at)}</time>
              <span>{eventText(event)}</span>
            </li>
          ))}
        </ul>
      )}
    </ActionDialog>
  );
}
