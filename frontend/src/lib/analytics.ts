type GtagWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };

const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined;
let ready = false;

export function initAnalytics() {
  if (ready || !measurementId || !import.meta.env.PROD) return;
  const w = window as GtagWindow;
  w.dataLayer = w.dataLayer || [];
  w.gtag = function () { w.dataLayer!.push(arguments); };
  w.gtag('js', new Date());
  // Les pages vues sont envoyées manuellement car l'application est une SPA
  w.gtag('config', measurementId, { send_page_view: false });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  document.head.appendChild(script);
  ready = true;
}

export function trackPageView(path: string) {
  const w = window as GtagWindow;
  if (!ready || !w.gtag) return;
  w.gtag('event', 'page_view', { page_path: path, page_location: window.location.href, page_title: document.title });
}

export function trackEvent(name: string, params: Record<string, unknown> = {}) {
  const w = window as GtagWindow;
  if (ready && w.gtag) w.gtag('event', name, params);
}

export function isAnalyticsLoaded() {
  return ready;
}
