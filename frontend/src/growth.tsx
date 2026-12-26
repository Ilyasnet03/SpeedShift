import { useEffect, useState, type ChangeEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, Copy, Gift, LayoutList, Link2, MapPin, MessageCircle, Pencil, Phone, Plus, Eye, MessagesSquare, Share2, Store, TrendingUp, Crown, BadgeCheck, Zap } from 'lucide-react';
import { assetUrl, checkStoreSlug, storeShareUrl, storeUrl, type DealerStore, getAdminBoosts, getAdminListings, getAdminUsers, getMyListings, getMyListingStats, getProReport, getProStatus, getPublicStore, getReferral, saveDealerStore, setAdminListingBoost, setAdminListingOption, setAdminUserPremium, setAdminUserPro, uploadImage, type AdminUser, type DealerStoreInput, type ListingOption, type MonthReport } from './services/api';
import { useAuthStore } from './store/authStore';
import { SUPPORT_PHONE, whatsappUrl } from './lib/whatsapp';
import { MOROCCAN_CITIES } from './lib/moroccoCities';
import { planById, PRO_TRIAL_DAYS, SubscriptionBadge } from './lib/subscriptionOffers';
import { PlanCard, QuotaMeter } from './components/PlanCards';
import { LISTING_OPTIONS } from './lib/boost';
import { useT } from './lib/i18n';
import { setPageMeta } from './lib/seo';
import { statusLabels } from './lib/listingUtils';
import { MyListingsManager } from './pages/MyListingsPage';
import { AnimatePresence, motion } from 'framer-motion';
import { KpiCard } from './components/charts';
import { LoginToContact } from './components/LoginToContact';
import { AdminCard, AdminEmpty, AdminFilters, AdminList, AdminListItem, AdminSearch, AdminSectionHeader, Avatar, StatusChip } from './pages/admin/AdminShell';

const fieldClass = 'w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white';
const panelClass = 'rounded-[28px] border border-white/10 bg-[#121416] p-5 sm:p-6';
const buttonClass = 'rounded-full bg-ember px-5 py-3 text-sm font-medium text-white disabled:opacity-60';

export function referralLink(code: string) {
  return `${window.location.origin}/login?ref=${code}`;
}

export function ReferralCard() {
  const query = useQuery({ queryKey: ['referral'], queryFn: getReferral });
  const [copied, setCopied] = useState(false);
  if (!query.data) return null;
  const link = referralLink(query.data.code);
  const message = `Rejoins SpeedShift, la marketplace auto & moto au Maroc ! Inscris-toi avec mon lien : ${link}`;
  return (
    <section className="surface-card relative overflow-hidden p-5 sm:p-6" aria-labelledby="referral-title">
      <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-ember/20 blur-3xl" />
      <div className="relative flex flex-wrap items-start gap-4">
        <span className="plan-card__icon"><Gift size={20} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1 space-y-1">
          <h2 id="referral-title" className="text-lg font-semibold text-white">Parrainez un vendeur</h2>
          <p className="text-sm text-stone">Quand un ami s’inscrit avec votre lien et publie sa première annonce, vous gagnez chacun {query.data.rewardDays} jours de Premium.</p>
        </div>
      </div>
      <div className="relative mt-4 flex flex-wrap items-center gap-3">
        <span className="tabular rounded-xl border border-dashed border-ember/50 bg-ember/5 px-4 py-2 font-mono text-lg tracking-widest text-ember">{query.data.code}</span>
        <button type="button" className="press inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-white hover:bg-white/10"
          onClick={() => { void navigator.clipboard?.writeText(link); setCopied(true); }}>
          <Copy size={14} aria-hidden="true" /> {copied ? 'Lien copié ✓' : 'Copier mon lien'}
        </button>
        <a className="press inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500" target="_blank" rel="noreferrer"
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}><MessageCircle size={14} aria-hidden="true" /> Partager sur WhatsApp</a>
      </div>
      <p className="relative mt-3 text-xs text-stone">{query.data.invited} invité(s) · {query.data.rewarded} récompensé(s)</p>
    </section>
  );
}

/** Offres professionnelles (Pro et Pro+), affichées aux comptes sans abonnement Pro. */
export function ProPlanCard() {
  const user = useAuthStore((state) => state.user);
  const t = useT();
  const query = useQuery({ queryKey: ['pro-status', user?.email], queryFn: getProStatus, enabled: Boolean(user) });
  if (query.isLoading) return <p className="text-stone">{t('Chargement en cours…')}</p>;
  if (query.isError || !query.data) return <p role="alert" className="text-red-400">{t('Impossible de charger ces données.')} <button type="button" className="underline" onClick={() => void query.refetch()}>{t('Réessayer')}</button></p>;
  const current = query.data.pro ? query.data.plan ?? 'PRO' : 'FREE';
  return (
    <section className="space-y-5" aria-labelledby="pro-offers-title">
      <div className="text-center">
        <h2 id="pro-offers-title" className="font-display text-3xl uppercase text-white">Espace Pro</h2>
        <p className="mt-1 text-sm text-stone">Votre boutique en ligne, vos statistiques et un rapport chaque mois. {PRO_TRIAL_DAYS} jours d’essai gratuit.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <PlanCard plan={planById('pro')} billing="MONTHLY" current={current} />
        <PlanCard plan={planById('pro_plus')} billing="MONTHLY" current={current} />
      </div>
      <p className="text-center text-sm"><Link to="/subscription" className="text-ember underline">Voir toutes les offres et le paiement annuel</Link></p>
    </section>
  );
}

function ReportTile({ label, value, Icon }: { label: string; value: number; Icon: typeof Eye }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="flex items-center gap-1.5 text-xs text-stone"><Icon size={13} aria-hidden="true" /> {label}</p>
      <p className="tabular mt-1 text-2xl font-bold text-white">{value.toLocaleString('fr-MA')}</p>
    </div>
  );
}

/** Rapport mensuel : mois en cours et mois précédent. */
export function ProMonthlyReport() {
  const user = useAuthStore((state) => state.user);
  const query = useQuery({ queryKey: ['pro-report', user?.email], queryFn: getProReport, enabled: Boolean(user) });
  const [which, setWhich] = useState<'current' | 'previous'>('current');
  if (query.isLoading) return <div className={`${panelClass} text-sm text-stone`}>Chargement du rapport…</div>;
  if (query.isError || !query.data) return null;
  const report: MonthReport = query.data[which];
  const previous = query.data.previous;
  const trend = which === 'current' && previous.contacts > 0 ? Math.round(((report.contacts - previous.contacts) / previous.contacts) * 100) : null;
  return (
    <section className={`${panelClass} space-y-4`} aria-labelledby="pro-report-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="pro-report-title" className="font-display text-2xl uppercase text-white">Rapport mensuel</h2>
          <p className="text-sm text-stone">En {report.label}, vos annonces ont eu <strong className="text-white">{report.views.toLocaleString('fr-MA')} vues</strong> et <strong className="text-white">{report.contacts} contacts</strong>{which === 'current' ? ' (mois en cours)' : ''}.</p>
        </div>
        <div className="admin-segmented" role="tablist" aria-label="Mois du rapport">
          {([['current', 'Ce mois'], ['previous', 'Mois dernier']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={which === id} onClick={() => setWhich(id)} className={`press rounded-full px-3 py-1.5 text-xs ${which === id ? 'bg-ember text-white' : 'text-stone'}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <ReportTile label="Vues" value={report.views} Icon={Eye} />
        <ReportTile label="WhatsApp" value={report.whatsapp} Icon={MessageCircle} />
        <ReportTile label="Appels" value={report.calls} Icon={Phone} />
        <ReportTile label="Conversations" value={report.messages} Icon={MessagesSquare} />
      </div>
      {trend !== null && <p className="inline-flex items-center gap-1.5 text-xs text-stone"><TrendingUp size={13} aria-hidden="true" /> {trend >= 0 ? '+' : ''}{trend} % de contacts par rapport à {previous.label}</p>}
      <p className="text-xs text-stone">Un résumé vous est aussi envoyé en notification au début de chaque mois.</p>
    </section>
  );
}

const emptyStore: DealerStoreInput = { name: '', logo: '', phone: '', city: '', address: '', description: '' };

export function DealerDashboardPage() {
  const client = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const t = useT();
  const query = useQuery({ queryKey: ['pro-status', user?.email], queryFn: getProStatus, enabled: Boolean(user) });
  const myListings = useQuery({ queryKey: ['my-listings', user?.email], queryFn: getMyListings, enabled: Boolean(query.data?.pro) });
  const myStats = useQuery({ queryKey: ['my-listing-stats', user?.email], queryFn: getMyListingStats, enabled: Boolean(query.data?.pro), staleTime: 0, refetchInterval: 30000 });
  const statsById = new Map((myStats.data ?? []).map((item) => [item.listingId, item]));
  const [draft, setDraft] = useState<DealerStoreInput | null>(null);
  const [uploading, setUploading] = useState(false);
  const mutation = useMutation({
    mutationFn: saveDealerStore,
    onSuccess: async () => { setDraft(null); await client.invalidateQueries({ queryKey: ['pro-status'] }); }
  });
  if (query.isLoading) return <p className="text-stone">Chargement…</p>;
  if (!query.data) return <p role="alert" className="text-red-400">Impossible de charger ces données.</p>;
  if (!query.data.pro) {
    return <section className="mx-auto max-w-3xl"><ProPlanCard /></section>;
  }
  const form = draft ?? query.data.store ?? emptyStore;
  const totals = myStats.data?.reduce((sum, item) => ({
    views: sum.views + item.views,
    whatsapp: sum.whatsapp + item.whatsapp,
    calls: sum.calls + item.calls,
    shares: sum.shares + item.shares,
    conversations: sum.conversations + item.messages
  }), { views: 0, whatsapp: 0, calls: 0, shares: 0, conversations: 0 });
  const store = query.data.store;
  const storePath = store ? `/boutique/${store.slug ?? store.id}` : null;
  const isPlus = query.data.plan === 'PRO_PLUS';
  const supportUrl = user ? whatsappUrl(SUPPORT_PHONE, isPlus
    ? `Bonjour SpeedShift, je suis ${user.firstName} ${user.lastName} (${user.email}), abonné Pro+. Je souhaite une assistance prioritaire.`
    : `Bonjour SpeedShift, je suis ${user.firstName} ${user.lastName} (${user.email}), abonné Pro. J’ai une question sur ma boutique.`) : null;
  const set = (patch: Partial<DealerStoreInput>) => setDraft({ ...form, ...patch });
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try { set({ logo: (await uploadImage(file)).url }); } finally { setUploading(false); event.target.value = ''; }
  }
  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <div className={`${panelClass} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h1 className="font-display text-3xl uppercase text-white">{query.data.store?.name ?? 'Ma boutique'}</h1>
          <div className="mt-1"><SubscriptionBadge plan={query.data.plan ?? 'PRO'} /></div>
          <p className="text-sm text-stone">{query.data.plan === 'PRO_PLUS' ? 'Pro+' : 'Pro'} actif jusqu’au {query.data.proUntil ? new Date(query.data.proUntil).toLocaleDateString('fr-MA') : ''} · {query.data.plan === 'PRO_PLUS' ? 'toutes vos annonces boostées' : '4 annonces boostées au choix'} et 1 remontée automatique par jour.</p>
          <div className="mt-3 max-w-xs"><QuotaMeter used={query.data.activeListings ?? 0} limit={query.data.listingLimit === undefined ? (query.data.plan === 'PRO_PLUS' ? null : 12) : query.data.listingLimit} /></div>
        </div>
        <div className="flex flex-wrap gap-3">
          {query.data.store
            ? <Link to="/sell" className={buttonClass}>+ Ajouter une annonce à ma boutique</Link>
            : <span className="text-sm text-amber-300">Enregistrez d’abord votre boutique pour publier.</span>}
          {storePath && <Link to={storePath} className="rounded-full border border-white/10 px-5 py-3 text-sm text-white">Voir ma boutique</Link>}
          {supportUrl ? <a href={supportUrl} target="_blank" rel="noopener noreferrer" className="rounded-full border border-amber-400/50 px-5 py-3 text-sm text-amber-400">{isPlus ? t('Assistance prioritaire sur WhatsApp') : 'Contacter le support sur WhatsApp'}</a> : <p role="alert" className="text-sm text-red-400">{t('Numéro WhatsApp indisponible.')}</p>}
        </div>
      </div>

      {store && <StoreShareCard store={store} />}

      <ProMonthlyReport />

      <div className={`${panelClass} space-y-3`}>
        <h2 className="font-display text-2xl uppercase text-white">{t('Statistiques globales des annonces')}</h2>
        {myStats.isLoading ? <p>{t('Chargement en cours…')}</p> : myStats.isError || !totals ? (
          <p role="alert" className="text-red-400">{t('Impossible de charger ces données.')} <button type="button" className="underline" onClick={() => void myStats.refetch()}>{t('Réessayer')}</button></p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {([['Vues', totals.views], ['WhatsApp', totals.whatsapp], ['Appels', totals.calls], ['Partages', totals.shares], ['Conversations', totals.conversations]] as [string, number][]).map(([label, count]) => (
              <div key={label} className="rounded-xl border border-white/10 p-3"><p className="text-xs text-stone">{t(label)}</p><p className="text-xl font-semibold text-white">{count}</p></div>
            ))}
          </div>
        )}
      </div>

      <div className={`${panelClass} space-y-3`}>
        <h2 className="font-display text-2xl uppercase text-white">Annonces de la boutique{myListings.data && ` (${myListings.data.length})`}</h2>
        {myListings.isLoading || myStats.isLoading ? <p>{t('Chargement en cours…')}</p> : myListings.isError || myStats.isError || !myListings.data || !myStats.data ? (
          <p role="alert" className="text-red-400">{t('Impossible de charger ces données.')} <button type="button" className="underline" onClick={() => { if (myListings.isError) void myListings.refetch(); if (myStats.isError) void myStats.refetch(); }}>{t('Réessayer')}</button></p>
        ) : myListings.data.length === 0 ? <p className="text-sm text-stone">Aucune annonce pour le moment.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-stone">
              <thead className="text-xs uppercase text-stone/70">
                <tr><th className="py-2 pr-3">Annonce</th><th className="pr-3">Statut</th><th className="pr-3">Vues</th><th className="pr-3">WhatsApp</th><th className="pr-3">Appels</th><th className="pr-3">Conversations</th><th /></tr>
              </thead>
              <tbody>
                {myListings.data.map((listing) => {
                  const stats = statsById.get(listing.id);
                  return (
                    <tr key={listing.id} className="border-t border-white/10">
                      <td className="py-2 pr-3 text-white"><Link to={listing.status === 'draft' ? `/sell?draft=${listing.id}` : `/listing/${listing.id}`}>{listing.title?.trim() || 'Annonce sans titre'}</Link></td>
                      <td className="pr-3">{statusLabels[String(listing.status)] ?? listing.status}</td>
                      <td className="pr-3 text-white">{stats?.views ?? 0}</td>
                      <td className="pr-3">{stats?.whatsapp ?? 0}</td>
                      <td className="pr-3">{stats?.calls ?? 0}</td>
                      <td className="pr-3">{stats?.messages ?? 0}</td>
                      <td><Link to={listing.status === 'draft' ? `/sell?draft=${listing.id}` : `/listing/${listing.id}/edit`} className="text-xs text-ember">{listing.status === 'draft' ? 'Continuer' : 'Modifier'}</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <form className={`${panelClass} space-y-4 text-stone`} onSubmit={(event) => { event.preventDefault(); mutation.mutate(form); }}>
        <h2 className="font-display text-2xl uppercase text-white">Informations de la boutique</h2>
        <label className="block">Nom de la boutique<input required maxLength={120} className={fieldClass} value={form.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <StoreLinkField value={form.slug ?? ''} current={store?.slug} onChange={(slug) => set({ slug })} />
        <label className="block">Ville<input required maxLength={120} list="store-cities" className={fieldClass} value={form.city} onChange={(e) => set({ city: e.target.value })} /></label>
        <datalist id="store-cities">{MOROCCAN_CITIES.map((city) => <option key={city} value={city} />)}</datalist>
        <label className="block">Téléphone<input required maxLength={50} placeholder="+212612345678" className={fieldClass} value={form.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
        <label className="block">Adresse<input maxLength={255} className={fieldClass} value={form.address ?? ''} onChange={(e) => set({ address: e.target.value })} /></label>
        <label className="block">Bio de la boutique
          <textarea maxLength={2000} rows={4} className={fieldClass} value={form.description ?? ''} onChange={(e) => set({ description: e.target.value })}
            placeholder="Ex. : Garage spécialisé motos sportives depuis 2015. Reprise, financement et livraison partout au Maroc." />
          <span className="mt-1 block text-xs text-stone/70">Affichée en haut de votre boutique. Les 160 premiers caractères apparaissent dans l’aperçu WhatsApp et Facebook.</span>
        </label>
        <label className="block">Logo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={upload} className="mt-2 block w-full" /></label>
        {form.logo && <img src={assetUrl(form.logo)} alt="Logo" className="h-20 w-20 rounded-full object-cover" />}
        {mutation.isError && <p role="alert" className="text-red-400">{mutation.error instanceof Error && mutation.error.message && !mutation.error.message.startsWith('Erreur HTTP') ? mutation.error.message : 'Enregistrement impossible. Réessayez.'}</p>}
        {mutation.isSuccess && <p role="status" className="text-emerald-400">Boutique enregistrée.</p>}
        <div className="flex flex-wrap gap-3">
          <button className={buttonClass} disabled={uploading || mutation.isPending}>Enregistrer la boutique</button>
          {storePath && <Link to={storePath} className="rounded-full border border-white/10 px-5 py-3 text-sm text-white">Voir ma boutique</Link>}
          <Link to="/sell" className="rounded-full border border-white/10 px-5 py-3 text-sm text-white">Publier une annonce</Link>
        </div>
        <p className="text-xs">Abonnement {query.data.plan === 'PRO_PLUS' ? 'Pro+' : 'Pro'} actif jusqu’au {query.data.proUntil ? new Date(query.data.proUntil).toLocaleDateString('fr-MA') : ''}.</p>
      </form>
    </section>
  );
}

/** Lien propre de la boutique : saisie libre, normalisée et vérifiée par l'API pendant la frappe. */
function StoreLinkField({ value, current, onChange }: { value: string; current?: string; onChange: (slug: string) => void }) {
  const [typed, setTyped] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setTyped(value), 400);
    return () => window.clearTimeout(id);
  }, [value]);
  const wanted = typed.trim();
  const check = useQuery({
    queryKey: ['store-slug-check', wanted],
    queryFn: () => checkStoreSlug(wanted),
    enabled: wanted.length > 0 && wanted !== current,
    staleTime: 30_000
  });
  const host = window.location.host.replace(/^www\./, '');
  let hint: ReactNode = 'Laissez vide pour le créer à partir du nom de la boutique.';
  let tone = 'text-stone/70';
  if (wanted && wanted === current) hint = 'Votre lien actuel.';
  else if (wanted && check.isFetching) hint = 'Vérification…';
  else if (wanted && check.data && !check.data.valid) { hint = '3 à 50 caractères : lettres, chiffres et tirets, avec au moins une lettre.'; tone = 'text-amber-300'; }
  else if (wanted && check.data && !check.data.available) { hint = `« ${check.data.slug} » est déjà utilisé par une autre boutique.`; tone = 'text-red-400'; }
  else if (wanted && check.data) { hint = <>Disponible : <strong className="text-white">{host}/boutique/{check.data.slug}</strong></>; tone = 'text-emerald-400'; }
  return (
    <div className="block">
      <label htmlFor="store-slug">Lien de la boutique</label>
      <div className="store-slug-input">
        <span aria-hidden="true">{host}/boutique/</span>
        <input id="store-slug" maxLength={80} autoCapitalize="none" autoCorrect="off" spellCheck={false} value={value}
          placeholder="nom-de-votre-garage" onChange={(event) => onChange(event.target.value.toLowerCase().replace(/\s+/g, '-'))} />
      </div>
      <span className={`mt-1 block text-xs ${tone}`} role="status" aria-live="polite">{hint}</span>
    </div>
  );
}

/** Le lien à partager : copie, WhatsApp, partage natif du téléphone, conseil pour la bio Instagram. */
function StoreShareCard({ store }: { store: DealerStore }) {
  const [copied, setCopied] = useState(false);
  const url = storeUrl(store.slug ?? String(store.id));
  const shareUrl = storeShareUrl(store.slug ?? String(store.id));
  const display = url.replace(/^https?:\/\/(www\.)?/, '');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copiez le lien de votre boutique :', url);
    }
  };
  const nativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  return (
    <div className={`${panelClass} store-share`}>
      <div className="store-share__head">
        <span className="store-share__icon"><Link2 size={18} aria-hidden="true" /></span>
        <div>
          <h2 className="text-lg font-semibold text-white">Le lien de votre boutique</h2>
          <p className="text-sm text-stone">À partager sur WhatsApp, Instagram, Facebook ou sur votre carte de visite.</p>
        </div>
      </div>
      <div className="store-share__link">
        <a href={url} target="_blank" rel="noopener noreferrer">{display}</a>
        <button type="button" onClick={() => void copy()} className="store-share__copy" aria-live="polite">
          {copied ? <><Check size={15} aria-hidden="true" /> Copié</> : <><Copy size={15} aria-hidden="true" /> Copier</>}
        </button>
      </div>
      <div className="store-share__actions">
        <a href={`https://wa.me/?text=${encodeURIComponent(`Découvrez ma boutique ${store.name} sur SpeedShift : ${shareUrl}`)}`} target="_blank" rel="noopener noreferrer" className="store-share__btn is-wa">
          <MessageCircle size={15} aria-hidden="true" /> WhatsApp
        </a>
        {nativeShare && (
          <button type="button" className="store-share__btn" onClick={() => void navigator.share({ title: store.name, text: `Ma boutique ${store.name} sur SpeedShift`, url: shareUrl }).catch(() => undefined)}>
            <Share2 size={15} aria-hidden="true" /> Partager…
          </button>
        )}
      </div>
      <p className="text-xs text-stone/80">Instagram : collez ce lien dans votre bio (Modifier le profil › Liens) pour que vos abonnés voient toutes vos annonces.</p>
    </div>
  );
}

export function DealerStorePage({ renderListing }: { renderListing: (listing: any) => ReactNode }) {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [copied, setCopied] = useState(false);
  const user = useAuthStore((state) => state.user);
  const query = useQuery({ queryKey: ['public-store', id], queryFn: () => getPublicStore(id), retry: false });
  const canContact = Boolean(user);
  const store = query.data?.store;
  // Le propriétaire qui consulte sa boutique peut basculer sur la gestion de ses annonces.
  const ownStatus = useQuery({ queryKey: ['pro-status', user?.email], queryFn: getProStatus, enabled: Boolean(user) });
  const isOwner = Boolean(store && ownStatus.data?.store?.id === store.id);
  const managing = isOwner && searchParams.get('gerer') === '1';
  const setManaging = (next: boolean) => {
    setSearchParams((current) => {
      const params = new URLSearchParams(current);
      if (next) params.set('gerer', '1'); else params.delete('gerer');
      return params;
    }, { replace: true });
    // Retour à la vue client : les changements faits en gestion (statut, suppression) doivent s'y voir.
    if (!next) void query.refetch();
  };

  // Les anciens liens (/boutique/12) et les majuscules mènent au lien propre.
  useEffect(() => {
    if (store?.slug && id !== store.slug) navigate(`/boutique/${store.slug}${location.search}`, { replace: true });
  }, [store?.slug, id, navigate, location.search]);
  useEffect(() => {
    if (store) setPageMeta(`${store.name} - ${store.city}`, store.description?.slice(0, 160) || `Boutique ${store.name} à ${store.city} sur SpeedShift`);
  }, [store]);

  if (query.isLoading) return <p className="text-stone">Chargement…</p>;
  if (!query.data || !store) {
    return (
      <div className={`${panelClass} text-center`}>
        <p role="alert" className="text-lg text-white">Boutique introuvable.</p>
        <p className="mt-1 text-sm text-stone">Le lien a peut-être changé.</p>
        <Link to="/catalog" className={`${buttonClass} mt-4 inline-block`}>Voir les annonces</Link>
      </div>
    );
  }
  const { listings, pro } = query.data;
  const shareKey = store.slug ?? String(store.id);
  const contact = whatsappUrl(store.phone, `Bonjour ${store.name}, je vous contacte depuis votre boutique SpeedShift.`);
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([store.address, store.city, 'Maroc'].filter(Boolean).join(', '))}`;
  const initials = store.name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase()).join('');
  const share = async () => {
    const url = storeShareUrl(shareKey);
    if (typeof navigator.share === 'function') {
      await navigator.share({ title: store.name, url }).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(storeUrl(shareKey));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Lien de la boutique :', storeUrl(shareKey));
    }
  };
  return (
    <section className="space-y-6">
      <header className="store-hero">
        <div className="store-hero__identity">
          <div className="store-hero__logo">
            {store.logo ? <img src={assetUrl(store.logo)} alt={`Logo ${store.name}`} /> : <span aria-hidden="true">{initials || <Store size={26} />}</span>}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="store-hero__name">{store.name}</h1>
              {pro && <SubscriptionBadge plan="PRO" />}
            </div>
            <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="store-hero__place">
              <MapPin size={14} aria-hidden="true" /> {store.address ? `${store.address}, ` : ''}{store.city}
            </a>
            <p className="store-hero__count">{listings.length} annonce{listings.length > 1 ? 's' : ''} en ligne</p>
          </div>
        </div>
        {store.description && <p className="store-hero__bio">{store.description}</p>}
        <div className="store-hero__actions">
          {canContact ? (<>
            {contact && <a href={contact} target="_blank" rel="noopener noreferrer" className="store-hero__btn is-primary"><MessageCircle size={16} aria-hidden="true" /> WhatsApp</a>}
            {store.phone && <a href={`tel:${store.phone}`} className="store-hero__btn"><Phone size={16} aria-hidden="true" /> Appeler</a>}
          </>) : <LoginToContact className="store-hero__btn is-primary" hint={null} />}
          <button type="button" onClick={() => void share()} className="store-hero__btn">
            {copied ? <><Check size={16} aria-hidden="true" /> Lien copié</> : <><Share2 size={16} aria-hidden="true" /> Partager</>}
          </button>
        </div>
      </header>
      {isOwner && (
        <div className="store-owner" role="region" aria-label="Gestion de votre boutique">
          <p className="store-owner__label"><Store size={15} aria-hidden="true" /> C’est votre boutique</p>
          <div className="store-owner__tabs" role="tablist" aria-label="Affichage de la boutique">
            <button type="button" role="tab" aria-selected={!managing} onClick={() => setManaging(false)}><Eye size={14} aria-hidden="true" /> Vue client</button>
            <button type="button" role="tab" aria-selected={managing} onClick={() => setManaging(true)}><LayoutList size={14} aria-hidden="true" /> Gérer mes annonces</button>
          </div>
          <div className="store-owner__links">
            <Link to="/sell" className="store-owner__link"><Plus size={14} aria-hidden="true" /> Publier</Link>
            <Link to="/ma-boutique" className="store-owner__link"><Pencil size={14} aria-hidden="true" /> Modifier la boutique</Link>
          </div>
        </div>
      )}
      {managing ? <MyListingsManager /> : listings.length === 0 ? <p className="text-stone">Aucune annonce pour le moment.</p> : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((listing) => <div key={listing.id}>{renderListing(listing)}</div>)}
        </div>
      )}
    </section>
  );
}

const DAY_MS = 86400000;
const isFuture = (value?: string | null) => Boolean(value) && new Date(value as string).getTime() > Date.now();
const fmtDate = (value?: string | null) => (value ? new Date(value).toLocaleDateString('fr-MA') : '—');
const extendFrom = (current: string | null | undefined, days: number) => {
  const base = isFuture(current) ? new Date(current as string).getTime() : Date.now();
  return new Date(base + days * DAY_MS).toISOString();
};
const smallBtn = 'admin-button admin-button--sm disabled:opacity-50';

type Plan = 'premium' | 'pro' | 'pro_plus' | 'boost' | 'options';

const PLAN_TABS: [Plan, string][] = [['premium', 'Premium'], ['pro', 'Pro'], ['pro_plus', 'Pro+'], ['boost', 'Boost annonce'], ['options', 'Options à l’unité']];

export function AdminSubscriptionsTab() {
  const client = useQueryClient();
  const users = useQuery({ queryKey: ['admin', 'users'], queryFn: getAdminUsers });
  const listings = useQuery({ queryKey: ['admin', 'listings'], queryFn: getAdminListings });
  const boosts = useQuery({ queryKey: ['admin', 'boosts'], queryFn: getAdminBoosts });
  const [plan, setPlan] = useState<Plan>('premium');
  const [search, setSearch] = useState('');
  const [days, setDays] = useState(30);
  const [notice, setNotice] = useState('');
  const refresh = async () => { await client.invalidateQueries({ queryKey: ['admin'] }); await client.invalidateQueries({ queryKey: ['listings'] }); await client.invalidateQueries({ queryKey: ['home'] }); };
  const run = useMutation({
    mutationFn: async (action: () => Promise<unknown>) => action(),
    onSuccess: async () => { setNotice('Modification enregistrée ✓'); await refresh(); },
    onError: () => setNotice('Action impossible. Réessayez.')
  });
  const needle = search.trim().toLowerCase();
  const userMatches = (users.data ?? []).filter((u) => needle && `${u.firstName} ${u.lastName} ${u.email} ${u.phone ?? ''}`.toLowerCase().includes(needle)).slice(0, 6);
  const listingMatches = (listings.data ?? []).filter((l) => needle && `${l.id} ${l.title} ${l.sellerName ?? ''}`.toLowerCase().includes(needle)).slice(0, 6);
  const isProPlan = plan === 'pro' || plan === 'pro_plus';
  const forListings = plan === 'boost' || plan === 'options';
  const durations = plan === 'boost' ? [7, 15, 30] : isProPlan ? [PRO_TRIAL_DAYS, 30, 90, 365] : [30, 90, 365];
  const planLabel = plan === 'premium' ? 'Premium (99 DH)' : plan === 'pro' ? 'Pro (249 DH)' : plan === 'pro_plus' ? 'Pro+ (499 DH)' : 'Boost annonce';
  const durationLabel = (value: number) => (isProPlan && value === PRO_TRIAL_DAYS ? `${PRO_TRIAL_DAYS} j · essai` : value === 365 ? '1 an' : `${value} j`);
  const changePlan = (next: Plan) => { setPlan(next); setSearch(''); setDays(next === 'boost' ? 7 : 30); setNotice(''); };
  const activateUser = (user: AdminUser) => run.mutate(() => isProPlan
    ? setAdminUserPro(user.id, extendFrom(user.proUntil, days), plan === 'pro_plus' ? 'PRO_PLUS' : 'PRO')
    : setAdminUserPremium(user.id, extendFrom(user.premiumUntil, days)));
  const applyOption = (id: number, option: ListingOption) => run.mutate(() => setAdminListingOption(id, option));
  const premiumUsers = (users.data ?? []).filter((u) => isFuture(u.premiumUntil));
  const proUsers = (users.data ?? []).filter((u) => isFuture(u.proUntil));
  const activeBoosts = boosts.data ?? [];
  const userName = (id: number | null) => { const u = (users.data ?? []).find((item) => item.id === id); return u ? `${u.firstName} ${u.lastName}` : ''; };

  return (
    <section className="space-y-5">
      <AdminSectionHeader title="Abonnements & Boosts" description="Activez un abonnement, un boost ou une option après réception du paiement." />
      <div className="grid grid-cols-3 gap-3">
        <KpiCard label="Premium actifs" icon={<Crown size={15} />} value={premiumUsers.length} />
        <KpiCard label="Pro & Pro+" icon={<BadgeCheck size={15} />} value={proUsers.length} />
        <KpiCard label="Boosts en cours" icon={<Zap size={15} />} value={activeBoosts.length} />
      </div>
      <AdminCard title="Activer" subtitle="1. Choisissez l’offre  2. la durée  3. le compte ou l’annonce.">
        <div className="space-y-4">
          <div className="admin-filters-wrap"><AdminFilters id="sub-plan" label="Offre" value={plan} onChange={changePlan} options={PLAN_TABS.map(([value, label]) => ({ value, label }))} /></div>
          {plan !== 'options' ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium uppercase tracking-[0.14em] text-stone">Durée</span>
              <div className="admin-pills" role="group" aria-label="Durée">
                {durations.map((value) => (
                  <button key={value} type="button" aria-pressed={days === value} onClick={() => setDays(value)}>
                    {days === value && <motion.span layoutId="sub-duration" className="admin-pills__pill" transition={{ type: 'spring', stiffness: 480, damping: 36 }} />}
                    <span className="relative">{durationLabel(value)}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-stone">{LISTING_OPTIONS.map((option) => `${option.label} : ${option.price} DH${option.days ? ` / ${option.days} j` : ''}`).join(' · ')}</p>
          )}
          <AdminSearch value={search} onChange={setSearch} label={forListings ? 'Rechercher une annonce' : 'Rechercher un utilisateur'}
            placeholder={forListings ? 'Annonce : n°, titre, vendeur…' : 'Utilisateur : nom, e-mail, téléphone…'} />
          {needle && !forListings && (
            userMatches.length === 0 ? <AdminEmpty>Aucun utilisateur trouvé.</AdminEmpty> : (
              <AdminList>
                {userMatches.map((user) => (
                  <AdminListItem key={user.id}>
                    <div className="flex flex-wrap items-center gap-3">
                      <Avatar first={user.firstName} last={user.lastName} />
                      <span className="min-w-0 flex-1"><span className="block truncate text-white">{user.firstName} {user.lastName}</span><span className="block truncate text-xs text-stone">{user.email}{user.phone ? ` · ${user.phone}` : ''}</span></span>
                      <button type="button" disabled={run.isPending} className="admin-button admin-button--accent w-full justify-center disabled:opacity-50 sm:w-auto" onClick={() => activateUser(user)}>Activer {planLabel} · {durationLabel(days)}</button>
                    </div>
                  </AdminListItem>
                ))}
              </AdminList>
            )
          )}
          {needle && forListings && (
            listingMatches.length === 0 ? <AdminEmpty>Aucune annonce trouvée.</AdminEmpty> : (
              <AdminList>
                {listingMatches.map((listing) => (
                  <AdminListItem key={listing.id}>
                    <p className="truncate text-white">#{listing.id} {listing.title} <span className="text-xs text-stone">· {listing.sellerName ?? 'Vendeur inconnu'}</span></p>
                    {plan === 'boost' ? (
                      <button type="button" disabled={run.isPending} className="admin-button admin-button--accent mt-2 w-full justify-center disabled:opacity-50 sm:w-auto" onClick={() => run.mutate(() => setAdminListingBoost(listing.id, days))}><Zap size={14} aria-hidden="true" /> Booster +{days} j</button>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {LISTING_OPTIONS.map((option) => (
                          <button key={option.id} type="button" disabled={run.isPending} className={smallBtn} onClick={() => applyOption(listing.id, option.id)}>
                            {option.label}{option.days ? ` +${option.days} j` : ''}
                          </button>
                        ))}
                        {(['URGENT', 'SHOWCASE'] as ListingOption[]).map((option) => (
                          <button key={`off-${option}`} type="button" disabled={run.isPending} className={`${smallBtn} admin-button--danger`} onClick={() => run.mutate(() => setAdminListingOption(listing.id, option, 0))}>
                            Retirer {option === 'URGENT' ? 'Urgent' : 'Vitrine'}
                          </button>
                        ))}
                      </div>
                    )}
                  </AdminListItem>
                ))}
              </AdminList>
            )
          )}
          <AnimatePresence>{notice && <motion.p key={notice} role="status" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`text-sm ${run.isError ? 'text-red-400' : 'text-emerald-400'}`}>{notice}</motion.p>}</AnimatePresence>
        </div>
      </AdminCard>

      <div className="grid gap-4 xl:grid-cols-3">
        <ActiveList title={`Premium actifs (${premiumUsers.length})`} empty="Aucun abonnement Premium actif.">
          {premiumUsers.map((u) => (
            <ActiveRow key={u.id} label={`${u.firstName} ${u.lastName}`} sub={u.email} until={u.premiumUntil}
              onExtend={() => run.mutate(() => setAdminUserPremium(u.id, extendFrom(u.premiumUntil, 30)))}
              onRemove={() => run.mutate(() => setAdminUserPremium(u.id, null))} busy={run.isPending} />
          ))}
        </ActiveList>
        <ActiveList title={`Pro & Pro+ actifs (${proUsers.length})`} empty="Aucun abonnement Pro actif.">
          {proUsers.map((u) => (
            <ActiveRow key={u.id} label={`${u.firstName} ${u.lastName} · ${u.proPlan === 'PRO_PLUS' ? 'Pro+' : 'Pro'}`} sub={u.email} until={u.proUntil}
              onExtend={() => run.mutate(() => setAdminUserPro(u.id, extendFrom(u.proUntil, 30)))}
              onRemove={() => run.mutate(() => setAdminUserPro(u.id, null))} busy={run.isPending} />
          ))}
        </ActiveList>
        <ActiveList title={`Annonces boostées (${activeBoosts.length})`} empty="Aucune annonce boostée.">
          {activeBoosts.map((b) => (
            <ActiveRow key={b.id} label={`#${b.id} ${b.title}`} sub={userName(b.sellerId)} until={b.boostedUntil}
              onExtend={() => run.mutate(() => setAdminListingBoost(b.id, 7))}
              onRemove={() => run.mutate(() => setAdminListingBoost(b.id, 0))} busy={run.isPending} extendLabel="+7 j" />
          ))}
        </ActiveList>
      </div>
    </section>
  );
}

function ActiveList({ title, empty, children }: { title: string; empty: string; children: ReactNode }) {
  const items = Array.isArray(children) ? children : [children];
  return (
    <AdminCard title={title} as="h3">
      {items.filter(Boolean).length === 0 ? <AdminEmpty>{empty}</AdminEmpty> : <ul className="divide-y divide-white/5">{children}</ul>}
    </AdminCard>
  );
}

function ActiveRow({ label, sub, until, onExtend, onRemove, busy, extendLabel = '+30 j' }: { label: string; sub: string; until: string | null; onExtend: () => void; onRemove: () => void; busy: boolean; extendLabel?: string }) {
  const daysLeft = until ? Math.max(0, Math.ceil((new Date(until).getTime() - Date.now()) / DAY_MS)) : 0;
  return (
    <li className="space-y-2 py-3 text-sm first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><p className="truncate text-white">{label}</p><p className="truncate text-xs text-stone">{sub}{sub ? ' · ' : ''}jusqu’au {fmtDate(until)}</p></div>
        <StatusChip tone={daysLeft <= 3 ? 'danger' : daysLeft <= 7 ? 'warning' : 'success'}>{daysLeft} j</StatusChip>
      </div>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={onExtend} className={smallBtn}>Prolonger {extendLabel}</button>
        <button type="button" disabled={busy} onClick={onRemove} className={`${smallBtn} admin-button--danger`}>Retirer</button>
      </div>
    </li>
  );
}
