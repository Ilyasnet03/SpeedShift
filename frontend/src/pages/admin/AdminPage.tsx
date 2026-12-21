import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight, Download, Flag, Printer, RefreshCw, UserRound } from 'lucide-react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { type AdminListingStatus, type AdminUser, deleteAdminListing, deleteAdminUser, getAdminActivity, getAdminListings, getAdminListingViews, getAdminOverview, getAdminSiteVisits, getAdminStats, getAdminUsers, getVisitorStats, setAdminListingBoost, setAdminListingStatus, setAdminUserCertification, setAdminUserEnabled, setAdminUserPremium, setAdminUserPro, setAdminUserRole } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { useT } from '../../lib/i18n';
import { LoadingImage } from '../../LoadingImage';
import { AdminAgenciesTab } from '../../AdminAgenciesTab';
import { AdminSubscriptionsTab } from '../../growth';
import { AdminAuditTab, AdminReportsTab } from '../../features';
import { AdminAnalyticsTab, AdminGoogleAnalyticsTab } from './AnalyticsTab';
import { formatPrice, getListingFirstImage } from '../../lib/listingUtils';
import { ErrorPanel, LoadingPanel } from '../../components/StatusPanels';
import { CertifiedBadge } from '../../components/listing/ListingCard';
import { PRO_TRIAL_DAYS } from '../../lib/subscriptionOffers';
import { AreaChart } from '../../components/charts';
import { AdminViewAdjustment } from '../ListingDetailPage';
import { deviceFromUserAgent, formatDuration, localDay, pageLabel, type Period, periodRange } from './adminUtils';
import { DashboardOverview } from './DashboardOverview';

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
          {user.proUntil && new Date(user.proUntil).getTime() > Date.now() ? `${user.proPlan === 'PRO_PLUS' ? 'Pro+' : 'Pro'} jusqu’au ${new Date(user.proUntil).toLocaleDateString('fr-MA')}` : 'Pro inactif'}
        </span>
        <button type="button" disabled={pro.isPending} onClick={() => pro.mutate({ until: new Date(Date.now() + 30 * 86400000).toISOString(), plan: 'PRO' })} className="rounded-full border border-amber-400/40 px-3 py-2 text-xs text-white disabled:opacity-50">Pro 30 j (249 DH)</button>
        <button type="button" disabled={pro.isPending} onClick={() => pro.mutate({ until: new Date(Date.now() + 30 * 86400000).toISOString(), plan: 'PRO_PLUS' })} className="rounded-full border border-amber-400/40 px-3 py-2 text-xs text-white disabled:opacity-50">Pro+ 30 j (499 DH)</button>
        <button type="button" disabled={pro.isPending} onClick={() => pro.mutate({ until: new Date(Date.now() + PRO_TRIAL_DAYS * 86400000).toISOString(), plan: 'PRO' })} className="rounded-full border border-emerald-400/40 px-3 py-2 text-xs text-white disabled:opacity-50">Essai Pro {PRO_TRIAL_DAYS} j</button>
        {user.proUntil && <button type="button" disabled={pro.isPending} onClick={() => pro.mutate({ until: null })} className="rounded-full border border-white/10 px-3 py-2 text-xs text-white disabled:opacity-50">Retirer Pro</button>}
      </div>
      {user.speedshiftCertified && <CertifiedBadge />}
      {(validationError || premium.isError || certification.isError) && <p role="alert" className="text-xs text-red-400">{validationError || 'Action impossible. Vérifiez vos droits et réessayez.'}</p>}
    </div>
  );
}

export function AdminPage() {
  const t = useT();
  const currentUserEmail = useAuthStore((state) => state.user?.email);
  const queryClient = useQueryClient();
  const [section, setSection] = useState<'stats' | 'users' | 'agencies' | 'listings' | 'subscriptions' | 'views' | 'visits' | 'reports' | 'analytics' | 'google' | 'audit'>('stats');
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
    { id: 'google', label: 'Google Analytics' },
    { id: 'reports', label: t('Signalements') },
    { id: 'audit', label: t("Journal d'audit") }
  ];
  const changeSection = (next: typeof section) => { setSection(next); setSearch(''); };

  return (
    <div className="admin-page space-y-6 sm:space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.22em] text-ember">Administration</div>
          <h1 className="mt-1 font-display text-3xl uppercase text-white sm:text-4xl">Tableau de bord</h1>
        </div>
        <p className="text-sm text-stone/70">{new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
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
        <div className="admin-segmented hidden sm:inline-flex">
          {sections.map((item) => (
            <button key={item.id} type="button" aria-pressed={section === item.id} onClick={() => changeSection(item.id)}>
              {section === item.id && <motion.span layoutId="admin-tab-pill" className="admin-segmented__pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              <span>{item.label}{item.id === 'reports' && reportsCount > 0 && <span className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-white/90 px-1 text-[10px] font-bold text-black">{reportsCount}</span>}</span>
            </button>
          ))}
        </div>
      </nav>

      {section === 'analytics' && <AdminAnalyticsTab />}
      {section === 'google' && <AdminGoogleAnalyticsTab />}
      {section === 'agencies' && <AdminAgenciesTab />}
      {section === 'reports' && <AdminReportsTab />}
      {section === 'audit' && <AdminAuditTab />}
      {section === 'subscriptions' && <AdminSubscriptionsTab />}

      {(mutationError || deleteListingMutation.isError) && <p role="alert" className="text-sm text-red-400">Action impossible. {deleteListingMutation.error instanceof Error ? deleteListingMutation.error.message : 'Vérifiez les droits et réessayez.'}</p>}

      {section === 'stats' && (
        <div className="space-y-3 print:hidden">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <label className="block space-y-1.5 sm:hidden">
              <span className="text-xs font-medium uppercase tracking-wider text-stone">{t('Période')}</span>
              <select value={period} onChange={(event) => {
                const selected = periodOptions.find(([value]) => value === event.target.value);
                if (selected) setPeriod(selected[0]);
              }} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] px-4 py-3 text-sm text-white">
                {periodOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <div className="admin-segmented hidden sm:inline-flex" role="group" aria-label="Période">
              {periodOptions.map(([value, label]) => (
                <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}>
                  {period === value && <motion.span layoutId="admin-period-pill" className="admin-segmented__pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
                  <span>{label}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void refreshAdminData()} className="press inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 py-2 text-sm text-white hover:bg-white/5"><RefreshCw size={14} aria-hidden="true" /> Actualiser</button>
              <button type="button" onClick={exportCsv} className="press inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 py-2 text-sm text-white hover:bg-white/5"><Download size={14} aria-hidden="true" /> CSV</button>
              <button type="button" onClick={() => window.print()} className="press inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 py-2 text-sm text-white hover:bg-white/5"><Printer size={14} aria-hidden="true" /> PDF</button>
              {reportsCount > 0 && <button type="button" onClick={() => setSection('reports')} className="btn-accent inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium"><Flag size={14} aria-hidden="true" /> {reportsCount} signalement{reportsCount > 1 ? 's' : ''}</button>}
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
                  <tr><th className="p-4">Date</th><th className="p-4">Visiteur</th><th className="p-4">Page</th><th className="p-4">Appareil</th></tr>
                </thead>
                <tbody>
                  {visitsQuery.data.map((visit) => (
                    <tr key={visit.id} className="border-b border-white/5 text-stone last:border-0">
                      <td data-label="Date" className="p-4">{new Date(visit.visitedAt).toLocaleString('fr-MA')}</td>
                      <td data-label="Visiteur" className="p-4">
                        {visit.userId ? <><div className="font-medium text-white">{visit.firstName} {visit.lastName}</div><div className="text-xs text-stone/60">{visit.email}</div></> : <><div className="font-medium text-white">Anonyme</div><div className="text-xs text-stone/60">#{visit.visitorId.slice(0, 8)}</div></>}
                      </td>
                      <td data-label="Page" className="p-4"><div className="text-white">{pageLabel(visit.path)}</div><div className="text-xs text-stone/60">{visit.path}</div></td>
                      <td data-label="Appareil" className="p-4">{deviceFromUserAgent(visit.userAgent)}</td>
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
