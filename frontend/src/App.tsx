import logoSpeedshift from './lib/WhatsApp Image 2026-10-31 at 1.00.08 AM (1).jpeg';
import { memo, type ChangeEvent, type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CarFront,
  CalendarDays,
  Clock,
  Heart,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Settings,
  Gauge,
  Home,
  MapPin,
  ArrowLeft,
  Menu,
  MessageSquare,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Sun,
  Moon,
  TrendingUp,
  UserRound,
  Users,
  Zap,
  Rocket,
  X
} from 'lucide-react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  createListing,
  updateListing,
  updateListingStatus,
  uploadImage,
  assetUrl,
  thumbUrl,
  deleteAdminListing,
  deleteMyListing,
  getAdminListings,
  getAdminListingViews,
  getAdminSiteVisits,
  getAdminActivity,
  getAdminOverview,
  startHeartbeat,
  trackVisit,
  getAdminStats,
  getAdminUsers,
  deleteAdminUser,
  getHome,
  getListing,
  getListings,
  getMyListings,
  getMyListingStats,
  recordListingEvent,
  getVisitorStats,
  getAdminListingStats,
  addAdminListingViews,
  getAdminViewSchedule,
  setAdminViewSchedule,
  cancelAdminViewSchedule,
  getProStatus,
  getSubscriptionInfo,
  loginUser,
  registerUser,
  verifyEmail,
  resendVerificationCode,
  requestPasswordReset,
  resetPassword,
  ApiError,
  setAdminListingStatus,
  setAdminUserEnabled,
  setAdminUserRole,
  setAdminUserPremium,
  setAdminUserCertification,
  setAdminUserPro,
  requestListingBoost,
  setAdminListingBoost,  type AdminListingStatus,
  type AdminListing,
  type AdminUser,
  type AdminDashboardStats,
  type AdminListingView,
  type AdminSiteVisit,
  type AdminActivityStats,
  type AdminOverview,
  type VisitorStats,
  type BoostDuration,
  type CreateListingPayload
} from './services/api';
import { useAuthStore, type AuthUser } from './store/authStore';
import { useFavoritesStore } from './store/favoritesStore';
import { useCompareStore } from './store/compareStore';
import { useT } from './lib/i18n';
import { trackEvent, trackPageView } from './lib/analytics';
import { setPageMeta, titleForPath } from './lib/seo';
import { CityCombobox } from './CityCombobox';
import { LoadingIndicator, MutationIndicator } from './LoadingIndicator';
import { LoadingImage } from './LoadingImage';
import { SUPPORT_PHONE, whatsappUrl } from './lib/whatsapp';
import { premiumBenefits, proBenefits, SubscriptionBadge } from './lib/subscriptionOffers';
import { RentalCatalogPage, RentalStorePage, RentalDashboardPage } from './rentals';
import { AdminAgenciesTab } from './AdminAgenciesTab';
import { NotificationLink, NotificationsPage } from './Notifications';
import { SubscriptionPage } from './Subscription';
import { AdminSubscriptionsTab, DealerDashboardPage, DealerStorePage, ReferralCard } from './growth';
import {
  AdminAnalyticsTab,
  AdminAuditTab,
  AdminReportsTab,
  CompareBar,
  CompareToggle,
  ComparePage,
  ContactSellerButton,
  LanguageSwitcher,
  MessageThreadPage,
  MessageNotifier,
  MessagesPage,
  ReportButton,
  SellerReviews,
  ShareButtons,
  useDocumentDirection,
  useUnreadCount
} from './features';

const formatPrice = (value: number | string) =>
  `${new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 0 }).format(Number(value))} DH`;

const getListingImages = (imageValue?: string | null): string[] => {
  if (!imageValue) return [];
  try {
    const parsed: unknown = JSON.parse(imageValue);
    if (Array.isArray(parsed) && parsed.every((image) => typeof image === 'string')) return parsed;
  } catch {
    return [imageValue];
  }
  return [imageValue];
};

const getListingFirstImage = (imageValue?: string | null) => getListingImages(imageValue)[0];

const imageFileToDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const image = new Image();
  const objectUrl = URL.createObjectURL(file);
  image.onload = () => {
    try {
      const scale = Math.min(1, 1440 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Impossible de traiter cette image.');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    } catch {
      reject(new Error('Impossible de traiter cette image. Essayez un autre fichier.'));
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };
  image.onerror = () => {
    URL.revokeObjectURL(objectUrl);
    reject(new Error('Une des photos ne peut pas être lue.'));
  };
  image.src = objectUrl;
});

const statusLabels: Record<string, string> = {
  published: 'Publiée',
  reserved: 'Réservée',
  sold: 'Vendue',
  pending: 'En attente',
  rejected: 'Refusée',
  archived: 'Archivée'
};

const fuelOptions = ['Essence', 'Diesel', 'Hybride', 'Électrique'];
const transmissionOptions = ['Manuelle', 'Automatique'];

const dataUrlToBlob = async (dataUrl: string) => (await fetch(dataUrl)).blob();

const BOOST_INTERVAL_MS = 60 * 60 * 1000;
const BOOST_OPTIONS: BoostDuration[] = [7, 15, 30];
const BOOST_PRICES: Record<BoostDuration, number> = { 7: 20, 15: 30, 30: 40 };
const boostStorageKey = (user: AuthUser) => `speedshift-boost-last-shown:${encodeURIComponent(user.email.toLowerCase())}`;
const isBoostDue = (user: AuthUser) => {
  const saved = localStorage.getItem(boostStorageKey(user));
  if (saved === null) return true;
  const lastShown = Number(saved);
  if (!Number.isFinite(lastShown) || lastShown < 0 || !saved.trim()) throw new Error('Horodatage Boost invalide');
  return Date.now() - lastShown >= BOOST_INTERVAL_MS;
};
const boostContactUrl = (user: AuthUser) => whatsappUrl(CONTACT_PHONE,
  `Bonjour, je suis ${user.firstName} (${user.email}). Je souhaite activer l’offre Boost SpeedShift à 99 DH/mois. Pouvez-vous m’indiquer les étapes ?`);

const appNavItems = [
  { label: 'Favoris', to: '/favorites' },
  { label: 'Market', to: '/catalog' },
  { label: 'Location', to: '/location' },
  { label: 'Mes annonces', to: '/my-listings' },
  { label: 'Poster une annonce', to: '/sell' }
];

function App() {
  const user = useAuthStore((state) => state.user);
  const t = useT();
  const [boostCandidate, setBoostCandidate] = useState<AuthUser | null>(null);
  const [boostStorageError, setBoostStorageError] = useState(false);
  const [boostRetry, setBoostRetry] = useState(0);
  const location = useLocation();
  useDocumentDirection();

  useEffect(() => {
    trackVisit(location.pathname);
    trackPageView(location.pathname + location.search);
    if (!location.pathname.startsWith('/listing/')) setPageMeta(titleForPath(location.pathname));
  }, [location.pathname]);
  useEffect(() => startHeartbeat(), []);
  useEffect(() => {
    if (!user) {
      setBoostCandidate(null);
      setBoostStorageError(false);
      return;
    }
    const checkOffer = () => {
      if (document.visibilityState === 'hidden') return;
      try {
        if (isBoostDue(user)) setBoostCandidate((current) => current?.email === user.email ? current : user);
        setBoostStorageError(false);
      } catch (error) {
        console.error("Impossible de vérifier l'heure d'affichage de Boost", error);
        setBoostStorageError(true);
      }
    };
    checkOffer();
    document.addEventListener('visibilitychange', checkOffer);
    window.addEventListener('pageshow', checkOffer);
    return () => {
      document.removeEventListener('visibilitychange', checkOffer);
      window.removeEventListener('pageshow', checkOffer);
    };
  }, [user, boostRetry]);
  const [theme, setTheme] = useState<'dark' | 'light' | null>(() => {
    const storedTheme = localStorage.getItem('speedshift-theme');
    return storedTheme === 'dark' || storedTheme === 'light' ? storedTheme : null;
  });
  const effectiveTheme = theme ?? 'dark';

  useEffect(() => {
    document.documentElement.dataset.theme = effectiveTheme;
    if (theme) localStorage.setItem('speedshift-theme', theme);
  }, [effectiveTheme, theme]);

  return (
    <div className="app-shell min-h-screen bg-carbon text-stone">
      <Header theme={effectiveTheme} onToggleTheme={() => setTheme(effectiveTheme === 'dark' ? 'light' : 'dark')} />
      <MutationIndicator />
      <MessageNotifier icon={logoSpeedshift} />
      {boostStorageError && <p role="alert" className="mx-auto mt-4 max-w-3xl rounded-xl border border-red-500/40 bg-[#121416] p-4 text-sm text-white">{t("Impossible de vérifier l'affichage de l'offre Boost.")} <button type="button" className="underline" onClick={() => setBoostRetry((value) => value + 1)}>{t('Réessayer')}</button></p>}
      {user && boostCandidate?.email === user.email && <BoostOffer key={user.email} user={boostCandidate} onDismiss={() => setBoostCandidate(null)} />}
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
        <Routes>
          <Route path="/" element={<Navigate to="/catalog" replace />} />
          <Route path="/accueil" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/account" element={<RequireAuth><AccountPage /></RequireAuth>} />
          <Route path="/notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
          <Route path="/subscription" element={<RequireAuth><SubscriptionPage /></RequireAuth>} />
          <Route path="/ma-boutique" element={<RequireAuth><DealerDashboardPage /></RequireAuth>} />
          <Route path="/boutique/:id" element={<DealerStorePage renderListing={(listing) => <ListingCard listing={listing} />} />} />
          <Route path="/marketplace" element={<Navigate to="/catalog" replace />} />
          <Route path="/catalog" element={<CatalogPage />} />
          <Route path="/location" element={<RentalCatalogPage />} />
          <Route path="/location/agence/:id" element={<RentalStorePage />} />
          <Route path="/agence" element={<RequireAuth><RentalDashboardPage /></RequireAuth>} />
          <Route path="/favorites" element={<RequireAuth><FavoritesPage /></RequireAuth>} />
          <Route path="/my-listings" element={<RequireAuth><MyListingsPage /></RequireAuth>} />
          <Route path="/listing/:id" element={<ListingDetailPage />} />
          <Route path="/sell" element={<RequireAuth><SellPage /></RequireAuth>} />
          <Route path="/listing/:id/edit" element={<RequireAuth><SellPage /></RequireAuth>} />
          <Route path="/admin" element={<RequireAuth adminOnly><AdminPage /></RequireAuth>} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/messages" element={<RequireAuth><MessagesPage /></RequireAuth>} />
          <Route path="/messages/:id" element={<RequireAuth><MessageThreadPage /></RequireAuth>} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/safety" element={<SafetyPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="*" element={<Navigate to="/catalog" replace />} />
        </Routes>
      </main>
      <Footer />
      <CompareBar />
      <BottomNavigation />
    </div>
  );
}

function enableMessageNotifications() {
  if ('Notification' in window && Notification.permission === 'default') {
    void Notification.requestPermission();
  }
}

function BottomNavigation() {
  const user = useAuthStore((state) => state.user);
  const { data: unread } = useUnreadCount(Boolean(user), user?.email);
  const location = useLocation();
  const t = useT();
  const isSearching = location.pathname === '/catalog' && new URLSearchParams(location.search).has('search');
  const items = [
    { label: 'Accueil', to: '/catalog', icon: Home, active: (location.pathname === '/catalog' && !isSearching) || location.pathname === '/accueil' },
    { label: 'Recherche', to: '/catalog?search=1', icon: Search, active: isSearching },
    { label: 'Location', to: '/location', icon: CarFront, active: location.pathname === '/location' || location.pathname.startsWith('/location/') },
    { label: 'Publier', to: '/sell', icon: Plus, active: location.pathname === '/sell' || /^\/listing\/[^/]+\/edit$/.test(location.pathname) },
    { label: 'Messages', to: '/messages', icon: MessageSquare, active: location.pathname === '/messages' || location.pathname.startsWith('/messages/') },
    { label: 'Compte', to: '/account', icon: UserRound, active: location.pathname === '/account' || location.pathname === '/login' }
  ];

  return (
    <nav className="bottom-navigation" aria-label={t('Navigation rapide')}>
      {items.map(({ label, to, icon: Icon, active }) => (
        <Link
          key={label}
          to={to}
          state={label === 'Recherche' ? { focusSearch: true } : undefined}
          className={`bottom-navigation__item${active ? ' is-active' : ''}${label === 'Publier' ? ' is-publish' : ''}`}
          aria-current={active ? 'page' : undefined}
          onClick={label === 'Messages' && user ? enableMessageNotifications : undefined}
        >
          <span className="bottom-navigation__icon">
            <Icon size={20} strokeWidth={label === 'Publier' ? 2.5 : 2} aria-hidden="true" />
            {label === 'Messages' && unread && unread.count > 0 && (
              <span className="bottom-navigation__badge">
                <span aria-hidden="true">{unread.count > 99 ? '99+' : unread.count}</span>
                <span className="sr-only">{unread.count} {t('messages non lus')}</span>
              </span>
            )}
          </span>
          <span>{t(label)}</span>
        </Link>
      ))}
    </nav>
  );
}

function AccountOffers({ user }: { user: AuthUser }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const t = useT();
  const subscription = useQuery({ queryKey: ['subscription', user.email], queryFn: getSubscriptionInfo });
  const pro = useQuery({ queryKey: ['pro-status', user.email], queryFn: getProStatus });
  const scrollBy = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    const step = (track.firstElementChild as HTMLElement | null)?.offsetWidth ?? track.clientWidth;
    track.scrollBy({ left: direction * (step + 16), behavior: 'smooth' });
  };
  const activeUntil: Record<string, string | null | undefined> = {
    premium: subscription.data?.isPremium ? subscription.data.premiumUntil : null,
    pro: pro.data?.pro ? pro.data.proUntil : null
  };
  return (
    <section className="mt-8 space-y-3" aria-labelledby="account-offers-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="account-offers-title" className="font-display text-2xl uppercase text-white">Abonnements & offres</h2>
        <div className="flex gap-2">
          <button type="button" aria-label="Offre précédente" onClick={() => scrollBy(-1)} className="rounded-full border border-white/10 bg-white/5 p-2 text-white hover:bg-white/10"><ChevronLeft size={18} aria-hidden="true" /></button>
          <button type="button" aria-label="Offre suivante" onClick={() => scrollBy(1)} className="rounded-full border border-white/10 bg-white/5 p-2 text-white hover:bg-white/10"><ChevronRight size={18} aria-hidden="true" /></button>
        </div>
      </div>
      <div ref={trackRef} className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2" style={{ scrollbarWidth: 'none' }}>
        {boostOffers.map(({ id, title, price, Icon, perks, message }) => {
          const until = activeUntil[id];
          const url = message ? whatsappUrl(CONTACT_PHONE, `Bonjour, je suis ${user.firstName} (${user.email}). Je souhaite ${message}. Pouvez-vous m’indiquer les étapes ?`) : null;
          return (
            <div key={id} className="relative w-[85%] shrink-0 snap-center space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5 sm:w-72">
              {until && <span className="absolute right-3 top-3 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">Actif</span>}
              <Icon className="text-ember" size={26} aria-hidden="true" />
              <h3 className="font-display text-xl uppercase text-white">{title}</h3>
              <p className="text-xl font-bold text-ember">{price}</p>
              <ul className="space-y-1 text-sm text-stone">{perks.map((perk) => <li key={perk}>• {t(perk)}</li>)}</ul>
              {until ? (
                <p className="text-xs text-stone">Jusqu’au {new Date(until).toLocaleDateString('fr-MA')}</p>
              ) : null}
              {id === 'pro' && until ? (
                <Link to="/ma-boutique" className="flex items-center justify-center rounded-xl border border-white/15 px-4 py-2.5 text-sm font-bold text-white">Gérer ma boutique</Link>
              ) : id === 'single' ? (
                <Link to="/my-listings" className="flex items-center justify-center rounded-xl bg-ember px-4 py-2.5 text-sm font-bold text-white hover:brightness-110">{t('Choisir une annonce')}</Link>
              ) : url ? (
                <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center rounded-xl bg-ember px-4 py-2.5 text-sm font-bold text-white hover:brightness-110">{until ? 'Prolonger' : 'Activer'}</a>
              ) : (
                <a href="#referral" className="flex items-center justify-center rounded-xl bg-ember px-4 py-2.5 text-sm font-bold text-white hover:brightness-110">Mon code de parrainage</a>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function AccountPage() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const t = useT();
  const subscription = useQuery({ queryKey: ['subscription', user?.email], queryFn: getSubscriptionInfo, enabled: Boolean(user) });
  const pro = useQuery({ queryKey: ['pro-status', user?.email], queryFn: getProStatus, enabled: Boolean(user) });
  if (!user) return null;

  const linkClass = 'rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-center text-sm text-white transition hover:bg-white/10';
  return (
    <div className="mx-auto max-w-3xl rounded-[28px] border border-white/10 bg-[#121416] p-6 md:p-10">
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ember text-xl font-bold text-white" aria-hidden="true">{(user.firstName?.[0] ?? '?').toUpperCase()}</span>
        <div>
          <h1 className="text-3xl uppercase text-white">{user.firstName} {user.lastName}</h1>
          <p className="text-sm text-stone">{user.email}</p>
          {pro.data?.pro ? <SubscriptionBadge plan="PRO" /> : pro.isSuccess && subscription.data?.isPremium ? <SubscriptionBadge plan="PREMIUM" /> : null}
          {(pro.isError || subscription.isError) && <p role="alert" className="text-xs text-red-400">{t('Impossible de vérifier votre abonnement.')} <button type="button" className="underline" onClick={() => { if (pro.isError) void pro.refetch(); if (subscription.isError) void subscription.refetch(); }}>{t('Réessayer')}</button></p>}
        </div>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Link to="/my-listings" className={linkClass}>{t('Mes annonces')}</Link>
        <Link to="/favorites" className={linkClass}>{t('Favoris')}</Link>
        <Link to="/subscription" className={linkClass}>{t('Abonnement Premium')}</Link>
        <Link to="/ma-boutique" className={linkClass}>Espace Pro</Link>
        {user.role === 'AGENCY' && <Link to="/agence" className={linkClass}>Mon magasin de location</Link>}
        <button type="button" onClick={logout} className={linkClass}>{t('Déconnexion')}</button>
      </div>
      <AccountOffers user={user} />
      <div id="referral"><ReferralCard /></div>
    </div>
  );
}

function RequireAuth({ children, adminOnly = false }: { children: ReactNode; adminOnly?: boolean }) {
  const user = useAuthStore((state) => state.user);
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (adminOnly && user.role !== 'ADMIN') {
    return <Navigate to="/catalog" replace />;
  }
  return <>{children}</>;
}

function Header({ theme, onToggleTheme }: { theme: 'dark' | 'light'; onToggleTheme: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, logout } = useAuthStore();
  const { pathname } = useLocation();
  const isAdminPage = pathname === '/admin';
  const isRentalPage = pathname === '/location' || pathname.startsWith('/location/') || pathname === '/agence';
  const t = useT();
  const compareCount = useCompareStore((state) => state.ids.length);
  const { data: unread } = useUnreadCount(Boolean(user), user?.email);
  const unreadCount = unread?.count ?? 0;

  const navItems = user
    ? [...appNavItems, ...(user.role === 'AGENCY' ? [{ label: 'Mon agence', to: '/agence' }] : []), { label: 'Messages', to: '/messages' }, ...(user.role === 'ADMIN' ? [{ label: 'Administration', to: '/admin' }] : [])]
    : [{ label: 'Market', to: '/catalog' }, { label: 'Location', to: '/location' }, { label: 'Vendre', to: '/sell' }];
  const navLabel = (item: { label: string; to: string }) => (
    <span className="relative inline-flex items-center">
      {t(item.label)}
      {item.to === '/messages' && unreadCount > 0 && <span aria-label={`${unreadCount} message${unreadCount === 1 ? '' : 's'} non lu${unreadCount === 1 ? '' : 's'}`} className="absolute -right-3 -top-3 flex h-5 min-w-5 items-center justify-center rounded-full bg-ember px-1 text-[10px] font-bold text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
    </span>
  );

  return (
    <header className={`sticky top-0 z-40 border-b border-white/10 bg-carbon/90 backdrop-blur${isAdminPage ? ' admin-header' : ''}`}>
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
        <Link to="/catalog" className="admin-header__brand flex items-center gap-2 sm:gap-3">
          <img src={logoSpeedshift} alt="SpeedShift" className="h-9 w-9 rounded-full object-cover sm:h-10 sm:w-10" />
          <div>
            <div className="font-display text-2xl uppercase leading-none text-white sm:text-3xl">SpeedShift</div>
            <div className="text-[10px] uppercase tracking-[0.32em] text-stone">{isRentalPage ? t('Location') : 'Marketplace'}</div>
          </div>
        </Link>

        <nav aria-label="Navigation principale" className="admin-header__desktop hidden items-center gap-1 rounded-full border border-white/10 bg-white/5 p-1 md:flex">
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} onClick={item.to === '/messages' ? enableMessageNotifications : undefined} className={({ isActive }) => `rounded-full px-4 py-2 text-sm transition ${isActive ? 'bg-ember text-white' : 'text-stone hover:text-white'}`}>
              {navLabel(item)}
            </NavLink>
          ))}
        </nav>

        <div className="admin-header__desktop hidden items-center gap-3 md:flex">
          <LanguageSwitcher />
          <NotificationLink />
          {compareCount > 0 && <Link to="/compare" className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white">{t('Comparateur')} ({compareCount})</Link>}
          {user ? (
            <div className="flex items-center gap-3">
              <span className="text-sm text-white">{user.firstName}</span>
              <button onClick={logout} className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white">{t('Déconnexion')}</button>
            </div>
          ) : (
            <Link to="/login" className="rounded-full bg-ember px-4 py-2 text-sm font-medium text-white">{t('Connexion')}</Link>
          )}
          <button type="button" onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Activer le mode clair' : 'Activer le mode sombre'} title={theme === 'dark' ? 'Mode clair' : 'Mode sombre'} className="rounded-full border border-white/10 bg-white/5 p-2 text-stone transition hover:text-white">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>

        <div className="admin-header__mobile flex items-center gap-2 md:hidden">
          <div className={isAdminPage ? 'admin-header__language' : undefined}><LanguageSwitcher /></div>
          <NotificationLink />
          <button type="button" onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Activer le mode clair' : 'Activer le mode sombre'} className="rounded-full border border-white/10 p-2 text-stone">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'} aria-expanded={menuOpen} className="rounded-full border border-white/10 p-2 text-stone" onClick={() => setMenuOpen(!menuOpen)}>
            <Menu size={18} />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="admin-header__mobile-menu border-t border-white/10 bg-carbon md:hidden">
            <nav aria-label="Navigation mobile" className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4">
              {isAdminPage && <div className="admin-header__menu-language"><LanguageSwitcher /></div>}
              {navItems.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.to === '/'} className="rounded-xl px-3 py-2 text-sm text-stone hover:bg-white/5" onClick={() => { if (item.to === '/messages') enableMessageNotifications(); setMenuOpen(false); }}>
                  {navLabel(item)}
                </NavLink>
              ))}
              {user ? (
                <button onClick={() => { logout(); setMenuOpen(false); }} className="self-start rounded-xl px-3 py-2 text-sm text-stone hover:bg-white/5">{t('Déconnexion')}</button>
              ) : (
                <NavLink to="/login" className="rounded-xl px-3 py-2 text-sm text-stone hover:bg-white/5" onClick={() => setMenuOpen(false)}>{t('Connexion')}</NavLink>
              )}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

function Footer() {
  const t = useT();
  return (
    <footer className="border-t border-white/10 bg-[#0a0b0d]">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-10 text-sm text-stone sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div>
          <div className="font-display text-3xl uppercase text-white">SpeedShift</div>
          <p className="mt-2 max-w-md text-stone/80">{t('Marketplace premium pour les passionnés de deux-roues, voitures et machines sportives.')}</p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <Link to="/about" className="hover:text-white">{t('À propos')}</Link>
          <Link to="/safety" className="hover:text-white">{t('Conseils anti-arnaque')}</Link>
          <Link to="/contact" className="hover:text-white">{t('Contact')}</Link>
        </div>
      </div>
    </footer>
  );
}

const CONTACT_PHONE = SUPPORT_PHONE;
const CONTACT_EMAIL = 'productownerchip@gmail.com';

function InfoPage({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl rounded-[28px] border border-white/10 bg-[#121416] p-6 md:p-10">
      <div className="text-[10px] uppercase tracking-[0.28em] text-ember">{eyebrow}</div>
      <h1 className="mt-2 font-display text-4xl uppercase text-white md:text-5xl">{title}</h1>
      <div className="mt-6 space-y-4 leading-relaxed text-stone">{children}</div>
    </div>
  );
}

function AboutPage() {
  return (
    <InfoPage eyebrow="SpeedShift" title="À propos">
      <p>SpeedShift est la marketplace marocaine dédiée aux passionnés de moteur : motos, voitures, jet-skis, quads, pièces et accessoires.</p>
      <p>Notre objectif est simple : mettre en relation acheteurs et vendeurs de façon rapide, claire et directe. Publiez une annonce en quelques minutes, ajoutez vos photos et laissez les acheteurs vous contacter, notamment sur WhatsApp.</p>
      <p>Retrouvez les annonces par catégorie, filtrez par prix, année, kilométrage ou carburant, et enregistrez vos coups de cœur dans vos favoris.</p>
      <Link to="/contact" className="inline-flex rounded-full bg-ember px-5 py-3 text-sm font-medium text-white">Nous contacter</Link>
    </InfoPage>
  );
}

function SafetyPage() {
  const tips = [
    ['Rencontrez le vendeur', 'Voyez toujours le véhicule ou la pièce en personne, dans un lieu public et en journée.'],
    ['Ne payez jamais à l’avance', 'Méfiez-vous des demandes d’acompte, de virement ou de “frais de réservation” avant d’avoir vu le bien.'],
    ['Vérifiez les papiers', 'Contrôlez la carte grise, le numéro de châssis et l’identité du vendeur. Le nom doit correspondre.'],
    ['Méfiez-vous des prix trop bas', 'Une offre bien en dessous du marché est souvent un piège.'],
    ['Faites inspecter le véhicule', 'Essayez-le et, si possible, faites-le vérifier par un mécanicien de confiance.'],
    ['Sécurisez la transaction', 'Privilégiez un paiement le jour de la remise des clés, avec un reçu ou un contrat de vente signé.'],
    ['Gardez vos données privées', 'Ne communiquez jamais vos codes bancaires ni de codes reçus par SMS.']
  ];
  return (
    <InfoPage eyebrow="Sécurité" title="Conseils anti-arnaque">
      <ul className="space-y-4">
        {tips.map(([heading, text]) => (
          <li key={heading} className="rounded-2xl border border-white/10 bg-[#0d0f10] p-4">
            <div className="font-semibold text-white">{heading}</div>
            <p className="mt-1 text-sm">{text}</p>
          </li>
        ))}
      </ul>
      <p>Une annonce vous semble suspecte ? <Link to="/contact" className="text-ember underline">Signalez-la nous</Link>.</p>
    </InfoPage>
  );
}

function ContactPage() {
  return (
    <InfoPage eyebrow="Une question ?" title="Contact">
      <p>Notre équipe vous répond avec plaisir.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <a href={`tel:${CONTACT_PHONE}`} className="rounded-2xl border border-white/10 bg-[#0d0f10] p-4 transition hover:border-ember/40">
          <div className="text-xs uppercase tracking-[0.2em] text-stone/70">Téléphone</div>
          <div className="mt-1 font-semibold text-white">{CONTACT_PHONE}</div>
        </a>
        <a href={`mailto:${CONTACT_EMAIL}`} className="rounded-2xl border border-white/10 bg-[#0d0f10] p-4 transition hover:border-ember/40">
          <div className="text-xs uppercase tracking-[0.2em] text-stone/70">E-mail</div>
          <div className="mt-1 break-all font-semibold text-white">{CONTACT_EMAIL}</div>
        </a>
      </div>
      <a href={`https://wa.me/212${CONTACT_PHONE.slice(1)}`} target="_blank" rel="noreferrer" className="inline-flex rounded-full bg-[#25D366] px-5 py-3 text-sm font-medium text-white">Écrire sur WhatsApp</a>
    </InfoPage>
  );
}

function LandingPage() {
  const user = useAuthStore((state) => state.user);
  const pillars = [
    {
      icon: <Search size={22} />,
      title: 'Recherche précise',
      text: 'Filtre par budget, ville, année, puissance et usage pour trouver exactement ce qu’il faut.'
    },
    {
      icon: <ShieldCheck size={22} />,
      title: 'Vente transparente',
      text: 'Profil vérifié, annonces contrôlées et échange sécurisé entre acheteurs et vendeurs.'
    },
    {
      icon: <TrendingUp size={22} />,
      title: 'Marché vivant',
      text: 'Annonces récentes, tendances prix, bonnes affaires et inventaire d’exception.'
    }
  ];

  const categories = [
    ['Motos', 'Sport, roadster, trail et occasion.'],
    ['Voitures', 'Premium, sportives et utilitaires.'],
    ['Jet-skis', 'Plage, lac, sensations et maintenance.'],
    ['Quads', 'Terrain, loisirs et performance.']
  ];

  return (
    <div className="space-y-16 pb-8">
      <section className="relative overflow-hidden rounded-[34px] border border-white/10 bg-[#121416]">
        <div className="absolute inset-0 bg-grid opacity-40" />
        <div className="absolute right-0 top-0 h-64 w-64 rounded-full bg-ember/10 blur-3xl" />
        <div className="relative grid gap-8 p-6 md:p-10 lg:grid-cols-[1.25fr_0.75fr] lg:p-14">
          <div className="space-y-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] uppercase tracking-[0.24em] text-stone">
              <Zap size={14} className="text-ember" />
              Marketplace premium pour passionnés de moteur
            </div>

            <div className="max-w-2xl space-y-5">
              <h1 className="font-display text-5xl uppercase leading-[0.9] text-white sm:text-6xl md:text-7xl">
                Acheter et vendre les machines <span className="text-ember">qui font battre le cœur.</span>
              </h1>
              <p className="max-w-xl text-base text-stone/80 md:text-lg">
                SpeedShift rassemble motos, voitures, jet-skis, quads et pièces premium dans une expérience claire, rapide et crédible.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link to={user ? '/catalog' : '/login'} className="rounded-full bg-ember px-5 py-3 text-sm font-medium text-white transition hover:bg-[#f06d4b]">
                {user ? 'Accéder au marché' : 'Se connecter pour accéder au marché'}
              </Link>
            </div>

            <div className="flex flex-wrap gap-4 pt-2">
              {[
                { label: 'Annonces actives', value: '1.8k+' },
                { label: 'Ventes validées', value: '94%' },
                { label: 'Villes couvertes', value: '34' }
              ].map((card) => (
                <div key={card.label} className="rounded-2xl border border-white/10 bg-[#0d0f10] px-4 py-3">
                  <div className="font-display text-3xl uppercase text-white">{card.value}</div>
                  <div className="text-[10px] uppercase tracking-[0.22em] text-stone/80">{card.label}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-end">
            <div className="rounded-[28px] border border-white/10 bg-[#0d0f10] p-5 shadow-soft">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-[0.3em] text-stone/80">Présentation</span>
                <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-emerald-300">Live</span>
              </div>

              <div className="space-y-3">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-stone">Moto / voiture / jet-ski / quad</div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-stone">Recherche avancée par budget, ville et moteur</div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-stone">Vérification vendeur et annonces premium</div>
                {user && <Link to="/catalog" className="block w-full rounded-xl bg-ember px-4 py-3 text-center text-sm font-medium text-white">Voir la marketplace</Link>}
              </div>

              <div className="mt-6 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-2xl border border-white/10 bg-[#15181b] p-3">
                  <div className="font-display text-3xl uppercase text-white">+500</div>
                  <div className="text-[10px] uppercase tracking-[0.2em] text-stone/70">Véhicules</div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#15181b] p-3">
                  <div className="font-display text-3xl uppercase text-white">24h</div>
                  <div className="text-[10px] uppercase tracking-[0.2em] text-stone/70">Mise en ligne</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-3">
        {pillars.map((item) => (
          <div key={item.title} className="rounded-[26px] border border-white/10 bg-[#121416] p-6">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-ember">
              {item.icon}
            </div>
            <h2 className="font-display text-4xl uppercase text-white">{item.title}</h2>
            <p className="mt-3 text-stone/80">{item.text}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-[30px] border border-white/10 bg-[#121416] p-6 md:p-8">
          <div className="text-[10px] uppercase tracking-[0.28em] text-ember">Le salon de la mécanique</div>
          <h2 className="mt-3 max-w-md font-display text-4xl uppercase text-white sm:text-5xl">Une plateforme pensée comme un lieu de rencontre, pas juste un tableau.</h2>
          <p className="mt-4 max-w-xl text-stone/75">
            Entre acheteurs exigeants et vendeurs sérieux, SpeedShift crée un espace premium où l’information est claire, la transaction sécurisée et la passion du moteur toujours au centre.
          </p>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="rounded-[24px] border border-white/10 bg-[#0d0f10] p-4">
              <div className="mb-2 flex items-center gap-2 text-ember"><Users size={16} /> Vendeurs vérifiés</div>
              <p className="text-sm text-stone/75">Des profils sérieux, un contrôle de qualité et une meilleure confiance.</p>
            </div>
            <div className="rounded-[24px] border border-white/10 bg-[#0d0f10] p-4">
              <div className="mb-2 flex items-center gap-2 text-ember"><MapPin size={16} /> Localisation réelle</div>
              <p className="text-sm text-stone/75">Une recherche par ville, rayon et catégorie pour aller à l’essentiel.</p>
            </div>
          </div>
        </div>

        <div className="rounded-[30px] border border-white/10 bg-[#0d0f10] p-5">
          <div className="rounded-[24px] border border-white/10 bg-[#121416] p-5">
            <div className="mb-4 flex items-center justify-between text-[10px] uppercase tracking-[0.22em] text-stone/70">
              <span>Évolution du marché</span>
              <span className="text-emerald-400">+12.4%</span>
            </div>
            <div className="space-y-3">
              {[68, 82, 74, 92, 98].map((h, idx) => (
                <div key={h} className="flex items-center gap-3">
                  <span className="w-10 text-[10px] uppercase tracking-[0.2em] text-stone/60">{['M','V','J','Q'][idx]}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
                    <div className="h-full rounded-full bg-ember" style={{ width: `${h}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-[30px] border border-white/10 bg-[#121416] p-6 md:p-8">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-[0.28em] text-ember">Catégories</div>
            <h2 className="mt-2 text-3xl uppercase text-white sm:text-4xl">La bonne machine dans la bonne catégorie</h2>
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-4">
          {categories.map(([label, value]) => (
            <div key={label} className="rounded-[24px] border border-white/10 bg-[#0d0f10] p-4">
              <div className="font-display text-3xl uppercase text-white">{label}</div>
              <p className="mt-2 text-sm text-stone/80">{value}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function MarketplacePage() {
  const { data, isLoading, isError } = useQuery({ queryKey: ['home'], queryFn: getHome });
  const navigate = useNavigate();
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    if (query.trim()) params.set('query', query.trim());
    navigate(`/catalog${params.size ? `?${params.toString()}` : ''}`);
  };

  if (isLoading || !data) {
    if (isError) return <ErrorPanel />;
    return <LoadingPanel />;
  }

  return (
    <div className="space-y-16">
      <section className="relative overflow-hidden rounded-[32px] border border-white/10 bg-[#121416]">
        <div className="absolute inset-0 bg-grid opacity-40" />
        <div className="relative grid gap-8 p-6 md:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:p-14">
          <div className="space-y-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] uppercase tracking-[0.24em] text-stone">
              <Zap size={14} className="text-ember" />
              Marché premium 100% moteur
            </div>
            <div className="max-w-2xl space-y-5">
              <h1 className="font-display text-5xl uppercase leading-[0.9] text-white sm:text-6xl md:text-7xl">
                Trouvez la machine <span className="text-ember">qui vous ressemble.</span>
              </h1>
              <p className="max-w-lg text-base text-stone/80 md:text-lg">
                Motos, voitures, jet-skis et quads — une marketplace dédiée aux passionnés, pensée pour la recherche rapide et la confiance.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/catalog" className="rounded-full bg-ember px-5 py-3 text-sm font-medium text-white transition hover:bg-[#f06d4b]">Voir les annonces</Link>
              <Link to="/sell" className="rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm font-medium text-white">Vendre</Link>
            </div>
          </div>

          <div className="flex flex-col justify-end">
            <div className="rounded-[28px] border border-white/10 bg-[#0d0f10] p-4 shadow-soft">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-[0.3em] text-stone/80">Recherche rapide</span>
                <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-emerald-300">Live</span>
              </div>
              <form onSubmit={submitSearch} className="space-y-3">
                <select value={category} onChange={(event) => setCategory(event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#121416] p-3 text-sm text-white">
                  <option value="">Toutes les catégories</option>
                  {data.categories.map((item: any) => <option key={item.name} value={item.name}>{item.name}</option>)}
                </select>
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nom, marque ou modèle" className="w-full rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white placeholder:text-stone/60" />
                <button type="submit" className="w-full rounded-xl bg-ember px-4 py-3 text-sm font-medium text-white">Lancer la recherche</button>
              </form>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-6 flex flex-col items-start gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-[0.28em] text-ember">Catégories</div>
            <h2 className="mt-2 text-3xl uppercase text-white sm:text-4xl">Explorer la grille</h2>
          </div>
          <Link to="/catalog" className="inline-flex items-center gap-2 text-sm uppercase tracking-[0.2em] text-stone hover:text-white">Découvrir <ChevronRight size={15} /></Link>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {data.categories.map((category: any) => (
            <Link key={category.name} to={`/catalog?category=${encodeURIComponent(category.name)}`} className="group rounded-[24px] border border-white/10 bg-[#121416] p-4 transition hover:border-ember/40 hover:bg-[#16191c]">
              <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-ember">
                {category.name.includes('Moto') ? <CarFront size={20} /> : category.name.includes('Voiture') ? <Gauge size={20} /> : <MapPin size={20} />}
              </div>
              <div className="font-display text-3xl uppercase text-white">{category.name}</div>
              <div className="mt-2 flex items-center justify-between text-sm text-stone/80">
                <span>{category.count} annonces</span>
                <span className="text-ember">→</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-6 flex items-end justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-[0.28em] text-ember">À la une</div>
            <h2 className="mt-2 text-4xl uppercase text-white">Offres en vedette</h2>
          </div>
        </div>
        <div className="grid gap-5 lg:grid-cols-4">
          {data.featured.map((item: any) => (
            <ListingCard key={item.id} listing={item} />
          ))}
        </div>
      </section>

      <section>
        <div className="mb-6 flex items-end justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-[0.28em] text-ember">Nouveautés</div>
            <h2 className="mt-2 text-4xl uppercase text-white">Dernières annonces</h2>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5">
          {data.latest.map((item: any) => (
            <ListingCard key={item.id} listing={item} compact />
          ))}
        </div>
      </section>
    </div>
  );
}

function timeAgo(value?: string | null) {
  if (!value) return null;
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (Number.isNaN(minutes)) return null;
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours} heure${hours > 1 ? 's' : ''}`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `il y a ${days} jour${days > 1 ? 's' : ''}`;
  const months = Math.floor(days / 30);
  return months < 12 ? `il y a ${months} mois` : `il y a ${Math.floor(months / 12)} an${months >= 24 ? 's' : ''}`;
}

function CertifiedBadge() {
  return <span className="certified-badge inline-flex w-fit items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold"><ShieldCheck size={13} aria-hidden="true" /> Certifié SpeedShift</span>;
}

function StoreBadge() {
  return <span className="inline-flex w-fit items-center gap-1 rounded-full bg-amber-500 px-2 py-1 text-[10px] font-semibold text-black"><ShieldCheck size={13} aria-hidden="true" /> Boutique certifiée</span>;
}

function VehicleCategoryIcon({ type }: { type: 'moto' | 'quad' | 'jet' | 'buggy' }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {type === 'jet' ? (
        <><path d="M3 16h18l-3 3H7l-4-3Zm5 0 4-6h4l3 6M12 10l-2-3h3" /><path d="M3 21h18" /></>
      ) : (
        <>
          <circle cx="6" cy="17" r="3" /><circle cx="18" cy="17" r="3" />
          {type === 'moto' && <><path d="m6 17 4-6 3 6H6m7 0 3-7h2l-2 7h2M8 10h3m5-2h2" /></>}
          {type === 'quad' && <><path d="M4 14 6 10h5l2 3h4l3 2M8 14h8m-5-4 2-3h2" /></>}
          {type === 'buggy' && <><path d="M3 14h18l-2-4h-3l-2-4H9L6 10l-3 4Zm4-4h9M9 6l1 4m4-4 2 4" /></>}
        </>
      )}
    </svg>
  );
}

const ListingCard = memo(function ListingCard({ listing, compact = false }: { listing: any; compact?: boolean }) {
  const t = useT();
  const [activeImage, setActiveImage] = useState(0);
  const userKey = useAuthStore((state) => state.user?.email) ?? 'guest';
  const liked = useFavoritesStore((state) => (state.byUser[userKey] ?? []).includes(listing.id));
  const toggleFavorite = useFavoritesStore((state) => state.toggle);
  const status = String(listing.status ?? '').toLowerCase();
  const isPart = listing.category === 'Pièces & Accessoires';
  const images = getListingImages(listing.imageUrl);
  const imageIndex = images.length > 0 ? activeImage % images.length : 0;
  const dotStart = Math.max(0, Math.min(imageIndex - 3, images.length - 7));
  const heading = listing.title || [listing.brand, listing.model].filter(Boolean).join(' ');
  const ago = timeAgo(listing.createdAt);
  const chips = [
    listing.mileage ? `${listing.mileage.toLocaleString()} km` : null,
    listing.year ? String(listing.year) : null,
    listing.fuel,
    listing.transmission
  ].filter(Boolean) as string[];

  return (
    <motion.div
      initial={{ opacity: 0, y: 32 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      className={`h-full${compact ? ' listing-card--compact' : ''}`}
    >
      <div className={`group flex h-full flex-col overflow-hidden rounded-xl border bg-[#121416] transition duration-300 hover:-translate-y-1 hover:shadow-soft ${listing.sellerPremium ? 'border-amber-400/60 hover:border-amber-400' : 'border-white/10 hover:border-ember/40'}`}>
        <div className="relative overflow-hidden">
          {images.length > 0 ? (
            <div
              className="listing-gallery"
              tabIndex={images.length > 1 ? 0 : undefined}
              role={images.length > 1 ? 'region' : undefined}
              aria-label={images.length > 1 ? `Photos de ${heading} : ${imageIndex + 1} sur ${images.length}` : undefined}
              onScroll={(event) => {
                const container = event.currentTarget;
                const first = container.firstElementChild;
                if (first) setActiveImage(Math.min(images.length - 1, Math.round(Math.abs(first.getBoundingClientRect().left - container.getBoundingClientRect().left) / container.clientWidth)));
              }}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                event.preventDefault();
                event.currentTarget.scrollBy({ left: event.key === 'ArrowRight' ? event.currentTarget.clientWidth : -event.currentTarget.clientWidth, behavior: 'smooth' });
              }}
            >
              {images.map((image, index) => (
                <Link key={`${image.slice(0, 80)}-${index}`} to={`/listing/${listing.id}`} className="listing-gallery__slide" draggable={false}>
                  <LoadingImage src={thumbUrl(image)} alt={`${heading} — ${index + 1} / ${images.length}`} loading="lazy" className={`aspect-square w-full ${status === 'sold' ? 'opacity-60' : ''}`} imageClassName={status === 'sold' ? 'grayscale' : ''} />
                </Link>
              ))}
            </div>
          ) : <Link to={`/listing/${listing.id}`} aria-label={heading} className="block aspect-square bg-black/20" />}
          {images.length > 1 && (
            <div className="listing-gallery__dots" aria-hidden="true">
              {images.slice(dotStart, dotStart + 7).map((image, index) => (
                <span key={`${image.slice(0, 80)}-${index + dotStart}`} className={index + dotStart === imageIndex ? 'is-active' : ''} />
              ))}
            </div>
          )}
          {compact && listing.sellerCertified && <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2 py-1 text-[10px] font-semibold text-white"><ShieldCheck size={13} /> Certifié</span>}
          {listing.sellerPremium && <span role="img" aria-label={t('Annonce mise en avant')} title={t('Annonce mise en avant')} className="absolute bottom-2 right-2 rounded-full bg-black/70 p-1 text-amber-400"><Star size={12} className="fill-current" aria-hidden="true" /></span>}
          {!compact && (!isPart || status === 'sold' || status === 'reserved') && (
            <span className={`absolute left-3 top-3 rounded-lg px-3 py-1 text-xs font-semibold text-white ${status === 'sold' ? 'bg-neutral-800' : status === 'reserved' ? 'bg-amber-500' : 'bg-emerald-600'}`}>{status === 'sold' ? 'Vendu' : status === 'reserved' ? 'Réservé' : 'Disponible'}</span>
          )}
          <button
            type="button"
            aria-label={liked ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            aria-pressed={liked}
            onClick={() => toggleFavorite(userKey, listing.id)}
            className="absolute right-3 top-3 rounded-full bg-black/30 p-2 text-white backdrop-blur transition hover:bg-black/50"
          >
            <Heart size={18} className={liked ? 'fill-red-500 text-red-500' : ''} />
          </button>
        </div>
        <Link to={`/listing/${listing.id}`} className={`flex flex-1 flex-col gap-2 p-3 sm:p-4${compact ? ' listing-card__content' : ''}`}>
          <h3 className={`line-clamp-1 font-semibold text-white ${compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'}`}>{heading}</h3>
          <span className="text-xs text-stone">ID #{listing.id}</span>
          {listing.sellerSubscription && <SubscriptionBadge plan={listing.sellerSubscription} />}
          {!compact && listing.sellerCertified && <CertifiedBadge />}
          {listing.storeId && <StoreBadge />}
          {listing.availability && <AvailabilityBadge value={listing.availability} className="self-start" />}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone/80 sm:text-sm">
            {compact && listing.year && <span className="inline-flex items-center gap-1"><CalendarDays size={13} />{listing.year}</span>}
            {listing.city && <span className="inline-flex items-center gap-1"><MapPin size={compact ? 13 : 14} />{listing.city}</span>}
            {!compact && ago && <span className="inline-flex items-center gap-1"><Clock size={14} />{ago}</span>}
          </div>
          <div className={`font-bold text-white ${compact ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'}`}>{formatPrice(listing.price)}</div>
          {!compact && chips.length > 0 && (
            <div className="mt-auto flex flex-wrap gap-2 pt-1">
              {chips.map((chip) => <span key={chip} className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-stone">{chip}</span>)}
            </div>
          )}
        </Link>
      </div>
    </motion.div>
  );
});

function CatalogBanner() {
  const t = useT();
  const user = useAuthStore((state) => state.user);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [slide, setSlide] = useState(0);
  const [pointerInside, setPointerInside] = useState(false);
  const [focusInside, setFocusInside] = useState(false);
  const subscription = useQuery({
    queryKey: ['subscription', user?.email],
    queryFn: getSubscriptionInfo,
    enabled: Boolean(user)
  });
  const pro = useQuery({ queryKey: ['pro-status', user?.email], queryFn: getProStatus, enabled: Boolean(user) });
  const showBoost = Boolean(user && subscription.data && pro.data && !subscription.isFetching && !pro.isFetching && !subscription.data.isPremium && !pro.data.pro);
  const contactUrl = user ? boostContactUrl(user) : null;

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setReducedMotion(preference.matches);
    preference.addEventListener('change', updatePreference);
    updatePreference();
    return () => preference.removeEventListener('change', updatePreference);
  }, []);

  useEffect(() => {
    if (!showBoost) {
      setSlide(0);
      return;
    }
    if (pointerInside || focusInside || reducedMotion) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setSlide((value) => (value + 1) % 2);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [showBoost, pointerInside, focusInside, reducedMotion]);

  return (
    <>
      <section className="catalog-banner" aria-label={t('Bannière du Market')} aria-roledescription={t('carrousel')} onMouseEnter={() => setPointerInside(true)} onMouseLeave={() => setPointerInside(false)} onFocusCapture={() => setFocusInside(true)} onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocusInside(false);
      }}>
        <img className="catalog-banner__image" src={logoSpeedshift} alt="" />
        {showBoost && slide === 1 ? (
          <div className="catalog-banner__content catalog-banner__slide" key="boost">
            <h1>{t('Boostez vos ventes !')}<br /><span>{t('Soyez vu en premier !')}</span></h1>
            <p><Rocket size={15} /> {t('Annonces prioritaires dans les résultats')}</p>
            {contactUrl ? <a href={contactUrl} target="_blank" rel="noopener noreferrer">{t('Activer mon Boost (99 DH/mois)')} <ChevronRight size={16} /></a> : <p role="alert">{t('Numéro WhatsApp indisponible.')}</p>}
          </div>
        ) : (
          <div className="catalog-banner__content catalog-banner__slide" key="market">
            <h1>{t('Achetez & vendez')}<br /><span>{t('en toute confiance !')}</span></h1>
            <p><ShieldCheck size={15} /> {t('Sécurisé')} <Zap size={15} /> {t('Rapide')}</p>
            <Link to="/safety">{t('Voir plus')} <ChevronRight size={16} /></Link>
          </div>
        )}
        {showBoost && (
          <div className="catalog-banner__controls" role="group" aria-label={t('Choisir une bannière')}>
            <button type="button" aria-label={t('Bannière Market')} aria-pressed={slide === 0} onClick={() => setSlide(0)} />
            <button type="button" aria-label={t('Bannière Boost')} aria-pressed={slide === 1} onClick={() => setSlide(1)} />
          </div>
        )}
      </section>
      {user && subscription.isError && <p role="alert" className="text-sm text-red-400">{t("Impossible de vérifier l'offre Boost.")} <button type="button" className="underline" onClick={() => void subscription.refetch()}>{t('Réessayer')}</button></p>}
    </>
  );
}

function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const focusedSearchLocation = useRef<string | null>(null);
  const category = searchParams.get('category') ?? undefined;
  const [query, setQuery] = useState(searchParams.get('query') ?? '');
  const [city, setCity] = useState(searchParams.get('city') ?? '');
  const appliedQuery = searchParams.get('query') ?? '';
  const appliedCity = searchParams.get('city') ?? '';
  const [sort, setSort] = useState('newest');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const emptyFilters = { priceMin: '', priceMax: '', yearMin: '', yearMax: '', mileageMax: '', fuel: '', transmission: '', availability: '' };
  const [filters, setFilters] = useState(emptyFilters);
  const setFilter = (field: keyof typeof emptyFilters, value: string) => setFilters((previous) => ({ ...previous, [field]: value }));
  const selectCity = (next: string) => {
    setCity(next);
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous);
      if (next) params.set('city', next); else params.delete('city');
      return params;
    });
  };
  const t = useT();

  const { data, isLoading } = useQuery({
    queryKey: ['listings', { category, query: appliedQuery, city: appliedCity, sort }],
    queryFn: () => getListings(category, appliedCity, appliedQuery, sort)
  });

  useEffect(() => {
    setQuery(appliedQuery);
    setCity(appliedCity);
  }, [appliedQuery, appliedCity]);

  useEffect(() => {
    if ((location.state as { focusSearch?: boolean } | null)?.focusSearch && data && focusedSearchLocation.current !== location.key) {
      searchInputRef.current?.focus();
      focusedSearchLocation.current = location.key;
    }
  }, [location.key, location.state, data]);

  const { filtered, recentCount } = useMemo(() => {
    if (!data) return { filtered: [] as any[], recentCount: 0 };
    const now = Date.now();
    const isRecent = (item: any) => item.createdAt && now - new Date(item.createdAt).getTime() < 24 * 60 * 60 * 1000;
    const filteredItems = data.filter((item: any) => {
      const price = Number(item.price);
      if (filters.priceMin && price < Number(filters.priceMin)) return false;
      if (filters.priceMax && price > Number(filters.priceMax)) return false;
      if (filters.yearMin && !(item.year >= Number(filters.yearMin))) return false;
      if (filters.yearMax && !(item.year <= Number(filters.yearMax))) return false;
      if (filters.mileageMax && !(item.mileage != null && item.mileage <= Number(filters.mileageMax))) return false;
      if (filters.fuel && !String(item.fuel ?? '').toLowerCase().startsWith(filters.fuel.toLowerCase().slice(0, 4))) return false;
      if (filters.transmission && !String(item.transmission ?? '').toLowerCase().startsWith(filters.transmission.toLowerCase().slice(0, 4))) return false;
      if (filters.availability && item.availability !== filters.availability) return false;
      return true;
    });

    const sortedItems = filteredItems.sort((a: any, b: any) => {
      if (sort !== 'featured') return 0;
      return Number(Boolean(b.sellerPremium)) - Number(Boolean(a.sellerPremium)) || Number(isRecent(b) ? 1 : 0) - Number(isRecent(a) ? 1 : 0) || (isRecent(a) && isRecent(b) ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() : 0);
    });

    return { filtered: sortedItems, recentCount: sortedItems.filter(isRecent).length };
  }, [data, filters, sort]);
  const activeFilterCount = Object.values(filters).filter(Boolean).length;
  const filterInput = 'w-full rounded-xl border border-white/10 bg-black/20 p-3 text-white placeholder:text-stone/60';

  if (isLoading || !data) {
    if (!isLoading) return <ErrorPanel />;
    return <LoadingPanel />;
  }

  const applySearch = () => setSearchParams((previous) => {
    const next = new URLSearchParams(previous);
    query.trim() ? next.set('query', query.trim()) : next.delete('query');
    return next;
  });
  const resetSearch = () => {
    setQuery('');
    setCity('');
    setFilters(emptyFilters);
    setSort('newest');
    setSearchParams({});
  };
  const categories = [
    { label: 'Toutes', value: '', icon: <CarFront size={20} aria-hidden="true" /> },
    { label: 'Voitures', value: 'Voitures', icon: <CarFront size={20} aria-hidden="true" /> },
    { label: 'Moto', value: 'Motos', icon: <VehicleCategoryIcon type="moto" /> },
    { label: 'Quad', value: 'Quads', icon: <VehicleCategoryIcon type="quad" /> },
    { label: 'Jet ski', value: 'Jet Skis', icon: <VehicleCategoryIcon type="jet" /> },
    { label: 'Buggy', value: 'Buggys', icon: <VehicleCategoryIcon type="buggy" /> },
    { label: 'Pièces', value: 'Pièces & Accessoires', icon: <Settings size={20} aria-hidden="true" /> }
  ];

  return (
    <div className="catalog-page space-y-5">
      <CatalogBanner />
      <section className="catalog-search-panel rounded-[26px] border border-white/10 bg-[#121416] p-5">
        <div className="text-[10px] uppercase tracking-[0.28em] text-ember">Recherche</div>
        <h1 className="mt-1 font-display text-4xl uppercase text-white">Marketplace</h1>
        <div className="catalog-search-bar mt-4 flex w-full items-center gap-2 rounded-xl border border-white/10 bg-black/20 p-1.5">
          <Search size={18} className="ml-2 shrink-0 text-stone" />
          <input ref={searchInputRef} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') applySearch(); }} placeholder="Marque, modèle ou mots-clés…" className="w-full bg-transparent text-sm text-white placeholder:text-stone/60 focus:outline-none" />
          <button type="button" onClick={applySearch} className="rounded-lg bg-ember px-4 py-2 text-sm font-semibold text-white">GO</button>
        </div>
      </section>

      <section className="space-y-4">
        {filtersOpen && <aside id="catalog-detailed-filters" className="rounded-[26px] border border-white/10 bg-[#121416] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-[10px] uppercase tracking-[0.3em] text-ember">Critères de recherche</div>
            <button type="button" onClick={() => setFiltersOpen(false)} className="text-xs uppercase tracking-[0.2em] text-stone hover:text-white">Fermer</button>
          </div>
          <div className="grid gap-4 text-sm text-stone sm:grid-cols-2 lg:grid-cols-3">
            <label className="block space-y-2">
              <span>Catégorie</span>
              <select value={category ?? ''} onChange={(event) => setSearchParams((previous) => { const next = new URLSearchParams(previous); event.target.value ? next.set('category', event.target.value) : next.delete('category'); return next; })} className="w-full rounded-xl border border-white/10 bg-[#0b0c0e] p-3 text-white">
                <option value="">Toutes</option>
                {['Motos', 'Voitures', 'Jet Skis', 'Quads', 'Buggys', 'Pièces & Accessoires'].map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <div className="space-y-2">
              <span>Prix (DH)</span>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" min="0" inputMode="numeric" value={filters.priceMin} onChange={(event) => setFilter('priceMin', event.target.value)} placeholder="Min" aria-label="Prix minimum" className={filterInput} />
                <input type="number" min="0" inputMode="numeric" value={filters.priceMax} onChange={(event) => setFilter('priceMax', event.target.value)} placeholder="Max" aria-label="Prix maximum" className={filterInput} />
              </div>
            </div>
            <div className="space-y-2">
              <span>Année</span>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" min="1900" max="2100" value={filters.yearMin} onChange={(event) => setFilter('yearMin', event.target.value)} placeholder="De" aria-label="Année minimum" className={filterInput} />
                <input type="number" min="1900" max="2100" value={filters.yearMax} onChange={(event) => setFilter('yearMax', event.target.value)} placeholder="À" aria-label="Année maximum" className={filterInput} />
              </div>
            </div>
            <label className="block space-y-2">
              <span>Kilométrage max</span>
              <input type="number" min="0" inputMode="numeric" value={filters.mileageMax} onChange={(event) => setFilter('mileageMax', event.target.value)} placeholder="Ex. 80000" className={filterInput} />
            </label>
            <label className="block space-y-2">
              <span>Carburant</span>
              <select value={filters.fuel} onChange={(event) => setFilter('fuel', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0b0c0e] p-3 text-white">
                <option value="">Tous</option>
                {fuelOptions.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label className="block space-y-2">
              <span>Boîte de vitesses</span>
              <select value={filters.transmission} onChange={(event) => setFilter('transmission', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0b0c0e] p-3 text-white">
                <option value="">Toutes</option>
                {transmissionOptions.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            {(!category || category === 'Pièces & Accessoires') && (
              <label className="block space-y-2">
                <span>Disponibilité (pièces)</span>
                <select value={filters.availability} onChange={(event) => setFilter('availability', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0b0c0e] p-3 text-white">
                  <option value="">Toutes</option>
                  {availabilityOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
            )}
            {activeFilterCount > 0 && (
              <button type="button" onClick={() => setFilters(emptyFilters)} className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/10 px-4 py-2 text-sm text-white">
                <SlidersHorizontal size={14} /> Réinitialiser ({activeFilterCount})
              </button>
            )}
          </div>
        </aside>}

        <div className="space-y-5">
          <div className="catalog-controls">
            <div className="catalog-select-row">
              <CityCombobox value={city} onChange={selectCity} placeholder="Toutes les villes" aria-label="Rechercher une ville" className="catalog-select catalog-city-combobox" />
              <label className="sr-only" htmlFor="catalog-sort">Trier par</label>
              <select id="catalog-sort" value={sort} onChange={(e) => setSort(e.target.value)} className="catalog-select">
                <option value="featured">À la une</option>
                <option value="price_asc">Prix ↑</option>
                <option value="price_desc">Prix ↓</option>
                <option value="newest">Nouveautés</option>
                <option value="popular">Populaires</option>
              </select>
            </div>
            <nav className="catalog-categories" aria-label="Catégories d'annonces">
              {categories.map(({ label, value, icon }) => (
                <button key={value} type="button" aria-pressed={(category ?? '') === value} onClick={() => setSearchParams((previous) => {
                  const next = new URLSearchParams(previous);
                  if (value) next.set('category', value); else next.delete('category');
                  return next;
                })} className={`catalog-category${(category ?? '') === value ? ' is-active' : ''}`}>
                  {icon} {t(label)}
                </button>
              ))}
            </nav>
            <div className="catalog-result-row">
              <button type="button" onClick={() => setFiltersOpen((open) => !open)} className="inline-flex items-center gap-1 text-sm text-stone hover:text-white" aria-expanded={filtersOpen} aria-controls="catalog-detailed-filters">
                <SlidersHorizontal size={14} /> Filtres{activeFilterCount ? ` (${activeFilterCount})` : ''}
              </button>
              <button type="button" onClick={resetSearch} className="text-sm text-ember hover:text-white">Réinitialiser</button>
            </div>
          </div>
          {sort === 'featured' && recentCount > 0 && (
            <p className="flex items-center gap-2 rounded-[24px] border border-ember/40 bg-ember/10 px-4 py-3 text-sm text-white">
              <Zap size={16} className="text-ember" /> Annonces récentes affichées en premier — {recentCount} publiée{recentCount > 1 ? 's' : ''} il y a moins de 24 h
            </p>
          )}
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {filtered.map((item: any) => (
              <ListingCard key={item.id} listing={item} compact />
            ))}
          </div>
          {filtered.length === 0 && <div className="rounded-[24px] border border-white/10 bg-[#121416] p-8 text-center text-stone">Aucune annonce ne correspond à votre recherche.</div>}
        </div>
      </section>
    </div>
  );
}

function AdminListingPanel({ id }: { id: number }) {
  const client = useQueryClient();
  const stats = useQuery({ queryKey: ['admin', 'listing-stats', id], queryFn: () => getAdminListingStats(id) });
  const boost = useMutation({
    mutationFn: (days: number) => setAdminListingBoost(id, days),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['listing'] });
      await client.invalidateQueries({ queryKey: ['listings'] });
      await client.invalidateQueries({ queryKey: ['admin'] });
    }
  });
  const items: Array<[string, number | undefined]> = [['Vues', stats.data?.views], ['WhatsApp', stats.data?.whatsapp], ['Appels', stats.data?.calls], ['Partages', stats.data?.shares], ['Conversations', stats.data?.messages]];
  return (
    <section className="space-y-3 rounded-2xl border border-amber-400/30 bg-amber-400/5 p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-amber-300">Espace admin</h2>
      {stats.isError && <p role="alert" className="text-sm text-red-400">Impossible de charger les statistiques.</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {items.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-center">
            <p className="text-xl font-bold text-white">{stats.isLoading ? '…' : stats.isError ? '—' : value ?? 0}</p>
            <p className="text-xs text-stone">{label}</p>
          </div>
        ))}
      </div>
      {stats.data && <p className="text-xs text-stone">Vues réelles : {stats.data.realViews} × {stats.data.viewMultiplier} · Ajustement : +{stats.data.adjustment}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {[7, 15, 30].map((days) => (
          <button key={days} type="button" disabled={boost.isPending} onClick={() => boost.mutate(days)} className="rounded-full border border-amber-400/50 px-4 py-2 text-sm text-amber-300 disabled:opacity-50">Booster +{days} j</button>
        ))}
        <button type="button" disabled={boost.isPending} onClick={() => boost.mutate(0)} className="rounded-full border border-white/15 px-4 py-2 text-sm text-white disabled:opacity-50">Retirer le boost</button>
        {boost.isSuccess && <span role="status" className="text-sm text-emerald-400">Boost mis à jour ✓</span>}
        {boost.isError && <span role="alert" className="text-sm text-red-400">Action impossible.</span>}
      </div>
    </section>
  );
}

function AdminViewAdjustment({ id }: { id: number }) {
  const client = useQueryClient();
  const [amount, setAmount] = useState('');
  const [target, setTarget] = useState('');
  const [durationHours, setDurationHours] = useState('24');
  const stats = useQuery({ queryKey: ['admin', 'listing-stats', id], queryFn: () => getAdminListingStats(id), refetchInterval: 30000 });
  const schedule = useQuery({ queryKey: ['admin', 'view-schedule', id], queryFn: () => getAdminViewSchedule(id), refetchInterval: 30000 });
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['admin', 'listing-stats', id] }),
      client.invalidateQueries({ queryKey: ['admin', 'view-schedule', id] }),
      client.invalidateQueries({ queryKey: ['my-listing-stats'] })
    ]);
  };
  const adjustment = useMutation({
    mutationFn: (value: number) => addAdminListingViews(id, value),
    onSuccess: async () => {
      setAmount('');
      await refresh();
    }
  });
  const plan = useMutation({
    mutationFn: () => setAdminViewSchedule(id, Number(target), Number(durationHours)),
    onSuccess: async () => { setTarget(''); await refresh(); }
  });
  const cancel = useMutation({ mutationFn: () => cancelAdminViewSchedule(id), onSuccess: refresh });
  const value = Number(amount);
  const targetValue = Number(target);
  const hours = Number(durationHours);
  const activeSchedule = schedule.data?.schedule;
  const nextViewAt = activeSchedule && activeSchedule.added < activeSchedule.amount
    ? new Date(new Date(activeSchedule.startedAt).getTime() + Math.ceil(
      (new Date(activeSchedule.endsAt).getTime() - new Date(activeSchedule.startedAt).getTime())
      * (activeSchedule.added + 1) / activeSchedule.amount))
    : null;
  const validPlan = Number.isInteger(targetValue) && targetValue > (stats.data?.views ?? 0) && targetValue <= 2147483647
    && Number.isInteger(hours) && hours >= 1 && hours <= 8760;
  const busy = adjustment.isPending || plan.isPending || cancel.isPending;
  return (
    <div className="space-y-4">
      {stats.isLoading ? <p className="text-sm text-stone">Chargement des statistiques…</p> : stats.isError || !stats.data
        ? <p role="alert" className="text-sm text-red-400">Impossible de charger les statistiques.</p>
        : <p className="text-sm text-stone">Vues réelles : {stats.data.realViews} × {stats.data.viewMultiplier} · Ajustement : +{stats.data.adjustment} · Total affiché : {stats.data.views}</p>}
      <form className="flex flex-wrap gap-2" onSubmit={(event) => {
        event.preventDefault();
        if (Number.isInteger(value) && value >= 1 && value <= 1000000) adjustment.mutate(value);
      }}>
        <input aria-label="Nombre de vues à ajouter" type="number" min="1" max="1000000" step="1" required value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Nombre à ajouter" className="rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-sm text-white" />
        <button type="submit" disabled={busy || !Number.isInteger(value) || value < 1 || value > 1000000} className="rounded-xl border border-amber-400/40 px-4 py-2 text-sm text-white disabled:opacity-50">Ajouter des vues</button>
      </form>
      <p className="text-xs text-stone">Les ajustements sont enregistrés dans le journal d'audit.</p>
      {adjustment.isSuccess && <p role="status" className="text-sm text-emerald-400">Ajustement enregistré.</p>}
      {adjustment.isError && <p role="alert" className="text-sm text-red-400">Ajustement impossible. Vérifiez la limite autorisée et réessayez.</p>}
      <div className="space-y-3 border-t border-white/10 pt-4">
        <h4 className="font-semibold text-white">Progression automatique</h4>
        {schedule.isLoading ? <p className="text-sm text-stone">Chargement de la progression…</p> : schedule.isError
          ? <p role="alert" className="text-sm text-red-400">Impossible de charger la progression.</p>
          : schedule.data?.schedule && (
            <p className="text-sm text-stone">
              Objectif initial : {schedule.data.schedule.target} · Ajouté : {schedule.data.schedule.added} / {schedule.data.schedule.amount} · Fin : {new Date(schedule.data.schedule.endsAt).toLocaleString('fr-MA')}
            </p>
          )}
        {nextViewAt && <p className="text-xs text-stone">Prochaine vue prévue vers : {nextViewAt.toLocaleString('fr-MA')}</p>}
        <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); if (validPlan && stats.data) { cancel.reset(); plan.mutate(); } }}>
          <input aria-label="Total de vues visé" type="number" min="1" max="2147483647" step="1" required value={target} onChange={(event) => setTarget(event.target.value)} placeholder="Total de vues visé" className="rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-sm text-white" />
          <label className="flex items-center gap-2 text-sm text-stone">Durée (heures)
            <input aria-label="Durée en heures" type="number" min="1" max="8760" step="1" required value={durationHours} onChange={(event) => setDurationHours(event.target.value)} className="w-24 rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-sm text-white" />
          </label>
          <button type="submit" disabled={busy || !stats.data || schedule.isLoading || schedule.isError || !validPlan} className="rounded-xl border border-amber-400/40 px-4 py-2 text-sm text-white disabled:opacity-50">Programmer</button>
          {schedule.data?.schedule && <button type="button" disabled={busy} onClick={() => { plan.reset(); cancel.mutate(); }} className="rounded-xl border border-white/10 px-4 py-2 text-sm text-white disabled:opacity-50">Arrêter la progression</button>}
        </form>
        <p className="text-xs text-stone">Les ajouts sont répartis sur la durée et arrondis à la vue entière : la première vue peut prendre du temps. Les nouvelles vues réelles s'y ajoutent et peuvent dépasser l'objectif. Une nouvelle programmation remplace l'ancienne.</p>
        {(plan.isSuccess || cancel.isSuccess) && <p role="status" className="text-sm text-emerald-400">{cancel.isSuccess && !plan.isSuccess ? 'Progression arrêtée.' : 'Progression programmée.'}</p>}
        {(plan.isError || cancel.isError) && <p role="alert" className="text-sm text-red-400">Action impossible. Vérifiez l'objectif et la durée, puis réessayez.</p>}
      </div>
    </div>
  );
}

function ListingDetailPage() {
  const { id } = useParams();
  const isAdmin = useAuthStore((state) => state.user?.role === 'ADMIN');
  const navigate = useNavigate();
  const [activeImage, setActiveImage] = useState(0);
  const { data, isLoading, isError } = useQuery({ queryKey: ['listing', id], queryFn: () => getListing(Number(id)), staleTime: 0 });
  useEffect(() => {
    if (data?.title) setPageMeta(`${data.title}${data.city ? ` - ${data.city}` : ''}`, `${data.title}${data.city ? ` à ${data.city}` : ''} — annonce sur SpeedShift`);
  }, [data?.title, data?.city]);

  if (isLoading || !data) {
    if (isError) return <ErrorPanel />;
    return <LoadingPanel />;
  }

  const images = getListingImages(data.imageUrl);
  const selectedImage = images[Math.min(activeImage, Math.max(images.length - 1, 0))];

  return (
    <div className="space-y-8">
      <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/catalog'))} className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-stone transition hover:text-white">
        <ArrowLeft size={16} /> Retour
      </button>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="font-display text-4xl uppercase text-ember sm:text-5xl">{formatPrice(data.price)}</div>
        {data.availability && <AvailabilityBadge value={data.availability} />}
      </div>
      {isAdmin && <AdminListingPanel id={data.id} />}
      <section className="overflow-hidden rounded-[30px] border border-white/10 bg-[#121416]">
        {selectedImage ? <LoadingImage src={assetUrl(selectedImage)} alt={data.title} className="mx-auto aspect-square w-full max-w-[560px]" /> : <div className="flex aspect-square items-center justify-center text-stone">Aucune photo disponible</div>}
      </section>
      {images.length > 1 && (
        <div className="flex gap-3 overflow-x-auto">
          {images.map((image, index) => (
            <button key={image.slice(0, 80) + index} type="button" onClick={() => setActiveImage(index)} aria-label={`Afficher la photo ${index + 1}`} aria-pressed={index === activeImage} className={`shrink-0 overflow-hidden rounded-xl border-2 ${index === activeImage ? 'border-ember' : 'border-white/10'}`}>
              <LoadingImage src={thumbUrl(image)} alt="" className="h-20 w-20" />
            </button>
          ))}
        </div>
      )}

      <section className="grid gap-6 lg:grid-cols-[1.4fr_0.6fr]">
        <div className="space-y-6 rounded-[28px] border border-white/10 bg-[#121416] p-6">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-[10px] uppercase tracking-[0.26em] text-ember">{data.category}</div>
              <h1 className="mt-2 break-words text-3xl uppercase text-white sm:text-5xl">{data.title}</h1>
              <p className="mt-2 text-sm text-stone">ID #{data.id}</p>
            </div>
            <div className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone">{statusLabels[String(data.status).toLowerCase()] ?? data.status}</div>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-stone/80">
            <span className="flex items-center gap-2"><MapPin size={16} /> {data.city}</span>
            {data.year ? <span>{data.year}</span> : null}
            {data.mileage != null ? <span>{`${data.mileage.toLocaleString()} km`}</span> : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Object.entries(data.specs).filter(([, value]) => value != null && String(value).trim() !== '' && value !== '-').map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-white/10 bg-[#0d0f10] p-3">
                <div className="text-[10px] uppercase tracking-[0.22em] text-stone/70">{label}</div>
                <div className="mt-2 text-lg text-white">{String(value)}</div>
              </div>
            ))}
          </div>

          {data.description?.trim() && (
            <div className="space-y-2">
              <h3 className="font-display text-3xl uppercase text-white">Description</h3>
              <p className="max-w-3xl text-stone/85">{data.description}</p>
            </div>
          )}

          {data.features?.length > 0 && (
            <div>
              <h3 className="font-display text-3xl uppercase text-white">Équipements</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {data.features.map((feature: string) => (
                  <span key={feature} className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs uppercase tracking-[0.2em] text-stone">{feature}</span>
                ))}
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-5 rounded-[28px] border border-white/10 bg-[#121416] p-6">
          <div className="rounded-2xl border border-white/10 bg-[#0d0f10] p-4">
            <div className="flex items-center justify-between text-sm text-stone/80">
              <span>Vendeur</span>
              <span className="flex flex-wrap items-center justify-end gap-2 text-white">{data.sellerName} {data.sellerCertified && <CertifiedBadge />}</span>
            </div>
            {data.sellerSubscription && <div className="mt-3"><SubscriptionBadge plan={data.sellerSubscription} /></div>}
            {data.storeId && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <StoreBadge />
                <Link to={`/boutique/${data.storeId}`} className="rounded-full border border-amber-400/50 px-4 py-2 text-sm text-amber-300">Voir la boutique</Link>
              </div>
            )}
            <div className="mt-4 flex items-center justify-between text-sm text-stone/80">
              <span>Note</span>
              <span className="inline-flex items-center gap-1 text-white"><Star size={14} className="fill-current text-yellow-400" /> {data.sellerRating}</span>
            </div>
          </div>
          <div className="space-y-3">
            {String(data.status).toLowerCase() === 'sold' ? (
              <p className="rounded-2xl border border-white/10 bg-[#0d0f10] p-4 text-center text-sm text-stone">Cette annonce est vendue.</p>
            ) : (<>
            {buildWhatsAppUrl(data.sellerPhone, data) && (
              <a href={buildWhatsAppUrl(data.sellerPhone, data)!} target="_blank" rel="noopener noreferrer" onClick={() => recordListingEvent(data.id, 'WHATSAPP')} className="block w-full rounded-full bg-[#25D366] px-4 py-3 text-center text-sm font-medium text-white">Contacter sur WhatsApp</a>
            )}
            {data.sellerPhone && (
              <a href={`tel:${data.sellerPhone}`} onClick={() => recordListingEvent(data.id, 'CALL')} className="block w-full rounded-full bg-ember px-4 py-3 text-center text-sm font-medium text-white">Appeler le vendeur</a>
            )}
            <ContactSellerButton listingId={data.id} />
            </>)}
            <p className="text-center text-xs text-stone/70">Contactez le vendeur pour discuter de cette annonce.</p>
            <div className="flex items-center justify-between gap-2">
              <CompareToggle listingId={data.id} />
              <ReportButton listingId={data.id} />
            </div>
          </div>
        </aside>
      </section>

      <div className="rounded-[28px] border border-white/10 bg-[#121416] p-6">
        <ShareButtons listingId={data.id} title={data.title} />
      </div>
      {data.sellerId != null && <SellerReviews sellerId={data.sellerId} />}
    </div>
  );
}

function buildWhatsAppUrl(phone: string | null | undefined, listing: any) {
  const details = [listing.brand, listing.model, listing.year].filter(Boolean).join(' ');
  const message = `Bonjour, je suis intéressé(e) par votre annonce « ${listing.title} »${details ? ` (${details})` : ''} à ${formatPrice(listing.price)} sur SpeedShift. Est-elle toujours disponible ?`;
  return whatsappUrl(phone, message);
}

const PARTS_CATEGORY = 'Pièces & Accessoires';
const availabilityOptions = [
  { value: 'DISPONIBLE', label: 'Disponible', style: 'bg-emerald-500' },
  { value: 'SUR_COMMANDE', label: 'Sur commande', style: 'bg-amber-500' },
  { value: 'RUPTURE', label: 'Rupture de stock', style: 'bg-red-500' }
];

function AvailabilityBadge({ value, className = '' }: { value?: string | null; className?: string }) {
  const option = availabilityOptions.find((item) => item.value === value);
  if (!option) return null;
  return <span className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold text-white ${option.style} ${className}`}>{option.label}</span>;
}

function SellPage() {
  const t = useT();
  const { id } = useParams();
  const editingId = id ? Number(id) : null;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const myListingsQuery = useQuery({ queryKey: ['my-listings'], queryFn: getMyListings, enabled: editingId !== null });
  const editingListing = editingId !== null ? myListingsQuery.data?.find((item) => item.id === editingId) : undefined;
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [photoError, setPhotoError] = useState('');
  const [uploading, setUploading] = useState(false);
  const submitLock = useRef(false);
  const [form, setForm] = useState({
    title: '',
    category: 'Motos',
    brand: '',
    model: '',
    year: '',
    mileage: '',
    city: '',
    price: '',
    description: '',
    availability: 'DISPONIBLE',
    fuel: '',
    transmission: '',
    showPhone: true
  });
  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    if (!editingListing || prefilled) return;
    setForm({
      title: editingListing.title ?? '',
      category: editingListing.category ?? 'Motos',
      brand: editingListing.brand ?? '',
      model: editingListing.model ?? '',
      year: editingListing.year ? String(editingListing.year) : '',
      mileage: editingListing.mileage ? String(editingListing.mileage) : '',
      city: editingListing.city ?? '',
      price: String(editingListing.price ?? ''),
      description: editingListing.description ?? '',
      availability: editingListing.availability ?? 'DISPONIBLE',
      fuel: editingListing.fuel ?? '',
      transmission: editingListing.transmission ?? '',
      showPhone: editingListing.showPhone ?? true
    });
    setPrefilled(true);
  }, [editingListing, prefilled]);
  useEffect(() => () => photoPreviews.forEach((preview) => URL.revokeObjectURL(preview)), [photoPreviews]);

  const mutation = useMutation({
    mutationFn: (payload: CreateListingPayload) => editingId !== null ? updateListing(editingId, payload) : createListing(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['listing'] });
      queryClient.invalidateQueries({ queryKey: ['home'] });
      queryClient.invalidateQueries({ queryKey: ['listings'] });
      queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      navigate('/my-listings');
    }
  });

  const updateField = (field: keyof typeof form, value: string) => setForm((previous) => ({ ...previous, [field]: value }));
  const handlePhotoChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    setPhotoError('');
    if (selected.length > 5) {
      event.target.value = '';
      setPhotoError('Vous pouvez ajouter jusqu’à 5 photos.');
      return;
    }
    const invalidFile = selected.find((file) => !file.type.startsWith('image/') || file.size > 12 * 1024 * 1024);
    if (invalidFile) {
      event.target.value = '';
      setPhotoError('Choisissez des images de 12 Mo maximum chacune.');
      return;
    }
    setPhotos(selected);
    setPhotoPreviews(selected.map((file) => URL.createObjectURL(file)));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitLock.current || mutation.isPending) return;
    setPhotoError('');
    if (editingId === null && photos.length === 0) {
      setPhotoError('Ajoutez au moins une photo.');
      return;
    }
    submitLock.current = true;
    setUploading(true);
    let imageUrl: string | undefined;
    try {
      const uploaded: string[] = [];
      for (const photo of photos) {
        uploaded.push((await uploadImage(await dataUrlToBlob(await imageFileToDataUrl(photo)))).url);
      }
      imageUrl = uploaded.length > 1 ? JSON.stringify(uploaded) : uploaded[0];
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : 'Impossible de traiter les photos sélectionnées.');
      submitLock.current = false;
      setUploading(false);
      return;
    }
    const isPartsCategory = form.category === PARTS_CATEGORY;
    mutation.mutate({
      title: form.title.trim(),
      category: form.category,
      brand: form.brand.trim() || undefined,
      model: form.model.trim() || undefined,
      year: !isPartsCategory && form.year ? Number(form.year) : undefined,
      mileage: !isPartsCategory && form.mileage ? Number(form.mileage) : undefined,
      city: form.city.trim() || undefined,
      price: Number(form.price),
      imageUrl,
      description: form.description.trim() || undefined,
      fuel: !isPartsCategory ? form.fuel || undefined : undefined,
      transmission: !isPartsCategory ? form.transmission || undefined : undefined,
      availability: form.category === PARTS_CATEGORY ? form.availability : undefined,
      showPhone: form.showPhone
    }, {
      onSettled: () => {
        submitLock.current = false;
        setUploading(false);
      }
    });
  };

  if (editingId !== null && myListingsQuery.isLoading) return <LoadingPanel />;
  if (editingId !== null && myListingsQuery.isError) return <ErrorPanel error={myListingsQuery.error} onRetry={() => myListingsQuery.refetch()} />;
  if (editingId !== null && !editingListing) return <ErrorPanel />;
  if (editingId !== null && !prefilled) return <LoadingPanel />;

  return (
    <div className="max-w-4xl rounded-[28px] border border-white/10 bg-[#121416] p-6 md:p-10">
      <div className="mb-8">
        <div className="text-[10px] uppercase tracking-[0.28em] text-ember">Poster une annonce</div>
        <h1 className="mt-2 font-display text-4xl uppercase text-white sm:text-5xl">{editingId !== null ? 'Modifier mon annonce' : 'Publier une annonce'}</h1>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-2 text-sm text-stone">Titre de l’annonce *
          <input required maxLength={255} value={form.title} onChange={(event) => updateField('title', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        <label className="space-y-2 text-sm text-stone">Catégorie *
          <select value={form.category} onChange={(event) => updateField('category', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white">
            {['Motos', 'Voitures', 'Jet Skis', 'Quads', 'Buggys', 'Pièces & Accessoires'].map((category) => <option key={category}>{category}</option>)}
          </select>
        </label>
        {form.category === PARTS_CATEGORY && (
          <label className="space-y-2 text-sm text-stone md:col-span-2">Disponibilité
            <select value={form.availability} onChange={(event) => updateField('availability', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white">
              {availabilityOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        )}
        <label className="space-y-2 text-sm text-stone">Marque
          <input maxLength={100} value={form.brand} onChange={(event) => updateField('brand', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        <label className="space-y-2 text-sm text-stone">Modèle
          <input maxLength={100} value={form.model} onChange={(event) => updateField('model', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        {form.category !== PARTS_CATEGORY && (<>
        <label className="space-y-2 text-sm text-stone">Année
          <input type="number" min="1900" max="2100" value={form.year} onChange={(event) => updateField('year', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        <label className="space-y-2 text-sm text-stone">Carburant
          <select value={form.fuel} onChange={(event) => updateField('fuel', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white">
            <option value="">Non précisé</option>
            {fuelOptions.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="space-y-2 text-sm text-stone">Boîte de vitesses
          <select value={form.transmission} onChange={(event) => updateField('transmission', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white">
            <option value="">Non précisée</option>
            {transmissionOptions.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="space-y-2 text-sm text-stone">Kilométrage
          <input type="number" min="0" value={form.mileage} onChange={(event) => updateField('mileage', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        </>)}
        <label className="space-y-2 text-sm text-stone">Prix (DH) *
          <input required type="number" min="0.01" step="0.01" value={form.price} onChange={(event) => updateField('price', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        <label className="space-y-2 text-sm text-stone">Ville
          <CityCombobox value={form.city} onChange={(city) => updateField('city', city)} className="bg-[#0d0f10]" />
        </label>
        <label className="space-y-2 text-sm text-stone md:col-span-2">
          Photos de l’annonce * (1 à 5)
          <input type="file" accept="image/*" multiple required={editingId === null} onChange={handlePhotoChange} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white file:mr-4 file:rounded-full file:border-0 file:bg-ember file:px-4 file:py-2 file:text-sm file:text-white" />
          <span className="block text-xs text-stone/70">{editingId !== null ? 'Laissez vide pour conserver les photos actuelles. ' : ''}Sélectionnez des photos dans votre téléphone. Elles seront redimensionnées automatiquement avant l’envoi.</span>
        </label>
        {photoPreviews.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:col-span-2">
            {photoPreviews.map((preview, index) => <img key={preview} src={preview} alt={`Aperçu de la photo ${index + 1}`} className="aspect-square w-full rounded-xl object-cover" />)}
          </div>
        )}
        {photoError && <p role="alert" className="text-sm text-red-400 md:col-span-2">{photoError}</p>}
        <label className="space-y-2 text-sm text-stone md:col-span-2">Description
          <textarea maxLength={2000} rows={5} value={form.description} onChange={(event) => updateField('description', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        <label className="flex items-center gap-3 text-sm text-stone md:col-span-2">
          <input type="checkbox" checked={form.showPhone} onChange={(event) => setForm((previous) => ({ ...previous, showPhone: event.target.checked }))} className="h-4 w-4 accent-[#D94A2B]" />
          {t('Afficher mon numéro de téléphone')}
        </label>
        
        {mutation.isError && (mutation.error instanceof ApiError && mutation.error.status === 403
          ? <p role="alert" className="text-sm text-red-400 md:col-span-2">Limite de 7 annonces atteinte pour un compte gratuit. <Link to="/subscription" className="underline">Passez Premium ou Pro</Link> pour publier davantage.</p>
          : <p role="alert" className="text-sm text-red-400 md:col-span-2">L’annonce n’a pas pu être enregistrée. Vérifiez les champs et réessayez.</p>)}
        <button type="submit" disabled={mutation.isPending || uploading} className="rounded-full bg-ember px-5 py-3 text-sm font-medium text-white disabled:opacity-60 md:col-span-2">
          {mutation.isPending || uploading ? 'Envoi en cours…' : editingId !== null ? 'Enregistrer les modifications' : 'Publier'}
        </button>
        {uploading && !mutation.isPending && <div className="md:col-span-2"><LoadingIndicator /></div>}
      </form>
    </div>
  );
}

function MyListingsPage() {
  const queryClient = useQueryClient();
  const [boostDurations, setBoostDurations] = useState<Record<number, BoostDuration>>({});
  const t = useT();
  const user = useAuthStore((state) => state.user);
  const listingsQuery = useQuery({ queryKey: ['my-listings', user?.email], queryFn: getMyListings, enabled: Boolean(user) });
  const statsQuery = useQuery({ queryKey: ['my-listing-stats', user?.email], queryFn: getMyListingStats, enabled: Boolean(user), staleTime: 0, refetchInterval: 30000 });
  const statsById = new Map((statsQuery.data ?? []).map((item) => [item.listingId, item]));
  const boostMutation = useMutation({ mutationFn: requestListingBoost });
  const deleteMutation = useMutation({
    mutationFn: deleteMyListing,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-listings'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'listings'] }),
        queryClient.invalidateQueries({ queryKey: ['home'] }),
        queryClient.invalidateQueries({ queryKey: ['listings'] })
      ]);
    }
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'PUBLISHED' | 'RESERVED' | 'SOLD' }) => updateListingStatus(id, status),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-listings'] }),
        queryClient.invalidateQueries({ queryKey: ['home'] }),
        queryClient.invalidateQueries({ queryKey: ['listings'] }),
        queryClient.invalidateQueries({ queryKey: ['listing'] })
      ]);
    }
  });

  return (
    <section className="space-y-6">
      <div>
        <div className="text-[10px] uppercase tracking-[0.28em] text-ember">Mon compte</div>
        <h1 className="mt-2 font-display text-4xl uppercase text-white sm:text-5xl">Mes annonces</h1>
        <p className="mt-2 text-stone/75">Consultez le statut de vos annonces ou supprimez celles dont vous n’avez plus besoin.</p>
      </div>
      {deleteMutation.isError && <p role="alert" className="text-sm text-red-400">Suppression impossible : {deleteMutation.error.message}</p>}
      {statsQuery.isLoading && <LoadingIndicator />}
      {statsQuery.isError && <p role="alert" className="text-sm text-red-400">Impossible de charger les statistiques. <button type="button" onClick={() => void statsQuery.refetch()} className="underline">{t('Réessayer')}</button></p>}
      {listingsQuery.isLoading ? <LoadingPanel /> : listingsQuery.isError ? <ErrorPanel error={listingsQuery.error} onRetry={() => listingsQuery.refetch()} /> : !listingsQuery.data ? <ErrorPanel /> : (
        listingsQuery.data.length === 0 ? (
          <div className="rounded-[24px] border border-white/10 bg-[#121416] p-10 text-center text-stone">
            Vous n’avez pas encore publié d’annonce.
            <Link to="/sell" className="mt-4 inline-flex rounded-full bg-ember px-5 py-3 text-sm font-medium text-white">Publier une annonce</Link>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {listingsQuery.data.map((listing) => {
              const days = boostDurations[listing.id] ?? 7;
              const price = BOOST_PRICES[days];
              const boostUrl = user ? whatsappUrl(CONTACT_PHONE, `Bonjour SpeedShift, je suis ${user.firstName} ${user.lastName} (${user.email}). Je souhaite booster mon annonce #${listing.id} « ${listing.title} » pour ${price} DH (${days} jours). Pouvez-vous m’indiquer les étapes de paiement ?`) : null;
              return (
              <article key={listing.id} className="flex flex-col overflow-hidden rounded-[24px] border border-white/10 bg-[#121416] sm:flex-row sm:items-center">
                {getListingFirstImage(listing.imageUrl) && <LoadingImage src={thumbUrl(getListingFirstImage(listing.imageUrl)!)} alt="" loading="lazy" className="h-48 w-full sm:h-40 sm:w-48 sm:shrink-0" />}
                <div className="flex-1 space-y-2 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-display text-xl uppercase text-white">{listing.title}</h2>
                    <span className="shrink-0 rounded-full border border-white/10 px-3 py-1 text-xs text-stone">{statusLabels[String(listing.status).toLowerCase()] ?? listing.status}</span>
                  </div>
                  <p className="text-xs text-stone">ID #{listing.id}</p>
                  {listing.sellerSubscription && <SubscriptionBadge plan={listing.sellerSubscription} />}
                  <p className="text-sm text-stone">{[listing.brand, listing.model, listing.city].filter(Boolean).join(' · ')}</p>
                  {listing.sellerCertified && <CertifiedBadge />}
                  <p className="font-display text-2xl text-ember">{formatPrice(listing.price)}</p>
                  <AvailabilityBadge value={listing.availability} />
                  {(() => {
                    const stats = statsById.get(listing.id);
                    return (<>
                      {stats && (
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone">
                          <span>{t('Vues')}: <b className="text-white">{stats.views}</b></span>
                          <span>WhatsApp: <b className="text-white">{stats.whatsapp}</b></span>
                          <span>{t('Appels')}: <b className="text-white">{stats.calls}</b></span>
                          <span>{t('Partages')}: <b className="text-white">{stats.shares}</b></span>
                          <span>{t('Messages')}: <b className="text-white">{stats.messages}</b></span>
                        </div>
                      )}
                    </>);
                  })()}
                </div>
                <div className="space-y-2 p-4 sm:w-60 sm:shrink-0">
                  {['published', 'reserved', 'sold'].includes(String(listing.status).toLowerCase()) && (
                    <div className="grid grid-cols-1 gap-2">
                      {String(listing.status).toLowerCase() !== 'published' && <button type="button" disabled={statusMutation.isPending} onClick={() => statusMutation.mutate({ id: listing.id, status: 'PUBLISHED' })} className="rounded-full border border-emerald-500/40 px-3 py-2 text-xs text-emerald-500 disabled:opacity-50">Remettre en vente</button>}
                      {String(listing.status).toLowerCase() === 'published' && <button type="button" disabled={statusMutation.isPending} onClick={() => statusMutation.mutate({ id: listing.id, status: 'RESERVED' })} className="rounded-full border border-amber-500/40 px-3 py-2 text-xs text-amber-500 disabled:opacity-50">Marquer réservé</button>}
                      {String(listing.status).toLowerCase() !== 'sold' && <button type="button" disabled={statusMutation.isPending} onClick={() => statusMutation.mutate({ id: listing.id, status: 'SOLD' })} className="rounded-full border border-white/20 px-3 py-2 text-xs text-white disabled:opacity-50">Marquer vendu</button>}
                    </div>
                  )}
                  <Link to={`/listing/${listing.id}/edit`} className="block w-full rounded-full border border-white/10 bg-white/5 px-4 py-2 text-center text-sm text-white">Modifier mon annonce</Link>
                  {String(listing.status).toLowerCase() === 'published' && (
                    <>
                      <label htmlFor={`boost-duration-${listing.id}`} className="block text-xs text-stone">{t('Durée du boost')}</label>
                      <select id={`boost-duration-${listing.id}`} value={days} onChange={(event) => {
                        const selected = BOOST_OPTIONS.find((option) => option === Number(event.target.value));
                        if (selected) setBoostDurations((current) => ({ ...current, [listing.id]: selected }));
                      }} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-2 text-sm text-white">
                        {BOOST_OPTIONS.map((option) => <option key={option} value={option}>{option} {t('jours')} — {BOOST_PRICES[option]} DH</option>)}
                      </select>
                      {boostUrl ? (
                        <a href={boostUrl} target="_blank" rel="noopener noreferrer" aria-disabled={boostMutation.isPending} onClick={(event) => {
                          if (boostMutation.isPending) event.preventDefault();
                          else boostMutation.mutate({ id: listing.id, days });
                        }} className="block w-full rounded-full border border-amber-400/50 bg-amber-400/10 px-4 py-2 text-center text-sm text-amber-300">
                          Booster cette annonce — {price} DH
                        </a>
                      ) : <p role="alert" className="text-xs text-red-400">{user ? t('Numéro WhatsApp indisponible.') : 'Veuillez vous reconnecter pour demander un boost.'}</p>}
                      {boostMutation.isError && boostMutation.variables?.id === listing.id && <p role="alert" className="text-xs text-red-400">Impossible de notifier l’administrateur. Vous pouvez envoyer votre demande sur WhatsApp.</p>}
                    </>
                  )}
                  <button type="button" disabled={deleteMutation.isPending} onClick={() => {
                    if (window.confirm(`Supprimer définitivement votre annonce « ${listing.title} » ?`)) {
                      deleteMutation.mutate(listing.id);
                    }
                  }} className="w-full rounded-full border border-red-500/40 px-4 py-2 text-sm text-red-400 disabled:opacity-50">
                    Supprimer mon annonce
                  </button>
                </div>
              </article>
              );
            })}
          </div>
        )
      )}
    </section>
  );
}

function FavoritesPage() {
  const userKey = useAuthStore((state) => state.user?.email) ?? 'guest';
  const favoriteIds = useFavoritesStore((state) => state.byUser[userKey]);
  const { data, isLoading, isError } = useQuery({ queryKey: ['listings', 'favorites'], queryFn: () => getListings() });

  if (isLoading) return <LoadingPanel />;
  if (isError || !data) return <ErrorPanel />;
  const favorites = data.filter((item: any) => (favoriteIds ?? []).includes(item.id));

  return (
    <section className="space-y-6">
      <div>
        <div className="text-[10px] uppercase tracking-[0.28em] text-ember">Mon compte</div>
        <h1 className="mt-2 font-display text-4xl uppercase text-white sm:text-5xl">Mes favoris</h1>
      </div>
      {favorites.length === 0 ? (
        <div className="rounded-[24px] border border-white/10 bg-[#121416] p-10 text-center text-stone">
          Vous n’avez pas encore de favoris. Touchez le cœur d’une annonce pour la retrouver ici.
          <Link to="/catalog" className="mt-4 inline-flex rounded-full bg-ember px-5 py-3 text-sm font-medium text-white">Parcourir le Market</Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5">
          {favorites.map((item: any) => <ListingCard key={item.id} listing={item} />)}
        </div>
      )}
    </section>
  );
}

function BoostOffer({ user, onDismiss }: { user: AuthUser; onDismiss: () => void }) {
  const t = useT();
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [retry, setRetry] = useState(0);
  const claimed = useRef(false);
  const subscription = useQuery({
    queryKey: ['subscription', user.email],
    queryFn: getSubscriptionInfo,
    staleTime: 0,
    refetchOnMount: 'always'
  });
  const pro = useQuery({
    queryKey: ['pro-status', user.email],
    queryFn: getProStatus,
    staleTime: 0,
    refetchOnMount: 'always'
  });

  useEffect(() => {
    if (subscription.isFetching || pro.isFetching || !subscription.data || !pro.data) return;
    if (subscription.data.isPremium || pro.data.pro) {
      onDismiss();
      return;
    }
    if (claimed.current) return;
    try {
      if (!isBoostDue(user)) {
        onDismiss();
        return;
      }
      localStorage.setItem(boostStorageKey(user), String(Date.now()));
      claimed.current = true;
      setStorageError(false);
      setReady(true);
    } catch (error) {
      console.error("Impossible de mémoriser l'affichage de Boost", error);
      setStorageError(true);
    }
  }, [subscription.isFetching, subscription.data, pro.isFetching, pro.data, user, onDismiss, retry]);

  if (subscription.isFetching || subscription.isPending || pro.isFetching || pro.isPending) return null;
  if (storageError) {
    return (
      <div role="alert" className="mx-auto mt-4 flex max-w-3xl flex-wrap items-center gap-3 rounded-xl border border-red-500/40 bg-[#121416] p-4 text-sm text-white">
        <span>{t("Impossible de mémoriser l'affichage de l'offre Boost.")}</span>
        <button type="button" className="underline" onClick={() => setRetry((value) => value + 1)}>{t('Réessayer')}</button>
        <button type="button" className="underline" onClick={onDismiss}>{t('Plus tard')}</button>
      </div>
    );
  }
  if (subscription.isError || !subscription.data || pro.isError || !pro.data) {
    return (
      <div role="alert" className="mx-auto mt-4 flex max-w-3xl flex-wrap items-center gap-3 rounded-xl border border-red-500/40 bg-[#121416] p-4 text-sm text-white">
        <span>{t("Impossible de vérifier l'offre Boost.")}</span>
        <button type="button" className="underline" onClick={() => { if (subscription.isError) void subscription.refetch(); if (pro.isError) void pro.refetch(); }}>{t('Réessayer')}</button>
        <button type="button" className="underline" onClick={onDismiss}>{t('Plus tard')}</button>
      </div>
    );
  }
  if (subscription.data.isPremium || pro.data.pro || !ready) return null;
  return <BoostDialog user={user} onDismiss={onDismiss} />;
}

const boostOffers = [
  { id: 'premium', title: 'Premium', price: '99 DH/mois', Icon: Star, perks: premiumBenefits, message: 'activer l’offre Premium SpeedShift à 99 DH/mois' },
  { id: 'pro', title: 'Pro Concessionnaire', price: '124 DH/mois', Icon: Users, perks: proBenefits, message: 'activer l’abonnement Pro Concessionnaire SpeedShift à 124 DH/mois' },
  { id: 'single', title: 'Boost d’une annonce', price: `À partir de ${BOOST_PRICES[7]} DH`, Icon: Rocket, perks: [...BOOST_OPTIONS.map((days) => `${BOOST_PRICES[days]} DH — ${days} jours`), 'Sans abonnement', 'Depuis « Mes annonces »'], message: '' },
  { id: 'referral', title: 'Parrainage', price: 'Gratuit', Icon: TrendingUp, perks: ['Invitez un vendeur avec votre code', '7 jours de Premium pour vous deux', 'À sa 1re annonce publiée'], message: '' }
];

function BoostDialog({ user, onDismiss }: { user: AuthUser; onDismiss: () => void }) {
  const t = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const offers = boostOffers.filter((offer) => !hidden.includes(offer.id));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    if (offers.length === 0) dialogRef.current?.close();
  }, [offers.length]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || offers.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      const step = (track.firstElementChild as HTMLElement | null)?.offsetWidth ?? track.clientWidth;
      const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 8;
      track.scrollTo({ left: atEnd ? 0 : track.scrollLeft + step + 16, behavior: 'smooth' });
    }, 3500);
    return () => window.clearInterval(timer);
  }, [offers.length]);

  return (
    <dialog ref={dialogRef} onClose={onDismiss} onKeyDown={(event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dialogRef.current?.close();
      }
    }} aria-labelledby="boost-title" className="boost-dialog m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-[28px] border border-white/10 bg-[#121416] p-0 text-white shadow-2xl backdrop:bg-black/80">
      <div className="space-y-4 bg-gradient-to-b from-[#28201e] via-[#161719] to-[#121416] p-5 text-center sm:p-6">
        <img src={logoSpeedshift} alt="SpeedShift" className="mx-auto h-14 w-14 rounded-full border border-white/10 object-cover shadow-lg" />
        <h2 id="boost-title" className="font-display text-3xl font-bold uppercase sm:text-4xl">{t('Boostez vos ventes !')}</h2>
        <div ref={trackRef} className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2" style={{ scrollbarWidth: 'none' }}>
          {offers.map(({ id, title, price, Icon, perks, message }) => {
            const url = message ? whatsappUrl(CONTACT_PHONE, `Bonjour, je suis ${user.firstName} (${user.email}). Je souhaite ${message}. Pouvez-vous m’indiquer les étapes ?`) : null;
            return (
              <div key={id} className="relative w-full shrink-0 snap-center space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5 text-left">
                <button type="button" aria-label={`Fermer l’offre ${title}`} onClick={() => setHidden((current) => [...current, id])} className="absolute right-3 top-3 rounded-full p-1 text-stone hover:bg-white/10 hover:text-white">
                  <X size={18} aria-hidden="true" />
                </button>
                <Icon className="text-ember" size={26} aria-hidden="true" />
                <h3 className="pr-8 font-display text-2xl uppercase">{title}</h3>
                <p className="text-2xl font-bold text-ember">{price}</p>
                <ul className="space-y-1 text-sm text-stone">{perks.map((perk) => <li key={perk}>• {t(perk)}</li>)}</ul>
                {id === 'single' ? (
                  <Link to="/my-listings" onClick={() => dialogRef.current?.close()} className="flex items-center justify-center gap-2 rounded-xl bg-ember px-4 py-3 font-bold text-white transition hover:brightness-110">{t('Choisir une annonce')}</Link>
                ) : url ? (
                  <a href={url} target="_blank" rel="noopener noreferrer" onClick={onDismiss} className="flex items-center justify-center gap-2 rounded-xl bg-ember px-4 py-3 font-bold text-white transition hover:brightness-110">{t('Activer')}</a>
                ) : (
                  <Link to="/account" onClick={() => dialogRef.current?.close()} className="flex items-center justify-center gap-2 rounded-xl bg-ember px-4 py-3 font-bold text-white transition hover:brightness-110">Obtenir mon code</Link>
                )}
              </div>
            );
          })}
        </div>
        <button type="button" autoFocus onClick={() => dialogRef.current?.close()} className="text-sm text-stone underline hover:text-white">{t('Plus tard')}</button>
      </div>
    </dialog>
  );
}

function LoginPage() {
  const { setUser } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(() => new URLSearchParams(location.search).get('ref') ? 'register' : 'login');
  const [agency, setAgency] = useState(false);
  const [referralCode, setReferralCode] = useState(() => (new URLSearchParams(location.search).get('ref') ?? '').toUpperCase());
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: ''
  });
  const [error, setError] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [info, setInfo] = useState<string | null>(null);
  const [resetRequested, setResetRequested] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);

  const beginRequest = () => {
    if (pendingRef.current) return false;
    pendingRef.current = true;
    setPending(true);
    return true;
  };
  const endRequest = () => {
    pendingRef.current = false;
    setPending(false);
  };

  const finishLogin = (response: any) => {
    const user: AuthUser = {
      email: response.email,
      firstName: response.firstName,
      lastName: response.lastName,
      role: response.role,
      token: response.token,
      refreshToken: response.refreshToken
    };
    setUser(user);
    const from = (location.state as { from?: string } | null)?.from;
    navigate(response.role === 'ADMIN' ? '/admin' : from && from.startsWith('/') ? from : response.role === 'AGENCY' ? '/agence' : '/catalog');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!beginRequest()) return;
    setError(null);
    setInfo(null);

    try {
      if (mode === 'login') {
        finishLogin(await loginUser(form.email, form.password));
        return;
      }
      await registerUser({
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        phone: `+212${form.phone.replace(/\D/g, '')}`,
        password: form.password,
        agency,
        referralCode: referralCode.trim() || undefined
      });
      setCode('');
      setPendingEmail(form.email);
      setInfo(`Un code à 6 chiffres a été envoyé à ${form.email}.`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 403 && mode === 'login') {
        setCode('');
        setPendingEmail(form.email);
        setInfo('Votre e-mail n’est pas encore vérifié. Saisissez le code reçu ou demandez-en un nouveau.');
        return;
      }
      if (e instanceof ApiError && e.status === 409) {
        setError('Un compte existe déjà avec cet e-mail. Connectez-vous.');
        return;
      }
      setError(mode === 'login' ? 'Identifiants invalides ou service indisponible.' : 'Inscription impossible. Vérifiez vos informations et réessayez.');
    } finally {
      endRequest();
    }
  };

  const handleVerify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!pendingEmail || !beginRequest()) return;
    setError(null);
    try {
      const verified = await verifyEmail(pendingEmail, code.trim());
      trackEvent('sign_up', { method: 'email' });
      finishLogin(verified);
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      setError(
        status === 410 ? 'Ce code a expiré. Demandez-en un nouveau.'
        : status === 429 ? 'Trop de tentatives. Demandez un nouveau code.'
        : status === 400 ? 'Code incorrect.'
        : 'Vérification impossible. Réessayez.'
      );
    } finally {
      endRequest();
    }
  };

  const handleResend = async () => {
    if (!pendingEmail || !beginRequest()) return;
    setError(null);
    setInfo(null);
    try {
      await resendVerificationCode(pendingEmail);
      setInfo(`Un nouveau code a été envoyé à ${pendingEmail}.`);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 429 ? 'Patientez une minute avant de redemander un code.' : 'Envoi impossible. Réessayez.');
    } finally {
      endRequest();
    }
  };

  const handlePasswordResetRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!beginRequest()) return;
    setError(null);
    setInfo(null);
    try {
      await requestPasswordReset(form.email);
      setResetRequested(true);
      setInfo('Si un compte vérifié existe pour cette adresse, un code de réinitialisation lui a été envoyé.');
    } catch {
      setError('Demande impossible. Vérifiez votre adresse e-mail et réessayez.');
    } finally {
      endRequest();
    }
  };

  const handlePasswordResetResend = async () => {
    if (!beginRequest()) return;
    setError(null);
    setInfo(null);
    try {
      await requestPasswordReset(form.email);
      setInfo('Si un compte vérifié existe pour cette adresse, un code de réinitialisation lui a été envoyé.');
    } catch {
      setError('Envoi impossible. Réessayez.');
    } finally {
      endRequest();
    }
  };

  const handlePasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setInfo(null);
    if (newPassword !== confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    if (!beginRequest()) return;
    try {
      await resetPassword(form.email, resetCode.trim(), newPassword);
      setMode('login');
      setResetRequested(false);
      setResetCode('');
      setNewPassword('');
      setConfirmPassword('');
      setForm((current) => ({ ...current, password: '' }));
      setInfo('Mot de passe modifié. Vous pouvez maintenant vous connecter.');
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      setError(
        status === 400 ? 'Code invalide ou expiré. Vérifiez le code reçu, ou demandez-en un nouveau.'
        : 'Réinitialisation impossible. Réessayez.'
      );
    } finally {
      endRequest();
    }
  };

  if (mode === 'forgot') {
    return (
      <div className="mx-auto max-w-lg rounded-[28px] border border-white/10 bg-[#121416] p-6 sm:p-8">
        <h1 className="font-display text-3xl uppercase text-white">Mot de passe oublié</h1>
        <p className="mt-3 text-sm text-stone">Recevez un code de vérification par e-mail pour choisir un nouveau mot de passe.</p>
        {pending && <div className="mt-4"><LoadingIndicator /></div>}
        {!resetRequested ? (
          <form onSubmit={handlePasswordResetRequest} className="mt-6 space-y-4">
            <input required type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Adresse email" />
            {info && <p role="status" className="text-sm text-emerald-400">{info}</p>}
            {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
            <button type="submit" disabled={pending} className="w-full rounded-full bg-ember px-5 py-3 text-sm font-medium text-white disabled:opacity-60">Envoyer un code</button>
          </form>
        ) : (
          <>
            <p className="mt-4 text-sm text-stone">{info}</p>
            <form onSubmit={handlePasswordReset} className="mt-6 space-y-4">
              <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={resetCode} onChange={(event) => setResetCode(event.target.value.replace(/\D/g, '').slice(0, 6))} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-center text-2xl tracking-[0.5em] text-white placeholder:text-stone/60" placeholder="000000" aria-label="Code de vérification" />
              <input required type="password" minLength={8} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Nouveau mot de passe" />
              <input required type="password" minLength={8} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Confirmer le mot de passe" />
              {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
              <button type="submit" disabled={pending || resetCode.length !== 6} className="w-full rounded-full bg-ember px-5 py-3 text-sm font-medium text-white disabled:opacity-60">Modifier le mot de passe</button>
            </form>
            <button type="button" disabled={pending} onClick={handlePasswordResetResend} className="mt-4 text-sm text-ember hover:underline disabled:opacity-60">Renvoyer le code</button>
          </>
        )}
        <button type="button" disabled={pending} onClick={() => { setMode('login'); setResetRequested(false); setError(null); setInfo(null); }} className="mt-5 block text-sm text-stone hover:text-white disabled:opacity-60">Retour à la connexion</button>
      </div>
    );
  }

  if (pendingEmail) {
    return (
      <div className="mx-auto max-w-lg rounded-[28px] border border-white/10 bg-[#121416] p-6 sm:p-8">
        <h1 className="font-display text-3xl uppercase text-white">Vérifiez votre e-mail</h1>
        <p className="mt-3 text-sm text-stone">Saisissez le code à 6 chiffres envoyé à <strong className="text-white">{pendingEmail}</strong>. Il est valable 15 minutes.</p>
        {pending && <div className="mt-4"><LoadingIndicator /></div>}
        <form onSubmit={handleVerify} className="mt-6 space-y-4">
          <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-center text-2xl tracking-[0.5em] text-white placeholder:text-stone/60" placeholder="000000" />
          {info && <p className="text-sm text-emerald-400">{info}</p>}
          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
          <button type="submit" disabled={pending || code.length !== 6} className="w-full rounded-full bg-ember px-5 py-3 text-sm font-medium text-white disabled:opacity-60">Valider</button>
        </form>
        <div className="mt-4 flex justify-between text-sm">
          <button type="button" disabled={pending} onClick={handleResend} className="text-ember hover:underline disabled:opacity-60">Renvoyer le code</button>
          <button type="button" disabled={pending} onClick={() => { setPendingEmail(null); setError(null); setInfo(null); }} className="text-stone hover:text-white disabled:opacity-60">Retour</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg rounded-[28px] border border-white/10 bg-[#121416] p-6 sm:p-8">
      <div className="flex gap-2 rounded-full border border-white/10 bg-[#0d0f10] p-1">
        <button type="button" disabled={pending} onClick={() => setMode('login')} className={`flex-1 rounded-full px-4 py-2 text-sm ${mode === 'login' ? 'bg-ember text-white' : 'text-stone'}`}>
          Connexion
        </button>
        <button type="button" disabled={pending} onClick={() => setMode('register')} className={`flex-1 rounded-full px-4 py-2 text-sm ${mode === 'register' ? 'bg-ember text-white' : 'text-stone'}`}>
          Inscription
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        {mode === 'register' && (
          <label className="flex items-center gap-2 text-sm text-stone">
            <input type="checkbox" checked={agency} onChange={(event) => setAgency(event.target.checked)} />
            Je m'inscris en tant qu'agence de location
          </label>
        )}
        {mode === 'register' && (
          <input value={referralCode} maxLength={20} onChange={(e) => setReferralCode(e.target.value.toUpperCase())} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Code de parrainage (facultatif)" />
        )}
        {mode === 'register' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Prénom" />
            <input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Nom" />
          </div>
        )}

        {mode === 'register' && (
          <label className="block space-y-2 text-sm text-stone">
            Téléphone marocain
            <span className="flex overflow-hidden rounded-xl border border-white/10 bg-[#0d0f10]">
              <span className="flex items-center border-r border-white/10 px-4 text-stone">+212</span>
              <input
                required
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                pattern="[67][0-9]{8}"
                maxLength={9}
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value.replace(/\D/g, '').slice(0, 9) })}
                className="w-full bg-transparent p-3 text-white placeholder:text-stone/60"
                placeholder="6 12 34 56 78"
                title="Saisissez les 9 chiffres après +212 (commence par 6 ou 7)."
              />
            </span>
            <span className="block text-xs text-stone/60">Saisissez les 9 chiffres après +212.</span>
          </label>
        )}

        <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Adresse email" />
        <input required type="password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Mot de passe" />

        {error && <p className="text-sm text-red-400">{error}</p>}
        {info && <p role="status" className="text-sm text-emerald-400">{info}</p>}
        {pending && <LoadingIndicator />}

        <button type="submit" disabled={pending} className="w-full rounded-full bg-ember px-5 py-3 text-sm font-medium text-white disabled:opacity-60">
          {mode === 'login' ? 'Se connecter' : 'Créer mon compte'}
        </button>
      </form>
      {mode === 'login' && <button type="button" disabled={pending} onClick={() => { setMode('forgot'); setResetRequested(false); setError(null); setInfo(null); }} className="mt-4 text-sm text-ember hover:underline disabled:opacity-60">Mot de passe oublié ?</button>}
    </div>
  );
}

const chartColors = ['#ff5a1f', '#38bdf8', '#34d399', '#fbbf24', '#a78bfa', '#f472b6', '#94a3b8'];

function DonutChart({ data, centerLabel }: { data: [string, number][]; centerLabel?: string }) {
  const items = data.filter(([, value]) => value > 0);
  const total = items.reduce((sum, [, value]) => sum + value, 0);
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label={items.map(([label, value]) => `${label} : ${value}`).join(', ') || 'Aucune donnée'}>
          <circle cx="50" cy="50" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="14" />
          {items.map(([label, value], index) => {
            const length = (value / total) * circumference;
            const segment = <circle key={label} cx="50" cy="50" r={radius} fill="none" stroke={chartColors[index % chartColors.length]} strokeWidth="14" strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-offset} />;
            offset += length;
            return segment;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-3xl text-white">{total}</span>
          {centerLabel && <span className="text-[10px] uppercase tracking-[0.2em] text-stone/70">{centerLabel}</span>}
        </div>
      </div>
      <ul className="w-full space-y-2 text-sm">
        {items.length === 0 && <li className="text-stone">Aucune donnée.</li>}
        {items.map(([label, value], index) => (
          <li key={label} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 text-white"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: chartColors[index % chartColors.length] }} /><span className="truncate">{label}</span></span>
            <span className="shrink-0 text-stone">{value} · {Math.round((value / total) * 100)} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AreaChart({ labels, values, showTotal = true }: { labels: string[]; values: number[]; showTotal?: boolean }) {
  const width = 600;
  const height = 160;
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? width / (values.length - 1) : width;
  const points = values.map((value, index) => [index * step, height - (value / max) * (height - 16) - 4] as const);
  const line = points.map(([x, y]) => `${x},${y}`).join(' ');
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="h-44 w-full text-ember" role="img" aria-label="Courbe des visites">
        {[0.25, 0.5, 0.75].map((ratio) => <line key={ratio} x1="0" x2={width} y1={height * ratio} y2={height * ratio} stroke="rgba(255,255,255,0.06)" />)}
        <polygon points={`0,${height} ${line} ${width},${height}`} fill="currentColor" opacity="0.18" />
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {points.map(([x, y], index) => <circle key={labels[index]} cx={x} cy={y} r="3" fill="currentColor" vectorEffect="non-scaling-stroke"><title>{`${labels[index]} : ${values[index]}`}</title></circle>)}
      </svg>
      <div className="mt-2 flex justify-between gap-2 text-[10px] text-stone/60">
        {labels.filter((_, index) => index === 0 || index === labels.length - 1 || (labels.length > 4 && index === Math.floor((labels.length - 1) / 2)))
          .map((label) => <span key={label}>{label.slice(8, 10)}/{label.slice(5, 7)}</span>)}
      </div>
      <div className="mt-1 text-xs text-stone/70">Pic : {Math.max(0, ...values)}{showTotal ? ` · Total : ${values.reduce((a, b) => a + b, 0)}` : ''}</div>
    </div>
  );
}

function DashboardOverview({ stats, overview, users, listings, views, visits, activity, visitorStats, range, onOpen }: {
  stats: AdminDashboardStats;
  overview?: AdminOverview;
  users: AdminUser[];
  listings: AdminListing[];
  views: AdminListingView[];
  visits: AdminSiteVisit[];
  activity?: AdminActivityStats;
  visitorStats: VisitorStats;
  range: { from: string; to: string };
  onOpen: (section: 'users' | 'listings' | 'views' | 'visits' | 'reports') => void;
}) {
  const dailyVisitors = visitorStats.dailyData.filter((day) => day.date >= range.from && day.date <= range.to);
  const sampleUniqueVisitors = new Set(visits.map((visit) => visit.visitorId)).size;
  const anonymousVisitors = new Set(visits.filter((visit) => visit.userId == null).map((visit) => visit.visitorId)).size;
  const admins = users.filter((user) => user.role === 'ADMIN').length;

  const countBy = <T,>(items: T[], key: (item: T) => string) => {
    const map = new Map<string, number>();
    items.forEach((item) => map.set(key(item), (map.get(key(item)) ?? 0) + 1));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  };
  const byCategory = countBy(listings, (listing) => listing.category || 'Autre').slice(0, 6);
  const byCity = countBy(listings.filter((listing) => listing.city), (listing) => listing.city as string).slice(0, 5);
  const topViewed = countBy(views, (view) => `${view.listingId}|${view.listingTitle}`).slice(0, 5);
  const topPages = countBy(visits, (visit) => visit.path).slice(0, 5);
  const visitorName = (visit: AdminSiteVisit) => (visit.email ? `${visit.firstName ?? ''} ${visit.lastName ?? ''}`.trim() || visit.email : `Anonyme #${visit.visitorId.slice(0, 8)}`);
  const fmt = (value: string | null) => (value ? new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

  const kpis: [string, string | number, string][] = [
    ['Utilisateurs', stats.totalUsers, `${stats.activeUsers} actifs · ${stats.disabledUsers} suspendus · ${admins} admin`],
    ['Nouveaux (30 j)', stats.newUsersLast30Days, `${overview?.newUsersLast7Days ?? 0} sur les 7 derniers jours`],
    ['Annonces', stats.totalListings, `${stats.publishedListings} publiées · ${overview?.newListingsLast7Days ?? 0} nouvelles (7 j)`],
    ['Réservées / Vendues', `${overview?.reservedListings ?? 0} / ${overview?.soldListings ?? 0}`, `${overview?.archivedListings ?? 0} archivées`],
    ['Signalements ouverts', overview?.openReports ?? 0, `${overview?.totalReports ?? 0} au total`],
    ['Conversations', overview?.conversations ?? 0, `${overview?.messages ?? 0} messages échangés`],
    ['Prix moyen', formatPrice(stats.averagePublishedPrice), 'Annonces publiées'],
    ['Visiteurs uniques', activity?.visitors ?? 0, 'Navigateurs distincts sur la période'],
    ['Visites enregistrées', visits.length, 'Dernières 500 pages vues'],
    ['Consultations d\'annonces', views.length, 'Par utilisateurs connectés'],
    ['Temps moyen / visiteur', formatDuration(activity?.averageSecondsPerVisitor ?? 0), 'Temps visible estimé sur la période']
  ];
  const card = 'rounded-[24px] border border-white/10 bg-[#121416] p-5';
  const bar = (label: string, value: number, max: number) => (
    <li key={label} className="space-y-1">
      <div className="flex justify-between gap-3 text-sm text-white"><span className="truncate">{label}</span><span className="text-stone">{value}</span></div>
      <div className="h-2 rounded-full bg-white/10"><div className="h-2 rounded-full bg-ember" style={{ width: `${(value / max) * 100}%` }} /></div>
    </li>
  );

  return (
    <section aria-label="Dashboard" className="space-y-8">
      {([['Communauté', [0, 1, 5, 4]], ['Annonces', [2, 3, 6]], ['Audience', [7, 8, 9, 10]]] as [string, number[]][]).map(([group, indexes]) => (
        <div key={group} className="space-y-3">
          <h2 className="text-xs uppercase tracking-[0.28em] text-ember">{group}</h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            {indexes.map((index) => {
              const [label, value, hint] = kpis[index];
              return (
                <article key={label} className={`${card} min-w-0 border-t-2 border-t-ember/60 !p-3 sm:!p-5`}>
                  <h3 className="text-xs uppercase tracking-[0.12em] text-stone/70 sm:tracking-[0.2em]">{label}</h3>
                  <p className="mt-2 break-words font-display text-2xl uppercase text-white sm:text-4xl">{value}</p>
                  <p className="mt-1 text-xs text-stone/70">{hint}</p>
                </article>
              );
            })}
          </div>
        </div>
      ))}

      <div className="grid gap-6 lg:grid-cols-3">
        <article className={`${card} lg:col-span-2`}>
          <h2 className="font-display text-2xl uppercase text-white">Visiteurs uniques par jour</h2>
          <p className="text-xs text-stone/70">Période sélectionnée, limitée aux 90 jours conservés. Les visites supprimées auparavant ne sont pas récupérables.</p>
          {dailyVisitors.length > 0 ? <div className="mt-5"><AreaChart labels={dailyVisitors.map((day) => day.date)} values={dailyVisitors.map((day) => day.visitorCount)} showTotal={false} /></div> : <p className="mt-5 text-sm text-stone">Aucune donnée conservée pour cette période.</p>}
        </article>
        <article className={card}>
          <h2 className="font-display text-2xl uppercase text-white">Visiteurs récents</h2>
          <p className="text-xs text-stone/70">Échantillon des 500 dernières pages vues.</p>
          <div className="mt-5"><DonutChart centerLabel="visiteurs" data={[['Connectés uniquement', Math.max(sampleUniqueVisitors - anonymousVisitors, 0)], ['Au moins une visite anonyme', anonymousVisitors]]} /></div>
        </article>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <article className={card}>
          <h2 className="font-display text-2xl uppercase text-white">Statut des annonces</h2>
          <div className="mt-5"><DonutChart centerLabel="annonces" data={[
            ['En ligne', stats.publishedListings],
            ['Réservées', overview?.reservedListings ?? 0],
            ['Vendues', overview?.soldListings ?? 0],
            ['Archivées', overview?.archivedListings ?? 0],
            ['Refusées', stats.rejectedListings]
          ]} /></div>
        </article>
        <article className={card}>
          <h2 className="font-display text-2xl uppercase text-white">Annonces par catégorie</h2>
          <div className="mt-5"><DonutChart centerLabel="annonces" data={byCategory as [string, number][]} /></div>
        </article>
        <article className={card}>
          <h2 className="font-display text-2xl uppercase text-white">Comptes utilisateurs</h2>
          <div className="mt-5"><DonutChart centerLabel="comptes" data={[['Actifs', Math.max(stats.activeUsers - admins, 0)], ['Admins', admins], ['Suspendus', stats.disabledUsers]]} /></div>
        </article>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <article className={card}>
          <h2 className="font-display text-2xl uppercase text-white">Engagement (30 jours)</h2>
          <div className="mt-5"><DonutChart centerLabel="actions" data={[['Vues', overview?.views30Days ?? 0], ['WhatsApp', overview?.whatsapp30Days ?? 0], ['Appels', overview?.calls30Days ?? 0], ['Partages', overview?.shares30Days ?? 0]]} /></div>
        </article>
        <article className={card}>
          <h2 className="font-display text-2xl uppercase text-white">Annonces par ville</h2>
          <ul className="mt-4 space-y-3">{byCity.length ? byCity.map(([k, n]) => bar(k, n, byCity[0][1])) : <li className="text-sm text-stone">Aucune donnée.</li>}</ul>
        </article>
        <article className={card}>
          <h2 className="font-display text-2xl uppercase text-white">Pages les plus vues (500 dernières visites)</h2>
          <ul className="mt-4 space-y-3">{topPages.length ? topPages.map(([path, n]) => bar(path, n, topPages[0][1])) : <li className="text-sm text-stone">Aucune donnée.</li>}</ul>
        </article>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <article className={card}>
          <h2 className="font-display text-2xl uppercase text-white">Annonces les plus consultées</h2>
          <ul className="mt-4 space-y-3">{topViewed.length ? topViewed.map(([k, n]) => bar(k.split('|')[1], n, topViewed[0][1])) : <li className="text-sm text-stone">Aucune donnée.</li>}</ul>
        </article>
        <article className={card}>
          <h2 className="font-display text-2xl uppercase text-white">Top vendeurs</h2>
          <ul className="mt-4 space-y-3">
            {(overview?.topSellers ?? []).length ? (overview?.topSellers ?? []).map((seller) => bar(seller.sellerName, seller.listings, overview?.topSellers[0].listings ?? 1)) : <li className="text-sm text-stone">Aucune donnée.</li>}
          </ul>
        </article>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <article className={card}>
          <div className="flex items-center justify-between"><h2 className="font-display text-2xl uppercase text-white">Derniers inscrits</h2><button type="button" onClick={() => onOpen('users')} className="text-xs uppercase tracking-[0.2em] text-ember">Tout voir</button></div>
          <ul className="mt-4 space-y-3">
            {[...users].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')).slice(0, 5).map((user) => (
              <li key={user.id} className="flex justify-between gap-3 text-sm"><span className="truncate text-white">{user.firstName} {user.lastName} <span className="text-stone">· {user.email}</span></span><span className="shrink-0 text-xs text-stone">{fmt(user.createdAt)}</span></li>
            ))}
            {users.length === 0 && <li className="text-sm text-stone">Aucun utilisateur.</li>}
          </ul>
        </article>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <article className={card}>
          <h2 className="font-display text-2xl uppercase text-white">Temps actif par utilisateur</h2>
          <ul className="mt-4 space-y-3">
            {(activity?.users ?? []).slice(0, 8).map((item) => (
              <li key={item.userId} className="flex justify-between gap-3 text-sm"><span className="truncate text-white">{item.firstName} {item.lastName} <span className="text-stone">· {item.email}</span></span><span className="shrink-0 text-xs text-stone">{formatDuration(item.totalSeconds)} · {item.activeDays} j</span></li>
            ))}
            {!activity?.users.length && <li className="text-sm text-stone">Aucune donnée sur la période.</li>}
          </ul>
        </article>
        <article className={card}>
          <div className="flex items-center justify-between"><h2 className="font-display text-2xl uppercase text-white">Activité des visiteurs</h2><button type="button" onClick={() => onOpen('visits')} className="text-xs uppercase tracking-[0.2em] text-ember">Tout voir</button></div>
          <ul className="mt-4 space-y-3">
            {visits.slice(0, 6).map((visit) => (
              <li key={visit.id} className="flex justify-between gap-3 text-sm"><span className="truncate text-white">{visitorName(visit)} <span className="text-stone">· {visit.path}</span></span><span className="shrink-0 text-xs text-stone">{fmt(visit.visitedAt)}</span></li>
            ))}
            {visits.length === 0 && <li className="text-sm text-stone">Aucune visite.</li>}
          </ul>
        </article>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <article className={card}>
          <div className="flex items-center justify-between"><h2 className="font-display text-2xl uppercase text-white">Dernières consultations</h2><button type="button" onClick={() => onOpen('views')} className="text-xs uppercase tracking-[0.2em] text-ember">Tout voir</button></div>
          <ul className="mt-4 space-y-3">
            {views.slice(0, 6).map((view) => (
              <li key={view.id} className="flex justify-between gap-3 text-sm"><span className="truncate text-white">{view.firstName} {view.lastName} <span className="text-stone">→ {view.listingTitle}</span></span><span className="shrink-0 text-xs text-stone">{fmt(view.viewedAt)}</span></li>
            ))}
            {views.length === 0 && <li className="text-sm text-stone">Aucune consultation.</li>}
          </ul>
        </article>
      </div>
    </section>
  );
}

type Period = 'today' | 'last90' | 'month' | 'year' | 'custom';

const localDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const periodRange = (period: Period, customFrom: string, customTo: string) => {
  const now = new Date();
  const today = localDay(now);
  if (period === 'today') return { from: today, to: today };
  if (period === 'last90') {
    const start = new Date(now);
    start.setDate(start.getDate() - 89);
    return { from: localDay(start), to: today };
  }
  if (period === 'month') return { from: localDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: today };
  if (period === 'year') return { from: `${now.getFullYear()}-01-01`, to: today };
  return { from: customFrom || today, to: customTo || today };
};

const formatDuration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60) return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
  return minutes > 0 ? `${minutes} min ${String(seconds % 60).padStart(2, '0')} s` : `${seconds} s`;
};

function UserPremiumControls({ user, refresh }: { user: AdminUser; refresh: () => Promise<void> }) {
  const [expiresAt, setExpiresAt] = useState('');
  const [validationError, setValidationError] = useState('');
  const premium = useMutation({
    mutationFn: (until: string | null) => setAdminUserPremium(user.id, until),
    onSuccess: async () => { setExpiresAt(''); setValidationError(''); await refresh(); }
  });
  const pro = useMutation({
    mutationFn: (until: string | null) => setAdminUserPro(user.id, until),
    onSuccess: refresh
  });
  const certification = useMutation({
    mutationFn: (certified: boolean) => setAdminUserCertification(user.id, certified),
    onSuccess: refresh
  });
  const active = Boolean(user.premiumUntil && new Date(user.premiumUntil).getTime() > Date.now());
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const date = new Date(expiresAt);
    if (!expiresAt || Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
      setValidationError('Choisissez une date et une heure futures.');
      return;
    }
    setValidationError('');
    premium.mutate(date.toISOString());
  };
  return (
    <div className="admin-premium-controls space-y-2">
      <p className={active ? 'text-amber-400' : 'text-stone/70'}>
        {active && user.premiumUntil ? `Premium jusqu’au ${new Date(user.premiumUntil).toLocaleString('fr-MA')}` : 'Premium inactif'}
      </p>
      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <label className="sr-only" htmlFor={`premium-expiry-${user.id}`}>Expiration du premium pour {user.firstName} {user.lastName}</label>
        <input id={`premium-expiry-${user.id}`} type="datetime-local" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} required className="rounded-xl border border-white/10 bg-[#0d0f10] p-2 text-xs text-white" />
        <button type="submit" disabled={premium.isPending} className="rounded-full border border-amber-400/40 px-3 py-2 text-xs text-white disabled:opacity-50">{active ? 'Modifier' : 'Activer'}</button>
        {user.premiumUntil && <button type="button" disabled={premium.isPending} onClick={() => premium.mutate(null)} className="rounded-full border border-white/10 px-3 py-2 text-xs text-white disabled:opacity-50">Retirer premium</button>}
      </form>
      <button type="button" disabled={certification.isPending} onClick={() => certification.mutate(!user.speedshiftCertified)} className="rounded-full border border-blue-400/40 px-3 py-2 text-xs text-white disabled:opacity-50">
        {user.speedshiftCertified ? 'Retirer la certification' : 'Certifier SpeedShift'}
      </button>
      <div className="flex flex-wrap items-center gap-2">
        <span className={user.proUntil && new Date(user.proUntil).getTime() > Date.now() ? 'text-amber-400' : 'text-stone/70'}>
          {user.proUntil && new Date(user.proUntil).getTime() > Date.now() ? `Pro jusqu’au ${new Date(user.proUntil).toLocaleDateString('fr-MA')}` : 'Pro inactif'}
        </span>
        <button type="button" disabled={pro.isPending} onClick={() => pro.mutate(new Date(Date.now() + 30 * 86400000).toISOString())} className="rounded-full border border-amber-400/40 px-3 py-2 text-xs text-white disabled:opacity-50">Activer Pro 30 j (124 DH)</button>
        {user.proUntil && <button type="button" disabled={pro.isPending} onClick={() => pro.mutate(null)} className="rounded-full border border-white/10 px-3 py-2 text-xs text-white disabled:opacity-50">Retirer Pro</button>}
      </div>
      {user.speedshiftCertified && <CertifiedBadge />}
      {(validationError || premium.isError || certification.isError) && <p role="alert" className="text-xs text-red-400">{validationError || 'Action impossible. Vérifiez vos droits et réessayez.'}</p>}
    </div>
  );
}

function AdminPage() {
  const t = useT();
  const currentUserEmail = useAuthStore((state) => state.user?.email);
  const queryClient = useQueryClient();
  const [section, setSection] = useState<'stats' | 'users' | 'agencies' | 'listings' | 'subscriptions' | 'views' | 'visits' | 'reports' | 'analytics' | 'audit'>('stats');
  const visitsQuery = useQuery({ queryKey: ['admin', 'visits'], queryFn: getAdminSiteVisits, enabled: section === 'visits' || section === 'stats' });
  const visitorStatsQuery = useQuery({ queryKey: ['admin', 'visitor-stats'], queryFn: () => getVisitorStats(), enabled: section === 'visits' || section === 'stats' });
  const [search, setSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [adjustListingId, setAdjustListingId] = useState('');
  const selectedUserHeadingRef = useRef<HTMLHeadingElement>(null);
  const userSearchRef = useRef<HTMLInputElement>(null);
  const returningToUsersRef = useRef(false);
  const selectedUserIdRef = useRef<number | null>(null);
  const viewsQuery = useQuery({ queryKey: ['admin', 'views'], queryFn: getAdminListingViews, enabled: section === 'views' || section === 'stats' });
  const statsQuery = useQuery({ queryKey: ['admin', 'stats'], queryFn: getAdminStats, enabled: section === 'stats' });
  const usersQuery = useQuery({ queryKey: ['admin', 'users'], queryFn: getAdminUsers, enabled: section === 'users' || section === 'stats' });
  const listingsQuery = useQuery({ queryKey: ['admin', 'listings'], queryFn: getAdminListings, enabled: section === 'listings' || section === 'stats' || section === 'views' });
  const [period, setPeriod] = useState<Period>('last90');
  const overviewQuery = useQuery({ queryKey: ['admin', 'overview'], queryFn: getAdminOverview, enabled: section === 'stats' });
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const range = periodRange(period, customFrom, customTo);
  const activityQuery = useQuery({ queryKey: ['admin', 'activity', range.from, range.to], queryFn: () => getAdminActivity(range.from, range.to), enabled: section === 'stats' && range.from <= range.to });
  const oldestVisitDay = new Date();
  oldestVisitDay.setDate(oldestVisitDay.getDate() - 89);
  const visitorRange = { from: localDay(oldestVisitDay), to: localDay(new Date()) };
  const visitorActivityQuery = useQuery({
    queryKey: ['admin', 'activity', visitorRange.from, visitorRange.to],
    queryFn: () => getAdminActivity(visitorRange.from, visitorRange.to),
    enabled: section === 'visits'
  });
  const inRange = (value: string | null) => Boolean(value) && localDay(new Date(value as string)) >= range.from && localDay(new Date(value as string)) <= range.to;
  const periodViews = (viewsQuery.data ?? []).filter((view) => inRange(view.viewedAt));
  const periodVisits = (visitsQuery.data ?? []).filter((visit) => inRange(visit.visitedAt));

  const refreshAdminData = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin'] }),
      queryClient.invalidateQueries({ queryKey: ['home'] }),
      queryClient.invalidateQueries({ queryKey: ['listings'] }),
      queryClient.invalidateQueries({ queryKey: ['listing'] })
    ]);
  };

  const deleteListingMutation = useMutation({
    mutationFn: deleteAdminListing,
    onSuccess: refreshAdminData
  });
  const enabledMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) => setAdminUserEnabled(id, enabled),
    onSuccess: refreshAdminData
  });
  const roleMutation = useMutation({
    mutationFn: ({ id, role }: { id: number; role: 'CLIENT' | 'ADMIN' }) => setAdminUserRole(id, role),
    onSuccess: refreshAdminData
  });
  const deleteUserMutation = useMutation({
    mutationFn: deleteAdminUser,
    onSuccess: refreshAdminData
  });
  const listingMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: AdminListingStatus }) => setAdminListingStatus(id, status),
    onSuccess: refreshAdminData
  });

  useEffect(() => {
    selectedUserIdRef.current = selectedUserId;
    if (section !== 'users' || usersQuery.isLoading || usersQuery.isError) return;
    if (selectedUserId !== null) {
      selectedUserHeadingRef.current?.focus();
    } else if (returningToUsersRef.current) {
      userSearchRef.current?.focus();
      returningToUsersRef.current = false;
    }
  }, [section, selectedUserId, usersQuery.isLoading, usersQuery.isError]);

  const openUser = (id: number) => {
    enabledMutation.reset();
    roleMutation.reset();
    deleteUserMutation.reset();
    setSelectedUserId(id);
  };
  const closeUser = () => {
    enabledMutation.reset();
    roleMutation.reset();
    deleteUserMutation.reset();
    returningToUsersRef.current = true;
    setSelectedUserId(null);
  };
  const selectedUser = usersQuery.data?.find((user) => user.id === selectedUserId);
  const matchingUsers = (usersQuery.data ?? []).filter((user) =>
    `${user.firstName} ${user.lastName} ${user.email} ${user.phone ?? ''}`.toLowerCase().includes(search.toLowerCase())
  );
  const mutationError = enabledMutation.isError || roleMutation.isError || deleteUserMutation.isError || listingMutation.isError;
  const reportsCount = overviewQuery.data?.openReports ?? 0;
  const exportCsv = () => {
    const stats = statsQuery.data;
    const cell = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const rows: (string | number)[][] = [
      ['Période', range.from, range.to],
      ['Utilisateurs', stats?.totalUsers ?? ''],
      ['Annonces', stats?.totalListings ?? ''],
      ['Signalements ouverts', overviewQuery.data?.openReports ?? ''],
      ['Visiteurs', activityQuery.data?.visitors ?? ''],
      ['Temps moyen par visiteur (s)', activityQuery.data?.averageSecondsPerVisitor ?? ''],
      [],
      ['Utilisateur', 'E-mail', 'Temps actif (s)', 'Jours actifs'],
      ...(activityQuery.data?.users ?? []).map((item) => [`${item.firstName} ${item.lastName}`, item.email, item.totalSeconds, item.activeDays])
    ];
    const blob = new Blob([`\uFEFF${rows.map((row) => row.map(cell).join(';')).join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `speedshift-rapport-${range.from}-${range.to}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  const periodOptions: [Period, string][] = [['today', 'Aujourd\'hui'], ['last90', '90 derniers jours'], ['month', 'Ce mois-ci'], ['year', 'Cette année'], ['custom', 'Personnalisé']];
  const sections: { id: typeof section; label: string }[] = [
    { id: 'stats', label: 'Dashboard' },
    { id: 'users', label: 'Utilisateurs' },
    { id: 'agencies', label: 'Agences' },
    { id: 'listings', label: 'Annonces' },
    { id: 'subscriptions', label: 'Abonnements & Boosts' },
    { id: 'views', label: 'Consultations' },
    { id: 'visits', label: 'Visiteurs' },
    { id: 'analytics', label: t('Analyses') },
    { id: 'reports', label: t('Signalements') },
    { id: 'audit', label: t("Journal d'audit") }
  ];
  const changeSection = (next: typeof section) => { setSection(next); setSearch(''); };
  const tabClass = (tab: typeof section) =>
    `rounded-full px-5 py-3 text-sm font-medium transition ${section === tab ? 'bg-ember text-white' : 'border border-white/10 bg-white/5 text-stone hover:text-white'}`;

  return (
    <div className="admin-page space-y-6 sm:space-y-8">
      <div>
        <div className="text-[10px] uppercase tracking-[0.28em] text-ember">Espace sécurisé</div>
        <h1 className="mt-2 font-display text-3xl uppercase text-white sm:text-5xl">Dashboard admin</h1>
        <p className="mt-2 text-sm text-stone/75 sm:mt-3 sm:text-base">Statistiques, comptes et annonces de la marketplace.</p>
      </div>

      <nav aria-label="Sections du dashboard">
        <label className="block space-y-1.5 sm:hidden">
          <span className="text-xs font-medium uppercase tracking-wider text-stone">{t('Section du dashboard')}</span>
          <select value={section} onChange={(event) => {
            const selected = sections.find((item) => item.id === event.target.value);
            if (selected) changeSection(selected.id);
          }} className="w-full rounded-xl border border-white/10 bg-[#121416] px-4 py-3 text-sm font-medium text-white">
            {sections.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <div className="hidden flex-wrap gap-3 sm:flex">
          {sections.map((item) => <button key={item.id} type="button" aria-pressed={section === item.id} className={tabClass(item.id)} onClick={() => changeSection(item.id)}>{item.label}</button>)}
        </div>
      </nav>

      {section === 'analytics' && <AdminAnalyticsTab />}
      {section === 'agencies' && <AdminAgenciesTab />}
      {section === 'reports' && <AdminReportsTab />}
      {section === 'audit' && <AdminAuditTab />}
      {section === 'subscriptions' && <AdminSubscriptionsTab />}

      {(mutationError || deleteListingMutation.isError) && <p role="alert" className="text-sm text-red-400">Action impossible. {deleteListingMutation.error instanceof Error ? deleteListingMutation.error.message : 'Vérifiez les droits et réessayez.'}</p>}

      {section === 'stats' && (
        <div className="space-y-4 rounded-[24px] border border-white/10 bg-[#121416] p-4 sm:p-5 print:hidden">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <h2 className="font-display text-2xl uppercase text-white sm:text-3xl">Tableau de bord - Vue d'ensemble</h2>
            <label className="block space-y-1.5 sm:hidden">
              <span className="text-xs font-medium uppercase tracking-wider text-stone">{t('Période')}</span>
              <select value={period} onChange={(event) => {
                const selected = periodOptions.find(([value]) => value === event.target.value);
                if (selected) setPeriod(selected[0]);
              }} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] px-4 py-3 text-sm text-white">
                {periodOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <div className="hidden flex-wrap items-center gap-2 sm:flex" role="group" aria-label="Période">
              {periodOptions.map(([value, label]) => (
                <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)} className={`rounded-full px-4 py-2 text-sm transition ${period === value ? 'bg-ember text-white' : 'border border-white/10 text-stone hover:text-white'}`}>{label}</button>
              ))}
            </div>
          </div>
          {period === 'custom' && (
            <div className="flex flex-wrap items-center gap-3 text-sm text-stone">
              <label className="flex items-center gap-2">Du <input type="date" value={customFrom} max={customTo || undefined} onChange={(event) => setCustomFrom(event.target.value)} className="rounded-xl border border-white/10 bg-[#0d0f10] p-2 text-white" /></label>
              <label className="flex items-center gap-2">Au <input type="date" value={customTo} min={customFrom || undefined} onChange={(event) => setCustomTo(event.target.value)} className="rounded-xl border border-white/10 bg-[#0d0f10] p-2 text-white" /></label>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3">
            <button type="button" onClick={() => setSection('reports')} className="col-span-2 rounded-full bg-ember px-4 py-2 text-sm font-medium text-white">Signalements ouverts ({reportsCount})</button>
            <button type="button" onClick={exportCsv} className="rounded-full border border-white/10 px-4 py-2 text-sm text-white">Exporter CSV</button>
            <button type="button" onClick={() => window.print()} className="rounded-full border border-white/10 px-4 py-2 text-sm text-white">Exporter PDF</button>
            <button type="button" onClick={() => setSection('reports')} className="col-span-2 rounded-full border border-white/10 px-4 py-2 text-sm text-white">Gérer les utilisateurs signalés</button>
          </div>
        </div>
      )}

      {section === 'stats' && (
        [statsQuery, overviewQuery, usersQuery, listingsQuery, viewsQuery, visitsQuery, visitorStatsQuery, ...(range.from <= range.to ? [activityQuery] : [])].some((query) => query.isLoading) ? <LoadingPanel /> : [statsQuery, overviewQuery, usersQuery, listingsQuery, viewsQuery, visitsQuery, visitorStatsQuery, ...(range.from <= range.to ? [activityQuery] : [])].some((query) => query.isError) || !statsQuery.data || !visitorStatsQuery.data ? <ErrorPanel onRetry={() => void Promise.all([statsQuery, overviewQuery, usersQuery, listingsQuery, viewsQuery, visitsQuery, visitorStatsQuery, ...(range.from <= range.to ? [activityQuery] : [])].filter((query) => query.isError).map((query) => query.refetch()))} /> : (
          <>
          <p className="text-xs text-stone/70">Audience et temps actif limités aux 90 derniers jours conservés. Un visiteur unique correspond à un navigateur, pas nécessairement à une personne.</p>
          <DashboardOverview
            stats={statsQuery.data}
            overview={overviewQuery.data}
            users={usersQuery.data ?? []}
            listings={listingsQuery.data ?? []}
            views={periodViews}
            visits={periodVisits}
            activity={activityQuery.data}
            visitorStats={visitorStatsQuery.data}
            range={range}
            onOpen={setSection}
          />
          </>
        )
      )}

      {section === 'visits' && (
        <section className="space-y-5">
          <div className="rounded-[24px] border border-white/10 bg-[#121416] p-5">
            <h2 className="font-display text-3xl uppercase text-white">Visiteurs du site</h2>
            <p className="text-sm text-stone/70">Toutes les visites, connectées ou anonymes (500 dernières).</p>
          </div>
          {visitorStatsQuery.isLoading || visitorActivityQuery.isLoading ? <LoadingPanel /> : visitorStatsQuery.isError || visitorActivityQuery.isError || !visitorStatsQuery.data || !visitorActivityQuery.data ? <ErrorPanel error={visitorStatsQuery.error ?? visitorActivityQuery.error} onRetry={() => void Promise.all([visitorStatsQuery.refetch(), visitorActivityQuery.refetch()])} /> : (
            <div className="space-y-4 rounded-[24px] border border-white/10 bg-[#121416] p-5">
              <h3 className="font-display text-2xl uppercase text-white">Visiteurs uniques</h3>
              <p className="text-xs text-stone/70">Visites conservées 90 jours. Un visiteur unique correspond à un navigateur : plusieurs appareils ou données effacées peuvent compter plusieurs fois. Les visites supprimées avant cette modification ne peuvent pas être récupérées.</p>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {([
                  ["Aujourd'hui", visitorStatsQuery.data.todayVisitors],
                  ['Ce mois', visitorStatsQuery.data.thisMonthVisitors],
                  ['90 derniers jours', visitorStatsQuery.data.periodUniqueVisitors],
                  ['Temps visible moyen / visiteur (90 j)', formatDuration(visitorActivityQuery.data.averageSecondsPerVisitor)]
                ] as [string, number | string][]).map(([label, count]) => <div key={label} className="rounded-xl border border-white/10 p-4"><p className="text-xs text-stone">{label}</p><p className="mt-1 text-2xl text-white">{count}</p></div>)}
              </div>
              <p className="text-xs text-stone/70">Temps estimé lorsque l’onglet est visible, divisé par tous les visiteurs uniques, y compris les visites trop courtes pour être mesurées.</p>
              <h4 className="text-sm font-semibold text-white">Visiteurs uniques par jour</h4>
              <AreaChart labels={visitorStatsQuery.data.dailyData.map((day) => day.date)} values={visitorStatsQuery.data.dailyData.map((day) => day.visitorCount)} showTotal={false} />
              <div className="max-h-80 overflow-auto">
                <table className="w-full text-left text-sm"><thead><tr><th className="py-2">Date</th><th>Visiteurs uniques</th></tr></thead><tbody>
                  {visitorStatsQuery.data.dailyData.map((day) => <tr key={day.date} className="border-t border-white/5"><td className="py-2">{day.date}</td><td>{day.visitorCount}</td></tr>)}
                </tbody></table>
              </div>
              <button type="button" onClick={() => void Promise.all([visitorStatsQuery.refetch(), visitorActivityQuery.refetch(), visitsQuery.refetch()])} className="rounded-full border border-white/10 px-4 py-2 text-sm text-white">Actualiser</button>
            </div>
          )}
          {visitsQuery.isLoading ? <LoadingPanel /> : visitsQuery.isError || !visitsQuery.data ? <ErrorPanel error={visitsQuery.error} onRetry={() => visitsQuery.refetch()} /> : (
            <div className="overflow-x-auto rounded-[24px] border border-white/10 bg-[#121416]">
              <table className="admin-responsive-table w-full min-w-[700px] text-left text-sm">
                <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-stone/60">
                  <tr><th className="p-4">Date</th><th className="p-4">Visiteur</th><th className="p-4">Page</th></tr>
                </thead>
                <tbody>
                  {visitsQuery.data.map((visit) => (
                    <tr key={visit.id} className="border-b border-white/5 text-stone last:border-0">
                      <td data-label="Date" className="p-4">{new Date(visit.visitedAt).toLocaleString('fr-MA')}</td>
                      <td data-label="Visiteur" className="p-4">
                        {visit.userId ? <><div className="font-medium text-white">{visit.firstName} {visit.lastName}</div><div className="text-xs text-stone/60">{visit.email}</div></> : <><div className="font-medium text-white">Anonyme</div><div className="text-xs text-stone/60">#{visit.visitorId.slice(0, 8)}</div></>}
                      </td>
                      <td data-label="Page" className="p-4">{visit.path}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {visitsQuery.data.length === 0 && <p className="p-6 text-center text-stone">Aucune visite pour le moment.</p>}
            </div>
          )}
        </section>
      )}

      {section === 'views' && (
        <section className="space-y-5">
          <div className="rounded-[24px] border border-white/10 bg-[#121416] p-5">
            <h2 className="font-display text-3xl uppercase text-white">Consultations d'annonces</h2>
            <p className="text-sm text-stone/70">Qui a consulté quelle annonce (500 dernières).</p>
          </div>
          <div className="space-y-3 rounded-[24px] border border-white/10 bg-[#121416] p-5">
            <h3 className="text-lg font-semibold text-white">Ajuster les vues d'une annonce</h3>
            {listingsQuery.isLoading ? <LoadingPanel /> : listingsQuery.isError || !listingsQuery.data ? <ErrorPanel error={listingsQuery.error} onRetry={() => listingsQuery.refetch()} /> : (
              <>
                <select aria-label="Annonce à ajuster" value={adjustListingId} onChange={(event) => setAdjustListingId(event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-sm text-white">
                  <option value="">Choisir une annonce</option>
                  {listingsQuery.data.map((listing) => <option key={listing.id} value={listing.id}>#{listing.id} — {listing.title} — {listing.sellerName}</option>)}
                </select>
                {adjustListingId && <AdminViewAdjustment key={adjustListingId} id={Number(adjustListingId)} />}
              </>
            )}
          </div>
          {viewsQuery.isLoading ? <LoadingPanel /> : viewsQuery.isError || !viewsQuery.data ? <ErrorPanel error={viewsQuery.error} onRetry={() => viewsQuery.refetch()} /> : (
            <div className="overflow-x-auto rounded-[24px] border border-white/10 bg-[#121416]">
              <table className="admin-responsive-table w-full min-w-[700px] text-left text-sm">
                <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-stone/60">
                  <tr><th className="p-4">Date</th><th className="p-4">Utilisateur</th><th className="p-4">Annonce</th></tr>
                </thead>
                <tbody>
                  {viewsQuery.data.map((view) => (
                    <tr key={view.id} className="border-b border-white/5 text-stone last:border-0">
                      <td data-label="Date" className="p-4">{new Date(view.viewedAt).toLocaleString('fr-MA')}</td>
                      <td data-label="Utilisateur" className="p-4"><div className="font-medium text-white">{view.firstName} {view.lastName}</div><div className="text-xs text-stone/60">{view.email}</div></td>
                      <td data-label="Annonce" className="p-4"><Link to={`/listing/${view.listingId}`} className="text-white hover:text-ember">{view.listingTitle}</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {viewsQuery.data.length === 0 && <p className="p-6 text-center text-stone">Aucune consultation pour le moment.</p>}
            </div>
          )}
        </section>
      )}

      {section === 'users' && (
        <section className="space-y-5">
          <div className="flex flex-col gap-4 rounded-[24px] border border-white/10 bg-[#121416] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-3xl uppercase text-white">Gestion des utilisateurs</h2>
              <p className="text-sm text-stone/70">Sélectionnez un compte pour gérer son accès, son rôle et ses avantages.</p>
            </div>
            {selectedUserId === null && <input ref={userSearchRef} value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Rechercher un utilisateur" placeholder="Rechercher nom, e-mail ou téléphone" className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-sm text-white placeholder:text-stone/50 sm:max-w-sm" />}
          </div>
          {usersQuery.isLoading ? <LoadingPanel /> : usersQuery.isError || !usersQuery.data ? <ErrorPanel error={usersQuery.error} onRetry={() => usersQuery.refetch()} /> : (
            selectedUserId === null ? (
              <div className="overflow-hidden rounded-[24px] border border-white/10 bg-[#121416]">
                <div className="border-b border-white/10 px-5 py-4 text-sm text-stone">{matchingUsers.length} utilisateur{matchingUsers.length > 1 ? 's' : ''}</div>
                <ul>
                  {matchingUsers.map((user) => (
                    <li key={user.id} className="border-b border-white/5 last:border-0">
                      <button type="button" onClick={() => openUser(user.id)} className="flex min-h-[76px] w-full items-center gap-3 px-4 py-4 text-left transition hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ember sm:px-5">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/5 text-ember"><UserRound size={20} aria-hidden="true" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block break-words font-medium text-white">{user.firstName} {user.lastName}</span>
                          <span className="block break-all text-xs text-stone/70">{user.email}</span>
                          <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone">
                            <span>{user.role === 'ADMIN' ? 'Administrateur' : user.role === 'AGENCY' ? 'Agence' : 'Client'}</span>
                            <span className={user.enabled ? 'text-emerald-400' : 'text-red-400'}>{user.enabled ? 'Actif' : 'Suspendu'}</span>
                            {user.premiumUntil && new Date(user.premiumUntil).getTime() > Date.now() && <span className="text-amber-400">Premium</span>}
                            {user.speedshiftCertified && <span className="text-blue-400">Certifié</span>}
                          </span>
                        </span>
                        <ChevronRight className="shrink-0 text-stone" size={18} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
                {matchingUsers.length === 0 && <p className="p-8 text-center text-stone">Aucun utilisateur trouvé.</p>}
              </div>
            ) : (
              <div className="space-y-4">
                <button type="button" onClick={closeUser} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/10 px-4 py-2 text-sm text-stone hover:text-white">
                  <ArrowLeft size={16} aria-hidden="true" /> Retour à la liste
                </button>
                {!selectedUser ? <p role="status" className="rounded-[24px] border border-white/10 bg-[#121416] p-5 text-stone">Cet utilisateur n’est plus disponible.</p> : (
                  <article className="space-y-5 rounded-[24px] border border-white/10 bg-[#121416] p-5 sm:p-6">
                    <div className="min-w-0">
                      <h3 ref={selectedUserHeadingRef} tabIndex={-1} className="break-words font-display text-3xl text-white focus:outline-none">{selectedUser.firstName} {selectedUser.lastName}</h3>
                      <p className="break-all text-sm text-stone">{selectedUser.email}</p>
                    </div>
                    <dl className="grid gap-4 rounded-2xl border border-white/10 bg-black/20 p-4 text-sm sm:grid-cols-2">
                      <div><dt className="text-xs text-stone/70">Téléphone</dt><dd className="mt-1 text-white">{selectedUser.phone ?? '—'}</dd></div>
                      <div><dt className="text-xs text-stone/70">Inscription</dt><dd className="mt-1 text-white">{selectedUser.createdAt ? new Date(selectedUser.createdAt).toLocaleDateString('fr-MA') : '—'}</dd></div>
                      <div><dt className="text-xs text-stone/70">Rôle</dt><dd className="mt-1 text-white">{selectedUser.role === 'ADMIN' ? 'Administrateur' : selectedUser.role === 'AGENCY' ? 'Agence' : 'Client'}</dd></div>
                      <div><dt className="text-xs text-stone/70">État</dt><dd className={`mt-1 ${selectedUser.enabled ? 'text-emerald-400' : 'text-red-400'}`}>{selectedUser.enabled ? 'Actif' : 'Suspendu'}</dd></div>
                    </dl>
                    <div className="space-y-3">
                      <h4 className="text-lg text-white">Premium et certification</h4>
                      <UserPremiumControls key={selectedUser.id} user={selectedUser} refresh={refreshAdminData} />
                    </div>
                    <div className="space-y-3 border-t border-white/10 pt-5">
                      <h4 className="text-lg text-white">Actions du compte</h4>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" disabled={enabledMutation.isPending} onClick={() => enabledMutation.mutate({ id: selectedUser.id, enabled: !selectedUser.enabled })} className="min-h-11 rounded-full border border-white/10 px-4 py-2 text-sm text-white disabled:opacity-50">{selectedUser.enabled ? 'Suspendre' : 'Réactiver'}</button>
                        {selectedUser.role !== 'AGENCY' && <button type="button" disabled={roleMutation.isPending} onClick={() => roleMutation.mutate({ id: selectedUser.id, role: selectedUser.role === 'ADMIN' ? 'CLIENT' : 'ADMIN' })} className="min-h-11 rounded-full border border-ember/40 px-4 py-2 text-sm text-white disabled:opacity-50">{selectedUser.role === 'ADMIN' ? 'Retirer admin' : 'Rendre admin'}</button>}
                        {selectedUser.email !== currentUserEmail && (
                          <button type="button" disabled={deleteUserMutation.isPending} onClick={() => {
                            if (window.confirm(`Supprimer définitivement le compte de ${selectedUser.firstName} ${selectedUser.lastName} ? Ses annonces de vente resteront publiées sans propriétaire associé.${selectedUser.role === 'AGENCY' ? ' Son magasin et ses véhicules de location seront supprimés.' : ''}`)) {
                              deleteUserMutation.mutate(selectedUser.id, { onSuccess: () => {
                                if (selectedUserIdRef.current === selectedUser.id) {
                                  returningToUsersRef.current = true;
                                  setSelectedUserId(null);
                                }
                              } });
                            }
                          }} className="min-h-11 rounded-full border border-red-500/40 px-4 py-2 text-sm text-red-400 disabled:opacity-50">Supprimer</button>
                        )}
                      </div>
                    </div>
                  </article>
                )}
              </div>
            )
          )}
        </section>
      )}

      {section === 'listings' && (
        <section className="space-y-5">
          <div className="flex flex-col gap-4 rounded-[24px] border border-white/10 bg-[#121416] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-3xl uppercase text-white">Gestion des annonces</h2>
              <p className="text-sm text-stone/70">Publier, refuser ou archiver les annonces. Les changements sont réversibles.</p>
            </div>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher une annonce, un vendeur…" className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-sm text-white placeholder:text-stone/50 sm:max-w-sm" />
          </div>
          {listingsQuery.isLoading ? <LoadingPanel /> : listingsQuery.isError || !listingsQuery.data ? <ErrorPanel error={listingsQuery.error} onRetry={() => listingsQuery.refetch()} /> : (
            <div className="flex flex-col gap-3">
              {listingsQuery.data.filter((listing) => `${listing.title} ${listing.category} ${listing.brand ?? ''} ${listing.model ?? ''} ${listing.sellerName ?? ''} ${listing.city ?? ''}`.toLowerCase().includes(search.toLowerCase())).map((listing) => {
                const image = getListingFirstImage(listing.imageUrl);
                return (
                  <article key={listing.id} className="flex flex-col overflow-hidden rounded-[24px] border border-white/10 bg-[#121416] sm:flex-row sm:items-center">
                    {image && <LoadingImage src={image} alt="" loading="lazy" className="h-48 w-full sm:h-44 sm:w-52 sm:shrink-0" />}
                    <div className="flex-1 space-y-2 p-4">
                      <div className="flex items-center gap-3">
                        <span className="text-xs uppercase tracking-[0.2em] text-ember">{listing.category}</span>
                        <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-stone">{listing.status}</span>
                      </div>
                      <h3 className="font-display text-xl uppercase text-white">{listing.title}</h3>
                      <p className="text-sm text-stone">{[listing.brand, listing.model, listing.city].filter(Boolean).join(' · ')}</p>
                      <p className="text-sm text-stone">{formatPrice(listing.price)} · {listing.sellerName ?? 'Vendeur inconnu'}</p>
                      <p className="line-clamp-2 text-sm text-stone/70">{listing.description ?? 'Aucune description.'}</p>
                    </div>
                    <div className="space-y-2 p-4 sm:w-60 sm:shrink-0">
                      <label className="block space-y-1 text-xs text-stone/70">Statut de l’annonce
                        <select value={(listing.status ?? 'pending').toUpperCase()} disabled={listingMutation.isPending} onChange={(event) => listingMutation.mutate({ id: listing.id, status: event.target.value as AdminListingStatus })} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-sm text-white disabled:opacity-50">
                          <option value="PENDING">En attente</option>
                          <option value="PUBLISHED">Publiée</option>
                          <option value="REJECTED">Refusée</option>
                          <option value="ARCHIVED">Archivée</option>
                        </select>
                      </label>
                      <button type="button" onClick={() => { void setAdminListingBoost(listing.id, 7).then(() => window.alert('Boost 7 jours activé.')); }} className="w-full rounded-full border border-amber-400/40 px-4 py-2 text-sm text-amber-300">Activer Boost (+7 j)</button>
                      <button type="button" disabled={deleteListingMutation.isPending} onClick={() => {
                        if (window.confirm(`Supprimer définitivement l’annonce « ${listing.title} » ?`)) {
                          deleteListingMutation.mutate(listing.id);
                        }
                      }} className="w-full rounded-full border border-red-500/40 px-4 py-2 text-sm text-red-400 disabled:opacity-50">
                        Supprimer l’annonce
                      </button>
                    </div>
                  </article>
                );
              })}
              {listingsQuery.data.filter((listing) => `${listing.title} ${listing.category} ${listing.brand ?? ''} ${listing.model ?? ''} ${listing.sellerName ?? ''} ${listing.city ?? ''}`.toLowerCase().includes(search.toLowerCase())).length === 0 && <p className="rounded-[24px] border border-white/10 bg-[#121416] p-8 text-center text-stone md:col-span-2 xl:col-span-3">Aucune annonce trouvée.</p>}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function LoadingPanel() {
  return <LoadingIndicator panel />;
}

function ErrorPanel({ error, onRetry }: { error?: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : '';
  const status = Number(message.match(/HTTP (\d+)/)?.[1]);
  const description = status === 401
    ? 'Votre session a expiré. Reconnectez-vous.'
    : status === 403
      ? 'Votre compte ne dispose pas du rôle administrateur requis. Déconnectez-vous puis reconnectez-vous avec le compte administrateur.'
      : status === 404
        ? 'Cette fonction n’est pas encore disponible sur l’API déployée. Déployez le dernier commit sur Render.'
        : 'Vérifiez votre connexion puis réessayez.';

  return (
    <div role="alert" className="space-y-4 rounded-[24px] border border-red-500/20 bg-[#121416] p-10 text-center text-red-300">
      <p>Impossible de charger ces données. {description}</p>
      {status === 401 && <Link to="/login" className="underline">Se reconnecter</Link>}
      {onRetry && <button type="button" onClick={onRetry} className="mx-auto block rounded-full border border-white/10 px-4 py-2 text-sm text-white">Réessayer</button>}
    </div>
  );
}

export default App;
