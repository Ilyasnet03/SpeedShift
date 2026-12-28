import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, CalendarDays, Car, ChevronLeft, ChevronRight, Clock, Fuel, Gauge, Hash, Layers, MapPin, MessageCircle, Phone, Settings2, ShieldCheck, Siren, Star, Store, Tag, type LucideIcon } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useGoBack } from '../hooks/useGoBack';
import { PriceDrop } from '../alerts';
import { LoginToContact, useCanContact } from '../components/LoginToContact';
import { MakeOfferButton } from '../components/Offer';
import { addAdminListingViews, assetUrl, cancelAdminViewSchedule, getAdminListingStats, getAdminViewSchedule, getListing, getSimilarListings, getSubscriberListings, recordListingEvent, setAdminListingBoost, setAdminViewSchedule, thumbUrl } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { setPageMeta } from '../lib/seo';
import { trackPageView, trackViewListing } from '../lib/analytics';
import { LoadingImage } from '../LoadingImage';
import { CompareToggle, ContactSellerButton, ReportButton, SellerReviews, ShareButtons } from '../features';
import { buildWhatsAppUrl, formatPrice, getListingImages, statusLabels, timeAgo } from '../lib/listingUtils';
import { ErrorPanel } from '../components/StatusPanels';
import { DetailSkeleton } from '../components/Skeletons';
import { AvailabilityBadge, CertifiedBadge, ListingCard, StoreBadge } from '../components/listing/ListingCard';

export function AdminListingPanel({ id }: { id: number }) {
  const client = useQueryClient();
  const stats = useQuery({ queryKey: ['admin', 'listing-stats', id], queryFn: () => getAdminListingStats(id) });
  const boost = useMutation({
    mutationFn: (days: number) => setAdminListingBoost(id, days),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['listing'] });
      await client.invalidateQueries({ queryKey: ['listings'] });
      await client.invalidateQueries({ queryKey: ['admin'] });
    }
  });
  const items: Array<[string, number | undefined]> = [['Vues', stats.data?.views], ['WhatsApp', stats.data?.whatsapp], ['Appels', stats.data?.calls], ['Partages', stats.data?.shares], ['Conversations', stats.data?.messages]];
  return (
    <section className="space-y-3 rounded-2xl border border-amber-400/30 bg-amber-400/5 p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-amber-300">Espace admin</h2>
      {stats.isError && <p role="alert" className="text-sm text-red-400">Impossible de charger les statistiques.</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {items.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-center">
            <p className="text-xl font-bold text-white">{stats.isLoading ? '…' : stats.isError ? '—' : value ?? 0}</p>
            <p className="text-xs text-stone">{label}</p>
          </div>
        ))}
      </div>
      {stats.data && <p className="text-xs text-stone">Vues réelles : {stats.data.realViews} × {stats.data.viewMultiplier} · Ajustement : +{stats.data.adjustment}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {[7, 15, 30].map((days) => (
          <button key={days} type="button" disabled={boost.isPending} onClick={() => boost.mutate(days)} className="rounded-full border border-amber-400/50 px-4 py-2 text-sm text-amber-300 disabled:opacity-50">Booster +{days} j</button>
        ))}
        <button type="button" disabled={boost.isPending} onClick={() => boost.mutate(0)} className="rounded-full border border-white/15 px-4 py-2 text-sm text-white disabled:opacity-50">Retirer le boost</button>
        {boost.isSuccess && <span role="status" className="text-sm text-emerald-400">Boost mis à jour ✓</span>}
        {boost.isError && <span role="alert" className="text-sm text-red-400">Action impossible.</span>}
      </div>
    </section>
  );
}

export function AdminViewAdjustment({ id }: { id: number }) {
  const client = useQueryClient();
  const [amount, setAmount] = useState('');
  const [target, setTarget] = useState('');
  const [durationHours, setDurationHours] = useState('24');
  const stats = useQuery({ queryKey: ['admin', 'listing-stats', id], queryFn: () => getAdminListingStats(id), refetchInterval: 30000 });
  const schedule = useQuery({ queryKey: ['admin', 'view-schedule', id], queryFn: () => getAdminViewSchedule(id), refetchInterval: 30000 });
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['admin', 'listing-stats', id] }),
      client.invalidateQueries({ queryKey: ['admin', 'view-schedule', id] }),
      client.invalidateQueries({ queryKey: ['my-listing-stats'] })
    ]);
  };
  const adjustment = useMutation({
    mutationFn: (value: number) => addAdminListingViews(id, value),
    onSuccess: async () => {
      setAmount('');
      await refresh();
    }
  });
  const plan = useMutation({
    mutationFn: () => setAdminViewSchedule(id, Number(target), Number(durationHours)),
    onSuccess: async () => { setTarget(''); await refresh(); }
  });
  const cancel = useMutation({ mutationFn: () => cancelAdminViewSchedule(id), onSuccess: refresh });
  const value = Number(amount);
  const targetValue = Number(target);
  const hours = Number(durationHours);
  const activeSchedule = schedule.data?.schedule;
  const nextViewAt = activeSchedule && activeSchedule.added < activeSchedule.amount
    ? new Date(new Date(activeSchedule.startedAt).getTime() + Math.ceil(
      (new Date(activeSchedule.endsAt).getTime() - new Date(activeSchedule.startedAt).getTime())
      * (activeSchedule.added + 1) / activeSchedule.amount))
    : null;
  const validPlan = Number.isInteger(targetValue) && targetValue > (stats.data?.views ?? 0) && targetValue <= 2147483647
    && Number.isInteger(hours) && hours >= 1 && hours <= 8760;
  const busy = adjustment.isPending || plan.isPending || cancel.isPending;
  return (
    <div className="space-y-4">
      {stats.isLoading ? <p className="text-sm text-stone">Chargement des statistiques…</p> : stats.isError || !stats.data
        ? <p role="alert" className="text-sm text-red-400">Impossible de charger les statistiques.</p>
        : <p className="text-sm text-stone">Vues réelles : {stats.data.realViews} × {stats.data.viewMultiplier} · Ajustement : +{stats.data.adjustment} · Total affiché : {stats.data.views}</p>}
      <form className="flex flex-wrap gap-2" onSubmit={(event) => {
        event.preventDefault();
        if (Number.isInteger(value) && value >= 1 && value <= 1000000) adjustment.mutate(value);
      }}>
        <input aria-label="Nombre de vues à ajouter" type="number" min="1" max="1000000" step="1" required value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Nombre à ajouter" className="rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-sm text-white" />
        <button type="submit" disabled={busy || !Number.isInteger(value) || value < 1 || value > 1000000} className="rounded-xl border border-amber-400/40 px-4 py-2 text-sm text-white disabled:opacity-50">Ajouter des vues</button>
      </form>
      <p className="text-xs text-stone">Les ajustements sont enregistrés dans le journal d'audit.</p>
      {adjustment.isSuccess && <p role="status" className="text-sm text-emerald-400">Ajustement enregistré.</p>}
      {adjustment.isError && <p role="alert" className="text-sm text-red-400">Ajustement impossible. Vérifiez la limite autorisée et réessayez.</p>}
      <div className="space-y-3 border-t border-white/10 pt-4">
        <h4 className="font-semibold text-white">Progression automatique</h4>
        {schedule.isLoading ? <p className="text-sm text-stone">Chargement de la progression…</p> : schedule.isError
          ? <p role="alert" className="text-sm text-red-400">Impossible de charger la progression.</p>
          : schedule.data?.schedule && (
            <p className="text-sm text-stone">
              Objectif initial : {schedule.data.schedule.target} · Ajouté : {schedule.data.schedule.added} / {schedule.data.schedule.amount} · Fin : {new Date(schedule.data.schedule.endsAt).toLocaleString('fr-MA')}
            </p>
          )}
        {nextViewAt && <p className="text-xs text-stone">Prochaine vue prévue vers : {nextViewAt.toLocaleString('fr-MA')}</p>}
        <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); if (validPlan && stats.data) { cancel.reset(); plan.mutate(); } }}>
          <input aria-label="Total de vues visé" type="number" min="1" max="2147483647" step="1" required value={target} onChange={(event) => setTarget(event.target.value)} placeholder="Total de vues visé" className="rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-sm text-white" />
          <label className="flex items-center gap-2 text-sm text-stone">Durée (heures)
            <input aria-label="Durée en heures" type="number" min="1" max="8760" step="1" required value={durationHours} onChange={(event) => setDurationHours(event.target.value)} className="w-24 rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-sm text-white" />
          </label>
          <button type="submit" disabled={busy || !stats.data || schedule.isLoading || schedule.isError || !validPlan} className="rounded-xl border border-amber-400/40 px-4 py-2 text-sm text-white disabled:opacity-50">Programmer</button>
          {schedule.data?.schedule && <button type="button" disabled={busy} onClick={() => { plan.reset(); cancel.mutate(); }} className="rounded-xl border border-white/10 px-4 py-2 text-sm text-white disabled:opacity-50">Arrêter la progression</button>}
        </form>
        <p className="text-xs text-stone">Les ajouts sont répartis sur la durée et arrondis à la vue entière : la première vue peut prendre du temps. Les nouvelles vues réelles s'y ajoutent et peuvent dépasser l'objectif. Une nouvelle programmation remplace l'ancienne.</p>
        {(plan.isSuccess || cancel.isSuccess) && <p role="status" className="text-sm text-emerald-400">{cancel.isSuccess && !plan.isSuccess ? 'Progression arrêtée.' : 'Progression programmée.'}</p>}
        {(plan.isError || cancel.isError) && <p role="alert" className="text-sm text-red-400">Action impossible. Vérifiez l'objectif et la durée, puis réessayez.</p>}
      </div>
    </div>
  );
}

type Fact = { label: string; value: string; Icon: LucideIcon };

const present = (value: unknown) => value != null && String(value).trim() !== '' && value !== '-';

function factGroups(data: any): { title: string; facts: Fact[] }[] {
  const fact = (label: string, value: unknown, Icon: LucideIcon, format?: (value: any) => string): Fact | null =>
    present(value) ? { label, value: format ? format(value) : String(value), Icon } : null;
  const groups = [
    { title: 'Véhicule', facts: [fact('Marque', data.brand, Tag), fact('Modèle', data.model, Car), fact('Année', data.year, CalendarDays), fact('Kilométrage', data.mileage, Gauge, (km: number) => `${Number(km).toLocaleString('fr-MA')} km`)] },
    { title: 'Motorisation', facts: [fact('Carburant', data.fuel, Fuel), fact('Boîte de vitesses', data.transmission, Settings2)] },
    { title: 'Annonce', facts: [
      fact('Catégorie', [data.category, data.subcategory].filter(present).join(' · '), Layers),
      fact('Ville', data.city, MapPin),
      fact('Référence', `#${data.id}`, Hash),
      fact('Publiée le', data.createdAt, Clock, (date: string) => new Date(date).toLocaleDateString('fr-MA', { day: 'numeric', month: 'long', year: 'numeric' }))
    ] }
  ];
  return groups.map((group) => ({ ...group, facts: group.facts.filter(Boolean) as Fact[] })).filter((group) => group.facts.length > 0);
}

function StatusPill({ status }: { status: string }) {
  const tone = status === 'sold' ? 'bg-neutral-400' : status === 'reserved' ? 'bg-amber-400' : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]';
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-white">
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${tone}`} />{statusLabels[status] ?? status}
    </span>
  );
}

function Description({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 520;
  return (
    <div>
      <p translate="no" className={`whitespace-pre-line leading-relaxed text-stone/90 ${long && !open ? 'line-clamp-6' : ''}`}>{text}</p>
      {long && <button type="button" onClick={() => setOpen((value) => !value)} className="mt-2 text-sm font-semibold text-ember">{open ? 'Réduire' : 'Lire la suite'}</button>}
    </div>
  );
}

export function ListingDetailPage() {
  const { id } = useParams();
  const isAdmin = useAuthStore((state) => state.user?.role === 'ADMIN');
  const canContact = useCanContact();
  const { goBack } = useGoBack('/catalog');
  const [activeImage, setActiveImage] = useState(0);
  const { data, isLoading, isError } = useQuery({ queryKey: ['listing', id], queryFn: () => getListing(Number(id)), staleTime: 0 });
  useEffect(() => {
    if (data?.title) setPageMeta(`${data.title}${data.city ? ` - ${data.city}` : ''}`, `${data.title}${data.city ? ` à ${data.city}` : ''} — annonce sur SpeedShift`);
  }, [data?.title, data?.city]);
  useEffect(() => {
    if (!data?.id) return;
    trackPageView(window.location.pathname + window.location.search);
    trackViewListing(data);
    // Une seule fois par annonce affichée.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.id]);

  if (isLoading || !data) {
    if (isError) return <ErrorPanel />;
    return <DetailSkeleton />;
  }

  const images = getListingImages(data.imageUrl);
  const selectedIndex = Math.min(activeImage, Math.max(images.length - 1, 0));
  const selectedImage = images[selectedIndex];
  const showImage = (index: number) => setActiveImage((index + images.length) % images.length);
  const status = String(data.status).toLowerCase();
  const sold = status === 'sold';
  const whatsapp = buildWhatsAppUrl(data.sellerPhone, data);
  const groups = factGroups(data);
  const keyFacts = [
    present(data.year) && { label: 'Année', value: String(data.year), Icon: CalendarDays },
    present(data.mileage) && { label: 'Kilométrage', value: `${Number(data.mileage).toLocaleString('fr-MA')} km`, Icon: Gauge },
    present(data.fuel) && { label: 'Carburant', value: String(data.fuel), Icon: Fuel },
    present(data.transmission) && { label: 'Boîte', value: String(data.transmission), Icon: Settings2 }
  ].filter(Boolean) as Fact[];
  const ago = timeAgo(data.createdAt);
  const sellerInitials = String(data.sellerName ?? '?').split(/\s+/).map((part: string) => part[0]).join('').slice(0, 2).toUpperCase();
  const rating = Number(data.sellerRating);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={goBack} className="press group inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-stone hover:text-white">
          <ArrowLeft size={16} className="transition-transform duration-300 group-hover:-translate-x-0.5" /> Retour
        </button>
        <nav aria-label="Fil d’Ariane" className="flex min-w-0 items-center gap-1.5 text-xs text-stone">
          <Link to="/catalog" className="hover:text-white">Catalogue</Link>
          {data.category && <><ChevronRight size={12} aria-hidden="true" /><Link to={`/catalog?category=${encodeURIComponent(data.category)}`} className="truncate hover:text-white">{data.category}</Link></>}
          <ChevronRight size={12} aria-hidden="true" /><span className="tabular text-stone/70">Réf. #{data.id}</span>
        </nav>
      </div>

      <div className="listing-detail-grid">
        <div className="ld-gallery min-w-0 space-y-3">
          <section
            className="gallery-stage rounded-[24px] border border-white/10"
            aria-roledescription="galerie"
            aria-label={images.length > 1 ? `Photo ${selectedIndex + 1} sur ${images.length}` : 'Photo'}
            tabIndex={images.length > 1 ? 0 : undefined}
            onKeyDown={(event) => {
              if (images.length < 2) return;
              if (event.key === 'ArrowRight') { event.preventDefault(); showImage(selectedIndex + 1); }
              if (event.key === 'ArrowLeft') { event.preventDefault(); showImage(selectedIndex - 1); }
            }}
          >
            {selectedImage && <div className="gallery-stage__backdrop" aria-hidden="true" style={{ backgroundImage: `url("${thumbUrl(selectedImage)}")` }} />}
            {data.urgent && <span className="urgent-badge absolute left-4 top-4 z-10"><Siren size={12} aria-hidden="true" /> Urgent</span>}
            {selectedImage ? (
              <AnimatePresence initial={false} mode="popLayout">
                <motion.div
                  key={selectedIndex}
                  initial={{ opacity: 0, scale: 1.02 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  drag={images.length > 1 ? 'x' : false}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.18}
                  onDragEnd={(_, info) => {
                    if (info.offset.x < -60) showImage(selectedIndex + 1);
                    else if (info.offset.x > 60) showImage(selectedIndex - 1);
                  }}
                  className="touch-pan-y"
                >
                  <LoadingImage src={assetUrl(selectedImage)} alt={data.title} className="mx-auto aspect-[4/3] w-full max-w-[720px] drop-shadow-[0_24px_40px_rgba(0,0,0,0.55)]" />
                </motion.div>
              </AnimatePresence>
            ) : <div className="flex aspect-[4/3] items-center justify-center text-stone">Aucune photo disponible</div>}
            {images.length > 1 && (
              <>
                <button type="button" onClick={() => showImage(selectedIndex - 1)} aria-label="Photo précédente" className="press absolute left-3 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/45 p-2.5 text-white backdrop-blur-md hover:bg-black/65"><ChevronLeft size={20} /></button>
                <button type="button" onClick={() => showImage(selectedIndex + 1)} aria-label="Photo suivante" className="press absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/45 p-2.5 text-white backdrop-blur-md hover:bg-black/65"><ChevronRight size={20} /></button>
                <span className="tabular absolute bottom-3 right-3 z-10 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-md" aria-hidden="true">{selectedIndex + 1} / {images.length}</span>
              </>
            )}
          </section>
          {images.length > 1 && (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {images.map((image, index) => (
                <button key={image.slice(0, 80) + index} type="button" onClick={() => setActiveImage(index)} aria-label={`Afficher la photo ${index + 1}`} aria-pressed={index === selectedIndex} className={`press shrink-0 overflow-hidden rounded-xl border-2 transition-[opacity,border-color] ${index === selectedIndex ? 'border-ember opacity-100' : 'border-transparent opacity-60 hover:opacity-100'}`}>
                  <LoadingImage src={thumbUrl(image)} alt="" className="h-16 w-16 sm:h-20 sm:w-20" />
                </button>
              ))}
            </div>
          )}
        </div>

        <aside className="ld-summary space-y-4">
          <section className="surface-card space-y-5 p-5 sm:p-6" aria-labelledby="listing-title">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-ember">{[data.category, data.subcategory].filter(present).join(' · ')}</p>
              <h1 id="listing-title" translate="no" className="break-words text-2xl font-bold leading-tight text-white sm:text-3xl">{data.title}</h1>
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill status={status} />
                {data.availability && <AvailabilityBadge value={data.availability} />}
                {data.urgent && <span className="urgent-badge"><Siren size={12} aria-hidden="true" /> Urgent</span>}
              </div>
            </div>
            <div>
              <PriceDrop price={data.price} previous={data.previousPrice} size="lg" />
              <div className="tabular text-4xl font-bold tracking-tight text-white">{formatPrice(data.price)}</div>
            </div>
            {keyFacts.length > 0 && (
              <dl className="grid grid-cols-2 gap-2">
                {keyFacts.map(({ label, value, Icon }) => (
                  <div key={label} className="ld-fact">
                    <Icon size={16} className="shrink-0 text-ember" aria-hidden="true" />
                    <div className="min-w-0"><dt className="text-[11px] text-stone">{label}</dt><dd className="truncate text-sm font-semibold text-white">{value}</dd></div>
                  </div>
                ))}
              </dl>
            )}
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-stone">
              {data.city && <span className="inline-flex items-center gap-1.5"><MapPin size={14} aria-hidden="true" />{data.city}</span>}
              {ago && <span className="inline-flex items-center gap-1.5"><Clock size={14} aria-hidden="true" />Publiée {ago}</span>}
            </p>
            <div className="space-y-2.5">
              {sold ? (
                <p className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center text-sm text-stone">Ce véhicule a été vendu.</p>
              ) : !canContact ? (
                <LoginToContact className="press btn-accent flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold" label="Se connecter pour contacter le vendeur" />
              ) : (<>
                {whatsapp && (
                  <a href={whatsapp} target="_blank" rel="noopener noreferrer" onClick={() => recordListingEvent(data.id, 'WHATSAPP')} className="press flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-3 text-sm font-bold text-white shadow-[0_10px_24px_-12px_rgba(37,211,102,0.9)] hover:brightness-105">
                    <MessageCircle size={17} aria-hidden="true" /> Contacter sur WhatsApp
                  </a>
                )}
                {data.sellerPhone && (
                  <a href={`tel:${data.sellerPhone}`} onClick={() => recordListingEvent(data.id, 'CALL')} className="press btn-accent flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold">
                    <Phone size={17} aria-hidden="true" /> Appeler le vendeur
                  </a>
                )}
                <div className="ld-contact-secondary"><ContactSellerButton listingId={data.id} /></div>
                {data.sellerId != null && <div className="ld-contact-secondary"><MakeOfferButton listingId={data.id} price={data.price} /></div>}
              </>)}
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-white/5 pt-4">
              <CompareToggle listingId={data.id} />
              <ReportButton listingId={data.id} />
            </div>
          </section>

          <section className="surface-card space-y-4 p-5" aria-labelledby="seller-title">
            <h2 id="seller-title" className="text-xs font-semibold uppercase tracking-[0.18em] text-stone">Vendeur</h2>
            {(() => {
              const profile = (
                <>
                  <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-ember to-amber-500 text-base font-bold text-white">{sellerInitials}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-white">{data.sellerName ?? 'Vendeur'}</p>
                    {Number.isFinite(rating) && rating > 0 && <p className="inline-flex items-center gap-1 text-sm text-stone"><Star size={14} className="fill-current text-yellow-400" aria-hidden="true" /> {rating.toFixed(1)} / 5</p>}
                    {data.storeId && !(Number.isFinite(rating) && rating > 0) && <p className="text-xs text-stone">Voir toutes ses annonces</p>}
                  </div>
                </>
              );
              // Pro et Pro+ : le profil ouvre la boutique du vendeur.
              return data.storeId
                ? <Link to={`/boutique/${data.storeId}`} className="seller-profile-link" aria-label={`Boutique de ${data.sellerName ?? 'ce vendeur'}`}>{profile}<ChevronRight size={18} className="shrink-0 text-stone" aria-hidden="true" /></Link>
                : <div className="flex items-center gap-3">{profile}</div>;
            })()}
            <div className="flex flex-wrap gap-2">
              {data.sellerCertified && <CertifiedBadge />}
              {data.storeId && <StoreBadge />}
            </div>
            {data.storeId && <Link to={`/boutique/${data.storeId}`} className="press flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/5"><Store size={16} aria-hidden="true" /> Voir la boutique</Link>}
          </section>
        </aside>

        <div className="ld-details min-w-0 space-y-6">
          {isAdmin && <AdminListingPanel id={data.id} />}
          {groups.length > 0 && (
            <section className="surface-card p-5 sm:p-6" aria-labelledby="specs-title">
              <h2 id="specs-title" className="text-lg font-semibold text-white">Caractéristiques</h2>
              <div className="mt-4 grid gap-6 md:grid-cols-2">
                {groups.map((group) => (
                  <div key={group.title} className={group.title === 'Annonce' ? 'md:col-span-2' : ''}>
                    <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-stone/70">{group.title}</h3>
                    <dl className={`ld-spec-list ${group.title === 'Annonce' ? 'md:grid-cols-2' : ''}`}>
                      {group.facts.map(({ label, value, Icon }) => (
                        <div key={label} className="ld-spec-row">
                          <dt className="flex items-center gap-2 text-sm text-stone"><Icon size={15} aria-hidden="true" />{label}</dt>
                          <dd className="text-right text-sm font-semibold text-white">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            </section>
          )}

          {data.description?.trim() && (
            <section className="surface-card p-5 sm:p-6" aria-labelledby="description-title">
              <h2 id="description-title" className="mb-3 text-lg font-semibold text-white">Description</h2>
              <Description text={data.description.trim()} />
            </section>
          )}

          <section className="ld-safety" aria-labelledby="safety-title">
            <ShieldCheck size={22} className="shrink-0 text-emerald-400" aria-hidden="true" />
            <div className="space-y-1">
              <h2 id="safety-title" className="font-semibold text-white">Achetez en toute sécurité</h2>
              <p className="text-sm text-stone">Voyez le véhicule avant tout paiement, vérifiez la carte grise et ne versez jamais d’acompte à distance.</p>
              <Link to="/safety" className="text-sm font-semibold text-emerald-400 hover:underline">Nos conseils de sécurité</Link>
            </div>
          </section>

          <section className="surface-card p-5 sm:p-6" aria-label="Partager l’annonce">
            <ShareButtons listingId={data.id} title={data.title} price={data.price} city={data.city} />
          </section>
          {data.sellerId != null && <SellerReviews sellerId={data.sellerId} />}
        </div>
      </div>
      {data.sellerId != null && data.sellerSubscription && (
        <SellerMoreListings sellerId={data.sellerId} listingId={data.id} sellerName={data.sellerName} storeId={data.storeId} />
      )}
      <SimilarListings listingId={data.id} />
    </div>
  );
}

function SimilarListings({ listingId }: { listingId: number }) {
  const { data: items = [] } = useQuery({ queryKey: ['similar-listings', listingId], queryFn: () => getSimilarListings(listingId), staleTime: 5 * 60000 });
  if (items.length === 0) return null;
  return (
    <section className="seller-more" aria-labelledby="similar-title">
      <h2 id="similar-title" className="seller-more__title">Annonces similaires</h2>
      <div className="seller-more__rail">
        {items.map((listing, index) => <div key={listing.id} className="seller-more__item"><ListingCard listing={listing} compact index={index} /></div>)}
      </div>
    </section>
  );
}

/** Autres annonces d'un vendeur abonné (Premium, Pro, Pro+), en bas de chacune de ses annonces. */
function SellerMoreListings({ sellerId, listingId, sellerName, storeId }: { sellerId: number; listingId: number; sellerName?: string | null; storeId?: number | null }) {
  const query = useQuery({ queryKey: ['seller-listings', sellerId, listingId], queryFn: () => getSubscriberListings(sellerId, listingId, 12), staleTime: 60000 });
  const items = query.data ?? [];
  if (!query.isSuccess || items.length === 0) return null;
  return (
    <section className="seller-more" aria-labelledby="seller-more-title">
      <div className="seller-more__head">
        <div className="min-w-0">
          <h2 id="seller-more-title" className="seller-more__title">Autres annonces de {sellerName ?? 'ce vendeur'}</h2>
          <p className="text-sm text-stone">{items.length} annonce{items.length > 1 ? 's' : ''} en ligne</p>
        </div>
        {storeId && <Link to={`/boutique/${storeId}`} className="seller-more__link"><Store size={15} aria-hidden="true" /> Voir la boutique</Link>}
      </div>
      <div className="seller-more__rail">
        {items.map((listing, index) => (
          <motion.div key={listing.id} className="seller-more__item" initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.35, delay: Math.min(index, 6) * 0.05, ease: [0.22, 1, 0.36, 1] }}>
            <ListingCard listing={listing} compact index={index} />
          </motion.div>
        ))}
      </div>
    </section>
  );
}
