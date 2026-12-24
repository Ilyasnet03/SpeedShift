import { Link } from 'react-router-dom';
import { CalendarDays, Clock, Eye, Flag, Megaphone, MessageCircle, MessagesSquare, Tag, UserPlus, Users } from 'lucide-react';
import { type AdminActivityStats, type AdminDashboardStats, type AdminListing, type AdminListingView, type AdminOverview, type AdminSiteVisit, type AdminUser, type VisitorStats } from '../../services/api';
import { formatPrice } from '../../lib/listingUtils';
import { ColumnChart, DataDetails, Delta, DonutChart, formatNumber, KpiCard, RankList, TrendChart } from '../../components/charts';
import { AdminCard } from './AdminShell';
import { daysBetween, deviceFromUserAgent, formatDuration, pageLabel, shiftDay } from './adminUtils';

type Section = 'users' | 'listings' | 'views' | 'visits' | 'reports';

const fmtDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtDateTime = (value: string | null) => (value ? new Date(value).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

const Card = AdminCard;

const SeeAll = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} className="press shrink-0 rounded-full px-2.5 py-1 text-xs font-medium text-ember hover:bg-ember/10">Tout voir</button>
);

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
  onOpen: (section: Section) => void;
}) {
  // --- Trafic quotidien (jours sans visite comptés à 0) -----------------------
  const byDay = new Map(visitorStats.dailyData.map((day) => [day.date, day]));
  const oldestKept = visitorStats.dailyData[0]?.date ?? range.from;
  const days = daysBetween(range.from, range.to);
  const total = days.map((day) => byDay.get(day)?.visitorCount ?? 0);
  const registered = days.map((day) => byDay.get(day)?.registeredVisitors ?? 0);
  const sum = (values: number[]) => values.reduce((acc, value) => acc + value, 0);
  const average = days.length ? sum(total) / days.length : 0;
  const previousDays = daysBetween(shiftDay(range.from, -days.length), shiftDay(range.from, -1));
  const previousAvailable = previousDays.length > 0 && previousDays[0] >= oldestKept;
  const previousAverage = previousAvailable ? sum(previousDays.map((day) => byDay.get(day)?.visitorCount ?? 0)) / previousDays.length : null;
  const bestIndex = total.reduce((best, value, index) => (value > total[best] ? index : best), 0);
  const registeredShare = sum(total) > 0 ? sum(registered) / sum(total) : 0;

  const today = days[days.length - 1];
  const yesterdayCount = byDay.get(shiftDay(today, -1))?.visitorCount ?? 0;
  const last14 = daysBetween(shiftDay(today, -13), today).map((day) => byDay.get(day)?.visitorCount ?? 0);

  // --- Échantillon des dernières pages vues --------------------------------
  const hours = Array.from({ length: 24 }, () => 0);
  visits.forEach((visit) => { hours[new Date(visit.visitedAt).getHours()] += 1; });
  const peakHour = hours.indexOf(Math.max(...hours));
  const deviceByVisitor = new Map<string, string>();
  visits.forEach((visit) => { if (!deviceByVisitor.has(visit.visitorId)) deviceByVisitor.set(visit.visitorId, deviceFromUserAgent(visit.userAgent)); });
  const deviceCounts = new Map<string, number>();
  deviceByVisitor.forEach((device) => { if (device !== 'Robot') deviceCounts.set(device, (deviceCounts.get(device) ?? 0) + 1); });
  const devices = [...deviceCounts.entries()].sort((a, b) => b[1] - a[1]);
  const devicesTotal = sum(devices.map(([, count]) => count));
  const mobileShare = devicesTotal ? (deviceCounts.get('Mobile') ?? 0) / devicesTotal : 0;

  const countBy = <T,>(items: T[], key: (item: T) => string) => {
    const map = new Map<string, number>();
    items.forEach((item) => map.set(key(item), (map.get(key(item)) ?? 0) + 1));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  };
  const topPages = countBy(visits, (visit) => pageLabel(visit.path));
  const byCategory = countBy(listings, (listing) => listing.category || 'Autre');
  const byCity = countBy(listings.filter((listing) => listing.city), (listing) => listing.city as string);
  const topViewed = countBy(views, (view) => `${view.listingId}|${view.listingTitle}`);
  const admins = users.filter((user) => user.role === 'ADMIN').length;
  const views30 = overview?.views30Days ?? 0;
  const contacts30 = (overview?.whatsapp30Days ?? 0) + (overview?.calls30Days ?? 0);
  const visitorName = (visit: AdminSiteVisit) => (visit.email ? `${visit.firstName ?? ''} ${visit.lastName ?? ''}`.trim() || visit.email : 'Visiteur anonyme');
  const singleDay = days.length <= 1;

  return (
    <section aria-label="Dashboard" className="space-y-8">
      {/* Résumé en une phrase */}
      <p className="admin-summary">
        {singleDay ? (
          <>Aujourd'hui, <strong>{formatNumber(total[0] ?? 0)} visiteur{(total[0] ?? 0) > 1 ? 's' : ''}</strong> (contre {formatNumber(yesterdayCount)} hier).</>
        ) : (
          <>Sur la période, SpeedShift reçoit en moyenne <strong>{average.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} visiteurs par jour</strong>
            {previousAverage !== null && previousAverage > 0 && <> ({average >= previousAverage ? 'en hausse' : 'en baisse'} de {Math.abs(((average - previousAverage) / previousAverage) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} % par rapport à la période précédente)</>}.
            {total[bestIndex] > 0 && <> Meilleur jour : <strong>{fmtDate(days[bestIndex])}</strong> avec {formatNumber(total[bestIndex])} visiteurs.</>}</>
        )}
        {devicesTotal > 0 && <> <strong>{Math.round(mobileShare * 100)} %</strong> des visiteurs récents utilisent un téléphone</>}
        {visits.length > 0 && <>, l'heure la plus active est <strong>{peakHour} h</strong></>}
        {topPages[0] && <> et la page la plus vue est <strong>{topPages[0][0]}</strong></>}.
      </p>

      {/* L'essentiel : les 4 chiffres à surveiller, visibles d'un coup d'œil sur téléphone */}
      <div className="space-y-3">
        <h2 className="admin-eyebrow">L'essentiel (30 j)</h2>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <KpiCard label="Vues d'annonces" icon={<Eye size={15} />} value={formatNumber(views30)} hint="30 derniers jours" />
          <KpiCard label="Contacts" icon={<MessageCircle size={15} />} value={formatNumber(contacts30)} hint={`${formatNumber(overview?.whatsapp30Days ?? 0)} WhatsApp · ${formatNumber(overview?.calls30Days ?? 0)} appels`} />
          <KpiCard label="Conversations" icon={<MessagesSquare size={15} />} value={formatNumber(overview?.conversations ?? 0)} hint={`${formatNumber(overview?.messages ?? 0)} messages`} />
          <button type="button" onClick={() => onOpen('reports')} className="press block h-full w-full rounded-[18px] text-left">
            <KpiCard label="Signalements" icon={<Flag size={15} />} value={formatNumber(overview?.openReports ?? 0)} hint={`${overview?.totalReports ?? 0} au total · traiter →`} tone={(overview?.openReports ?? 0) > 0 ? 'alert' : undefined} />
          </button>
        </div>
      </div>

      {/* Trafic */}
      <div className="space-y-3">
        <h2 className="admin-eyebrow">Trafic</h2>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <KpiCard label="Visiteurs aujourd'hui" icon={<Users size={15} />} value={formatNumber(visitorStats.todayVisitors)} delta={<Delta current={visitorStats.todayVisitors} previous={yesterdayCount} label="vs hier" />} spark={last14} />
          <KpiCard label="Moyenne par jour" icon={<CalendarDays size={15} />} value={average.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} delta={<Delta current={average} previous={previousAverage} />} hint={previousAverage === null ? 'Pas de période précédente conservée' : undefined} spark={singleDay ? undefined : total} />
          <KpiCard label="Visiteurs uniques" icon={<Eye size={15} />} value={formatNumber(activity?.visitors ?? 0)} hint={`${Math.round(registeredShare * 100)} % connectés à un compte`} />
          <KpiCard label="Temps moyen / visiteur" icon={<Clock size={15} />} value={formatDuration(Math.round(activity?.averageSecondsPerVisitor ?? 0))} hint="Temps passé onglet visible" />
        </div>
      </div>

      <Card title="Visiteurs par jour" subtitle="Navigateurs distincts par jour. Survolez la courbe pour le détail.">
        {singleDay ? (
          <p className="text-sm text-stone">Choisissez une période de plusieurs jours pour voir l'évolution.</p>
        ) : (
          <>
            <TrendChart dates={days} ariaLabel="Visiteurs uniques par jour" series={[
              { label: 'Tous les visiteurs', values: total, color: 'var(--accent)' },
              { label: 'Connectés à un compte', values: registered, color: 'var(--series-1)' }
            ]} />
            <div className="mt-3"><DataDetails headers={['Date', 'Visiteurs', 'Connectés']} rows={days.map((day, index) => [day, total[index], registered[index]]).reverse()} /></div>
          </>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Heures d'affluence" subtitle="Pages vues par heure (dernières visites de la période).">
          {visits.length ? <ColumnChart ariaLabel="Pages vues par heure" items={hours.map((count, hour) => ({ key: String(hour), label: hour % 6 === 0 ? `${hour}h` : '', value: count, tooltip: `${hour} h – ${hour + 1} h` }))} /> : <p className="text-sm text-stone">Aucune visite sur la période.</p>}
        </Card>
        <Card title="Appareils" subtitle="Visiteurs récents, d'après leur navigateur.">
          <DonutChart centerLabel="visiteurs" data={devices} />
        </Card>
        <Card title="Pages les plus vues" subtitle="Parmi les dernières visites de la période." action={<SeeAll onClick={() => onOpen('visits')} />}>
          <RankList items={topPages.map(([label, count]) => ({ key: label, label, value: count }))} total={visits.length} />
        </Card>
      </div>

      {/* Marketplace */}
      <div className="space-y-3">
        <h2 className="admin-eyebrow">Marketplace</h2>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <KpiCard label="Annonces en ligne" icon={<Megaphone size={15} />} value={formatNumber(stats.publishedListings)} hint={`${overview?.newListingsLast7Days ?? 0} nouvelles en 7 j`} />
          <KpiCard label="Utilisateurs" icon={<Users size={15} />} value={formatNumber(stats.totalUsers)} hint={`${stats.activeUsers} actifs · ${stats.disabledUsers} suspendus`} />
          <KpiCard label="Inscrits (30 j)" icon={<UserPlus size={15} />} value={formatNumber(stats.newUsersLast30Days)} hint={`${overview?.newUsersLast7Days ?? 0} cette semaine`} />
          <KpiCard label="Prix moyen" icon={<Tag size={15} />} value={formatPrice(stats.averagePublishedPrice)} hint="Annonces publiées" />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Intérêt des acheteurs (30 j)" subtitle={views30 > 0 ? `${((contacts30 / views30) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} % des vues mènent à un appel ou un WhatsApp.` : 'Vues et prises de contact sur les annonces.'}>
          <RankList total={views30} items={[
            { key: 'views', label: 'Vues d\'annonces', value: views30 },
            { key: 'wa', label: 'Contacts WhatsApp', value: overview?.whatsapp30Days ?? 0 },
            { key: 'calls', label: 'Appels', value: overview?.calls30Days ?? 0 },
            { key: 'shares', label: 'Partages', value: overview?.shares30Days ?? 0 }
          ]} />
        </Card>
        <Card title="Statut des annonces">
          <DonutChart centerLabel="annonces" data={[
            ['En ligne', stats.publishedListings],
            ['Réservées', overview?.reservedListings ?? 0],
            ['Vendues', overview?.soldListings ?? 0],
            ['Archivées', overview?.archivedListings ?? 0],
            ['Refusées', stats.rejectedListings]
          ]} />
        </Card>
        <Card title="Annonces par catégorie">
          <DonutChart centerLabel="annonces" data={byCategory} />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Annonces les plus consultées" subtitle="Par des utilisateurs connectés, sur la période." action={<SeeAll onClick={() => onOpen('views')} />}>
          <RankList items={topViewed.map(([key, count]) => {
            const [id, title] = key.split('|');
            return { key, label: <Link to={`/listing/${id}`} className="hover:text-ember">{title}</Link>, value: count };
          })} />
        </Card>
        <Card title="Annonces par ville">
          <RankList items={byCity.map(([city, count]) => ({ key: city, label: city, value: count }))} total={listings.length} expandable />
        </Card>
        <Card title="Vendeurs les plus actifs">
          <RankList items={(overview?.topSellers ?? []).map((seller) => ({ key: seller.sellerName, label: seller.sellerName, value: seller.listings }))} format={(value) => `${formatNumber(value)} ann.`} />
        </Card>
      </div>

      {/* Activité récente */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Derniers inscrits" subtitle={`${admins} administrateur${admins > 1 ? 's' : ''} au total`} action={<SeeAll onClick={() => onOpen('users')} />}>
          <ul className="divide-y divide-white/5">
            {[...users].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')).slice(0, 5).map((user) => (
              <li key={user.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="flex min-w-0 items-center gap-3">
                  <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ember/15 text-xs font-semibold uppercase text-ember">{user.firstName?.charAt(0)}{user.lastName?.charAt(0)}</span>
                  <span className="min-w-0"><span className="block truncate text-white">{user.firstName} {user.lastName}</span><span className="block truncate text-xs text-stone/70">{user.email}</span></span>
                </span>
                <span className="shrink-0 text-xs text-stone">{fmtDateTime(user.createdAt)}</span>
              </li>
            ))}
            {users.length === 0 && <li className="py-2 text-sm text-stone">Aucun utilisateur.</li>}
          </ul>
        </Card>
        <Card title="En direct sur le site" subtitle="Dernières pages ouvertes." action={<SeeAll onClick={() => onOpen('visits')} />}>
          <ul className="divide-y divide-white/5">
            {visits.slice(0, 6).map((visit) => (
              <li key={visit.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0"><span className="block truncate text-white">{pageLabel(visit.path)}</span><span className="block truncate text-xs text-stone/70">{visitorName(visit)} · {deviceFromUserAgent(visit.userAgent)}</span></span>
                <span className="shrink-0 text-xs text-stone">{fmtDateTime(visit.visitedAt)}</span>
              </li>
            ))}
            {visits.length === 0 && <li className="py-2 text-sm text-stone">Aucune visite.</li>}
          </ul>
        </Card>
        <Card title="Utilisateurs les plus actifs" subtitle="Temps passé sur la période.">
          <RankList items={(activity?.users ?? []).map((item) => ({ key: String(item.userId), label: `${item.firstName} ${item.lastName}`, hint: item.email, value: item.totalSeconds }))} format={(seconds) => formatDuration(Math.round(seconds))} empty="Aucune donnée sur la période." />
        </Card>
        <Card title="Dernières consultations d'annonces" action={<SeeAll onClick={() => onOpen('views')} />}>
          <ul className="divide-y divide-white/5">
            {views.slice(0, 6).map((view) => (
              <li key={view.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0"><Link to={`/listing/${view.listingId}`} className="block truncate text-white hover:text-ember">{view.listingTitle}</Link><span className="block truncate text-xs text-stone/70">{view.firstName} {view.lastName}</span></span>
                <span className="shrink-0 text-xs text-stone">{fmtDateTime(view.viewedAt)}</span>
              </li>
            ))}
            {views.length === 0 && <li className="py-2 text-sm text-stone">Aucune consultation.</li>}
          </ul>
        </Card>
      </div>
    </section>
  );
}
