// Histórico de versões de um modelo (010, FR-031, logic/editor.md §5): da mais recente à mais
// antiga, com quem salvou, quando e o que mudou. "Ver campos desta versão" busca a versão sob
// demanda. Qualquer perfil consulta; nada aqui altera o modelo.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppLink } from '../access/AppLink';
import { AppIcon } from '../access/icons';
import { CATALOG_PATH } from '../access/menu';
import { handleUnauthenticated } from '../access/useSession';
import { formatDateTime } from '../residents/format';
import { CareApiError, careApi } from './api';
import { FieldSummaryList } from './FieldSummaryList';
import { summaryText } from './format';
import { CARE_ICON } from './icons';
import { actionMessage } from './messages';
import type { Definition, Template, VersionView } from './types';
import '../../styles/care.css';

type State =
  | { status: 'loading' }
  | { status: 'ready'; template: Template; versions: VersionView[] }
  | { status: 'error'; message: string };

type Fields = Record<number, Definition | 'loading' | 'error'>;

export function TemplateHistoryPage({ id, go }: { id: string; go: (path: string) => void }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [fields, setFields] = useState<Fields>({});
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const [{ template }, { versions }] = await Promise.all([
        careApi.get(id),
        careApi.versions(id),
      ]);
      if (alive.current) setState({ status: 'ready', template, versions });
    } catch (error) {
      if (!alive.current || handleUnauthenticated(error)) return;
      setState({
        status: 'error',
        message:
          error instanceof CareApiError && error.code === 'not-found'
            ? 'Este cuidado não existe mais.'
            : actionMessage(error),
      });
    }
  }, [id]);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  async function showFields(number: number) {
    if (fields[number] && fields[number] !== 'error') return;
    setFields((old) => ({ ...old, [number]: 'loading' }));
    try {
      const { version } = await careApi.version(id, number);
      if (alive.current && version.definition) {
        setFields((old) => ({ ...old, [number]: version.definition as Definition }));
      }
    } catch (error) {
      if (!alive.current || handleUnauthenticated(error)) return;
      setFields((old) => ({ ...old, [number]: 'error' }));
    }
  }

  const back = (
    <AppLink to={CATALOG_PATH} go={go} className="care-back">
      <AppIcon d={CARE_ICON.back} />
      Cuidados
    </AppLink>
  );

  if (state.status !== 'ready') {
    return (
      <div className="care">
        {back}
        <h1 tabIndex={-1}>Histórico</h1>
        {state.status === 'loading' ? (
          <p role="status">Carregando o histórico…</p>
        ) : (
          <>
            <p role="alert">{state.message}</p>
            <button
              type="button"
              className="care-btn"
              onClick={() => {
                setState({ status: 'loading' });
                void load();
              }}
            >
              Tentar novamente
            </button>
          </>
        )}
      </div>
    );
  }

  const { template, versions } = state;
  return (
    <div className="care">
      {back}
      <h1 tabIndex={-1}>Histórico</h1>
      <p className="care-lead care-sub">
        {template.name} · versões guardadas, da mais recente à mais antiga.
      </p>
      <ol className="care-vlist">
        {versions.map((version) => {
          const loaded = fields[version.number];
          return (
            <li key={version.number}>
              <div className="care-vrow">
                <h2>
                  Versão {version.number}
                  {version.number === template.version && (
                    <>
                      {' '}
                      <span className="care-pill">atual</span>
                    </>
                  )}
                </h2>
                <span className="care-vwho">
                  {version.actorName} · {formatDateTime(version.at)}
                </span>
              </div>
              <p className="care-vsum">{summaryText(version.summary)}</p>
              <details
                className="care-fields"
                onToggle={(event) => {
                  if (event.currentTarget.open) void showFields(version.number);
                }}
              >
                <summary>Ver campos desta versão</summary>
                {loaded === 'loading' && <p role="status">Carregando os campos…</p>}
                {loaded === 'error' && (
                  <p role="alert">Não foi possível carregar os campos desta versão.</p>
                )}
                {loaded && loaded !== 'loading' && loaded !== 'error' && (
                  <FieldSummaryList fields={loaded.fields} />
                )}
              </details>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
