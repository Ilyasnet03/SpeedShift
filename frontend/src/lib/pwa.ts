import { useSyncExternalStore } from 'react';
import { trackInstall } from './analytics';

/** Événement non standard (Chrome, Edge, Samsung Internet) pour proposer l'installation. */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

type PwaState = {
  installEvent: BeforeInstallPromptEvent | null;
  installed: boolean;
  updateReady: boolean;
  online: boolean;
};

const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

let state: PwaState = { installEvent: null, installed: isStandalone(), updateReady: false, online: navigator.onLine };
let waitingWorker: ServiceWorker | null = null;
const listeners = new Set<() => void>();
const set = (patch: Partial<PwaState>) => {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
};

export function usePwa() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => state);
}

/** iPhone / iPad : pas d'invite automatique, il faut passer par « Partager → Sur l'écran d'accueil ». */
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export async function promptInstall() {
  const event = state.installEvent;
  if (!event) return 'unavailable' as const;
  await event.prompt();
  const { outcome } = await event.userChoice;
  trackInstall(outcome);
  set({ installEvent: null });
  return outcome;
}

/** Active la nouvelle version du service worker puis recharge la page une seule fois. */
export function applyUpdate() {
  if (!waitingWorker) return;
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
}

export function setupPwa() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    set({ installEvent: event as BeforeInstallPromptEvent });
  });
  window.addEventListener('appinstalled', () => {
    trackInstall('installed');
    set({ installed: true, installEvent: null });
  });
  window.addEventListener('online', () => set({ online: true }));
  window.addEventListener('offline', () => set({ online: false }));

  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;

  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then((registration) => {
      const watch = (worker: ServiceWorker | null) => {
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          // « installed » alors qu'une version contrôle déjà la page = mise à jour prête.
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            waitingWorker = worker;
            set({ updateReady: true });
          }
        });
      };
      if (registration.waiting && navigator.serviceWorker.controller) {
        waitingWorker = registration.waiting;
        set({ updateReady: true });
      }
      watch(registration.installing);
      registration.addEventListener('updatefound', () => watch(registration.installing));
      // Vérifie régulièrement s'il existe une nouvelle version (appli laissée ouverte).
      window.setInterval(() => void registration.update().catch(() => undefined), 60 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void registration.update().catch(() => undefined);
      });
    }).catch(() => undefined);
  });
}
