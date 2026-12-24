import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/*
 * Position de défilement mémorisée par page de l'historique.
 *
 * Au retour arrière (POP), le navigateur ne peut pas remettre la position tout seul :
 * le catalogue se réaffiche après coup et la page est encore trop courte à ce moment-là.
 * On remet donc la position nous-mêmes, en réessayant le temps que les annonces
 * (et les pages suivantes du défilement infini) soient de nouveau affichées.
 */

const STORAGE_KEY = 'speedshift-scroll';
const LAST_LISTING_KEY = 'speedshift-last-listing';
const MAX_ENTRIES = 60;
const RESTORE_TIMEOUT_MS = 4000;

type Saved = Record<string, number>;

function readAll(): Saved {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}') as Saved;
  } catch {
    return {};
  }
}

function save(key: string, y: number) {
  try {
    const all = readAll();
    delete all[key];
    all[key] = Math.round(y);
    const keys = Object.keys(all);
    keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES)).forEach((old) => delete all[old]);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Stockage indisponible : la position ne sera simplement pas restaurée.
  }
}

/** Retient l'annonce ouverte depuis une liste, pour la remettre à l'écran au retour. */
export function rememberOpenedListing(id: number | string) {
  try { sessionStorage.setItem(LAST_LISTING_KEY, String(id)); } catch { /* ignoré */ }
}

export function useScrollRestoration() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const keyRef = useRef(location.key);

  // Le navigateur ne doit pas remonter/descendre de lui-même au retour : c'est géré ici.
  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
  }, []);

  // Clé mise à jour avant tout événement de défilement de la nouvelle page (sinon la position
  // « écrasée » de l'ancienne page, raccourcie au changement, serait enregistrée sous la mauvaise clé).
  useLayoutEffect(() => { keyRef.current = location.key; }, [location.key]);

  // Mémorise la position en continu pour la page courante.
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => { frame = 0; save(keyRef.current, window.scrollY); });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [location.key]);

  // Retour arrière : remet la position, en attendant que le contenu soit assez long.
  useLayoutEffect(() => {
    if (navigationType !== 'POP') return;
    const target = readAll()[location.key];
    if (!target) return;
    let cancelled = false;
    const cancel = () => { cancelled = true; };
    // Si l'utilisateur fait défiler lui-même, on le laisse faire.
    window.addEventListener('wheel', cancel, { passive: true, once: true });
    window.addEventListener('touchstart', cancel, { passive: true, once: true });
    window.addEventListener('keydown', cancel, { once: true });
    const started = performance.now();
    let frame = 0;
    const attempt = () => {
      if (cancelled) return;
      const reachable = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo({ top: Math.min(target, Math.max(0, reachable)), left: 0, behavior: 'instant' as ScrollBehavior });
      const done = reachable >= target && Math.abs(window.scrollY - target) < 2;
      if (done || performance.now() - started > RESTORE_TIMEOUT_MS) {
        revealLastListing();
        return;
      }
      frame = window.requestAnimationFrame(attempt);
    };
    attempt();
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener('wheel', cancel);
      window.removeEventListener('touchstart', cancel);
      window.removeEventListener('keydown', cancel);
    };
  }, [location.key, navigationType]);
}

/** Filet de sécurité : si la mise en page a bougé, l'annonce consultée reste visible. */
function revealLastListing() {
  let id: string | null = null;
  try { id = sessionStorage.getItem(LAST_LISTING_KEY); sessionStorage.removeItem(LAST_LISTING_KEY); } catch { return; }
  if (!id) return;
  const card = document.querySelector(`[data-listing-id="${CSS.escape(id)}"]`);
  if (!card) return;
  const box = card.getBoundingClientRect();
  const hiddenByHeader = box.top < 72;
  const hiddenBelow = box.bottom > window.innerHeight - 96;
  if (hiddenByHeader || hiddenBelow) card.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
}
