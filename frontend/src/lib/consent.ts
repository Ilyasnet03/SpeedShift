/**
 * Consentement à la mesure d'audience Google Analytics, conservé dans le navigateur.
 * Tant que l'utilisateur n'a pas accepté, Google Analytics n'est pas chargé.
 */
const STORAGE_KEY = 'speedshift-consent';
const CHANGE_EVENT = 'speedshift-consent-change';
/** À incrémenter si la liste des traceurs change : le bandeau est alors reproposé. */
const CONSENT_VERSION = 1;

export type Consent = { analytics: boolean; version: number; decidedAt: string };

export function getConsent(): Consent | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Consent;
    return parsed.version === CONSENT_VERSION && typeof parsed.analytics === 'boolean' ? parsed : null;
  } catch {
    return null;
  }
}

export function setConsent(analytics: boolean) {
  const consent: Consent = { analytics, version: CONSENT_VERSION, decidedAt: new Date().toISOString() };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(consent));
  } catch {
    // Stockage indisponible (navigation privée stricte) : le choix vaut pour cette visite seulement.
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: consent }));
}

/** Rouvre le bandeau (lien « Gérer les cookies » du pied de page). */
export function reopenConsent() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignoré
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: null }));
}

export function onConsentChange(listener: (consent: Consent | null) => void) {
  const handler = (event: Event) => listener((event as CustomEvent<Consent | null>).detail);
  window.addEventListener(CHANGE_EVENT, handler);
  return () => window.removeEventListener(CHANGE_EVENT, handler);
}
