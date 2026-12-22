// Usos de um dia do fechamento (018, US3, print 07): residente, material, quantidade, período, autor
// e valor, na ordem da hora. Respeita os mesmos filtros do fechamento. Só leitura.

import { useEffect, useState } from 'react';
import { ActionDialog } from '../care/ActionDialog';
import { suppliesApi } from './api';
import { brl, PERIOD_LABEL } from './format';
import { failureMessage } from './messages';
import type { ClosingFilters, UseView } from './types';

export function DayDialog({
  date,
  filters,
  onClose,
}: {
  date: string;
  filters: ClosingFilters;
  onClose: () => void;
}) {
  const [uses, setUses] = useState<UseView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    suppliesApi
      .closingDay(date, filters)
      .then((found) => alive && setUses(found.uses))
      .catch((failure) => alive && setError(failureMessage(failure)));
    return () => {
      alive = false;
    };
  }, [date, filters]);

  return (
    <ActionDialog title={`Usos de ${date.slice(8, 10)}/${date.slice(5, 7)}`} error={error} onClose={onClose}>
      {!uses && !error && <p role="status">Carregando os usos…</p>}
      {uses && uses.length === 0 && <p className="sp-hint">Nenhum uso neste dia.</p>}
      {uses && uses.length > 0 && (
        <ul className="sp-uses">
          {uses.map((use) => (
            <li key={use.id}>
              <span className="sp-uses-t">{use.usedAt.slice(11, 16)}</span>
              <span className="sp-uses-w">
                <strong>
                  {use.residentName} · {use.item.name} · {use.quantity}
                </strong>
                <small>
                  {PERIOD_LABEL[use.period]} · por {use.by.name}
                  {use.corrected && ' · corrigido'}
                </small>
              </span>
              {use.valueCents !== undefined && <span>{brl(use.valueCents)}</span>}
            </li>
          ))}
        </ul>
      )}
    </ActionDialog>
  );
}
