import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { type BoostDuration, deleteMyListing, getMyListings, getMyListingStats, requestListingBoost, requestListingOption, thumbUrl, updateListingStatus } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useT } from '../lib/i18n';
import { LoadingIndicator } from '../LoadingIndicator';
import { LoadingImage } from '../LoadingImage';
import { whatsappUrl } from '../lib/whatsapp';
import { SubscriptionBadge } from '../lib/subscriptionOffers';
import { formatPrice, getListingFirstImage, statusLabels } from '../lib/listingUtils';
import { CONTACT_PHONE } from '../lib/contact';
import { BOOST_OPTIONS, BOOST_PRICES, LISTING_OPTIONS, listingOptionUrl } from '../lib/boost';
import { ErrorPanel, LoadingPanel } from '../components/StatusPanels';
import { AvailabilityBadge, CertifiedBadge } from '../components/listing/ListingCard';

export function MyListingsPage() {
  const queryClient = useQueryClient();
  const [boostDurations, setBoostDurations] = useState<Record<number, BoostDuration>>({});
  const t = useT();
  const user = useAuthStore((state) => state.user);
  const listingsQuery = useQuery({ queryKey: ['my-listings', user?.email], queryFn: getMyListings, enabled: Boolean(user) });
  const statsQuery = useQuery({ queryKey: ['my-listing-stats', user?.email], queryFn: getMyListingStats, enabled: Boolean(user), staleTime: 0, refetchInterval: 30000 });
  const statsById = new Map((statsQuery.data ?? []).map((item) => [item.listingId, item]));
  const boostMutation = useMutation({ mutationFn: requestListingBoost });
  const optionMutation = useMutation({ mutationFn: requestListingOption });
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
                  {listing.urgent && <span className="urgent-badge ml-2">Urgent</span>}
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
                      {user && (
                        <div className="space-y-1.5 pt-1">
                          <p className="text-xs text-stone">Options à l’unité</p>
                          {LISTING_OPTIONS.map((option) => {
                            const url = listingOptionUrl(user, listing, option);
                            return url ? (
                              <a key={option.id} href={url} target="_blank" rel="noopener noreferrer" title={option.description}
                                onClick={() => { if (!optionMutation.isPending) optionMutation.mutate({ id: listing.id, option: option.id }); }}
                                className="press flex w-full items-center justify-between gap-2 rounded-full border border-white/10 px-3 py-2 text-xs text-white hover:bg-white/5">
                                <span className="inline-flex items-center gap-1.5"><option.Icon size={13} className="text-ember" aria-hidden="true" />{option.label}{option.days ? ` · ${option.days} j` : ''}</span>
                                <span className="tabular font-semibold">{option.price} DH</span>
                              </a>
                            ) : null;
                          })}
                        </div>
                      )}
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
