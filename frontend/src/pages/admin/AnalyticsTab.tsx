import { type ReactNode, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Activity, CheckCircle2, Clock, Eye, Flag, MessageCircle, FileSpreadsheet, MousePointerClick, Phone, Timer, Users } from 'lucide-react';
import { downloadAdminCsv, getAdminActivity, getAdminAnalytics, getAdminGoogleAnalytics, getVisitorStats, type GoogleAnalyticsReport } from '../../services/api';
import { DataDetails, DonutChart, formatNumber, formatPercent, FunnelChart, KpiCard, RankList, TrendChart } from '../../components/charts';
import { ErrorPanel, LoadingPanel } from '../../components/StatusPanels';
import { AdminCard, ExportMenu } from './AdminShell';
import { daysBetween, formatDuration, localDay, pageLabel, shiftDay } from './adminUtils';

const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined;

function Card(props: Omit<Parameters<typeof AdminCard>[0], 'as'>) {
  return <AdminCard {...props} as="h3" />;
}

function Segmented<T extends string | number>({ id, value, options, onChange, label }: { id: string; value: T; options: [T, string][]; onChange: (value: T) => void; label: string }) {
  return (
    <div className="admin-segmented" role="group" aria-label={label}>
      {options.map(([option, text]) => (
        <button key={String(option)} type="button" aria-pressed={value === option} onClick={() => onChange(option)}>
          {value === option && <motion.span layoutId={`seg-${id}`} className="admin-segmented__pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
          <span>{text}</span>
        </button>
      ))}
    </div>
  );
}

/** « google / organic » → « Google · recherche naturelle ». */
const sourceLabel = (raw: string) => {
  const [source = '', medium = ''] = raw.split('/').map((part) => part.trim().toLowerCase());
  if (source === '(direct)') return 'Accès direct (lien tapé, favori, appli)';
  if (!source || source === '(not set)') return 'Inconnu';
  const names: Record<string, string> = { google: 'Google', facebook: 'Facebook', 'm.facebook.com': 'Facebook', 'l.facebook.com': 'Facebook', 'lm.facebook.com': 'Facebook', instagram: 'Instagram', 'l.instagram.com': 'Instagram', tiktok: 'TikTok', bing: 'Bing', whatsapp: 'WhatsApp', 'wa.me': 'WhatsApp', youtube: 'YouTube', 'android-app': 'Application Android', 't.co': 'X (Twitter)', snapchat: 'Snapchat', linkedin: 'LinkedIn' };
  const name = names[source] ?? source.replace(/^www\./, '');
  const media: Record<string, string> = { organic: 'recherche naturelle', referral: 'lien', cpc: 'publicité', paid: 'publicité', social: 'réseau social', email: 'e-mail', '(none)': '' };
  const kind = media[medium] ?? medium;
  return kind ? `${name} · ${kind}` : name;
};

const translate: Record<string, string> = { desktop: 'Ordinateur', mobile: 'Mobile', tablet: 'Tablette', smarttv: 'TV', new: 'Nouveaux visiteurs', returning: 'Visiteurs fidèles', '(not set)': 'Non défini', Morocco: 'Maroc', France: 'France', Spain: 'Espagne', Belgium: 'Belgique', 'United States': 'États-Unis', Netherlands: 'Pays-Bas', Germany: 'Allemagne', Italy: 'Italie', Canada: 'Canada', 'United Kingdom': 'Royaume-Uni', Switzerland: 'Suisse', Portugal: 'Portugal', Algeria: 'Algérie', Tunisia: 'Tunisie', Mauritania: 'Mauritanie', Senegal: 'Sénégal', Egypt: 'Égypte', 'Saudi Arabia': 'Arabie saoudite', 'United Arab Emirates': 'Émirats arabes unis', Qatar: 'Qatar', Turkey: 'Turquie', Türkiye: 'Turquie', Ireland: 'Irlande', Sweden: 'Suède', Norway: 'Norvège', Denmark: 'Danemark', Austria: 'Autriche', Luxembourg: 'Luxembourg', Poland: 'Pologne', Russia: 'Russie', China: 'Chine', India: 'Inde', Japan: 'Japon', Brazil: 'Brésil', Mexico: 'Mexique', 'Ivory Coast': "Côte d'Ivoire", "Côte d'Ivoire": "Côte d'Ivoire", Cameroon: 'Cameroun', Libya: 'Libye', Gibraltar: 'Gibraltar' };
const tr = (label: string) => translate[label] ?? label;
const statusNames: Record<string, string> = { published: 'En ligne', pending: 'En attente', rejected: 'Refusées', archived: 'Archivées', sold: 'Vendues', reserved: 'Réservées' };
const statusLabel = (status: string) => statusNames[status.toLowerCase()] ?? status;

function GoogleSetup() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-stone">Les rapports Google Analytics ne sont pas encore reliés au serveur. Trois étapes :</p>
      <ol className="space-y-3 text-sm">
        {[
          ['Balise de mesure (site)', measurementId ? <>Active : <code className="rounded bg-white/5 px-1.5 py-0.5 text-white">{measurementId}</code></> : <>Ajoutez <code className="rounded bg-white/5 px-1.5 py-0.5 text-white">VITE_GA_MEASUREMENT_ID=G-XXXXXXX</code> au frontend, puis redéployez.</>, Boolean(measurementId)],
          ['Accès en lecture (serveur)', <>Créez un compte de service Google Cloud, activez « Google Analytics Data API », donnez-lui le rôle <em>Lecteur</em> sur la propriété GA4.</>, false],
          ['Variables du backend', <>Renseignez <code className="rounded bg-white/5 px-1.5 py-0.5 text-white">GOOGLE_ANALYTICS_PROPERTY_ID</code> et <code className="rounded bg-white/5 px-1.5 py-0.5 text-white">GOOGLE_ANALYTICS_CREDENTIALS_JSON</code> sur Render.</>, false]
        ].map(([title, body, done], index) => (
          <li key={String(title)} className="flex gap-3">
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${done ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/5 text-stone'}`}>{done ? <CheckCircle2 size={14} aria-label="Fait" /> : index + 1}</span>
            <span><span className="block font-medium text-white">{title}</span><span className="text-stone">{body}</span></span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function GoogleReport({ data }: { data: GoogleAnalyticsReport }) {
  const [metric, setMetric] = useState<'activeUsers' | 'sessions' | 'views'>('activeUsers');
  const metricLabel = { activeUsers: 'Visiteurs', sessions: 'Sessions', views: 'Pages vues' }[metric];
  const mobile = data.deviceCategories.find((item) => item.label === 'mobile')?.count ?? 0;
  const deviceTotal = data.deviceCategories.reduce((sum, item) => sum + item.count, 0);
  const topSource = data.visitorSources[0];
  const pagesPerSession = data.sessions ? data.views / data.sessions : 0;
  const contactRate = data.activeUsers ? data.contacts / data.activeUsers : 0;
  const engagementRate = data.engagementRate ?? null;
  const averageSession = data.averageSessionSeconds ?? null;

  return (
    <div className="space-y-4">
      <p className="admin-summary">
        Sur {data.days} jours, <strong>{formatNumber(data.activeUsers)} personnes</strong> ont visité SpeedShift ({formatNumber(data.sessions)} visites, {pagesPerSession.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} pages par visite).
        {deviceTotal > 0 && <> <strong>{Math.round((mobile / deviceTotal) * 100)} %</strong> viennent d'un téléphone.</>}
        {topSource && <> Première source : <strong>{sourceLabel(topSource.source)}</strong>.</>}
        {data.activeUsers > 0 && <> <strong>{formatPercent(contactRate, 1)}</strong> des visiteurs contactent un vendeur.</>}
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Visiteurs" icon={<Users size={15} />} value={formatNumber(data.activeUsers)} spark={data.dailyData.map((day) => day.activeUsers)} />
        <KpiCard label="Visites (sessions)" icon={<Activity size={15} />} value={formatNumber(data.sessions)} spark={data.dailyData.map((day) => day.sessions)} />
        <KpiCard label="Pages vues" icon={<Eye size={15} />} value={formatNumber(data.views)} hint={`${pagesPerSession.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} par visite`} />
        <KpiCard label="Visites engagées" icon={<MousePointerClick size={15} />} value={engagementRate === null ? '—' : formatPercent(engagementRate)} hint="+10 s, 2 pages ou une action" />
        <KpiCard label="Durée moyenne" icon={<Timer size={15} />} value={averageSession === null ? '—' : formatDuration(Math.round(averageSession))} hint="Par visite" />
        <KpiCard label="Contacts vendeurs" icon={<Phone size={15} />} value={formatNumber(data.contacts)} hint={`${formatNumber(data.signups)} inscriptions`} />
      </div>

      <Card title={`${metricLabel} par jour`} subtitle="Source : Google Analytics 4." action={<Segmented id="ga-metric" label="Mesure" value={metric} onChange={setMetric} options={[['activeUsers', 'Visiteurs'], ['sessions', 'Sessions'], ['views', 'Pages vues']]} />}>
        {data.dailyData.length ? (
          <>
            <TrendChart dates={data.dailyData.map((day) => day.date)} ariaLabel={`${metricLabel} par jour`} series={[{ label: metricLabel, values: data.dailyData.map((day) => day[metric]), color: 'var(--accent)' }]} />
            <div className="mt-3"><DataDetails headers={['Date', 'Visiteurs', 'Sessions', 'Pages vues']} rows={[...data.dailyData].reverse().map((day) => [day.date, day.activeUsers, day.sessions, day.views])} /></div>
          </>
        ) : <p className="text-sm text-stone">Aucune donnée pour cette période.</p>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="D'où viennent les visiteurs ?" subtitle="Première source de chaque visiteur.">
          <RankList items={data.visitorSources.map((item) => ({ key: item.source, label: sourceLabel(item.source), hint: item.source, value: item.visitors }))} />
        </Card>
        <Card title="Appareils">
          <DonutChart centerLabel="visiteurs" data={data.deviceCategories.map((item) => [tr(item.label), item.count])} />
        </Card>
        <Card title="Nouveaux ou fidèles ?">
          <DonutChart centerLabel="visiteurs" data={data.newVsReturning.filter((item) => item.label !== '(not set)' && item.label !== '').map((item) => [tr(item.label), item.count])} />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Pages d'arrivée" subtitle="Première page vue lors d'une visite.">
          <RankList items={data.landingPages.map((page) => ({ key: page.page, label: pageLabel(page.page), hint: page.page, value: page.sessions }))} format={(value) => `${formatNumber(value)} visites`} />
        </Card>
        <Card title="Villes">
          <RankList items={data.cities.filter((item) => !item.label.startsWith('(not set)')).map((item) => ({ key: item.label, label: item.label.split(' · ')[0], hint: item.label, value: item.count }))} expandable />
        </Card>
        <Card title="Pays">
          <RankList items={data.countries.filter((item) => item.label !== '(not set)').map((item) => ({ key: item.label, label: tr(item.label), value: item.count }))} expandable />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Parcours de conversion" subtitle="Visite → inscription validée → contact d'un vendeur.">
          {data.funnel === null ? <p role="alert" className="text-sm text-red-400">Entonnoir indisponible : réponse Google Analytics incomplète.</p>
            : data.funnel.length === 0 ? <p className="text-sm text-stone">Aucune donnée pour cette période.</p>
            : <FunnelChart steps={data.funnel.map((step) => ({ label: step.step, value: step.users }))} />}
        </Card>
        <Card title="Quelles sources convertissent ?" subtitle="Inscriptions et contacts par source de visite.">
          <RankList items={data.conversionsBySource.map((item) => ({ key: item.source, label: sourceLabel(item.source), hint: item.source, value: item.contacts + item.signups }))} format={(value) => `${formatNumber(value)} conv.`} />
          <div className="mt-4"><DataDetails summary="Détail par source" headers={['Source', 'Inscriptions', 'Contacts']} rows={data.conversionsBySource.map((item) => [sourceLabel(item.source), item.signups, item.contacts])} /></div>
          <div className="mt-2"><DataDetails summary="Visites par source et par jour" headers={['Date', 'Source', 'Sessions']} rows={data.sourceTrends.map((item) => [item.date, sourceLabel(item.source), item.sessions])} /></div>
        </Card>
      </div>
    </div>
  );
}

export function AdminGoogleAnalyticsTab() {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const google = useQuery({ queryKey: ['admin-google-analytics', days], queryFn: () => getAdminGoogleAnalytics(days), staleTime: 5 * 60_000 });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-lg font-semibold text-white">Google Analytics</p>
          <p className="text-sm text-stone">Trafic du site mesuré par Google : visiteurs, sources, appareils, pages d'entrée et conversions.</p>
        </div>
        <Segmented id="google-days" label="Période" value={days} onChange={setDays} options={[[7, '7 jours'], [30, '30 jours'], [90, '90 jours']]} />
      </div>
      {google.isLoading ? <LoadingPanel /> : google.isError || !google.data ? <ErrorPanel error={google.error} onRetry={() => void google.refetch()} />
        : google.data.configured ? <GoogleReport data={google.data} />
        : <Card title="Connecter Google Analytics"><GoogleSetup /></Card>}
    </div>
  );
}

export function AdminAnalyticsTab() {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [internalMetric, setInternalMetric] = useState<'viewsByDay' | 'listingsByDay' | 'usersByDay'>('viewsByDay');
  const internal = useQuery({ queryKey: ['admin-analytics', days], queryFn: () => getAdminAnalytics(days) });
  const audienceRange = { from: localDay(new Date(Date.now() - 89 * 86400000)), to: localDay(new Date()) };
  const audience = useQuery({
    queryKey: ['admin-analytics-audience', audienceRange.from, audienceRange.to],
    queryFn: async () => {
      const [visitors, activity] = await Promise.all([getVisitorStats(90), getAdminActivity(audienceRange.from, audienceRange.to)]);
      return { visitors, activity };
    }
  });

  const metricNames = { viewsByDay: 'Vues d\'annonces', listingsByDay: 'Annonces publiées', usersByDay: 'Inscriptions' } as const;
  const fill = (series: { date: string; count: number }[]) => {
    const map = new Map(series.map((item) => [item.date, item.count]));
    const dates = daysBetween(shiftDay(localDay(new Date()), -(days - 1)), localDay(new Date()));
    return { dates, values: dates.map((date) => map.get(date) ?? 0) };
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented id="analytics-days" label="Période" value={days} onChange={setDays} options={[[7, '7 jours'], [30, '30 jours'], [90, '90 jours']]} />
        <div className="flex flex-wrap gap-2">
          <ExportMenu items={[
            { label: 'Utilisateurs', hint: 'Fichier CSV de tous les comptes', icon: Users, onSelect: () => void downloadAdminCsv('users') },
            { label: 'Annonces', hint: 'Fichier CSV de toutes les annonces', icon: FileSpreadsheet, onSelect: () => void downloadAdminCsv('listings') }
          ]} />
        </div>
      </div>

      {/* Données internes */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-stone/70">Activité de la marketplace</h2>
        {internal.isLoading ? <LoadingPanel /> : internal.isError || !internal.data ? <ErrorPanel error={internal.error} onRetry={() => void internal.refetch()} /> : (() => {
          const data = internal.data;
          const series = fill(data[internalMetric]);
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <KpiCard label="Vues d'annonces" icon={<Eye size={15} />} value={formatNumber(data.totalViews)} spark={fill(data.viewsByDay).values} />
                <KpiCard label="Contacts" icon={<Phone size={15} />} value={formatNumber(data.totalContacts)} hint={data.totalViews ? `${formatPercent(data.totalContacts / data.totalViews, 1)} des vues` : undefined} />
                <KpiCard label="Conversations" icon={<MessageCircle size={15} />} value={formatNumber(data.totalConversations)} />
                <KpiCard label="Signalements ouverts" icon={<Flag size={15} />} value={formatNumber(data.openReports)} />
              </div>
              <Card title={`${metricNames[internalMetric]} par jour`} action={<Segmented id="internal-metric" label="Mesure" value={internalMetric} onChange={setInternalMetric} options={[['viewsByDay', 'Vues'], ['listingsByDay', 'Annonces'], ['usersByDay', 'Inscriptions']]} />}>
                <TrendChart dates={series.dates} ariaLabel={`${metricNames[internalMetric]} par jour`} series={[{ label: metricNames[internalMetric], values: series.values, color: 'var(--accent)' }]} />
                <div className="mt-3"><DataDetails headers={['Date', metricNames[internalMetric]]} rows={series.dates.map((date, index) => [date, series.values[index]]).reverse()} /></div>
              </Card>
              <div className="grid gap-4 lg:grid-cols-2">
                <Card title="Annonces par catégorie"><DonutChart centerLabel="annonces" data={data.listingsByCategory.map((item) => [item.label, item.count])} /></Card>
                <Card title="Annonces par statut"><DonutChart centerLabel="annonces" data={data.listingsByStatus.map((item) => [statusLabel(item.label), item.count])} /></Card>
              </div>
            </div>
          );
        })()}
      </section>

      {/* Audience mesurée par SpeedShift */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-stone/70">Audience mesurée par SpeedShift (90 jours)</h2>
        {audience.isLoading ? <LoadingPanel /> : audience.isError || !audience.data ? <ErrorPanel error={audience.error} onRetry={() => void audience.refetch()} /> : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <KpiCard label="Visiteurs uniques" icon={<Users size={15} />} value={formatNumber(audience.data.visitors.periodUniqueVisitors)} hint="Indépendant de Google" />
              <KpiCard label="Ce mois-ci" icon={<Users size={15} />} value={formatNumber(audience.data.visitors.thisMonthVisitors)} />
              <KpiCard label="Aujourd'hui" icon={<Users size={15} />} value={formatNumber(audience.data.visitors.todayVisitors)} />
              <KpiCard label="Temps moyen / visiteur" icon={<Clock size={15} />} value={formatDuration(Math.round(audience.data.activity.averageSecondsPerVisitor))} />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <Card title="Membres les plus actifs" subtitle="Temps passé, onglet visible.">
                <RankList items={audience.data.activity.users.map((user) => ({ key: String(user.userId), label: `${user.firstName} ${user.lastName}`, hint: user.email, value: user.totalSeconds }))} format={(value) => formatDuration(Math.round(value))} empty="Aucune activité enregistrée." />
              </Card>
              <Card title="Visiteurs anonymes les plus actifs">
                <RankList items={audience.data.activity.anonymousVisitors.map((visitor) => ({ key: visitor.visitorId, label: `Anonyme #${visitor.visitorId.slice(0, 8)}`, value: visitor.totalSeconds }))} format={(value) => formatDuration(Math.round(value))} empty="Aucune activité enregistrée." />
              </Card>
            </div>
            <DataDetails summary="Visiteurs par jour (inscrits / anonymes)" headers={['Date', 'Visiteurs', 'Inscrits', 'Anonymes']} rows={[...audience.data.visitors.dailyData].reverse().map((day) => [day.date, day.visitorCount, day.registeredVisitors, day.anonymousVisitors])} />
          </div>
        )}
      </section>
    </div>
  );
}
