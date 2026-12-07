import { AppLink } from './AppShell';
import { roleLabel } from './labels';
import { managerShortcuts } from './routes';
import type { Session } from './types';

export function HomePage({
  session,
  go,
  notice,
  residents = true,
}: {
  session: Session;
  go: (path: string) => void;
  notice: string | null;
  residents?: boolean;
}) {
  const firstName = session.name.split(' ')[0];
  const shortcuts = managerShortcuts(session.role);
  return (
    <>
      <h1 tabIndex={-1}>Olá, {firstName}</h1>
      <p>Perfil: {roleLabel[session.role]}</p>
      {notice && (
        <p className="form-notice" role="status">
          {notice}
        </p>
      )}
      <div className="app-actions">
        {residents && (
          <AppLink to="/app/residentes" go={go} className="button button-primary">
            Residentes
          </AppLink>
        )}
        <AppLink to="/app/senha" go={go} className="button button-outline">
          Alterar senha
        </AppLink>
      </div>
      {shortcuts.length > 0 && (
        <>
          <p className="app-section-label">Só gestor</p>
          <div className="app-actions">
            {shortcuts.map((route) => (
              <AppLink
                key={route.path}
                to={route.path}
                go={go}
                className="button button-outline"
              >
                {route.title}
              </AppLink>
            ))}
          </div>
        </>
      )}
    </>
  );
}
