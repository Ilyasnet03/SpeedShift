type GtagWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };

const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined;
let ready = false;
let lastPagePath: string | null = null;

/**
 * Charge GA4. Appelé uniquement après consentement aux cookies de mesure.
 * Consent Mode v2 : mesure d'audience autorisée, publicité explicitement refusée.
 */
export function initAnalytics() {
  if (ready || !measurementId || !import.meta.env.PROD) return;
  const w = window as GtagWindow;
  w.dataLayer = w.dataLayer || [];
  w.gtag = function () { w.dataLayer!.push(arguments); };
  w.gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied'
  });
  w.gtag('js', new Date());
  // Les pages vues sont envoyées manuellement car l'application est une SPA
  w.gtag('config', measurementId, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    currency: 'MAD',
    // Écran installé (PWA) ou navigateur : utile pour suivre l'adoption de l'appli.
    app_display_mode: window.matchMedia('(display-mode: standalone)').matches ? 'standalone' : 'browser'
  });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  document.head.appendChild(script);
  ready = true;
}

/** Page vue (SPA). Ignore les doublons d'une même URL. */
export function trackPageView(path: string) {
  const w = window as GtagWindow;
  if (!ready || !w.gtag || path === lastPagePath) return;
  lastPagePath = path;
  w.gtag('event', 'page_view', { page_path: path, page_location: window.location.href, page_title: document.title });
}

export function trackEvent(name: string, params: Record<string, unknown> = {}) {
  const w = window as GtagWindow;
  if (ready && w.gtag) w.gtag('event', name, params);
}

export function isAnalyticsLoaded() {
  return ready;
}

/* Événements recommandés GA4 : ils alimentent directement les rapports standards. */

type ListingLike = { id: number | string; title?: string | null; category?: string | null; brand?: string | null; city?: string | null; price?: number | string | null };

const item = (listing: ListingLike) => ({
  item_id: String(listing.id),
  item_name: listing.title ?? undefined,
  item_category: listing.category ?? undefined,
  item_brand: listing.brand ?? undefined,
  location_id: listing.city ?? undefined,
  price: listing.price == null ? undefined : Number(listing.price)
});

export const trackSearch = (term: string, extra: Record<string, unknown> = {}) => {
  if (term.trim()) trackEvent('search', { search_term: term.trim().slice(0, 100), ...extra });
};

export const trackCategory = (category: string) => trackEvent('select_content', { content_type: 'category', content_id: category || 'Toutes' });

export const trackViewListing = (listing: ListingLike) => trackEvent('view_item', {
  currency: 'MAD',
  value: listing.price == null ? undefined : Number(listing.price),
  items: [item(listing)]
});

export const trackFavorite = (listingId: number | string, added: boolean) =>
  trackEvent(added ? 'add_to_wishlist' : 'remove_from_wishlist', { items: [{ item_id: String(listingId) }] });

export const trackLogin = () => trackEvent('login', { method: 'email' });

export const trackPublishListing = (category?: string | null, edited = false) =>
  trackEvent(edited ? 'listing_update' : 'listing_publish', { item_category: category ?? undefined });

export const trackInstall = (outcome: string) => trackEvent('pwa_install', { outcome });
