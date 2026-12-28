import { useAuthStore } from '../store/authStore';
import { trackEvent } from '../lib/analytics';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export class ApiError extends Error {
  /** serverMessage : texte rédigé par l'API (en français), absent pour les erreurs techniques. */
  constructor(public status: number, public serverMessage?: string) {
    super(serverMessage || `Erreur HTTP ${status}`);
  }
}

async function readServerMessage(response: Response): Promise<string | undefined> {
  try {
    const body = await response.json();
    return typeof body?.message === 'string' && body.message.trim() ? body.message : undefined;
  } catch {
    return undefined;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = useAuthStore.getState().user?.token;
  const needsAuthentication = !path.startsWith('/auth/');
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(needsAuthentication && token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    if (response.status === 401 && token) useAuthStore.getState().logout();
    throw new ApiError(response.status, await readServerMessage(response));
  }

  const text = await response.text();
  return text ? (JSON.parse(text) as T) : ({} as T);
}

export type AppNotification = {
  id: number;
  type: string;
  title: string;
  message: string;
  relatedListingId: number | null;
  link: string | null;
  read: boolean;
  createdAt: string;
  readAt: string | null;
};

export type PlanTier = 'PREMIUM' | 'PRO' | 'PRO_PLUS';
export type CurrentPlan = 'FREE' | PlanTier;
export type Billing = 'MONTHLY' | 'YEARLY' | 'TRIAL';

export type SubscriptionInfo = {
  isPremium: boolean;
  premiumUntil: string | null;
  pricePerMonth: number;
  /** Absents tant que l'API n'est pas redéployée. */
  currentPlan?: CurrentPlan;
  currentPlanUntil?: string | null;
  listingLimit?: number | null;
  activeListings?: number;
  benefits: string[];
};

export type DailyVisitorCount = {
  date: string;
  visitorCount: number;
  registeredVisitors: number;
  anonymousVisitors: number;
};
export type VisitorStats = {
  periodUniqueVisitors: number;
  allTimeUniqueVisitors: number;
  todayVisitors: number;
  thisMonthVisitors: number;
  dailyData: DailyVisitorCount[];
};

export const getNotifications = () => request<AppNotification[]>('/notifications');
export const getNotificationCount = () => request<{ unreadCount: number }>('/notifications/unread/count');
export const markNotificationRead = (id: number) => request<void>(`/notifications/${id}/read`, { method: 'PATCH' });
export const markAllNotificationsRead = () => request<void>('/notifications/read-all', { method: 'PATCH' });
export const deleteNotification = (id: number) => request<void>(`/notifications/${id}`, { method: 'DELETE' });
export type Profile = { email: string; firstName: string; lastName: string; phone: string | null };
export const getProfile = () => request<Profile>('/profile');
export const updateProfile = (profile: { firstName: string; lastName: string; phone: string }) =>
  request<Profile>('/profile', { method: 'PUT', body: JSON.stringify(profile) });
/** Invalide toutes les sessions du compte, sur tous les appareils (y compris celui-ci). */
export const revokeAllSessions = () => request<void>('/profile/sessions/revoke', { method: 'POST' });

/** Suppression définitive du compte (annonces, messages, favoris, alertes…), après confirmation du mot de passe. */
export const deleteMyAccount = (password: string) => request<void>('/profile', { method: 'DELETE', body: JSON.stringify({ password }) });

// ---------- Favoris du compte et alertes ----------

type FavoriteIds = { ids: number[] };
export const syncFavorites = (ids: number[]) => request<FavoriteIds>('/favorites/sync', { method: 'POST', body: JSON.stringify({ ids: ids.slice(0, 500) }) });
export const addFavoriteOnServer = (id: number) => request<FavoriteIds>(`/favorites/${id}`, { method: 'PUT' });
export const removeFavoriteOnServer = (id: number) => request<FavoriteIds>(`/favorites/${id}`, { method: 'DELETE' });

export type SavedSearch = {
  id: number;
  category: string | null;
  city: string | null;
  query: string | null;
  priceMin: number | null;
  priceMax: number | null;
  label: string;
  createdAt: string;
};
export type SavedSearchInput = { category?: string; city?: string; query?: string; priceMin?: number; priceMax?: number };
export const getSavedSearches = () => request<SavedSearch[]>('/saved-searches');
export const createSavedSearch = (input: SavedSearchInput) => request<SavedSearch>('/saved-searches', { method: 'POST', body: JSON.stringify(input) });
export const deleteSavedSearch = (id: number) => request<void>(`/saved-searches/${id}`, { method: 'DELETE' });
export const getSubscriptionInfo = () => request<SubscriptionInfo>('/subscriptions/info');
export const getVisitorStats = (days = 90) => request<VisitorStats>(`/admin/visitors/stats?days=${days}`);

export async function loginUser(email: string, password: string) {
  return request<any>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
}

export async function registerUser(payload: any) {
  return request<{ email: string; verificationRequired: boolean }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export type RentalAgency = {
  id: number;
  name: string;
  logo: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  description: string;
  /** Offre active de l'agence (null = Essentiel gratuit). */
  plan?: AgencyPlanTier | null;
  /** Véhicules disponibles (listes publiques uniquement). */
  activeVehicles?: number | null;
  /** Vitrine d'exemple affichée par l'application (jamais renvoyée par l'API). */
  demo?: boolean;
};

export type AgencyPlanTier = 'PRO' | 'PREMIUM';

export type RentalVehicle = {
  id: number;
  title: string;
  brand: string;
  model: string;
  year: number;
  category: string;
  dailyPrice: number;
  fuel: string;
  transmission: string;
  status: 'ACTIVE' | 'RENTED' | 'PAUSED';
  photos: string[];
  agency: RentalAgency;
};

export type RentalAgencyInput = Omit<RentalAgency, 'id' | 'plan' | 'activeVehicles' | 'demo'>;
export type RentalVehicleInput = Omit<RentalVehicle, 'id' | 'agency'>;

export function getRentalVehicles(filters: URLSearchParams) {
  return request<RentalVehicle[]>(`/public/rentals?${filters.toString()}`);
}

export function getRentalStore(id: string) {
  return request<{ agency: RentalAgency; vehicles: RentalVehicle[] }>(`/public/rental-agencies/${id}`);
}

export function getRentalAgencies() {
  return request<RentalAgency[]>('/public/rental-agencies');
}

export function getMyRentalAgency() {
  return request<RentalAgency>('/agency');
}

export function saveRentalAgency(agency: RentalAgencyInput) {
  return request<RentalAgency>('/agency', { method: 'PUT', body: JSON.stringify(agency) });
}

export function getMyRentalVehicles() {
  return request<RentalVehicle[]>('/agency/vehicles');
}

export type RentalQuota = { count: number; limit: number | null; plan: AgencyPlanTier | null; planUntil: string | null };
export function getMyRentalQuota() {
  return request<RentalQuota>('/agency/vehicle-quota');
}

export type RentalEventType = 'VIEW' | 'WHATSAPP' | 'CALL' | 'EMAIL';
/** Statistiques de l'agence : envoi silencieux, une erreur ne doit jamais gêner le visiteur. */
export function trackRentalEvent(vehicleId: number, type: RentalEventType) {
  return request<void>(`/public/rentals/${vehicleId}/events`, { method: 'POST', body: JSON.stringify({ type }) }).catch(() => undefined);
}

export type AgencyStats = {
  days: number; views: number; whatsapp: number; calls: number; emails: number;
  previousViews: number; previousContacts: number; detailed: boolean;
  dailyViews: { date: string; count: number }[];
  vehicles: { vehicleId: number; title: string; views: number; contacts: number }[];
};
export function getAgencyStats(days: number) {
  return request<AgencyStats>(`/agency/stats?days=${days}`);
}

export function requestAgencyPlan(plan: AgencyPlanTier, billing: Billing) {
  return request<void>('/agency/plan-request', { method: 'POST', body: JSON.stringify({ plan, billing }) });
}

export function setAdminAgencyPlan(userId: number, plan: AgencyPlanTier | null, days: number) {
  return request<void>(`/admin/agencies/${userId}/plan`, { method: 'PATCH', body: JSON.stringify({ plan, days }) });
}

export type AdminAgency = {
  userId: number;
  firstName: string;
  lastName: string;
  accountEmail: string;
  accountPhone: string | null;
  enabled: boolean;
  emailVerified: boolean;
  createdAt: string;
  vehicleLimit: number;
  store: RentalAgency | null;
  vehicles: { id: number; title: string; status: RentalVehicle['status']; dailyPrice: number }[];
  agencyPlan: AgencyPlanTier | null;
  agencyPlanUntil: string | null;
};

export function getAdminAgencies() {
  return request<AdminAgency[]>('/admin/agencies');
}

export function setAgencyVehicleLimit(userId: number, limit: number) {
  return request<void>(`/admin/agencies/${userId}/vehicle-limit`, { method: 'PATCH', body: JSON.stringify({ limit }) });
}

export function saveRentalVehicle(vehicle: RentalVehicleInput, id?: number) {
  return request<RentalVehicle>(id === undefined ? '/agency/vehicles' : `/agency/vehicles/${id}`, {
    method: id === undefined ? 'POST' : 'PUT', body: JSON.stringify(vehicle)
  });
}

export function deleteRentalVehicle(id: number) {
  return request<void>(`/agency/vehicles/${id}`, { method: 'DELETE' });
}

export async function verifyEmail(email: string, code: string) {
  return request<any>('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ email, code })
  });
}

export async function resendVerificationCode(email: string) {
  return request<any>('/auth/resend-code', {
    method: 'POST',
    body: JSON.stringify({ email })
  });
}

export async function requestPasswordReset(email: string) {
  return request<void>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email })
  });
}

export async function resetPassword(email: string, code: string, password: string) {
  return request<void>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ email, code, password })
  });
}

export async function getHome() {
  return request<any>('/home');
}

export type ListingFilters = {
  category?: string;
  city?: string;
  query?: string;
  sort?: string;
  /** Graine du tri « random » : même mélange d'une page à l'autre. */
  seed?: number;
  priceMin?: string;
  priceMax?: string;
  yearMin?: string;
  yearMax?: string;
  mileageMax?: string;
  fuel?: string;
  transmission?: string;
  availability?: string;
};

export type ListingPage<T = any> = {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  recentCount: number;
};

export const LISTINGS_PAGE_SIZE = 24;

/** Catalogue paginé : filtres, tri et pagination sont appliqués par l'API. */
export async function getListings(filters: ListingFilters = {}, page = 0, size = LISTINGS_PAGE_SIZE) {
  const params = new URLSearchParams();
  Object.entries({ sort: 'featured', ...filters }).forEach(([key, value]) => {
    if (value != null && String(value).trim() !== '') params.set(key, String(value).trim());
  });
  params.set('page', String(page));
  params.set('size', String(size));
  return request<ListingPage>(`/listings?${params.toString()}`);
}

/** Charge des annonces publiques précises (favoris), 100 au plus. */
export async function getListingsByIds(ids: number[]) {
  if (ids.length === 0) return [] as any[];
  const params = new URLSearchParams({ ids: ids.slice(0, 100).join(','), sort: 'newest', page: '0', size: '60' });
  const first = await request<ListingPage>(`/listings?${params.toString()}`);
  if (first.totalPages <= 1) return first.content;
  params.set('page', '1');
  const second = await request<ListingPage>(`/listings?${params.toString()}`);
  return [...first.content, ...second.content];
}

export async function getMyListings() {
  return request<AdminListing[]>('/listings/mine');
}

export async function getListing(id: number) {
  return request<any>(`/listings/${id}`);
}

/** Quota d'annonces boostées : slots null = toutes (Pro+), 0 = sans abonnement. */
export type BoostStatus = { plan: CurrentPlan; slots: number | null; used: number };
export const getBoostStatus = () => request<BoostStatus>('/subscriptions/boosts');
export const setSubscriptionBoost = (listingId: number, boosted: boolean) =>
  request<BoostStatus>(`/listings/${listingId}/subscription-boost`, { method: 'PUT', body: JSON.stringify({ boosted }) });
/** Autres annonces d'un vendeur abonné (vide si le vendeur n'a pas d'abonnement actif). */
export const getSubscriberListings = (sellerId: number, excludeId?: number, limit = 12) =>
  request<any[]>(`/public/sellers/${sellerId}/listings?${new URLSearchParams({ ...(excludeId ? { exclude: String(excludeId) } : {}), limit: String(limit) })}`);

export const getSimilarListings = (id: number) => request<any[]>(`/public/listings/${id}/similar`);

/** Rédaction par IA : enabled = configurée sur le serveur, allowed = compte Pro, Pro+ ou administrateur. */
export const getListingTextStatus = () => request<{ enabled: boolean; allowed: boolean }>('/ai/listing-text');
export type ListingTextInput = {
  title?: string; category?: string; brand?: string; model?: string; year?: number | null; mileage?: number | null;
  fuel?: string; transmission?: string; city?: string; notes?: string; photos: string[];
};
export type TextLanguage = 'FR' | 'AR' | 'DARIJA';
/** Une version vide n'a pas pu être écrite ; `price.comparables` vaut 0 quand le prix vient de l'IA. */
export type ListingText = {
  title: string; french: string; arabicTitle?: string; arabic: string; darija?: string;
  price?: { min: number; max: number; comparables: number } | null;
};
export const writeListingText = (input: ListingTextInput & { languages: TextLanguage[] }) =>
  request<ListingText>('/ai/listing-text', { method: 'POST', body: JSON.stringify(input) });

export async function deleteMyListing(id: number) {
  return request<void>(`/listings/${id}`, { method: 'DELETE' });
}

/** Retire l'annonce du site sans la supprimer : elle reste dans « Mes annonces › Archivées ». */
export async function archiveListing(id: number) {
  return request<any>(`/listings/${id}/archive`, { method: 'POST' });
}

/** Remet une annonce archivée par son vendeur dans son statut d'avant (en ligne, réservée ou vendue). */
export async function unarchiveListing(id: number) {
  return request<any>(`/listings/${id}/unarchive`, { method: 'POST' });
}

export async function updateListingStatus(id: number, status: 'PUBLISHED' | 'RESERVED' | 'SOLD') {
  return request<any>(`/listings/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
}

export async function uploadImage(blob: Blob): Promise<{ url: string; thumbnailUrl: string }> {
  const token = useAuthStore.getState().user?.token;
  const body = new FormData();
  body.append('file', blob, 'photo.jpg');
  const response = await fetch(`${API_BASE}/uploads`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body
  });
  if (response.status === 401) {
    useAuthStore.getState().logout();
    throw new Error('Votre session a expiré. Reconnectez-vous puis réessayez.');
  }
  if (response.status === 403) throw new Error('Envoi de la photo refusé. Réessayez avec une autre photo.');
  if (response.status === 400) throw new Error('Cette photo n’est pas supportée. Utilisez une image JPG, PNG ou WebP.');
  if (response.status === 413) throw new Error('Une photo est trop volumineuse.');
  if (!response.ok) throw new Error(`Échec de l’envoi d’une photo (erreur ${response.status}).`);
  return response.json();
}

const ASSET_ORIGIN = /^https?:\/\//.test(API_BASE) ? new URL(API_BASE).origin : '';

export function assetUrl(src: string) {
  return src.startsWith('/uploads/') ? `${ASSET_ORIGIN}${src}` : src;
}

export function thumbUrl(src: string) {
  if (src.includes('res.cloudinary.com') && src.includes('/image/upload/') && !src.includes('/image/upload/c_limit')) {
    return src.replace('/image/upload/', '/image/upload/c_limit,w_640,q_auto,f_auto/');
  }
  return assetUrl(src.startsWith('/uploads/') && !src.startsWith('/uploads/thumbs/') ? src.replace('/uploads/', '/uploads/thumbs/') : src);
}

export async function getPendingListings() {
  return request<any[]>('/admin/listings/pending');
}

export async function getAdminStats() {
  return request<AdminDashboardStats>('/admin/stats');
}

export async function getAdminUsers() {
  return request<AdminUser[]>('/admin/users');
}

export async function setAdminUserEnabled(id: number, enabled: boolean) {
  return request<AdminUser>(`/admin/users/${id}/enabled`, {
    method: 'PATCH',
    body: JSON.stringify({ enabled })
  });
}

export async function setAdminUserRole(id: number, role: 'CLIENT' | 'ADMIN') {
  return request<AdminUser>(`/admin/users/${id}/role`, {
    method: 'PATCH',
    body: JSON.stringify({ role })
  });
}

export async function setAdminUserPremium(id: number, premiumUntil: string | null) {
  return request<AdminUser>(`/admin/users/${id}/premium`, {
    method: 'PATCH', body: JSON.stringify({ active: premiumUntil !== null, premiumUntil })
  });
}

export async function setAdminUserPro(id: number, proUntil: string | null, plan?: 'PRO' | 'PRO_PLUS') {
  return request<AdminUser>(`/admin/users/${id}/pro`, {
    method: 'PATCH', body: JSON.stringify({ active: proUntil !== null, premiumUntil: proUntil, plan })
  });
}

export type ReferralInfo = { code: string; invited: number; rewarded: number; rewardDays: number };
export type DealerStoreInput = { name: string; logo: string; phone: string; city: string; address: string; description: string; slug?: string };
export type DealerStore = DealerStoreInput & { id: number; ownerId: number; slug: string };
export type ProStatus = {
  pro: boolean;
  proUntil: string | null;
  price: number;
  store: DealerStore | null;
  plan?: 'PRO' | 'PRO_PLUS';
  listingLimit?: number | null;
  activeListings?: number;
};
export type PublicStore = { store: DealerStore; pro: boolean; listings: any[] };

export type BoostDuration = 7 | 15 | 30;
export const requestListingBoost = ({ id, days }: { id: number; days: BoostDuration }) =>
  request<void>(`/listings/${id}/boost-request`, { method: 'POST', body: JSON.stringify({ days }) });
export const requestPlanSubscription = (plan: PlanTier, billing: Billing) =>
  request<void>('/pro/request', { method: 'POST', body: JSON.stringify({ plan, billing }) });
export type ListingOption = 'BUMP' | 'URGENT' | 'SHOWCASE';
export const requestListingOption = ({ id, option }: { id: number; option: ListingOption }) =>
  request<void>(`/listings/${id}/option-request`, { method: 'POST', body: JSON.stringify({ option }) });
/** days absent = durée par défaut de l'option ; 0 = retirer. */
export const setAdminListingOption = (id: number, option: ListingOption, days?: number) =>
  request<void>(`/admin/listings/${id}/options`, { method: 'PATCH', body: JSON.stringify({ option, days }) });
export type MonthReport = { month: string; label: string; views: number; whatsapp: number; calls: number; messages: number; contacts: number };
export const getProReport = () => request<{ current: MonthReport; previous: MonthReport }>('/pro/report');
export const setAdminListingBoost = (id: number, days: number) => request<void>(`/admin/listings/${id}/boost`, { method: 'PATCH', body: JSON.stringify({ days }) });
export type ActiveBoost = { id: number; title: string; sellerId: number | null; boostedUntil: string };
export type AdminListingStats = ListingStats & { realViews: number; viewMultiplier: number; adjustment: number };
export const getAdminListingStats = (id: number) => request<AdminListingStats>(`/admin/listings/${id}/stats`);
export const addAdminListingViews = (id: number, amount: number) =>
  request<void>(`/admin/listings/${id}/view-adjustments`, { method: 'POST', body: JSON.stringify({ amount }) });
export type ViewSchedule = { target: number; amount: number; added: number; startedAt: string; endsAt: string };
export const getAdminViewSchedule = (id: number) => request<{ schedule: ViewSchedule | null }>(`/admin/listings/${id}/view-schedule`);
export const setAdminViewSchedule = (id: number, target: number, durationHours: number) =>
  request<void>(`/admin/listings/${id}/view-schedule`, { method: 'PUT', body: JSON.stringify({ target, durationHours }) });
export const cancelAdminViewSchedule = (id: number) =>
  request<void>(`/admin/listings/${id}/view-schedule`, { method: 'DELETE' });
export const getAdminBoosts = () => request<ActiveBoost[]>('/admin/boosts');
export const getReferral = () => request<ReferralInfo>('/referral');
export const getProStatus = () => request<ProStatus>('/pro');
export const saveDealerStore = (body: DealerStoreInput) => request<DealerStore>('/pro/store', { method: 'PUT', body: JSON.stringify(body) });
/** key : lien propre (« garage-atlas ») ou ancien identifiant numérique. */
export const getPublicStore = (key: string) => request<PublicStore>(`/public/stores/${encodeURIComponent(key)}`);
export type SlugCheck = { slug: string; valid: boolean; available: boolean };
export const checkStoreSlug = (value: string) => request<SlugCheck>(`/pro/store/slug-check?${new URLSearchParams({ value })}`);
/** Lien affiché et copié : speedshift.ma/boutique/nom-du-garage. */
export const storeUrl = (slug: string) => `${window.location.origin}/boutique/${slug}`;
/** Lien partagé sur WhatsApp / Facebook : même page, avec l'aperçu (logo, nom, bio) lu par les robots de partage. */
export const storeShareUrl = (slug: string) => (import.meta.env.PROD ? `${window.location.origin}/share/boutique/${slug}` : storeUrl(slug));

export async function setAdminUserCertification(id: number, certified: boolean) {
  return request<AdminUser>(`/admin/users/${id}/certification`, {
    method: 'PATCH', body: JSON.stringify({ certified })
  });
}

export async function deleteAdminUser(id: number) {
  return request<void>(`/admin/users/${id}`, { method: 'DELETE' });
}

export async function getAdminSiteVisits() {
  return request<AdminSiteVisit[]>('/admin/visits');
}

export type AdminSiteVisit = {
  id: number;
  visitorId: string;
  userId: number | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  path: string;
  userAgent: string | null;
  visitedAt: string;
};

export function trackVisit(path: string) {
  const visitorId = getVisitorId();
  const token = useAuthStore.getState().user?.token;
  void fetch(`${API_BASE}/public/visits`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ visitorId, path })
  }).catch(() => undefined);
}

function getVisitorId() {
  let visitorId = localStorage.getItem('speedshift-visitor');
  if (!visitorId) {
    visitorId = crypto.randomUUID();
    localStorage.setItem('speedshift-visitor', visitorId);
  }
  return visitorId;
}

const ACTIVITY_TICK_SECONDS = 15;

/**
 * Temps pendant lequel l'onglet est visible. Il est compté dans le navigateur et envoyé en une seule fois
 * quand l'onglet est masqué ou fermé : un envoi régulier empêcherait la base Neon de s'endormir.
 */
export function startHeartbeat() {
  let visibleSince: number | null = document.hidden ? null : Date.now();
  let pendingMs = 0;
  // Appelé toutes les 15 s sans réseau : le plafond de 60 s évite de compter la mise en veille de l'appareil.
  const count = () => {
    if (visibleSince === null) return;
    const now = Date.now();
    pendingMs += Math.min(Math.max(now - visibleSince, 0), 60_000);
    visibleSince = now;
  };
  const send = (token = useAuthStore.getState().user?.token) => {
    count();
    const seconds = Math.floor(pendingMs / 1000);
    if (seconds < 1) return;
    pendingMs -= seconds * 1000;
    void fetch(`${API_BASE}/public/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ visitorId: getVisitorId(), seconds }),
      keepalive: true
    }).then((response) => {
      if (!response.ok) console.error(`Échec de l'enregistrement du temps actif : HTTP ${response.status}`);
    }).catch((error: unknown) => console.error("Échec de l'enregistrement du temps actif", error));
  };
  const visibilityChanged = () => {
    if (document.hidden) {
      send();
      visibleSince = null;
    } else {
      visibleSince = Date.now();
    }
  };
  const pageHidden = () => send();
  // Déconnexion : le temps déjà compté revient au compte qui vient de se déconnecter.
  const unsubscribe = useAuthStore.subscribe((state, previous) => {
    if (previous.user && previous.user.token !== state.user?.token) send(previous.user.token);
  });
  const timer = window.setInterval(count, ACTIVITY_TICK_SECONDS * 1000);
  document.addEventListener('visibilitychange', visibilityChanged);
  window.addEventListener('pagehide', pageHidden);
  return () => {
    send();
    unsubscribe();
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', visibilityChanged);
    window.removeEventListener('pagehide', pageHidden);
  };
}

export type AdminUserActivity = {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  totalSeconds: number;
  activeDays: number;
};

export type AdminAnonymousVisitorActivity = {
  visitorId: string;
  totalSeconds: number;
  activeDays: number;
};

export type AdminActivityStats = {
  visitors: number;
  averageSecondsPerVisitor: number;
  users: AdminUserActivity[];
  anonymousVisitors: AdminAnonymousVisitorActivity[];
};

export async function getAdminActivity(from: string, to: string) {
  return request<AdminActivityStats>(`/admin/activity?from=${from}&to=${to}`);
}

export async function getAdminListingViews() {
  return request<AdminListingView[]>('/admin/views');
}

export type AdminListingView = {
  id: number;
  listingId: number;
  listingTitle: string;
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  viewedAt: string;
};

export async function getAdminListings() {
  return request<AdminListing[]>('/admin/listings');
}

export async function setAdminListingStatus(id: number, status: AdminListingStatus) {
  return request<AdminListing>(`/admin/listings/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status })
  });
}

export async function deleteAdminListing(id: number) {
  return request<void>(`/admin/listings/${id}`, { method: 'DELETE' });
}

export async function publishListing(id: number) {
  return request<any>(`/admin/listings/${id}/publish`, { method: 'PATCH' });
}

export async function createListing(payload: CreateListingPayload) {
  return request<any>('/listings', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function updateListing(id: number, payload: CreateListingPayload) {
  return request<any>(`/listings/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
}

/** Brouillon : mêmes champs qu'une annonce, tous facultatifs (formulaire en cours de saisie). */
export type DraftPayload = Partial<Omit<CreateListingPayload, 'price' | 'year' | 'mileage'>> & {
  price?: number | null;
  year?: number | null;
  mileage?: number | null;
};

export const saveListingDraft = (id: number | null, payload: DraftPayload) =>
  request<any>(id === null ? '/listings/drafts' : `/listings/drafts/${id}`, {
    method: id === null ? 'POST' : 'PUT',
    body: JSON.stringify(payload)
  });

/**
 * Dernier enregistrement quand on quitte la page : keepalive laisse la requête aboutir
 * même si l'onglet se ferme (id null : crée le brouillon).
 */
export function flushListingDraft(id: number | null, payload: DraftPayload) {
  const token = useAuthStore.getState().user?.token;
  if (!token) return;
  try {
    void fetch(`${API_BASE}${id === null ? '/listings/drafts' : `/listings/drafts/${id}`}`, {
      method: id === null ? 'POST' : 'PUT',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload)
    }).catch(() => undefined);
  } catch {
    // keepalive refusé (corps trop gros) : l'enregistrement automatique précédent fait foi.
  }
}

export const publishListingDraft = (id: number, payload: CreateListingPayload) =>
  request<any>(`/listings/drafts/${id}/publish`, { method: 'POST', body: JSON.stringify(payload) });

export type CreateListingPayload = {
  title: string;
  category: string;
  subcategory?: string;
  brand?: string;
  model?: string;
  year?: number;
  mileage?: number;
  fuel?: string;
  transmission?: string;
  city?: string;
  /** Facultatif : sans prix, l'annonce affiche « Prix sur demande ». */
  price?: number | null;
  imageUrl?: string;
  description?: string;
  availability?: string;
  showPhone?: boolean;
};

export type AdminOverview = {
  reservedListings: number;
  soldListings: number;
  archivedListings: number;
  expiredListings: number;
  expiringSoonListings: number;
  newListingsLast7Days: number;
  newUsersLast7Days: number;
  openReports: number;
  totalReports: number;
  conversations: number;
  messages: number;
  views30Days: number;
  whatsapp30Days: number;
  calls30Days: number;
  shares30Days: number;
  topSellers: { sellerName: string; listings: number }[];
};

export async function getAdminOverview() {
  return request<AdminOverview>('/admin/overview');
}

export type AdminDashboardStats = {
  totalUsers: number;
  activeUsers: number;
  disabledUsers: number;
  newUsersLast30Days: number;
  totalListings: number;
  publishedListings: number;
  pendingListings: number;
  rejectedListings: number;
  averagePublishedPrice: number | string;
};

export type AdminUser = {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  role: 'CLIENT' | 'AGENCY' | 'ADMIN';
  enabled: boolean;
  createdAt: string | null;
  premiumUntil: string | null;
  speedshiftCertified: boolean;
  proUntil: string | null;
  proPlan?: 'PRO' | 'PRO_PLUS';
};

export type AdminListingStatus = 'PENDING' | 'PUBLISHED' | 'REJECTED' | 'ARCHIVED';

export type AdminListing = {
  id: number;
  title: string;
  category: string;
  brand: string;
  model: string | null;
  city: string | null;
  price: number | string | null;
  sellerName: string | null;
  sellerPhone: string | null;
  status: string | null;
  imageUrl: string | null;
  description: string | null;
  createdAt: string | null;
  year?: number | null;
  mileage?: number | null;
  availability?: string | null;
  fuel?: string | null;
  transmission?: string | null;
  sellerId?: number | null;
  sellerCertified?: boolean;
  sellerSubscription?: PlanTier | null;
  urgent?: boolean;
  /** Annonce choisie par son vendeur abonné pour être boostée. */
  subscriptionBoost?: boolean;
  /** Statut avant un archivage fait par le vendeur (restaurable) ; null si retirée par la modération. */
  archivedFrom?: string | null;
  /** Annonce effectivement mise en avant (boost payant, choix d'abonné ou Pro+). */
  sellerPremium?: boolean;
  showPhone?: boolean | null;
  expiresAt?: string | null;
};

export type ReviewItem = { id: number; reviewerName: string; rating: number; comment: string | null; createdAt: string; mine: boolean };
/** canReview : le lecteur connecté peut publier ou modifier un avis (il a contacté le vendeur ou l'agence depuis SpeedShift). */
export type ReviewsResponse = { average: number | null; count: number; reviews: ReviewItem[]; canReview: boolean };

export const getSellerReviews = (sellerId: number) => request<ReviewsResponse>(`/sellers/${sellerId}/reviews`);
export const saveSellerReview = (sellerId: number, rating: number, comment: string) =>
  request<ReviewsResponse>(`/sellers/${sellerId}/reviews`, { method: 'POST', body: JSON.stringify({ rating, comment }) });
export const deleteSellerReview = (sellerId: number) => request<ReviewsResponse>(`/sellers/${sellerId}/reviews`, { method: 'DELETE' });

export const getAgencyReviews = (agencyId: number) => request<ReviewsResponse>(`/public/rental-agencies/${agencyId}/reviews`);
export const saveAgencyReview = (agencyId: number, rating: number, comment: string) =>
  request<ReviewsResponse>(`/rental-agencies/${agencyId}/reviews`, { method: 'POST', body: JSON.stringify({ rating, comment }) });
export const deleteAgencyReview = (agencyId: number) => request<ReviewsResponse>(`/rental-agencies/${agencyId}/reviews`, { method: 'DELETE' });

export const reportListing = (id: number, reason: string, details: string) =>
  request<void>(`/listings/${id}/report`, { method: 'POST', body: JSON.stringify({ reason, details }) });

export function listingShareUrl(id: number) {
  return import.meta.env.PROD ? `${window.location.origin}/share/listing/${id}` : `${window.location.origin}/listing/${id}`;
}

export function recordListingEvent(id: number, type: 'WHATSAPP' | 'CALL' | 'SHARE') {
  trackEvent(type === 'SHARE' ? 'listing_share' : 'listing_contact', { listing_id: id, method: type });
  void request<void>(`/listings/${id}/events`, { method: 'POST', body: JSON.stringify({ type }) }).catch(() => undefined);
}

export type ListingStats = { listingId: number; views: number; whatsapp: number; calls: number; shares: number; messages: number };
export const getMyListingStats = () => request<ListingStats[]>('/listings/mine/stats');

export type ConversationSummary = {
  id: number; listingId: number; listingTitle: string; otherUserName: string; lastMessage: string; lastMessageAt: string; unreadCount: number;
  listingImageUrl?: string | null; listingPrice?: number | null; listingStatus?: string | null; listingDeleted?: boolean; buyer?: boolean;
};
export type MessageItem = { id: number; senderId: number; body: string; createdAt: string; mine: boolean; readAt?: string | null; offerAmount?: number | null; offerStatus?: OfferStatus | null };
export type OfferStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'REPLACED';
export type ConversationDetail = { conversation: ConversationSummary; messages: MessageItem[] };

export const getConversations = () => request<ConversationSummary[]>('/conversations');
export const getConversation = (id: number) => request<ConversationDetail>(`/conversations/${id}`);
export const getPushKey = () => request<{ publicKey: string | null }>('/public/push/key');
export const subscribePush = (subscription: { endpoint: string; p256dh: string; auth: string; lang: string }) =>
  request<unknown>('/push/subscribe', { method: 'POST', body: JSON.stringify(subscription) });
/** Appelé après la déconnexion, avec le jeton de la session qui se ferme. Sans effet s'il a expiré. */
export const unsubscribePush = (endpoint: string, token: string) =>
  fetch(`${API_BASE}/push/unsubscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ endpoint }),
    keepalive: true
  }).then(() => undefined);

export const getUnreadCount = () => request<{ count: number }>('/conversations/unread-count');
export const sendMessage = (id: number, body: string) =>
  request<ConversationDetail>(`/conversations/${id}/messages`, { method: 'POST', body: JSON.stringify({ body }) });
export const makeOffer = (conversationId: number, amount: number) =>
  request<ConversationDetail>(`/conversations/${conversationId}/offers`, { method: 'POST', body: JSON.stringify({ amount }) });
export const answerOffer = (conversationId: number, messageId: number, accept: boolean) =>
  request<ConversationDetail>(`/conversations/${conversationId}/offers/${messageId}/answer`, { method: 'POST', body: JSON.stringify({ accept }) });
/** Offre depuis l'annonce : ouvre la conversation avec le vendeur si besoin. */
export async function startOffer(listingId: number, amount: number) {
  const conversation = await request<ConversationDetail>(`/listings/${listingId}/offers`, { method: 'POST', body: JSON.stringify({ amount }) });
  trackEvent('listing_contact', { listing_id: listingId, method: 'offer' });
  return conversation;
}
export async function startConversation(listingId: number, body: string) {
  const conversation = await request<ConversationDetail>(`/listings/${listingId}/conversations`, {
    method: 'POST',
    body: JSON.stringify({ body })
  });
  trackEvent('listing_contact', { listing_id: listingId, method: 'message' });
  return conversation;
}

export type AdminReport = {
  id: number; listingId: number; listingTitle: string; listingStatus: string | null; reporterEmail: string | null;
  reason: string; details: string | null; status: 'OPEN' | 'RESOLVED' | 'DISMISSED'; createdAt: string; resolvedAt: string | null;
};
export type DayCount = { date: string; count: number };
export type LabelCount = { label: string; count: number };
export type AdminAnalytics = {
  days: number; listingsByDay: DayCount[]; usersByDay: DayCount[]; viewsByDay: DayCount[];
  listingsByCategory: LabelCount[]; listingsByStatus: LabelCount[];
  totalViews: number; totalContacts: number; openReports: number; totalConversations: number;
};
export type GoogleAnalyticsDay = { date: string; activeUsers: number; sessions: number; views: number };
export type GoogleAnalyticsSource = { source: string; visitors: number };
export type GoogleAnalyticsLandingPage = { page: string; sessions: number; visitors: number };
export type GoogleAnalyticsConversionSource = { source: string; signups: number; contacts: number };
export type GoogleAnalyticsSourceDay = { date: string; source: string; sessions: number };
export type GoogleAnalyticsFunnelStep = { step: string; users: number | null; completionRate: number | null };
export type GoogleAnalyticsReport = {
  configured: boolean; days: number; activeUsers: number; sessions: number; views: number;
  dailyData: GoogleAnalyticsDay[]; visitorSources: GoogleAnalyticsSource[];
  deviceCategories: LabelCount[]; countries: LabelCount[]; cities: LabelCount[];
  landingPages: GoogleAnalyticsLandingPage[]; newVsReturning: LabelCount[];
  signups: number; contacts: number; conversionsBySource: GoogleAnalyticsConversionSource[];
  sourceTrends: GoogleAnalyticsSourceDay[]; funnel: GoogleAnalyticsFunnelStep[] | null;
  /** Part des sessions engagées (0–1) et durée moyenne d'une session en secondes. */
  engagementRate?: number; averageSessionSeconds?: number;
};
export type AdminAuditEntry = {
  id: number; adminEmail: string | null; action: string; targetType: string | null; targetId: number | null; details: string | null; createdAt: string;
};

export const getAdminReports = () => request<AdminReport[]>('/admin/reports');
export const resolveAdminReport = (id: number, status: 'RESOLVED' | 'DISMISSED', archiveListing: boolean) =>
  request<AdminReport>(`/admin/reports/${id}`, { method: 'PATCH', body: JSON.stringify({ status, archiveListing }) });
export const getAdminAnalytics = (days = 30) => request<AdminAnalytics>(`/admin/analytics?days=${days}`);
export const getAdminGoogleAnalytics = (days = 30) => request<GoogleAnalyticsReport>(`/admin/analytics/google?days=${days}`);
export const getAdminAudit = () => request<AdminAuditEntry[]>('/admin/audit?limit=200');

export async function downloadAdminCsv(kind: 'users' | 'listings') {
  const token = useAuthStore.getState().user?.token;
  const response = await fetch(`${API_BASE}/admin/export/${kind}.csv`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!response.ok) throw new ApiError(response.status);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `speedshift-${kind}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
