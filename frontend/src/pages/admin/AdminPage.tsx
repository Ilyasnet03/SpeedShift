import { type FormEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, ArrowLeft, CalendarDays, ChevronRight, Clock, ExternalLink, Eye, FileSpreadsheet, Flag, ImageOff, MoreHorizontal, Printer, RefreshCw, Trash2, Zap } from 'lucide-react';
import { MotionConfig, motion } from 'framer-motion';
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { type AdminListingStatus, type AdminUser, deleteAdminListing, deleteAdminUser, getAdminActivity, getAdminListings, getAdminListingViews, getAdminOverview, getAdminSiteVisits, getAdminStats, getAdminUsers, getVisitorStats, setAdminListingBoost, setAdminListingStatus, setAdminUserCertification, setAdminUserEnabled, setAdminUserPremium, setAdminUserPro, setAdminUserRole } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { LoadingImage } from '../../LoadingImage';
import { AdminAgenciesTab } from '../../AdminAgenciesTab';
import { AdminSubscriptionsTab } from '../../growth';
import { AdminAuditTab, AdminReportsTab } from '../../features';
import { AdminAnalyticsTab, AdminGoogleAnalyticsTab } from './AnalyticsTab';
import { formatPrice, getListingFirstImage } from '../../lib/listingUtils';
import { ErrorPanel, LoadingPanel } from '../../components/StatusPanels';
import { CertifiedBadge } from '../../components/listing/ListingCard';
import { PRO_TRIAL_DAYS } from '../../lib/subscriptionOffers';
import { AreaChart, DataDetails, formatNumber, KpiCard } from '../../components/charts';
import { AdminViewAdjustment } from '../ListingDetailPage';
import { deviceFromUserAgent, formatDuration, localDay, pageLabel, type Period, periodRange } from './adminUtils';
import { DashboardOverview } from './DashboardOverview';
import { ADMIN_SECTIONS, AdminBottomBar, AdminCard, AdminDrawer, AdminEmpty, AdminFilters, AdminList, AdminListItem, AdminSearch, type AdminSection, AdminSectionHeader, AdminSidebar, AdminTopBar, AdminView, Avatar, type ChipTone, CompactPeriod, ExportMenu, type PeriodChoice, ShowMoreButton, StatusChip, useShowMore } from './AdminShell';

export function UserPremiumControls({ user, refresh }: { user: AdminUser; refresh: () => Promise<void> }) {
  const [expiresAt, setExpiresAt] = useState('');
  const [validationError, setValidationError] = useState('');
  const premium = useMutation({
    mutationFn: (until: string | null) => setAdminUserPremium(user.id, until),
    onSuccess: async () => { setExpiresAt(''); setValidationError(''); await refresh(); }
  });
  const pro = useMutation({
    mutationFn: ({ until, plan }: { until: string | null; plan?: 'PRO' | 'PRO_PLUS' }) => setAdminUserPro(user.id, until, plan),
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
  const proActive = Boolean(user.proUntil && new Date(user.proUntil).getTime() > Date.now());
  return (
    <div className="admin-premium-controls grid gap-3 lg:grid-cols-3">
      <div className="admin-subpanel">
        <div className="flex items-center justify-between gap-2">
          <p className="admin-subpanel__title">Premium</p>
          <StatusChip tone={active ? 'warning' : 'neutral'}>{active ? 'Actif' : 'Inactif'}</StatusChip>
        </div>
        <p className="text-xs text-stone">{active && user.premiumUntil ? `Jusqu’au ${new Date(user.premiumUntil).toLocaleString('fr-MA')}` : 'Choisissez une date de fin.'}</p>
        <form onSubmit={submit} className="space-y-2">
          <label className="sr-only" htmlFor={`premium-expiry-${user.id}`}>Expiration du premium pour {user.firstName} {user.lastName}</label>
          <input id={`premium-expiry-${user.id}`} type="datetime-local" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} required className="admin-select" />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={premium.isPending} className="admin-button admin-button--accent disabled:opacity-50">{active ? 'Modifier' : 'Activer'}</button>
            {user.premiumUntil && <button type="button" disabled={premium.isPending} onClick={() => premium.mutate(null)} className="admin-button disabled:opacity-50">Retirer</button>}
          </div>
        </form>
      </div>
      <div className="admin-subpanel">
        <div className="flex items-center justify-between gap-2">
          <p className="admin-subpanel__title">Pro / Pro+</p>
          <StatusChip tone={proActive ? 'warning' : 'neutral'}>{proActive ? (user.proPlan === 'PRO_PLUS' ? 'Pro+ actif' : 'Pro actif') : 'Inactif'}</StatusChip>
        </div>
        <p className="text-xs text-stone">{proActive && user.proUntil ? `Jusqu’au ${new Date(user.proUntil).toLocaleDateString('fr-MA')}` : 'Activez après réception du paiement.'}</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={pro.isPending} onClick={() => pro.mutate({ until: new Date(Date.now() + 30 * 86400000).toISOString(), plan: 'PRO' })} className="admin-button justify-center disabled:opacity-50">Pro 30 j</button>
          <button type="button" disabled={pro.isPending} onClick={() => pro.mutate({ until: new Date(Date.now() + 30 * 86400000).toISOString(), plan: 'PRO_PLUS' })} className="admin-button justify-center disabled:opacity-50">Pro+ 30 j</button>
          <button type="button" disabled={pro.isPending} onClick={() => pro.mutate({ until: new Date(Date.now() + PRO_TRIAL_DAYS * 86400000).toISOString(), plan: 'PRO' })} className="admin-button justify-center disabled:opacity-50">Essai {PRO_TRIAL_DAYS} j</button>
          {user.proUntil && <button type="button" disabled={pro.isPending} onClick={() => pro.mutate({ until: null })} className="admin-button admin-button--danger justify-center disabled:opacity-50">Retirer</button>}
        </div>
        <p className="text-[11px] text-stone/70">Pro 249 DH · Pro+ 499 DH par mois</p>
      </div>
      <div className="admin-subpanel">
        <div className="flex items-center justify-between gap-2">
          <p className="admin-subpanel__title">Certification</p>
          {user.speedshiftCertified ? <CertifiedBadge /> : <StatusChip>Non certifié</StatusChip>}
        </div>
        <p className="text-xs text-stone">Le badge SpeedShift rassure les acheteurs sur ce vendeur.</p>
        <button type="button" disabled={certification.isPending} onClick={() => certification.mutate(!user.speedshiftCertified)} className={`admin-button justify-center disabled:opacity-50 ${user.speedshiftCertified ? 'admin-button--danger' : ''}`}>
          {user.speedshiftCertified ? 'Retirer la certification' : 'Certifier SpeedShift'}
        </button>
      </div>
      {(validationError || premium.isError || certification.isError || pro.isError) && <p role="alert" className="text-xs text-red-400 lg:col-span-3">{validationError || 'Action impossible. Vérifiez vos droits et réessayez.'}</p>}
    </div>
  );
}

type UserFilter = 'all' | 'admins' | 'agencies' | 'suspended' | 'paid';
const USER_FILTERS: [UserFilter, string][] = [['all', 'Tous'], ['paid', 'Premium / Pro'], ['agencies', 'Agences'], ['admins', 'Admins'], ['suspended', 'Suspendus']];
const isFuture = (value: string | null) => Boolean(value && new Date(value).getTime() > Date.now());
const USER_FILTER_TEST: Record<UserFilter, (user: AdminUser) => boolean> = {
  all: () => true,
  admins: (user) => user.role === 'ADMIN',
  agencies: (user) => user.role === 'AGENCY',
  suspended: (user) => !user.enabled,
  paid: (user) => isFuture(user.premiumUntil) || isFuture(user.proUntil)
};
const roleLabel = (role: AdminUser['role']) => (role === 'ADMIN' ? 'Administrateur' : role === 'AGENCY' ? 'Agence' : 'Client');

function UserChips({ user }: { user: AdminUser }) {
  return (
    <>
      {user.role !== 'CLIENT' && <StatusChip tone={user.role === 'ADMIN' ? 'accent' : 'info'}>{roleLabel(user.role)}</StatusChip>}
      <StatusChip tone={user.enabled ? 'success' : 'danger'}>{user.enabled ? 'Actif' : 'Suspendu'}</StatusChip>
      {isFuture(user.proUntil) && <StatusChip tone="warning">{user.proPlan === 'PRO_PLUS' ? 'Pro+' : 'Pro'}</StatusChip>}
      {isFuture(user.premiumUntil) && <StatusChip tone="warning">Premium</StatusChip>}
      {user.speedshiftCertified && <StatusChip tone="info">Certifié</StatusChip>}
    </>
  );
}

type ListingFilter = 'all' | 'pending' | 'published' | 'reserved' | 'sold' | 'rejected' | 'archived';
const LISTING_FILTERS: [ListingFilter, string][] = [['all', 'Toutes'], ['pending', 'En attente'], ['published', 'En ligne'], ['reserved', 'Réservées'], ['sold', 'Vendues'], ['rejected', 'Refusées'], ['archived', 'Archivées']];
const LISTING_STATUS: Record<string, { label: string; tone: ChipTone }> = {
  pending: { label: 'En attente', tone: 'warning' }, published: { label: 'En ligne', tone: 'success' }, reserved: { label: 'Réservée', tone: 'info' },
  sold: { label: 'Vendue', tone: 'neutral' }, rejected: { label: 'Refusée', tone: 'danger' }, archived: { label: 'Archivée', tone: 'neutral' }, draft: { label: 'Brouillon', tone: 'neutral' }
};
const listingStatus = (status: string | null) => LISTING_STATUS[(status ?? 'pending').toLowerCase()] ?? { label: status ?? '—', tone: 'neutral' as ChipTone };
const shortDateTime = (value: string) => new Date(value).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function AdminPage() {
  const currentUserEmail = useAuthStore((state) => state.user?.email);
  const queryClient = useQueryClient();
  // Section, fiche ouverte, recherche, filtres et période vivent dans l'adresse :
  // le bouton « retour » revient pas à pas, à la même position (voir useScrollRestoration).
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const setParam = (changes: Record<string, string | null>, options: { push?: boolean; state?: unknown } = {}) => {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      Object.entries(changes).forEach(([key, value]) => { if (value === null || value === '') next.delete(key); else next.set(key, value); });
      return next;
    }, { replace: !options.push, state: options.state });
  };
  const navigationType = useNavigationType();
  // Nouvelle section ou fiche ouverte : en haut. Le défilement se fait APRÈS le changement d'adresse,
  // pour que la position de l'écran quitté reste enregistrée (et restaurée au retour).
  useLayoutEffect(() => {
    if (navigationType === 'PUSH') window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [location.key, navigationType]);
  const sectionParam = params.get('s');
  const section: AdminSection = sectionParam && sectionParam in ADMIN_SECTIONS ? sectionParam as AdminSection : 'stats';
  const [drawerOpen, setDrawerOpen] = useState(false);
  const visitsQuery = useQuery({ queryKey: ['admin', 'visits'], queryFn: getAdminSiteVisits, enabled: section === 'visits' || section === 'stats' });
  const visitorStatsQuery = useQuery({ queryKey: ['admin', 'visitor-stats'], queryFn: () => getVisitorStats(), enabled: section === 'visits' || section === 'stats' });
  const search = params.get('q') ?? '';
  const setSearch = (value: string) => setParam({ q: value });
  const userFilterParam = params.get('uf');
  const userFilter: UserFilter = USER_FILTERS.some(([value]) => value === userFilterParam) ? userFilterParam as UserFilter : 'all';
  const setUserFilter = (value: UserFilter) => setParam({ uf: value === 'all' ? null : value });
  const listingFilterParam = params.get('lf');
  const listingFilter: ListingFilter = LISTING_FILTERS.some(([value]) => value === listingFilterParam) ? listingFilterParam as ListingFilter : 'all';
  const setListingFilter = (value: ListingFilter) => setParam({ lf: value === 'all' ? null : value });
  const selectedUserId = Number(params.get('user')) || null;
  const [adjustListingId, setAdjustListingId] = useState('');
  const selectedUserHeadingRef = useRef<HTMLHeadingElement>(null);
  const userSearchRef = useRef<HTMLInputElement>(null);
  const returningToUsersRef = useRef(false);
  const selectedUserIdRef = useRef<number | null>(null);
  const viewsQuery = useQuery({ queryKey: ['admin', 'views'], queryFn: getAdminListingViews, enabled: section === 'views' || section === 'stats' });
  const statsQuery = useQuery({ queryKey: ['admin', 'stats'], queryFn: getAdminStats, enabled: section === 'stats' });
  const usersQuery = useQuery({ queryKey: ['admin', 'users'], queryFn: getAdminUsers, enabled: section === 'users' || section === 'stats' });
  const listingsQuery = useQuery({ queryKey: ['admin', 'listings'], queryFn: getAdminListings, enabled: section === 'listings' || section === 'stats' || section === 'views' });
  const PERIODS: Period[] = ['today', 'last7', 'last30', 'last90', 'month', 'year', 'custom'];
  const periodParam = params.get('p');
  const period: Period = PERIODS.includes(periodParam as Period) ? periodParam as Period : 'last90';
  const setPeriod = (value: Period) => setParam({ p: value === 'last90' ? null : value });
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
      selectedUserHeadingRef.current?.focus({ preventScroll: true });
    } else if (returningToUsersRef.current) {
      userSearchRef.current?.focus({ preventScroll: true });
      returningToUsersRef.current = false;
    }
  }, [section, selectedUserId, usersQuery.isLoading, usersQuery.isError]);

  const openUser = (id: number) => {
    enabledMutation.reset();
    roleMutation.reset();
    deleteUserMutation.reset();
    setParam({ user: String(id) }, { push: true, state: { adminBack: true } });
  };
  const closeUser = () => {
    enabledMutation.reset();
    roleMutation.reset();
    deleteUserMutation.reset();
    returningToUsersRef.current = true;
    // Ouverte depuis la liste : on y revient comme avec le bouton « retour », à la même position.
    if ((location.state as { adminBack?: boolean } | null)?.adminBack) navigate(-1);
    else setParam({ user: null });
  };
  const selectedUser = usersQuery.data?.find((user) => user.id === selectedUserId);
  const matchingUsers = (usersQuery.data ?? []).filter((user) =>
    `${user.firstName} ${user.lastName} ${user.email} ${user.phone ?? ''}`.toLowerCase().includes(search.toLowerCase())
  );
  const filteredUsers = matchingUsers.filter(USER_FILTER_TEST[userFilter]);
  const usersList = useShowMore(filteredUsers, 30, `${search}|${userFilter}`, 'admin-users');
  const searchedListings = (listingsQuery.data ?? []).filter((listing) => `${listing.id} ${listing.title} ${listing.category} ${listing.brand ?? ''} ${listing.model ?? ''} ${listing.sellerName ?? ''} ${listing.city ?? ''}`.toLowerCase().includes(search.toLowerCase()));
  const filteredListings = listingFilter === 'all' ? searchedListings : searchedListings.filter((listing) => (listing.status ?? 'pending').toLowerCase() === listingFilter);
  const listingsList = useShowMore(filteredListings, 20, `${search}|${listingFilter}`, 'admin-listings');
  const filteredViews = (viewsQuery.data ?? []).filter((view) => `${view.listingTitle} ${view.firstName} ${view.lastName} ${view.email}`.toLowerCase().includes(search.toLowerCase()));
  const viewsList = useShowMore(filteredViews, 30, search, 'admin-views');
  const visitsList = useShowMore(visitsQuery.data ?? [], 30, null, 'admin-visits');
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
  const periodOptions: [Period, string][] = [['today', 'Aujourd\'hui'], ['last7', '7 jours'], ['last30', '30 jours'], ['last90', '90 jours'], ['month', 'Ce mois-ci'], ['year', 'Cette année'], ['custom', 'Personnalisé']];
  const quickPeriods: PeriodChoice<Period>[] = [{ value: 'last7', label: '7 derniers jours', short: '7j' }, { value: 'last30', label: '30 derniers jours', short: '30j' }, { value: 'last90', label: '90 derniers jours', short: '90j' }];
  const morePeriods: PeriodChoice<Period>[] = [{ value: 'today', label: "Aujourd'hui", short: 'Auj.' }, { value: 'month', label: 'Ce mois-ci', short: 'Mois' }, { value: 'year', label: 'Cette année', short: 'Année' }, { value: 'custom', label: 'Personnalisé', short: 'Perso' }];
  const changeSection = (next: AdminSection) => {
    if (next === section && !selectedUserId && !params.get('agency')) return;
    // Nouvelle entrée d'historique : « retour » ramène à la section précédente, à la même position.
    setParam({ s: next === 'stats' ? null : next, q: null, user: null, agency: null, uf: null, lf: null }, { push: true });
  };
  const badges = { reports: reportsCount };

  return (
    <MotionConfig reducedMotion="user">
    <div className="admin-page admin-shell">
      <AdminTopBar section={section} onMenu={() => setDrawerOpen(true)}>
        {section === 'stats' && <CompactPeriod value={period} quick={quickPeriods} more={morePeriods} onChange={setPeriod} />}
      </AdminTopBar>
      <AdminDrawer open={drawerOpen} section={section} onSelect={changeSection} onClose={() => setDrawerOpen(false)} badges={badges} />
      <AdminBottomBar section={section} onSelect={changeSection} onMore={() => setDrawerOpen(true)} badges={badges} />

      <div className="admin-layout">
      <AdminSidebar section={section} onSelect={changeSection} badges={badges} />
      <div className="admin-main min-w-0">
      <div className="admin-hero mb-6 hidden flex-wrap items-end justify-between gap-3 lg:flex">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.22em] text-ember">Administration</div>
          <h1 className="admin-hero__title">{section === 'stats' ? 'Tableau de bord' : ADMIN_SECTIONS[section].label}</h1>
        </div>
        <p className="text-sm text-stone/70 first-letter:uppercase">{new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
      </div>

      <AdminView id={section}>
      <div className="space-y-6 sm:space-y-8">
      {section === 'analytics' && <AdminAnalyticsTab />}
      {section === 'google' && <AdminGoogleAnalyticsTab />}
      {section === 'agencies' && <AdminAgenciesTab />}
      {section === 'reports' && <AdminReportsTab />}
      {section === 'audit' && <AdminAuditTab />}
      {section === 'subscriptions' && <AdminSubscriptionsTab />}

      {(mutationError || deleteListingMutation.isError) && <p role="alert" className="text-sm text-red-400">Action impossible. {deleteListingMutation.error instanceof Error ? deleteListingMutation.error.message : 'Vérifiez les droits et réessayez.'}</p>}

      {section === 'stats' && (
        <div className="space-y-3 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="hidden lg:block"><div className="admin-segmented" style={{ flexWrap: 'nowrap' }} role="group" aria-label="Période">
              {periodOptions.map(([value, label]) => (
                <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}>
                  {period === value && <motion.span layoutId="admin-period-pill" className="admin-segmented__pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
                  <span>{label}</span>
                </button>
              ))}
            </div></div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => void refreshAdminData()} className="admin-button"><RefreshCw size={14} aria-hidden="true" /> Actualiser</button>
              <ExportMenu items={[
                { label: 'Rapport CSV', hint: 'Chiffres clés et temps actif de la période', icon: FileSpreadsheet, onSelect: exportCsv },
                { label: 'PDF / impression', hint: 'Imprimer ou enregistrer en PDF', icon: Printer, onSelect: () => window.print() }
              ]} />
              {reportsCount > 0 && <button type="button" onClick={() => changeSection('reports')} className="btn-accent press inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium"><Flag size={14} aria-hidden="true" /> {reportsCount}<span className="hidden sm:inline"> signalement{reportsCount > 1 ? 's' : ''}</span><span className="sr-only sm:hidden"> signalement{reportsCount > 1 ? 's' : ''} à traiter</span></button>}
            </div>
          </div>
          {period === 'custom' && (
            <div className="flex flex-wrap items-center gap-3 text-sm text-stone">
              <label className="flex items-center gap-2">Du <input type="date" value={customFrom} max={customTo || undefined} onChange={(event) => setCustomFrom(event.target.value)} className="rounded-xl border border-white/10 bg-[#0d0f10] p-2 text-white" /></label>
              <label className="flex items-center gap-2">Au <input type="date" value={customTo} min={customFrom || undefined} onChange={(event) => setCustomTo(event.target.value)} className="rounded-xl border border-white/10 bg-[#0d0f10] p-2 text-white" /></label>
            </div>
          )}
        </div>
      )}

      {section === 'stats' && (
        [statsQuery, overviewQuery, usersQuery, listingsQuery, viewsQuery, visitsQuery, visitorStatsQuery, ...(range.from <= range.to ? [activityQuery] : [])].some((query) => query.isLoading) ? <LoadingPanel /> : [statsQuery, overviewQuery, usersQuery, listingsQuery, viewsQuery, visitsQuery, visitorStatsQuery, ...(range.from <= range.to ? [activityQuery] : [])].some((query) => query.isError) || !statsQuery.data || !visitorStatsQuery.data ? <ErrorPanel onRetry={() => void Promise.all([statsQuery, overviewQuery, usersQuery, listingsQuery, viewsQuery, visitsQuery, visitorStatsQuery, ...(range.from <= range.to ? [activityQuery] : [])].filter((query) => query.isError).map((query) => query.refetch()))} /> : (
          <>
          <p className="sr-only">Audience et temps actif limités aux 90 derniers jours conservés.</p>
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
            onOpen={changeSection}
          />
          </>
        )
      )}

      {section === 'visits' && (
        <section className="space-y-5">
          <AdminSectionHeader title="Visiteurs du site" description="Toutes les visites, connectées ou anonymes (500 dernières), conservées 90 jours.">
            <button type="button" onClick={() => void Promise.all([visitorStatsQuery.refetch(), visitorActivityQuery.refetch(), visitsQuery.refetch()])} className="admin-button"><RefreshCw size={14} aria-hidden="true" /> Actualiser</button>
          </AdminSectionHeader>
          {visitorStatsQuery.isLoading || visitorActivityQuery.isLoading ? <LoadingPanel /> : visitorStatsQuery.isError || visitorActivityQuery.isError || !visitorStatsQuery.data || !visitorActivityQuery.data ? <ErrorPanel error={visitorStatsQuery.error ?? visitorActivityQuery.error} onRetry={() => void Promise.all([visitorStatsQuery.refetch(), visitorActivityQuery.refetch()])} /> : (
            <>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <KpiCard label="Aujourd'hui" icon={<Activity size={15} />} value={formatNumber(visitorStatsQuery.data.todayVisitors)} />
                <KpiCard label="Ce mois" icon={<CalendarDays size={15} />} value={formatNumber(visitorStatsQuery.data.thisMonthVisitors)} />
                <KpiCard label="90 derniers jours" icon={<Eye size={15} />} value={formatNumber(visitorStatsQuery.data.periodUniqueVisitors)} spark={visitorStatsQuery.data.dailyData.map((day) => day.visitorCount)} />
                <KpiCard label="Temps moyen / visiteur" icon={<Clock size={15} />} value={formatDuration(visitorActivityQuery.data.averageSecondsPerVisitor)} hint="Onglet visible, sur 90 j" />
              </div>
              <AdminCard title="Visiteurs uniques par jour" subtitle="Un visiteur unique = un navigateur : plusieurs appareils ou données effacées peuvent compter plusieurs fois.">
                <AreaChart labels={visitorStatsQuery.data.dailyData.map((day) => day.date)} values={visitorStatsQuery.data.dailyData.map((day) => day.visitorCount)} showTotal={false} />
                <div className="mt-3"><DataDetails summary="Détail par jour" headers={['Date', 'Visiteurs uniques']} rows={[...visitorStatsQuery.data.dailyData].reverse().map((day) => [day.date, day.visitorCount])} /></div>
              </AdminCard>
            </>
          )}
          {visitsQuery.isLoading ? <LoadingPanel /> : visitsQuery.isError || !visitsQuery.data ? <ErrorPanel error={visitsQuery.error} onRetry={() => visitsQuery.refetch()} /> : (
            <AdminCard title="Dernières visites" subtitle={`${formatNumber(visitsQuery.data.length)} pages vues enregistrées`}>
              {visitsQuery.data.length === 0 ? <AdminEmpty>Aucune visite pour le moment.</AdminEmpty> : (
                <>
                  <AdminList className="admin-list--flush">
                    {visitsList.visible.map((visit) => (
                      <AdminListItem key={visit.id}>
                        <div className="flex items-center gap-3">
                          <Avatar first={visit.userId ? visit.firstName : 'A'} last={visit.userId ? visit.lastName : 'N'} tone={visit.userId ? 'accent' : 'neutral'} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-white">{pageLabel(visit.path)} <span className="font-normal text-stone/60">{visit.path}</span></p>
                            <p className="truncate text-xs text-stone">{visit.userId ? `${visit.firstName ?? ''} ${visit.lastName ?? ''}`.trim() || visit.email : `Anonyme #${visit.visitorId.slice(0, 8)}`} · {deviceFromUserAgent(visit.userAgent)}</p>
                          </div>
                          <time className="shrink-0 text-right text-xs tabular-nums text-stone" dateTime={visit.visitedAt}>{shortDateTime(visit.visitedAt)}</time>
                        </div>
                      </AdminListItem>
                    ))}
                  </AdminList>
                  <ShowMoreButton rest={visitsList.rest} onClick={visitsList.more} />
                </>
              )}
            </AdminCard>
          )}
        </section>
      )}

      {section === 'views' && (
        <section className="space-y-5">
          <AdminSectionHeader title="Consultations d'annonces" description="Qui a consulté quelle annonce (500 dernières consultations par des comptes connectés)." />
          <AdminCard title="Ajuster les vues d'une annonce" subtitle="Choisissez l'annonce, puis le nombre de vues à afficher.">
            {listingsQuery.isLoading ? <LoadingPanel /> : listingsQuery.isError || !listingsQuery.data ? <ErrorPanel error={listingsQuery.error} onRetry={() => listingsQuery.refetch()} /> : (
              <div className="space-y-3">
                <select aria-label="Annonce à ajuster" value={adjustListingId} onChange={(event) => setAdjustListingId(event.target.value)} className="admin-select">
                  <option value="">Choisir une annonce</option>
                  {listingsQuery.data.map((listing) => <option key={listing.id} value={listing.id}>#{listing.id} — {listing.title} — {listing.sellerName}</option>)}
                </select>
                {adjustListingId && <AdminViewAdjustment key={adjustListingId} id={Number(adjustListingId)} />}
              </div>
            )}
          </AdminCard>
          {viewsQuery.isLoading ? <LoadingPanel /> : viewsQuery.isError || !viewsQuery.data ? <ErrorPanel error={viewsQuery.error} onRetry={() => viewsQuery.refetch()} /> : (
            <AdminCard title="Dernières consultations" subtitle={`${formatNumber(viewsQuery.data.length)} consultations`} action={<div className="w-full sm:w-72"><AdminSearch value={search} onChange={setSearch} placeholder="Annonce ou utilisateur…" label="Filtrer les consultations" /></div>}>
              {filteredViews.length === 0 ? <AdminEmpty>{viewsQuery.data.length === 0 ? 'Aucune consultation pour le moment.' : 'Aucune consultation ne correspond.'}</AdminEmpty> : (
                <>
                  <AdminList className="admin-list--flush">
                    {viewsList.visible.map((view) => (
                      <AdminListItem key={view.id}>
                        <div className="flex items-center gap-3">
                          <Avatar first={view.firstName} last={view.lastName} />
                          <div className="min-w-0 flex-1">
                            <Link to={`/listing/${view.listingId}`} className="block truncate font-medium text-white hover:text-ember">{view.listingTitle}</Link>
                            <p className="truncate text-xs text-stone">{view.firstName} {view.lastName} · {view.email}</p>
                          </div>
                          <time className="shrink-0 text-right text-xs tabular-nums text-stone" dateTime={view.viewedAt}>{shortDateTime(view.viewedAt)}</time>
                        </div>
                      </AdminListItem>
                    ))}
                  </AdminList>
                  <ShowMoreButton rest={viewsList.rest} onClick={viewsList.more} />
                </>
              )}
            </AdminCard>
          )}
        </section>
      )}

      {section === 'users' && (
        <section className="space-y-5">
          {selectedUserId === null && (
            <AdminSectionHeader title="Utilisateurs" description="Touchez un compte pour gérer son accès, son rôle et ses avantages.">
              <div className="w-full sm:w-80"><AdminSearch inputRef={userSearchRef} value={search} onChange={setSearch} placeholder="Nom, e-mail ou téléphone" label="Rechercher un utilisateur" /></div>
            </AdminSectionHeader>
          )}
          {usersQuery.isLoading ? <LoadingPanel /> : usersQuery.isError || !usersQuery.data ? <ErrorPanel error={usersQuery.error} onRetry={() => usersQuery.refetch()} /> : (
            selectedUserId === null ? (
              <>
                <AdminFilters id="users" label="Filtrer les utilisateurs" value={userFilter} onChange={setUserFilter} options={USER_FILTERS.map(([value, label]) => ({ value, label, count: matchingUsers.filter(USER_FILTER_TEST[value]).length }))} />
                {filteredUsers.length === 0 ? <AdminEmpty>Aucun utilisateur trouvé.</AdminEmpty> : (
                  <>
                    <AdminList>
                      {usersList.visible.map((user) => (
                        <AdminListItem key={user.id} className="admin-item--button">
                          <button type="button" onClick={() => openUser(user.id)} className="admin-item__button">
                            <Avatar first={user.firstName} last={user.lastName} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium text-white">{user.firstName} {user.lastName}</span>
                              <span className="block truncate text-xs text-stone">{user.email}</span>
                              <span className="mt-1.5 flex flex-wrap gap-1.5"><UserChips user={user} /></span>
                            </span>
                            <ChevronRight className="shrink-0 text-stone" size={18} aria-hidden="true" />
                          </button>
                        </AdminListItem>
                      ))}
                    </AdminList>
                    <ShowMoreButton rest={usersList.rest} onClick={usersList.more} />
                  </>
                )}
              </>
            ) : (
              <div className="space-y-4">
                <button type="button" onClick={closeUser} className="admin-button"><ArrowLeft size={16} aria-hidden="true" /> Retour à la liste</button>
                {!selectedUser ? <AdminEmpty>Cet utilisateur n’est plus disponible.</AdminEmpty> : (
                  <>
                    <AdminCard title="Profil" as="h3">
                      <div className="flex items-center gap-4">
                        <span className="admin-avatar admin-avatar--lg" aria-hidden="true">{selectedUser.firstName?.charAt(0)}{selectedUser.lastName?.charAt(0)}</span>
                        <div className="min-w-0">
                          <h3 ref={selectedUserHeadingRef} tabIndex={-1} className="break-words text-xl font-semibold text-white focus:outline-none">{selectedUser.firstName} {selectedUser.lastName}</h3>
                          <p className="break-all text-sm text-stone">{selectedUser.email}</p>
                          <div className="mt-2 flex flex-wrap gap-1.5"><UserChips user={selectedUser} /></div>
                        </div>
                      </div>
                      <dl className="admin-facts mt-5">
                        <div><dt>Téléphone</dt><dd>{selectedUser.phone ?? '—'}</dd></div>
                        <div><dt>Inscription</dt><dd>{selectedUser.createdAt ? new Date(selectedUser.createdAt).toLocaleDateString('fr-MA') : '—'}</dd></div>
                        <div><dt>Rôle</dt><dd>{roleLabel(selectedUser.role)}</dd></div>
                        <div><dt>État</dt><dd className={selectedUser.enabled ? 'text-emerald-400' : 'text-red-400'}>{selectedUser.enabled ? 'Actif' : 'Suspendu'}</dd></div>
                      </dl>
                    </AdminCard>
                    <AdminCard title="Premium, Pro et certification" as="h3">
                      <UserPremiumControls key={selectedUser.id} user={selectedUser} refresh={refreshAdminData} />
                    </AdminCard>
                    <AdminCard title="Actions du compte" as="h3" subtitle="La suppression est définitive.">
                      <div className="grid gap-2 sm:flex sm:flex-wrap">
                        <button type="button" disabled={enabledMutation.isPending} onClick={() => enabledMutation.mutate({ id: selectedUser.id, enabled: !selectedUser.enabled })} className="admin-button justify-center disabled:opacity-50">{selectedUser.enabled ? 'Suspendre le compte' : 'Réactiver le compte'}</button>
                        {selectedUser.role !== 'AGENCY' && <button type="button" disabled={roleMutation.isPending} onClick={() => roleMutation.mutate({ id: selectedUser.id, role: selectedUser.role === 'ADMIN' ? 'CLIENT' : 'ADMIN' })} className="admin-button justify-center disabled:opacity-50">{selectedUser.role === 'ADMIN' ? 'Retirer les droits admin' : 'Rendre administrateur'}</button>}
                        {selectedUser.email !== currentUserEmail && (
                          <button type="button" disabled={deleteUserMutation.isPending} onClick={() => {
                            if (window.confirm(`Supprimer définitivement le compte de ${selectedUser.firstName} ${selectedUser.lastName} ? Ses annonces de vente resteront publiées sans propriétaire associé.${selectedUser.role === 'AGENCY' ? ' Son magasin et ses véhicules de location seront supprimés.' : ''}`)) {
                              deleteUserMutation.mutate(selectedUser.id, { onSuccess: () => {
                                if (selectedUserIdRef.current === selectedUser.id) {
                                  closeUser();
                                }
                              } });
                            }
                          }} className="admin-button admin-button--danger justify-center disabled:opacity-50"><Trash2 size={14} aria-hidden="true" /> Supprimer le compte</button>
                        )}
                      </div>
                    </AdminCard>
                  </>
                )}
              </div>
            )
          )}
        </section>
      )}

      {section === 'listings' && (
        <section className="space-y-5">
          <AdminSectionHeader title="Annonces" description="Publier, refuser ou archiver. Les changements sont réversibles.">
            <div className="w-full sm:w-80"><AdminSearch value={search} onChange={setSearch} placeholder="Titre, vendeur, ville…" label="Rechercher une annonce" /></div>
          </AdminSectionHeader>
          {listingsQuery.isLoading ? <LoadingPanel /> : listingsQuery.isError || !listingsQuery.data ? <ErrorPanel error={listingsQuery.error} onRetry={() => listingsQuery.refetch()} /> : (
            <>
              <AdminFilters id="listings" label="Filtrer par statut" value={listingFilter} onChange={setListingFilter} options={LISTING_FILTERS.map(([value, label]) => ({ value, label, count: value === 'all' ? searchedListings.length : searchedListings.filter((listing) => (listing.status ?? 'pending').toLowerCase() === value).length }))} />
              {filteredListings.length === 0 ? <AdminEmpty>Aucune annonce trouvée.</AdminEmpty> : (
                <>
                  <AdminList>
                    {listingsList.visible.map((listing) => {
                      const image = getListingFirstImage(listing.imageUrl);
                      const status = listingStatus(listing.status);
                      return (
                        <AdminListItem key={listing.id}>
                          <div className="flex gap-3">
                            <Link to={`/listing/${listing.id}`} className="admin-thumb" aria-label={`Ouvrir l'annonce ${listing.title}`}>
                              {image ? <LoadingImage src={image} alt="" loading="lazy" className="h-full w-full" /> : <ImageOff size={20} aria-hidden="true" className="text-stone/50" />}
                            </Link>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <StatusChip tone={status.tone}>{status.label}</StatusChip>
                                <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-ember">{listing.category}</span>
                              </div>
                              <Link to={`/listing/${listing.id}`} className="mt-1 block truncate font-semibold text-white hover:text-ember">{listing.title}</Link>
                              <p className="truncate text-sm text-white/90 tabular-nums">{formatPrice(listing.price)}</p>
                              <p className="truncate text-xs text-stone">{[listing.sellerName ?? 'Vendeur inconnu', listing.city, `#${listing.id}`].filter(Boolean).join(' · ')}</p>
                            </div>
                          </div>
                          <div className="mt-3 flex items-center gap-2">
                            <label className="sr-only" htmlFor={`listing-status-${listing.id}`}>Statut de « {listing.title} »</label>
                            <select id={`listing-status-${listing.id}`} value={(listing.status ?? 'pending').toUpperCase()} disabled={listingMutation.isPending} onChange={(event) => listingMutation.mutate({ id: listing.id, status: event.target.value as AdminListingStatus })} className="admin-select flex-1 disabled:opacity-50">
                              <option value="PENDING">En attente</option>
                              <option value="PUBLISHED">Publiée</option>
                              <option value="REJECTED">Refusée</option>
                              <option value="ARCHIVED">Archivée</option>
                            </select>
                            <ExportMenu compact label={`Actions pour « ${listing.title} »`} icon={MoreHorizontal} items={[
                              { label: 'Booster 7 jours', hint: 'Remonte l’annonce en tête', icon: Zap, onSelect: () => { void setAdminListingBoost(listing.id, 7).then(() => window.alert('Boost 7 jours activé.')); } },
                              { label: 'Voir l’annonce', icon: ExternalLink, onSelect: () => window.open(`/listing/${listing.id}`, '_blank', 'noopener') },
                              { label: 'Supprimer l’annonce', hint: 'Définitif', icon: Trash2, tone: 'danger', disabled: deleteListingMutation.isPending, onSelect: () => {
                                if (window.confirm(`Supprimer définitivement l’annonce « ${listing.title} » ?`)) deleteListingMutation.mutate(listing.id);
                              } }
                            ]} />
                          </div>
                        </AdminListItem>
                      );
                    })}
                  </AdminList>
                  <ShowMoreButton rest={listingsList.rest} onClick={listingsList.more} />
                </>
              )}
            </>
          )}
        </section>
      )}
      </div>
      </AdminView>
      </div>
      </div>
    </div>
    </MotionConfig>
  );
}
