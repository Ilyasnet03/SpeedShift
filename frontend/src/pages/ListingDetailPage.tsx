import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ChevronLeft, ChevronRight, MapPin, Star } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { addAdminListingViews, assetUrl, cancelAdminViewSchedule, getAdminListingStats, getAdminViewSchedule, getListing, recordListingEvent, setAdminListingBoost, setAdminViewSchedule, thumbUrl } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { setPageMeta } from '../lib/seo';
import { LoadingImage } from '../LoadingImage';
import { SubscriptionBadge } from '../lib/subscriptionOffers';
import { CompareToggle, ContactSellerButton, ReportButton, SellerReviews, ShareButtons } from '../features';
import { buildWhatsAppUrl, formatPrice, getListingImages, statusLabels } from '../lib/listingUtils';
import { ErrorPanel } from '../components/StatusPanels';
import { DetailSkeleton } from '../components/Skeletons';
import { AvailabilityBadge, CertifiedBadge, StoreBadge } from '../components/listing/ListingCard';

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

export function ListingDetailPage() {
  const { id } = useParams();
  const isAdmin = useAuthStore((state) => state.user?.role === 'ADMIN');
  const navigate = useNavigate();
  const [activeImage, setActiveImage] = useState(0);
  const { data, isLoading, isError } = useQuery({ queryKey: ['listing', id], queryFn: () => getListing(Number(id)), staleTime: 0 });
  useEffect(() => {
    if (data?.title) setPageMeta(`${data.title}${data.city ? ` - ${data.city}` : ''}`, `${data.title}${data.city ? ` à ${data.city}` : ''} — annonce sur SpeedShift`);
  }, [data?.title, data?.city]);

  if (isLoading || !data) {
    if (isError) return <ErrorPanel />;
    return <DetailSkeleton />;
  }

  const images = getListingImages(data.imageUrl);
  const selectedIndex = Math.min(activeImage, Math.max(images.length - 1, 0));
  const selectedImage = images[selectedIndex];
  const showImage = (index: number) => setActiveImage((index + images.length) % images.length);

  return (
    <div className="space-y-8">
      <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/catalog'))} className="press group inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-stone hover:text-white">
        <ArrowLeft size={16} className="transition-transform duration-300 group-hover:-translate-x-0.5" /> Retour
      </button>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="tabular font-display text-4xl uppercase tracking-tight text-ember sm:text-5xl">{formatPrice(data.price)}</div>
        {data.availability && <AvailabilityBadge value={data.availability} />}
      </div>
      {isAdmin && <AdminListingPanel id={data.id} />}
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
              <LoadingImage src={assetUrl(selectedImage)} alt={data.title} className="mx-auto aspect-square w-full max-w-[560px] drop-shadow-[0_24px_40px_rgba(0,0,0,0.55)]" />
            </motion.div>
          </AnimatePresence>
        ) : <div className="flex aspect-square items-center justify-center text-stone">Aucune photo disponible</div>}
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
              <LoadingImage src={thumbUrl(image)} alt="" className="h-20 w-20" />
            </button>
          ))}
        </div>
      )}

      <section className="grid gap-6 lg:grid-cols-[1.4fr_0.6fr]">
        <div className="surface-card space-y-6 p-5 sm:p-6">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-[10px] uppercase tracking-[0.26em] text-ember">{data.category}</div>
              <h1 className="mt-2 break-words text-3xl uppercase text-white sm:text-5xl">{data.title}</h1>
              <p className="mt-2 text-xs tracking-wide text-stone/60">Réf. #{data.id}</p>
            </div>
            <div className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone">{statusLabels[String(data.status).toLowerCase()] ?? data.status}</div>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-stone/80">
            <span className="flex items-center gap-2"><MapPin size={16} /> {data.city}</span>
            {data.year ? <span>{data.year}</span> : null}
            {data.mileage != null ? <span>{`${data.mileage.toLocaleString()} km`}</span> : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Object.entries(data.specs).filter(([, value]) => value != null && String(value).trim() !== '' && value !== '-').map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-white/10 bg-[#0d0f10] p-3 transition-colors hover:border-white/20">
                <div className="text-[10px] uppercase tracking-[0.22em] text-stone/70">{label}</div>
                <div className="mt-2 text-lg text-white">{String(value)}</div>
              </div>
            ))}
          </div>

          {data.description?.trim() && (
            <div className="space-y-2">
              <h3 className="font-display text-3xl uppercase text-white">Description</h3>
              <p className="max-w-3xl text-stone/85">{data.description}</p>
            </div>
          )}

          {data.features?.length > 0 && (
            <div>
              <h3 className="font-display text-3xl uppercase text-white">Équipements</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {data.features.map((feature: string) => (
                  <span key={feature} className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs uppercase tracking-[0.2em] text-stone">{feature}</span>
                ))}
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-5 rounded-[28px] border border-white/10 bg-[#121416] p-6">
          <div className="rounded-2xl border border-white/10 bg-[#0d0f10] p-4">
            <div className="flex items-center justify-between text-sm text-stone/80">
              <span>Vendeur</span>
              <span className="flex flex-wrap items-center justify-end gap-2 text-white">{data.sellerName} {data.sellerCertified && <CertifiedBadge />}</span>
            </div>
            {data.sellerSubscription && <div className="mt-3"><SubscriptionBadge plan={data.sellerSubscription} /></div>}
            {data.storeId && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <StoreBadge />
                <Link to={`/boutique/${data.storeId}`} className="rounded-full border border-amber-400/50 px-4 py-2 text-sm text-amber-300">Voir la boutique</Link>
              </div>
            )}
            <div className="mt-4 flex items-center justify-between text-sm text-stone/80">
              <span>Note</span>
              <span className="inline-flex items-center gap-1 text-white"><Star size={14} className="fill-current text-yellow-400" /> {data.sellerRating}</span>
            </div>
          </div>
          <div className="space-y-3">
            {String(data.status).toLowerCase() === 'sold' ? (
              <p className="rounded-2xl border border-white/10 bg-[#0d0f10] p-4 text-center text-sm text-stone">Cette annonce est vendue.</p>
            ) : (<>
            {buildWhatsAppUrl(data.sellerPhone, data) && (
              <a href={buildWhatsAppUrl(data.sellerPhone, data)!} target="_blank" rel="noopener noreferrer" onClick={() => recordListingEvent(data.id, 'WHATSAPP')} className="block w-full rounded-full bg-[#25D366] px-4 py-3 text-center text-sm font-medium text-white">Contacter sur WhatsApp</a>
            )}
            {data.sellerPhone && (
              <a href={`tel:${data.sellerPhone}`} onClick={() => recordListingEvent(data.id, 'CALL')} className="block w-full rounded-full bg-ember px-4 py-3 text-center text-sm font-medium text-white">Appeler le vendeur</a>
            )}
            <ContactSellerButton listingId={data.id} />
            </>)}
            <p className="text-center text-xs text-stone/70">Contactez le vendeur pour discuter de cette annonce.</p>
            <div className="flex items-center justify-between gap-2">
              <CompareToggle listingId={data.id} />
              <ReportButton listingId={data.id} />
            </div>
          </div>
        </aside>
      </section>

      <div className="rounded-[28px] border border-white/10 bg-[#121416] p-6">
        <ShareButtons listingId={data.id} title={data.title} />
      </div>
      {data.sellerId != null && <SellerReviews sellerId={data.sellerId} />}
    </div>
  );
}
