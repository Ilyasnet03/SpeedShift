import { useSyncExternalStore } from 'react';
import { getPushKey, subscribePush, unsubscribePush } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useLangStore } from './i18n';

/**
 * Notifications de nouveaux messages (Web Push) : le serveur prévient le navigateur, même site fermé.
 * Le service worker (public/sw.js) les affiche ; il n'est installé que sur le site compilé.
 */
const STORAGE_KEY = 'speedshift-push';
/** On réenregistre de temps en temps, au cas où le serveur aurait oublié ce navigateur. */
const REFRESH_MS = 7 * 86_400_000;

const supported = () => import.meta.env.PROD && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

let publicKey: string | null = null;
let keyRequest: Promise<void> | null = null;
const listeners = new Set<() => void>();

function loadKey() {
  keyRequest ??= getPushKey().then((key) => {
    publicKey = key.publicKey;
    listeners.forEach((listener) => listener());
  }).catch(() => { keyRequest = null; });
  return keyRequest;
}

/** Vrai quand ce navigateur et le serveur peuvent envoyer des notifications. */
export function usePushAvailable() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => publicKey !== null);
}

const toBytes = (value: string) => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
const toBase64Url = (value: ArrayBuffer | null) => btoa(String.fromCharCode(...new Uint8Array(value ?? new ArrayBuffer(0)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

type Saved = { endpoint: string; email: string; lang: string; at: number };
const readSaved = (): Saved | null => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    return null;
  }
};

// Une opération à la fois : une déconnexion suivie d'une reconnexion ne doit pas se croiser.
let queue: Promise<void> = Promise.resolve();
const enqueue = (task: () => Promise<void>) => {
  queue = queue.then(task).catch((error: unknown) => console.error('Notifications de messages indisponibles', error));
  return queue;
};

/** Abonne ce navigateur au compte connecté si l'utilisateur a déjà accepté les notifications. */
export function syncPush() {
  if (!supported() || !useAuthStore.getState().user) return Promise.resolve();
  return enqueue(async () => {
    await loadKey();
    const user = useAuthStore.getState().user;
    if (!user || !publicKey || Notification.permission !== 'granted') return;
    const manager = (await navigator.serviceWorker.ready).pushManager;
    let subscription = await manager.getSubscription();
    // Clé du serveur changée : l'ancien abonnement ne recevrait plus rien.
    if (subscription && toBase64Url(subscription.options.applicationServerKey) !== publicKey) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await manager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) });
    const lang = useLangStore.getState().lang;
    const saved = readSaved();
    if (saved?.endpoint === subscription.endpoint && saved.email === user.email && saved.lang === lang && Date.now() - saved.at < REFRESH_MS) return;
    if (useAuthStore.getState().user?.email !== user.email) return;
    await subscribePush({
      endpoint: subscription.endpoint,
      p256dh: toBase64Url(subscription.getKey('p256dh')),
      auth: toBase64Url(subscription.getKey('auth')),
      lang
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ endpoint: subscription.endpoint, email: user.email, lang, at: Date.now() } satisfies Saved));
  });
}

/** Demande l'autorisation (à appeler depuis un clic) puis abonne ce navigateur. */
export async function enableMessageNotifications(): Promise<NotificationPermission | 'unsupported'> {
  if (!('Notification' in window)) return 'unsupported';
  // Rien à demander si le serveur ne peut pas envoyer de notifications.
  if (Notification.permission === 'default' && publicKey) await Notification.requestPermission();
  void syncPush();
  return Notification.permission;
}

// Déconnexion : ce navigateur ne doit plus afficher les messages du compte (appareil partagé).
useAuthStore.subscribe((state, previous) => {
  if (!previous.user || state.user || !supported()) return;
  const token = previous.user.token;
  localStorage.removeItem(STORAGE_KEY);
  void enqueue(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!registration || !subscription) return;
    await subscription.unsubscribe();
    (await registration.getNotifications()).forEach((notification) => notification.close());
    await unsubscribePush(subscription.endpoint, token);
  });
});
