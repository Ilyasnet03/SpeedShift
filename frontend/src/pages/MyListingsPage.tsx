import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, ChevronDown, Clock, Eye, ImageOff, Mail, MessageCircle, Pencil, Phone, Plus, Rocket, Share2, ShieldAlert, Trash2 } from 'lucide-react';
import { type BoostDuration, type ListingStats, deleteMyListing, getMyListings, getMyListingStats, getSubscriptionInfo, requestListingBoost, requestListingOption, thumbUrl, updateListingStatus } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useT } from '../lib/i18n';
import { LoadingImage } from '../LoadingImage';
import { whatsappUrl } from '../lib/whatsapp';
import { planOf, SubscriptionBadge } from '../lib/subscriptionOffers';
import { formatPrice, getListingFirstImage, statusLabels } from '../lib/listingUtils';
import { CONTACT_PHONE } from '../lib/contact';
import { BOOST_OPTIONS, BOOST_PRICES, LISTING_OPTIONS, listingOptionUrl } from '../lib/boost';
import { ErrorPanel, LoadingPanel } from '../components/StatusPanels';
import { QuotaMeter } from '../components/PlanCards';
import { AvailabilityBadge, CertifiedBadge } from '../components/listing/ListingCard';

type Listing = Awaited<ReturnType<typeof getMyListings>>[number];
type Filter = 'all' | 'published' | 'reserved' | 'sold' | 'other';
type SaleStatus = 'PUBLISHED' | 'RESERVED' | 'SOLD';

const statusOf = (listing: Listing) => String(listing.status).toLowerCase();
const filterOf = (listing: Listing): Filter => {
  const status = statusOf(listing);
  return status === 'published' || status === 'reserved' || status === 'sold' ? status : 'other';
};
const FILTERS: [Filter, string][] = [['all', 'Toutes'], ['published', 'En ligne'], ['reserved', 'Réservées'], ['sold', 'Vendues'], ['other', 'À traiter']];
const SALE_STATUSES: [SaleStatus, string][] = [['PUBLISHED', 'En ligne'], ['RESERVED', 'Réservée'], ['SOLD', 'Vendue']];

export function MyListingsPage() {
  const queryClient = useQueryClient();
  const reduceMotion = useReducedMotion();
  const [filter, setFilter] = useState<Filter>('all');
  const [openPromo, setOpenPromo] = useState<number | null>(null);
  const [boostDurations, setBoostDurations] = useState<Record<number, BoostDuration>>({});
  const t = useT();
  const user = useAuthStore((state) => state.user);
  const listingsQuery = useQuery({ queryKey: ['my-listings', user?.email], queryFn: getMyListings, enabled: Boolean(user) });
  const statsQuery = useQuery({ queryKey: ['my-listing-stats', user?.email], queryFn: getMyListingStats, enabled: Boolean(user), staleTime: 0, refetchInterval: 30000 });
  const subscription = useQuery({ queryKey: ['subscription', user?.email], queryFn: getSubscriptionInfo, enabled: Boolean(user) });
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

  const listings = listingsQuery.data ?? [];
  const counts = useMemo(() => {
    const result: Record<Filter, number> = { all: listings.length, published: 0, reserved: 0, sold: 0, other: 0 };
    listings.forEach((listing) => { result[filterOf(listing)] += 1; });
    return result;
  }, [listings]);
  const totals = useMemo(() => (statsQuery.data ?? []).reduce((sum, item) => ({
    views: sum.views + item.views,
    contacts: sum.contacts + item.whatsapp + item.calls + item.messages
  }), { views: 0, contacts: 0 }), [statsQuery.data]);
  const visible = filter === 'all' ? listings : listings.filter((listing) => filterOf(listing) === filter);
  const info = subscription.data;
  const plan = planOf(info?.currentPlan);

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
            </div>
          )}
        </div>
      )}
      {statsQuery.isError && <p role="alert" className="text-sm text-red-400">Impossible de charger les statistiques. <button type="button" onClick={() => void statsQuery.refetch()} className="underline">{t('Réessayer')}</button></p>}
      {deleteMutation.isError && <p role="alert" className="text-sm text-red-400">Suppression impossible : {deleteMutation.error.message}</p>}
      {statusMutation.isError && <p role="alert" className="text-sm text-red-400">Changement de statut impossible : {statusMutation.error.message}</p>}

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
            <div className="-mx-1 overflow-x-auto px-1 pb-1">
              <div className="notif-tabs my-tabs !mt-0" role="tablist" aria-label="Filtrer mes annonces">
                {FILTERS.filter(([id]) => id !== 'other' || counts.other > 0).map(([id, label]) => (
                  <button key={id} type="button" role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className="whitespace-nowrap">
                    {filter === id && <motion.span layoutId="my-listings-tab" className="notif-tabs__pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                    <span className="relative">{label}</span>
                    <span className="notif-tabs__count relative">{counts[id]}</span>
                  </button>
                ))}
              </div>
            </div>

            {visible.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-stone">Aucune annonce dans cette catégorie.</p>
            ) : (
              <motion.ul layout={!reduceMotion} className="flex flex-col gap-3">
                <AnimatePresence initial={false} mode="popLayout">
                  {visible.map((listing, index) => (
                    <motion.li key={listing.id} layout={!reduceMotion}
                      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0, transition: { duration: 0.32, delay: Math.min(index, 6) * 0.04, ease: [0.22, 1, 0.36, 1] } }}
                      exit={reduceMotion ? undefined : { opacity: 0, scale: 0.98, transition: { duration: 0.18 } }}>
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
                      />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </motion.ul>
            )}
          </>
        )
      )}
    </section>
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
};

function MyListingCard({ listing, stats, statsLoading, promoOpen, onTogglePromo, days, onDays, statusPending, onStatus, deletePending, onDelete, boostPending, boostError, onBoost, onOption }: CardProps) {
  const t = useT();
  const user = useAuthStore((state) => state.user);
  const status = statusOf(listing);
  const image = getListingFirstImage(listing.imageUrl);
  const isSaleStatus = status === 'published' || status === 'reserved' || status === 'sold';
  const price = BOOST_PRICES[days];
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
        <Link to={`/listing/${listing.id}`} className="my-card__thumb" aria-label={`Voir l’annonce ${listing.title}`}>
          {image ? <LoadingImage src={thumbUrl(image)} alt="" loading="lazy" className="h-full w-full" /> : <span className="my-card__noimg"><ImageOff size={22} aria-hidden="true" /></span>}
          <span className={`my-status my-status--${status}`}>{statusLabels[status] ?? listing.status}</span>
        </Link>

        <div className="my-card__body">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="my-card__title">{listing.title}</h2>
              <p className="mt-0.5 truncate text-xs text-stone">{[listing.brand, listing.model, listing.city].filter(Boolean).join(' · ')} · #{listing.id}</p>
            </div>
            <p className="tabular shrink-0 text-lg font-bold text-ember">{formatPrice(listing.price)}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {listing.urgent && <span className="urgent-badge">Urgent</span>}
            {listing.sellerSubscription && <SubscriptionBadge plan={listing.sellerSubscription} />}
            {listing.sellerCertified && <CertifiedBadge />}
            <AvailabilityBadge value={listing.availability} />
          </div>

          {status === 'pending' && <p className="my-note"><Clock size={14} aria-hidden="true" /> En cours de vérification : elle sera visible dès sa validation.</p>}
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
          <Link to={`/listing/${listing.id}/edit`} className="my-btn"><Pencil size={14} aria-hidden="true" /> Modifier</Link>
          <Link to={`/listing/${listing.id}`} className="my-btn my-btn--view"><ArrowUpRight size={14} aria-hidden="true" /> Voir</Link>
          {status === 'published' && user && (
            <button type="button" className={`my-btn my-btn--promo ${promoOpen ? 'is-open' : ''}`} aria-expanded={promoOpen} aria-controls={`promo-${listing.id}`} onClick={onTogglePromo}>
              <Rocket size={14} aria-hidden="true" /> Promouvoir <ChevronDown size={14} className="my-btn__chev" aria-hidden="true" />
            </button>
          )}
          <button type="button" className="my-btn my-btn--icon my-btn--danger" disabled={deletePending} onClick={onDelete} aria-label={`Supprimer l’annonce ${listing.title}`} title="Supprimer">
            <Trash2 size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {promoOpen && status === 'published' && user && (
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
