// Perfis de acesso (009): hoje só a visibilidade dos campos (006, D5 aprovado); só o gestor.
// Cada caixa salva na hora.

import { useEffect, useState } from 'react';
import { ConfigTabs } from '../access/ConfigTabs';
import { newRequestId, residentsApi } from './api';
import { SECTIONS } from './catalog';
import { formatDateTime } from './format';
import type { VisibilityState } from './types';

const ROLES = [
  ['enfermeiro', 'Enfermeiro'],
  ['cuidador', 'Cuidador'],
] as const;

export function VisibilityPage({
  go,
  careOn = false,
}: {
  go: (path: string) => void;
  careOn?: boolean;
}) {
  const [state, setState] = useState<VisibilityState | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    residentsApi
      .visibility()
      .then(setState)
      .catch(() => setError('Não foi possível carregar a configuração.'));
  }, []);

  async function toggle(role: string, item: string, visible: boolean, label: string) {
    const key = `${role}.${item}`;
    setBusy(key);
    setStatus('');
    setError(null);
    try {
      setState(await residentsApi.setVisibility(newRequestId(), role, item, visible));
      setStatus(`Salvo: ${label} ${visible ? 'visível' : 'oculto'} para ${role === 'enfermeiro' ? 'Enfermeiro' : 'Cuidador'}.`);
    } catch {
      setError('Não foi possível salvar. Nada foi alterado; tente de novo.');
    } finally {
      setBusy(null);
    }
  }

  const itemLabel = (key: string) => state?.items.find((item) => item.key === key)?.label ?? key;

  return (
    <div className="rs-page rs-visibility-page">
      <h1 tabIndex={-1}>Perfis de acesso</h1>
      <ConfigTabs current="/app/equipe/visibilidade" go={go} careOn={careOn} />
      <header className="rs-heading">
        <div>
          <h2>Visibilidade dos campos</h2>
          <p className="access-lead">
            O gestor sempre vê tudo. Desmarque para ocultar o campo do perfil: ele aparece como
            *********** e o valor não é enviado.
          </p>
        </div>
      </header>
      {error && (
        <p className="form-alert" role="alert">
          {error}
        </p>
      )}
      <p className="visually-hidden" role="status" aria-live="polite">
        {status}
      </p>
      {!state && !error && <p role="status">Carregando…</p>}
      {state && (
        // Em telas estreitas a tabela rola no próprio quadro, sem arrastar a página.
        <div className="table-scroll">
          <table className="rs-visibility">
            <thead>
              <tr>
                <th scope="col">Campo</th>
                {ROLES.map(([role, label]) => (
                  <th key={role} scope="col" className="rs-c">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            {SECTIONS.map(([section, title]) => {
              const items = state.items.filter((item) => item.section === section);
              if (!items.length) return null;
              return (
                <tbody key={section}>
                  <tr className="rs-visibility-section">
                    <th scope="rowgroup" colSpan={3}>
                      {title}
                    </th>
                  </tr>
                  {items.map((item) => {
                    const label = item.key === 'cpf' ? 'CPF (residente e responsáveis)' : item.label;
                    return (
                      <tr key={item.key}>
                        <th scope="row">{label}</th>
                        {ROLES.map(([role, roleLabel]) => {
                          const visible = !state.hidden[role].includes(item.key);
                          return (
                            <td key={role} className="rs-c">
                              <input
                                type="checkbox"
                                checked={visible}
                                disabled={busy === `${role}.${item.key}`}
                                aria-label={`${label} — ${roleLabel}`}
                                onChange={(event) => void toggle(role, item.key, event.target.checked, label)}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              );
            })}
          </table>
        </div>
      )}
      {state && (
        <section aria-labelledby="rs-visibility-changes">
          <h2 id="rs-visibility-changes">Últimas alterações</h2>
          {state.changes.length === 0 ? (
            <p className="rs-empty">Nenhuma alteração ainda.</p>
          ) : (
            <ul className="rs-history">
              {state.changes.map((change) => (
                <li key={`${change.at}-${change.role}-${change.item}`}>
                  <span className="hint">{formatDateTime(change.at)}</span> · <strong>{change.actor.name}</strong> ·{' '}
                  {itemLabel(change.item)} ficou {change.visible ? 'visível' : 'oculto'} para{' '}
                  {change.role === 'enfermeiro' ? 'Enfermeiro' : 'Cuidador'}
                </li>
              ))}
            </ul>
          )}
          <p className="hint">Nome completo e foto de identificação estão sempre visíveis.</p>
        </section>
      )}
    </div>
  );
}
