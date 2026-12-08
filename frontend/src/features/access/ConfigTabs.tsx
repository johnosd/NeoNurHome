// Sub-navegação das telas de Configurações (009). Serve o trilho do tablet e o celular, onde os
// subitens da barra lateral não aparecem.

import { AppLink } from './AppLink';
import { type SettingsPath, settingsItems } from './menu';

export function ConfigTabs({
  current,
  go,
  residentsOn = true,
}: {
  current: SettingsPath;
  go: (path: string) => void;
  residentsOn?: boolean;
}) {
  return (
    <nav className="config-tabs" aria-label="Configurações">
      {settingsItems(residentsOn).map((item) => (
        <AppLink key={item.to} to={item.to} go={go} current={item.to === current}>
          {item.label}
        </AppLink>
      ))}
    </nav>
  );
}
