import { type AdminActivityStats, type AdminDashboardStats, type AdminListing, type AdminListingView, type AdminOverview, type AdminSiteVisit, type AdminUser, type VisitorStats } from '../../services/api';
import { formatPrice } from '../../lib/listingUtils';
import { AreaChart, DonutChart } from '../../components/charts';
import { formatDuration } from './adminUtils';

export function DashboardOverview({ stats, overview, users, listings, views, visits, activity, visitorStats, range, onOpen }: {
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
