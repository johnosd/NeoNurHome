// Regras em .sdd/specs/003-landing-seo-conversao/logic/consent-measurement.md (ADR-008).

export type ConsentChoice = 'granted' | 'denied';

export const CONSENT_MAX_AGE_DAYS = 183; // 6 meses (FR-012)
export const CONSENT_STORAGE_KEY = 'belotti-consent-v1';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Armazenamento do navegador, ou null quando indisponível (modo privado restrito). */
export function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Escolha válida, ou null se ausente, expirada, no futuro, ilegível ou sem armazenamento. */
export function readConsent(
  storage: Pick<Storage, 'getItem'> | null,
  now: Date,
): ConsentChoice | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const { choice, at } = value as { choice?: unknown; at?: unknown };
    if (choice !== 'granted' && choice !== 'denied') return null;
    if (typeof at !== 'string') return null;
    const saved = Date.parse(at);
    if (Number.isNaN(saved)) return null;
    const age = now.getTime() - saved;
    if (age < 0 || age > CONSENT_MAX_AGE_DAYS * DAY_MS) return null;
    return choice;
  } catch {
    return null;
  }
}

/** Persiste a escolha com a data; falha de armazenamento é silenciosa. */
export function writeConsent(
  storage: Pick<Storage, 'setItem'> | null,
  choice: ConsentChoice,
  now: Date,
): void {
  if (!storage) return;
  try {
    storage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({ choice, at: now.toISOString() }),
    );
  } catch {
    // Sem persistência o aviso volta na próxima visita; nada é medido sem aceite.
  }
}
