// Espelho do vínculo de aceite de backend/app/release_gate.py (002-deploy-landing, FR-006).
// Só para scripts Node: não importar em src/, que é empacotado para o navegador.
import { createHash } from 'node:crypto';

export const APPROVAL_BINDING_KEY = 'site-sha256';

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map((key) => [key, canonical(record[key])]),
    );
  }
  return value;
}

/** SHA-256 hexadecimal do objeto `site` cru em JSON canônico (igual ao Python). */
export function siteDigest(site: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(canonical(site)), 'utf8')
    .digest('hex');
}

/** O texto do aceite contém `site-sha256: <hash>` igual ao conteúdo conferido. */
export function approvalMatchesSite(approvalText: string, site: unknown): boolean {
  // \r tolerado: o Node não normaliza CRLF ao ler (o Python normaliza).
  const match = /^site-sha256:[ \t]*([0-9a-f]{64})[ \t\r]*$/m.exec(approvalText);
  return match?.[1] === siteDigest(site);
}
