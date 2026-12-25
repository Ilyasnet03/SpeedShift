import logoSpeedshift from './assets/logo-speedshift.jpeg';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { motion } from 'framer-motion';
import { startHeartbeat, trackVisit } from './services/api';
import { type AuthUser, useAuthStore } from './store/authStore';
import { useT } from './lib/i18n';
import { trackPageView } from './lib/analytics';
import { setPageMeta, titleForPath } from './lib/seo';
import { MutationIndicator } from './LoadingIndicator';
import { RentalCatalogPage, RentalDashboardPage, RentalPartnerPage, RentalStorePage } from './rentals';
import { NotificationsPage } from './Notifications';
import { SubscriptionPage } from './Subscription';
import { DealerDashboardPage, DealerStorePage } from './growth';
import { CompareBar, ComparePage, useDocumentDirection } from './features';
import { MessagesPage, MessageThreadPage } from './pages/Messages';
import { MessageNotifier } from './components/MessageNotifier';
import { isBoostDue } from './lib/boost';
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { BottomNavigation } from './components/layout/BottomNavigation';
import { useScrollRestoration } from './hooks/useScrollRestoration';
import { RequireAuth } from './components/RequireAuth';
import { ListingCard } from './components/listing/ListingCard';
import { BoostOffer } from './components/BoostOffer';
import { AccountPage } from './pages/AccountPage';
import { AboutPage, ContactPage, SafetyPage } from './pages/InfoPages';
import { LegalNoticePage, PrivacyPage, TermsPage } from './pages/LegalPages';
import { AccountDeletedPage, AccountDeletionPage } from './pages/AccountDeletionPage';
import { useFavoritesSync } from './store/favoritesStore';
import { CookieConsent } from './components/CookieConsent';
import { PwaPrompts } from './components/PwaPrompts';
import { LoadingPanel } from './components/StatusPanels';

// L'administration (graphiques, tableaux) n'est chargée que par les administrateurs.
const AdminPage = lazy(() => import('./pages/admin/AdminPage').then((module) => ({ default: module.AdminPage })));
import { LandingPage } from './pages/LandingPage';
import { CatalogPage } from './pages/CatalogPage';
import { ListingDetailPage } from './pages/ListingDetailPage';
import { SellPage } from './pages/SellPage';
import { MyListingsPage } from './pages/MyListingsPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { LoginPage } from './pages/LoginPage';

function App() {
  const user = useAuthStore((state) => state.user);
  const t = useT();
  const [boostCandidate, setBoostCandidate] = useState<AuthUser | null>(null);
  const [boostStorageError, setBoostStorageError] = useState(false);
  const [boostRetry, setBoostRetry] = useState(0);
  const location = useLocation();
  const navigationType = useNavigationType();
  useDocumentDirection();
  useScrollRestoration();
  useFavoritesSync();
  // Nouvelle page (annonce, etc.) : on arrive en haut. Retour arrière : le navigateur garde la position.
  useEffect(() => {
    const focusSearch = (location.state as { focusSearch?: boolean } | null)?.focusSearch;
    if (navigationType !== 'POP' && !focusSearch) window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [location.pathname, navigationType]);

  useEffect(() => {
    trackVisit(location.pathname);
    const path = location.pathname + location.search;
    if (!location.pathname.startsWith('/listing/')) {
      setPageMeta(titleForPath(location.pathname));
      trackPageView(path);
      return;
    }
    // Fiche annonce : la page envoie elle-même la page vue une fois le titre connu ;
    // filet de sécurité si l'annonce ne se charge pas.
    const fallback = window.setTimeout(() => trackPageView(path), 3000);
    return () => window.clearTimeout(fallback);
  }, [location.pathname]);
  useEffect(() => startHeartbeat(), []);
  useEffect(() => {
    // L'offre Boost concerne les vendeurs : pas pour les agences de location ni l'administration.
    if (!user || user.role === 'AGENCY' || user.role === 'ADMIN') {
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
    <div className={`app-shell min-h-screen bg-carbon text-stone${location.pathname === '/admin' ? ' is-admin' : ''}`}>
      <Header theme={effectiveTheme} onToggleTheme={() => setTheme(effectiveTheme === 'dark' ? 'light' : 'dark')} />
      <MutationIndicator />
      <MessageNotifier icon={logoSpeedshift} />
      {boostStorageError && <p role="alert" className="mx-auto mt-4 max-w-3xl rounded-xl border border-red-500/40 bg-[#121416] p-4 text-sm text-white">{t("Impossible de vérifier l'affichage de l'offre Boost.")} <button type="button" className="underline" onClick={() => setBoostRetry((value) => value + 1)}>{t('Réessayer')}</button></p>}
      {user && boostCandidate?.email === user.email && <BoostOffer key={user.email} user={boostCandidate} onDismiss={() => setBoostCandidate(null)} />}
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
        <motion.div key={location.pathname} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}>
        <Routes location={location}>
          <Route path="/" element={<Navigate to="/catalog" replace />} />
          <Route path="/accueil" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/account" element={<RequireAuth><AccountPage /></RequireAuth>} />
          <Route path="/notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
          <Route path="/subscription" element={<SubscriptionPage />} />
          <Route path="/ma-boutique" element={<RequireAuth><DealerDashboardPage /></RequireAuth>} />
          <Route path="/boutique/:id" element={<DealerStorePage renderListing={(listing) => <ListingCard listing={listing} />} />} />
          <Route path="/marketplace" element={<Navigate to="/catalog" replace />} />
          <Route path="/catalog" element={<CatalogPage />} />
          <Route path="/location" element={<RentalCatalogPage />} />
          <Route path="/location/partenaire" element={<RentalPartnerPage />} />
          <Route path="/location/agence/:id" element={<RentalStorePage />} />
          <Route path="/agence" element={<RequireAuth><RentalDashboardPage /></RequireAuth>} />
          <Route path="/favorites" element={<RequireAuth><FavoritesPage /></RequireAuth>} />
          <Route path="/my-listings" element={<RequireAuth><MyListingsPage /></RequireAuth>} />
          <Route path="/listing/:id" element={<ListingDetailPage />} />
          <Route path="/sell" element={<RequireAuth><SellPage /></RequireAuth>} />
          <Route path="/listing/:id/edit" element={<RequireAuth><SellPage /></RequireAuth>} />
          <Route path="/admin" element={<RequireAuth adminOnly><Suspense fallback={<LoadingPanel />}><AdminPage /></Suspense></RequireAuth>} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/messages" element={<RequireAuth><MessagesPage /></RequireAuth>} />
          <Route path="/messages/:id" element={<RequireAuth><MessageThreadPage /></RequireAuth>} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/safety" element={<SafetyPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/cgu" element={<TermsPage />} />
          <Route path="/confidentialite" element={<PrivacyPage />} />
          <Route path="/mentions-legales" element={<LegalNoticePage />} />
          <Route path="/suppression-compte" element={<AccountDeletionPage />} />
          <Route path="/compte-supprime" element={<AccountDeletedPage />} />
          <Route path="*" element={<Navigate to="/catalog" replace />} />
        </Routes>
        </motion.div>
      </main>
      <Footer />
      <CompareBar />
      {location.pathname !== '/admin' && <BottomNavigation />}
      <CookieConsent />
      <PwaPrompts />
    </div>
  );
}

export default App;
