

export type Period = 'today' | 'last7' | 'last30' | 'last90' | 'month' | 'year' | 'custom';

export const localDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const periodRange = (period: Period, customFrom: string, customTo: string) => {
  const now = new Date();
  const today = localDay(now);
  if (period === 'today') return { from: today, to: today };
  const lastDays: Partial<Record<Period, number>> = { last7: 7, last30: 30, last90: 90 };
  const span = lastDays[period];
  if (span) {
    const start = new Date(now);
    start.setDate(start.getDate() - (span - 1));
    return { from: localDay(start), to: today };
  }
  if (period === 'month') return { from: localDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: today };
  if (period === 'year') return { from: `${now.getFullYear()}-01-01`, to: today };
  return { from: customFrom || today, to: customTo || today };
};

export const formatDuration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60) return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
  return minutes > 0 ? `${minutes} min ${String(seconds % 60).padStart(2, '0')} s` : `${seconds} s`;
};

/** Libellé lisible d'un chemin de page (« /listing/12 » → « Fiche annonce »). */
export const pageLabel = (path: string) => {
  const clean = path.split('?')[0].replace(/\/+$/, '') || '/';
  const exact: Record<string, string> = {
    '/': 'Accueil',
    '/catalog': 'Catalogue',
    '/accueil': 'Page d’accueil',
    '/location': 'Location',
    '/sell': 'Publier une annonce',
    '/login': 'Connexion / inscription',
    '/account': 'Mon compte',
    '/favorites': 'Favoris',
    '/my-listings': 'Mes annonces',
    '/messages': 'Messagerie',
    '/compare': 'Comparateur',
    '/about': 'À propos',
    '/contact': 'Contact',
    '/safety': 'Sécurité',
    '/admin': 'Administration',
    '/notifications': 'Notifications',
    '/subscription': 'Abonnement',
    '/agence': 'Espace agence',
    '/cgu': 'CGU',
    '/confidentialite': 'Confidentialité',
    '/mentions-legales': 'Mentions légales'
  };
  if (exact[clean]) return exact[clean];
  if (/^\/listing\/[^/]+\/edit$/.test(clean)) return 'Modifier une annonce';
  if (clean.startsWith('/listing/')) return 'Fiche annonce';
  if (clean.startsWith('/location/agence/')) return 'Vitrine d’agence';
  if (clean.startsWith('/boutique/')) return 'Boutique vendeur';
  if (clean.startsWith('/messages/')) return 'Conversation';
  return clean;
};

/** Type d'appareil déduit du User-Agent (approximation). */
export const deviceFromUserAgent = (userAgent: string | null) => {
  const ua = (userAgent ?? '').toLowerCase();
  if (!ua) return 'Inconnu';
  if (/bot|crawler|spider|headless|lighthouse/.test(ua)) return 'Robot';
  if (/ipad|tablet|(android(?!.*mobile))/.test(ua)) return 'Tablette';
  if (/mobi|iphone|android/.test(ua)) return 'Mobile';
  return 'Ordinateur';
};

/** Toutes les dates (AAAA-MM-JJ) entre deux bornes incluses. */
export const daysBetween = (from: string, to: string) => {
  const days: string[] = [];
  const cursor = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  while (cursor <= end && days.length < 400) {
    days.push(localDay(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
};

export const shiftDay = (day: string, delta: number) => {
  const date = new Date(`${day}T00:00:00`);
  date.setDate(date.getDate() + delta);
  return localDay(date);
};
