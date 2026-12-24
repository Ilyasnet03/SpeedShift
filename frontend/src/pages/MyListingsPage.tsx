import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Archive, ArchiveRestore, ArrowUpRight, ChevronDown, Clock, Eye, FilePen, ImageOff, Mail, MessageCircle, Pencil, Phone, Plus, Rocket, Share2, ShieldAlert, Trash2, Zap } from 'lucide-react';
import { type BoostDuration, type BoostStatus, type ListingStats, archiveListing, deleteMyListing, getBoostStatus, getMyListings, setSubscriptionBoost, getMyListingStats, getSubscriptionInfo, requestListingBoost, requestListingOption, thumbUrl, unarchiveListing, updateListingStatus } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useT } from '../lib/i18n';
import { LoadingImage } from '../LoadingImage';
import { whatsappUrl } from '../lib/whatsapp';
import { PREMIUM_BOOST_SLOTS, planOf } from '../lib/subscriptionOffers';
import { formatPrice, getListingFirstImage, getListingImages, statusLabels, timeAgo } from '../lib/listingUtils';
import { CONTACT_PHONE } from '../lib/contact';
import { BOOST_OPTIONS, BOOST_PRICES, LISTING_OPTIONS, listingOptionUrl } from '../lib/boost';
import { ErrorPanel, LoadingPanel } from '../components/StatusPanels';
import { QuotaMeter } from '../components/PlanCards';
import { AvailabilityBadge, CertifiedBadge } from '../components/listing/ListingCard';

type Listing = Awaited<ReturnType<typeof getMyListings>>[number];
type Filter = 'all' | 'published' | 'reserved' | 'sold' | 'draft' | 'other' | 'archived';
type SaleStatus = 'PUBLISHED' | 'RESERVED' | 'SOLD';

const statusOf = (listing: Listing) => String(listing.status).toLowerCase();
const filterOf = (listing: Listing): Filter => {
  const status = statusOf(listing);
  return status === 'published' || status === 'reserved' || status === 'sold' || status === 'draft' || status === 'archived' ? status : 'other';
};
// « Toutes » regroupe les annonces actives : les archivées ont leur propre onglet, à part.
const FILTERS: [Filter, string][] = [['all', 'Toutes'], ['published', 'En ligne'], ['reserved', 'Réservées'], ['sold', 'Vendues'], ['draft', 'Brouillons'], ['other', 'À traiter'], ['archived', 'Archivées']];
const OPTIONAL_TABS: Filter[] = ['draft', 'other', 'archived'];
const RESTORE_LABELS: Record<string, string> = { published: 'en ligne', reserved: 'réservée', sold: 'vendue' };
const isFilter = (value: string | null): value is Filter => FILTERS.some(([id]) => id === value);
const SALE_STATUSES: [SaleStatus, string][] = [['PUBLISHED', 'En ligne'], ['RESERVED', 'Réservée'], ['SOLD', 'Vendue']];

export function MyListingsPage() {
  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[10px] uppercase tracking-[0.28em] text-ember">Mon compte</div>
          <h1 className="mt-2 font-display text-4xl uppercase text-white sm:text-5xl">Mes annonces</h1>
          <p className="mt-2 text-stone/75">Suivez les performances de vos annonces, changez leur statut et mettez-les en avant.</p>
        </div>
        <Link to="/sell" className="press btn-accent inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold"><Plus size={16} aria-hidden="true" /> Publier une annonce</Link>
      </header>
      <MyListingsManager />
    </section>
  );
}

/**
 * Gestion des annonces du vendeur connecté (statistiques, statut, boost, promotion, suppression).
 * Utilisée dans « Mes annonces » et dans la boutique quand son propriétaire la consulte.
 */
export function MyListingsManager() {
  const queryClient = useQueryClient();
  const reduceMotion = useReducedMotion();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const filter: Filter = isFilter(requestedTab) ? requestedTab : 'all';
  // L'onglet vit dans l'URL : revenir d'une annonce ou recharger la page garde l'onglet ouvert.
  const setFilter = (next: Filter) => setSearchParams((current) => {
    const params = new URLSearchParams(current);
    if (next === 'all') params.delete('tab'); else params.set('tab', next);
    return params;
  }, { replace: true });
  const tabsRef = useRef<HTMLDivElement>(null);
  // Sur mobile la rangée d'onglets défile : l'onglet actif (ex. « Archivées ») est ramené dans le champ.
  useEffect(() => {
    const scroller = tabsRef.current;
    const active = scroller?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!scroller || !active) return;
    const left = active.getBoundingClientRect().left - scroller.getBoundingClientRect().left + scroller.scrollLeft;
    if (left < scroller.scrollLeft || left + active.offsetWidth > scroller.scrollLeft + scroller.clientWidth) {
      scroller.scrollTo({ left: Math.max(0, left - 16), behavior: 'smooth' });
    }
  });
  const [archiveNotice, setArchiveNotice] = useState<{ id: number; title: string } | null>(null);
  const [openPromo, setOpenPromo] = useState<number | null>(null);
  const [boostDurations, setBoostDurations] = useState<Record<number, BoostDuration>>({});
  const t = useT();
  const user = useAuthStore((state) => state.user);
  const listingsQuery = useQuery({ queryKey: ['my-listings', user?.email], queryFn: getMyListings, enabled: Boolean(user) });
  const statsQuery = useQuery({ queryKey: ['my-listing-stats', user?.email], queryFn: getMyListingStats, enabled: Boolean(user), staleTime: 0, refetchInterval: 30000 });
  const subscription = useQuery({ queryKey: ['subscription', user?.email], queryFn: getSubscriptionInfo, enabled: Boolean(user) });
  const boostsQuery = useQuery({ queryKey: ['subscription-boosts', user?.email], queryFn: getBoostStatus, enabled: Boolean(user) });
  const boostToggle = useMutation({
    mutationFn: ({ id, boosted }: { id: number; boosted: boolean }) => setSubscriptionBoost(id, boosted),
    onSuccess: async (status) => {
      queryClient.setQueryData(['subscription-boosts', user?.email], status);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-listings'] }),
        queryClient.invalidateQueries({ queryKey: ['listings'] }),
        queryClient.invalidateQueries({ queryKey: ['home'] })
      ]);
    }
  });
  const statsById = useMemo(() => new Map((statsQuery.data ?? []).map((item) => [item.listingId, item])), [statsQuery.data]);
  const boostMutation = useMutation({ mutationFn: requestListingBoost });
  const optionMutation = useMutation({ mutationFn: requestListingOption });
  const deleteMutation = useMutation({
    mutationFn: deleteMyListing,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-listings'] }),
        queryClient.invalidateQueries({ queryKey: ['subscription'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'listings'] }),
        queryClient.invalidateQueries({ queryKey: ['home'] }),
        queryClient.invalidateQueries({ queryKey: ['listings'] })
      ]);
    }
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: SaleStatus }) => updateListingStatus(id, status),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-listings'] }),
        queryClient.invalidateQueries({ queryKey: ['subscription'] }),
        queryClient.invalidateQueries({ queryKey: ['home'] }),
        queryClient.invalidateQueries({ queryKey: ['listings'] }),
        queryClient.invalidateQueries({ queryKey: ['listing'] })
      ]);
    }
  });

  const refreshAfterArchive = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['my-listings'] }),
    queryClient.invalidateQueries({ queryKey: ['subscription'] }),
    queryClient.invalidateQueries({ queryKey: ['subscription-boosts'] }),
    queryClient.invalidateQueries({ queryKey: ['home'] }),
    queryClient.invalidateQueries({ queryKey: ['listings'] }),
    queryClient.invalidateQueries({ queryKey: ['listing'] })
  ]);
  const archiveMutation = useMutation({
    mutationFn: (listing: Listing) => archiveListing(listing.id),
    onSuccess: async (_result, listing) => {
      setArchiveNotice({ id: listing.id, title: listing.title });
      await refreshAfterArchive();
    }
  });
  const restoreMutation = useMutation({
    mutationFn: (listing: Listing) => unarchiveListing(listing.id),
    onSuccess: async () => {
      setArchiveNotice(null);
      await refreshAfterArchive();
    }
  });

  // Les brouillons passent en tête : ce sont les annonces à terminer.
  const listings = useMemo(() => {
    const all = listingsQuery.data ?? [];
    return [...all.filter((item) => statusOf(item) === 'draft'), ...all.filter((item) => statusOf(item) !== 'draft')];
  }, [listingsQuery.data]);
  const counts = useMemo(() => {
    const result: Record<Filter, number> = { all: 0, published: 0, reserved: 0, sold: 0, draft: 0, other: 0, archived: 0 };
    listings.forEach((listing) => { result[filterOf(listing)] += 1; });
    result.all = listings.length - result.archived;
    return result;
  }, [listings]);
  const totals = useMemo(() => (statsQuery.data ?? []).reduce((sum, item) => ({
    views: sum.views + item.views,
    contacts: sum.contacts + item.whatsapp + item.calls + item.messages
  }), { views: 0, contacts: 0 }), [statsQuery.data]);
  const visible = filter === 'all' ? listings.filter((listing) => filterOf(listing) !== 'archived') : listings.filter((listing) => filterOf(listing) === filter);
  const info = subscription.data;
  const plan = planOf(info?.currentPlan);

  return (
    <div className="space-y-6">
      {listingsQuery.isSuccess && listings.length > 0 && (
        <div className="my-overview surface-card">
          <div className="my-overview__stats">
            <OverviewStat label="En ligne" value={counts.published} />
            <OverviewStat label="Vues totales" value={statsQuery.isSuccess ? totals.views : null} />
            <OverviewStat label="Contacts reçus" value={statsQuery.isSuccess ? totals.contacts : null} />
            <OverviewStat label="Vendues" value={counts.sold} />
          </div>
          {info && (
            <div className="my-overview__quota">
              <QuotaMeter used={info.activeListings ?? 0} limit={info.listingLimit === undefined ? plan.listingLimit : info.listingLimit} />
              <p className="mt-2 text-xs text-stone">Offre {plan.name} · <Link to="/subscription" className="text-white underline-offset-2 hover:underline">voir les offres</Link></p>
              {boostsQuery.data && <BoostSlots status={boostsQuery.data} />}
            </div>
          )}
        </div>
      )}
      {statsQuery.isError && <p role="alert" className="text-sm text-red-400">Impossible de charger les statistiques. <button type="button" onClick={() => void statsQuery.refetch()} className="underline">{t('Réessayer')}</button></p>}
      {deleteMutation.isError && <p role="alert" className="text-sm text-red-400">Suppression impossible : {deleteMutation.error.message}</p>}
      {statusMutation.isError && <p role="alert" className="text-sm text-red-400">Changement de statut impossible : {statusMutation.error.message}</p>}
      {boostToggle.isError && <p role="alert" className="text-sm text-red-400">{boostToggle.error.message}</p>}
      {archiveMutation.isError && <p role="alert" className="text-sm text-red-400">Archivage impossible : {archiveMutation.error.message}</p>}
      {restoreMutation.isError && <p role="alert" className="text-sm text-red-400">Restauration impossible : {restoreMutation.error.message}</p>}
      <AnimatePresence>
        {archiveNotice && filter !== 'archived' && (
          <motion.div role="status" className="my-archive-notice" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
            <Archive size={16} aria-hidden="true" className="shrink-0" />
            <span className="min-w-0 flex-1">« {archiveNotice.title} » est archivée : elle n’apparaît plus sur SpeedShift.</span>
            <button type="button" onClick={() => setFilter('archived')} className="my-archive-notice__link">Voir les archivées</button>
            <button type="button" disabled={restoreMutation.isPending} onClick={() => {
              const listing = listings.find((item) => item.id === archiveNotice.id);
              if (listing) restoreMutation.mutate(listing);
            }} className="my-archive-notice__link">Annuler</button>
          </motion.div>
        )}
      </AnimatePresence>

      {listingsQuery.isLoading ? <LoadingPanel /> : listingsQuery.isError ? <ErrorPanel error={listingsQuery.error} onRetry={() => listingsQuery.refetch()} /> : !listingsQuery.data ? <ErrorPanel /> : (
        listings.length === 0 ? (
          <div className="my-empty surface-card">
            <span className="my-empty__icon"><Plus size={22} aria-hidden="true" /></span>
            <p className="text-lg font-semibold text-white">Vous n’avez pas encore publié d’annonce</p>
            <p className="max-w-sm text-sm text-stone">Quelques photos, un prix et une description suffisent. Votre annonce est en ligne en quelques minutes.</p>
            <Link to="/sell" className="press btn-accent mt-2 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold">Publier ma première annonce</Link>
          </div>
        ) : (
          <>
            <div ref={tabsRef} className="-mx-1 overflow-x-auto px-1 pb-1">
              <div className="notif-tabs my-tabs !mt-0" role="tablist" aria-label="Filtrer mes annonces">
                {FILTERS.filter(([id]) => !OPTIONAL_TABS.includes(id) || counts[id] > 0 || filter === id).map(([id, label]) => (
                  <button key={id} type="button" role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className="whitespace-nowrap">
                    {filter === id && <motion.span layoutId="my-listings-tab" className="notif-tabs__pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                    <span className="relative">{label}</span>
                    <span className="notif-tabs__count relative">{counts[id]}</span>
                  </button>
                ))}
              </div>
            </div>

            {filter === 'archived' && visible.length > 0 && (
              <p className="my-note my-note--muted"><Archive size={14} aria-hidden="true" /> Les annonces archivées sont invisibles sur le site et ne comptent pas dans votre quota. Restaurez-les à tout moment.</p>
            )}
            {visible.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-stone">{filter === 'archived' ? 'Aucune annonce archivée. Archivez une annonce pour la retirer du site sans la supprimer.' : 'Aucune annonce dans cette catégorie.'}</p>
            ) : (
              <motion.ul layout={!reduceMotion} className="flex flex-col gap-3">
                <AnimatePresence initial={false} mode="popLayout">
                  {visible.map((listing, index) => (
                    <motion.li key={listing.id} layout={!reduceMotion}
                      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0, transition: { duration: 0.32, delay: Math.min(index, 6) * 0.04, ease: [0.22, 1, 0.36, 1] } }}
                      exit={reduceMotion ? undefined : { opacity: 0, scale: 0.98, transition: { duration: 0.18 } }}>
                      {statusOf(listing) === 'draft' ? (
                        <DraftCard
                          listing={listing}
                          deletePending={deleteMutation.isPending}
                          onDelete={() => {
                            if (window.confirm(`Supprimer définitivement le brouillon « ${listing.title?.trim() || 'Sans titre'} » ?`)) deleteMutation.mutate(listing.id);
                          }}
                        />
                      ) : (
                      <MyListingCard
                        listing={listing}
                        stats={statsById.get(listing.id)}
                        statsLoading={statsQuery.isLoading}
                        promoOpen={openPromo === listing.id}
                        onTogglePromo={() => setOpenPromo((current) => (current === listing.id ? null : listing.id))}
                        days={boostDurations[listing.id] ?? 7}
                        onDays={(days) => setBoostDurations((current) => ({ ...current, [listing.id]: days }))}
                        statusPending={statusMutation.isPending}
                        onStatus={(status) => statusMutation.mutate({ id: listing.id, status })}
                        deletePending={deleteMutation.isPending}
                        onDelete={() => {
                          if (window.confirm(`Supprimer définitivement votre annonce « ${listing.title} » ?`)) deleteMutation.mutate(listing.id);
                        }}
                        boostPending={boostMutation.isPending}
                        boostError={boostMutation.isError && boostMutation.variables?.id === listing.id}
                        onBoost={(days) => boostMutation.mutate({ id: listing.id, days })}
                        onOption={(option) => { if (!optionMutation.isPending) optionMutation.mutate({ id: listing.id, option }); }}
                        boostSlots={boostsQuery.data}
                        boostTogglePending={boostToggle.isPending && boostToggle.variables?.id === listing.id}
                        onToggleBoost={(boosted) => boostToggle.mutate({ id: listing.id, boosted })}
                        archivePending={(archiveMutation.isPending && archiveMutation.variables?.id === listing.id) || (restoreMutation.isPending && restoreMutation.variables?.id === listing.id)}
                        onArchive={() => archiveMutation.mutate(listing)}
                        onRestore={() => restoreMutation.mutate(listing)}
                      />
                      )}
                    </motion.li>
                  ))}
                </AnimatePresence>
              </motion.ul>
            )}
          </>
        )
      )}
    </div>
  );
}

/** Brouillon : annonce commencée mais pas publiée (formulaire quitté ou publication interrompue). */
/** Brouillon non repris : supprimé automatiquement 5 jours après sa dernière modification. */
function draftDeletionLabel(expiresAt?: string | null) {
  if (!expiresAt) return null;
  const hours = (new Date(expiresAt).getTime() - Date.now()) / 3_600_000;
  if (!Number.isFinite(hours)) return null;
  if (hours <= 24) return { text: 'Supprimé automatiquement dans moins de 24 h', soon: true };
  const days = Math.ceil(hours / 24);
  return { text: `Supprimé automatiquement dans ${days} jours sans modification`, soon: days <= 2 };
}

function DraftCard({ listing, deletePending, onDelete }: { listing: Listing; deletePending: boolean; onDelete: () => void }) {
  const image = getListingFirstImage(listing.imageUrl);
  const title = listing.title?.trim();
  const price = Number(listing.price ?? 0);
  const missing = [
    !title && 'titre',
    !(price > 0) && 'prix',
    getListingImages(listing.imageUrl).length === 0 && 'photo'
  ].filter(Boolean) as string[];
  const started = timeAgo(listing.createdAt);
  const deletion = draftDeletionLabel(listing.expiresAt);
  return (
    <article className="my-card my-draft surface-card">
      <Link to={`/sell?draft=${listing.id}`} className="my-draft__thumb" aria-label={`Continuer le brouillon ${title || 'sans titre'}`}>
        {image ? <LoadingImage src={thumbUrl(image)} alt="" className="h-full w-full object-cover" /> : <FilePen size={22} aria-hidden="true" />}
      </Link>
      <div className="my-draft__body">
        <div className="flex flex-wrap items-center gap-2">
          <span className="my-draft__badge"><FilePen size={12} aria-hidden="true" /> Brouillon</span>
          {started && <span className="text-xs text-stone">Commencé {started}</span>}
        </div>
        <h3 className="my-draft__title">{title || 'Annonce sans titre'}</h3>
        <p className="text-sm text-stone">
          {price > 0 ? formatPrice(price) : 'Prix à définir'}
          {listing.category ? ` · ${listing.category}` : ''}
          {listing.city ? ` · ${listing.city}` : ''}
        </p>
        <p className={`my-draft__todo ${missing.length === 0 ? 'is-ready' : ''}`}>
          {missing.length === 0 ? 'Prêt à publier' : `À compléter : ${missing.join(', ')}`}
        </p>
        {deletion && <p className={`my-draft__expiry ${deletion.soon ? 'is-soon' : ''}`}>{deletion.text}</p>}
      </div>
      <div className="my-draft__actions">
        <Link to={`/sell?draft=${listing.id}`} className="press btn-accent inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold">
          <Pencil size={14} aria-hidden="true" /> {missing.length === 0 ? 'Publier' : 'Continuer'}
        </Link>
        <button type="button" className="my-btn my-btn--icon my-btn--danger" disabled={deletePending} onClick={onDelete} aria-label={`Supprimer le brouillon ${title || 'sans titre'}`} title="Supprimer">
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

/** Emplacements de boost de l'abonnement : Premium 2, Pro 4, Pro+ toutes les annonces. */
function BoostSlots({ status }: { status: BoostStatus }) {
  if (status.slots === null) {
    return <p className="my-boosts"><Zap size={13} aria-hidden="true" /> Toutes vos annonces sont boostées (Pro+)</p>;
  }
  if (status.slots === 0) {
    return <p className="my-boosts is-empty"><Zap size={13} aria-hidden="true" /> <Link to="/subscription">Passez Premium</Link> pour booster {PREMIUM_BOOST_SLOTS} annonces en tête des résultats</p>;
  }
  const slots = status.slots;
  return (
    <div className="my-boosts" aria-label={`${status.used} annonce(s) boostée(s) sur ${slots}`}>
      <Zap size={13} aria-hidden="true" />
      <span>Boosts <strong className="tabular">{Math.min(status.used, slots)}/{slots}</strong></span>
      <span className="my-boosts__dots" aria-hidden="true">
        {Array.from({ length: slots }, (_, index) => <i key={index} className={index < status.used ? 'is-on' : ''} />)}
      </span>
    </div>
  );
}

function OverviewStat({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="my-overview__stat">
      <span className="text-xs text-stone">{label}</span>
      <span className="tabular text-2xl font-semibold text-white">{value === null ? '—' : value.toLocaleString('fr-FR')}</span>
    </div>
  );
}

type CardProps = {
  listing: Listing;
  stats: ListingStats | undefined;
  statsLoading: boolean;
  promoOpen: boolean;
  onTogglePromo: () => void;
  days: BoostDuration;
  onDays: (days: BoostDuration) => void;
  statusPending: boolean;
  onStatus: (status: SaleStatus) => void;
  deletePending: boolean;
  onDelete: () => void;
  boostPending: boolean;
  boostError: boolean;
  onBoost: (days: BoostDuration) => void;
  onOption: (option: (typeof LISTING_OPTIONS)[number]['id']) => void;
  boostSlots: BoostStatus | undefined;
  boostTogglePending: boolean;
  onToggleBoost: (boosted: boolean) => void;
  archivePending: boolean;
  onArchive: () => void;
  onRestore: () => void;
};

function MyListingCard({ listing, stats, statsLoading, promoOpen, onTogglePromo, days, onDays, statusPending, onStatus, deletePending, onDelete, boostPending, boostError, onBoost, onOption, boostSlots, boostTogglePending, onToggleBoost, archivePending, onArchive, onRestore }: CardProps) {
  const t = useT();
  const user = useAuthStore((state) => state.user);
  const status = statusOf(listing);
  const image = getListingFirstImage(listing.imageUrl);
  const isSaleStatus = status === 'published' || status === 'reserved' || status === 'sold';
  const archived = status === 'archived';
  const restoreTo = archived && listing.archivedFrom ? String(listing.archivedFrom).toLowerCase() : null;
  const price = BOOST_PRICES[days];
  const online = status === 'published' || status === 'reserved';
  const chosen = Boolean(listing.subscriptionBoost);
  const allBoosted = boostSlots?.slots === null;
  const canChoose = online && boostSlots?.slots != null && boostSlots.slots > 0;
  const slotsFull = canChoose && !chosen && boostSlots!.used >= boostSlots!.slots!;
  // Déjà boostée par l'abonnement : une promotion payante ne lui apporterait rien.
  const boostedByPlan = online && (chosen || allBoosted);
  const canPromote = status === 'published' && Boolean(user) && !boostedByPlan;
  const boostUrl = user ? whatsappUrl(CONTACT_PHONE, `Bonjour SpeedShift, je suis ${user.firstName} ${user.lastName} (${user.email}). Je souhaite booster mon annonce #${listing.id} « ${listing.title} » pour ${price} DH (${days} jours). Pouvez-vous m’indiquer les étapes de paiement ?`) : null;
  const statItems: [typeof Eye, string, number | undefined][] = [
    [Eye, t('Vues'), stats?.views],
    [MessageCircle, 'WhatsApp', stats?.whatsapp],
    [Phone, t('Appels'), stats?.calls],
    [Mail, t('Messages'), stats?.messages],
    [Share2, t('Partages'), stats?.shares]
  ];

  return (
    <article className={`my-card is-${status}`}>
      <div className="my-card__main">
        {archived ? (
          <div className="my-card__thumb">
            {image ? <LoadingImage src={thumbUrl(image)} alt="" loading="lazy" className="h-full w-full" /> : <span className="my-card__noimg"><ImageOff size={22} aria-hidden="true" /></span>}
            <span className={`my-status my-status--${status}`}>{statusLabels[status] ?? listing.status}</span>
          </div>
        ) : (
          <Link to={`/listing/${listing.id}`} className="my-card__thumb" aria-label={`Voir l’annonce ${listing.title}`}>
            {image ? <LoadingImage src={thumbUrl(image)} alt="" loading="lazy" className="h-full w-full" /> : <span className="my-card__noimg"><ImageOff size={22} aria-hidden="true" /></span>}
            <span className={`my-status my-status--${status}`}>{statusLabels[status] ?? listing.status}</span>
          </Link>
        )}

        <div className="my-card__body">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="my-card__title">{listing.title}</h2>
              <p className="mt-0.5 truncate text-xs text-stone">{[listing.brand, listing.model, listing.city].filter(Boolean).join(' · ')} · #{listing.id}</p>
            </div>
            <p className="tabular shrink-0 text-lg font-bold text-ember">{formatPrice(listing.price)}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {online && (chosen || allBoosted) && <span className="boost-chip"><Zap size={11} aria-hidden="true" /> Boostée</span>}
            {listing.urgent && <span className="urgent-badge">Urgent</span>}
            {listing.sellerCertified && <CertifiedBadge />}
            <AvailabilityBadge value={listing.availability} />
          </div>

          {status === 'pending' && <p className="my-note"><Clock size={14} aria-hidden="true" /> En cours de vérification : elle sera visible dès sa validation.</p>}
          {archived && (restoreTo
            ? <p className="my-note my-note--muted"><Archive size={14} aria-hidden="true" /> Invisible sur le site. Restaurez-la pour la remettre {RESTORE_LABELS[restoreTo] ?? 'en ligne'}.</p>
            : <p className="my-note my-note--danger"><ShieldAlert size={14} aria-hidden="true" /> Retirée par la modération. Contactez le support pour la remettre en ligne.</p>)}
          {status === 'rejected' && <p className="my-note my-note--danger"><ShieldAlert size={14} aria-hidden="true" /> Refusée par la modération. Modifiez-la ou contactez le support.</p>}

          <dl className="my-stats" aria-busy={statsLoading}>
            {statItems.map(([Icon, label, value]) => (
              <div key={label} className="my-stats__item" title={label}>
                <dt><Icon size={13} aria-hidden="true" /><span className="sr-only sm:not-sr-only">{label}</span></dt>
                <dd className="tabular">{statsLoading ? '…' : (value ?? 0).toLocaleString('fr-FR')}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="my-card__bar">
        {isSaleStatus && (
          <div className="my-seg" role="group" aria-label="Statut de l’annonce">
            {SALE_STATUSES.map(([value, label]) => {
              const active = listing.status === value || status === value.toLowerCase();
              return (
                <button key={value} type="button" aria-pressed={active} disabled={statusPending || active}
                  onClick={() => onStatus(value)} className={`my-seg__btn is-${value.toLowerCase()}`}>{label}</button>
              );
            })}
          </div>
        )}
        <div className="my-card__actions">
          {canChoose && (
            <button type="button" className="my-btn my-btn--boost" aria-pressed={chosen} disabled={boostTogglePending || slotsFull}
              title={slotsFull ? `Vos ${boostSlots!.slots} boosts sont utilisés : retirez-en un pour le déplacer ici.` : chosen ? 'Retirer le boost de cette annonce' : 'Booster cette annonce en tête des résultats'}
              onClick={() => onToggleBoost(!chosen)}>
              <Zap size={14} aria-hidden="true" /> {chosen ? 'Boostée' : 'Booster'}
            </button>
          )}
          {restoreTo && (
            <button type="button" className="my-btn my-btn--restore" disabled={archivePending} onClick={onRestore}>
              <ArchiveRestore size={14} aria-hidden="true" /> Restaurer
            </button>
          )}
          <Link to={`/listing/${listing.id}/edit`} className="my-btn"><Pencil size={14} aria-hidden="true" /> Modifier</Link>
          {!archived && <Link to={`/listing/${listing.id}`} className="my-btn my-btn--view"><ArrowUpRight size={14} aria-hidden="true" /> Voir</Link>}
          {canPromote && (
            <button type="button" className={`my-btn my-btn--promo ${promoOpen ? 'is-open' : ''}`} aria-expanded={promoOpen} aria-controls={`promo-${listing.id}`} onClick={onTogglePromo}>
              <Rocket size={14} aria-hidden="true" /> Promouvoir <ChevronDown size={14} className="my-btn__chev" aria-hidden="true" />
            </button>
          )}
          {isSaleStatus && (
            <button type="button" className="my-btn my-btn--icon" disabled={archivePending} onClick={onArchive} aria-label={`Archiver l’annonce ${listing.title}`} title="Archiver : retirer du site sans supprimer">
              <Archive size={15} aria-hidden="true" />
            </button>
          )}
          <button type="button" className="my-btn my-btn--icon my-btn--danger" disabled={deletePending} onClick={onDelete} aria-label={`Supprimer l’annonce ${listing.title}`} title="Supprimer">
            <Trash2 size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {promoOpen && canPromote && user && (
          <motion.div id={`promo-${listing.id}`} key="promo" className="overflow-hidden"
            initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
            <div className="my-promo">
              <div className="my-promo__col">
                <p className="my-promo__title">Boost dans les résultats</p>
                <p className="text-xs text-stone">Votre annonce passe devant les autres de sa catégorie.</p>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('Durée du boost')}>
                  {BOOST_OPTIONS.map((option) => (
                    <button key={option} type="button" role="radio" aria-checked={days === option} onClick={() => onDays(option)} className="my-chip">
                      {option} {t('jours')} · <span className="tabular">{BOOST_PRICES[option]} DH</span>
                    </button>
                  ))}
                </div>
                {boostUrl ? (
                  <a href={boostUrl} target="_blank" rel="noopener noreferrer" aria-disabled={boostPending}
                    onClick={(event) => { if (boostPending) event.preventDefault(); else onBoost(days); }}
                    className="press btn-accent inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold">
                    Booster {days} jours — {price} DH
                  </a>
                ) : <p role="alert" className="text-xs text-red-400">{t('Numéro WhatsApp indisponible.')}</p>}
                {boostError && <p role="alert" className="text-xs text-red-400">Impossible de notifier l’administrateur. Vous pouvez envoyer votre demande sur WhatsApp.</p>}
              </div>
              <div className="my-promo__col">
                <p className="my-promo__title">Options à l’unité</p>
                <div className="space-y-1.5">
                  {LISTING_OPTIONS.map((option) => {
                    const url = listingOptionUrl(user, listing, option);
                    return url ? (
                      <a key={option.id} href={url} target="_blank" rel="noopener noreferrer" onClick={() => onOption(option.id)} className="my-option">
                        <option.Icon size={15} className="shrink-0 text-ember" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-white">{option.label}{option.days ? ` · ${option.days} j` : ''}</span>
                          <span className="block truncate text-xs text-stone">{option.description}</span>
                        </span>
                        <span className="tabular shrink-0 text-sm font-semibold text-white">{option.price} DH</span>
                      </a>
                    ) : null;
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  );
}
