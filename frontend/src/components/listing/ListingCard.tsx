import { memo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, CalendarDays, Clock, Gift, Heart, MapPin, ShieldCheck, Siren, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { thumbUrl } from '../../services/api';
import { trackFavorite } from '../../lib/analytics';
import { useAuthStore } from '../../store/authStore';
import { useFavoritesStore } from '../../store/favoritesStore';
import { PriceDrop } from '../../alerts';
import { useT } from '../../lib/i18n';
import { LoadingImage } from '../../LoadingImage';
import { rememberOpenedListing } from '../../hooks/useScrollRestoration';
import { availabilityOptions, formatPrice, getListingImages, timeAgo } from '../../lib/listingUtils';
import { GIFT_PRICE_LIMIT, isFestiveSeason } from '../../lib/festive';
import { SnowCap } from '../Festive';

export function CertifiedBadge() {
  return <span className="certified-badge inline-flex w-fit items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold"><ShieldCheck size={13} aria-hidden="true" /> Certifié SpeedShift</span>;
}

export function StoreBadge() {
  return <span className="inline-flex w-fit items-center gap-1 rounded-full bg-amber-500 px-2 py-1 text-[10px] font-semibold text-black"><ShieldCheck size={13} aria-hidden="true" /> Boutique certifiée</span>;
}

export function VehicleCategoryIcon({ type }: { type: 'moto' | 'quad' | 'jet' | 'buggy' }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {type === 'jet' ? (
        <><path d="M3 16h18l-3 3H7l-4-3Zm5 0 4-6h4l3 6M12 10l-2-3h3" /><path d="M3 21h18" /></>
      ) : (
        <>
          <circle cx="6" cy="17" r="3" /><circle cx="18" cy="17" r="3" />
          {type === 'moto' && <><path d="m6 17 4-6 3 6H6m7 0 3-7h2l-2 7h2M8 10h3m5-2h2" /></>}
          {type === 'quad' && <><path d="M4 14 6 10h5l2 3h4l3 2M8 14h8m-5-4 2-3h2" /></>}
          {type === 'buggy' && <><path d="M3 14h18l-2-4h-3l-2-4H9L6 10l-3 4Zm4-4h9M9 6l1 4m4-4 2 4" /></>}
        </>
      )}
    </svg>
  );
}

export const ListingCard = memo(function ListingCard({ listing, compact = false, index = 0 }: { listing: any; compact?: boolean; index?: number }) {
  const t = useT();
  const [activeImage, setActiveImage] = useState(0);
  const [popKey, setPopKey] = useState(0);
  const userKey = useAuthStore((state) => state.user?.email) ?? 'guest';
  const liked = useFavoritesStore((state) => (state.byUser[userKey] ?? []).includes(listing.id));
  const toggleFavorite = useFavoritesStore((state) => state.toggle);
  const status = String(listing.status ?? '').toLowerCase();
  const isPart = listing.category === 'Pièces & Accessoires';
  const festive = isFestiveSeason();
  const giftIdea = festive && isPart && Number(listing.price) > 0 && Number(listing.price) <= GIFT_PRICE_LIMIT;
  const images = getListingImages(listing.imageUrl);
  const imageIndex = images.length > 0 ? activeImage % images.length : 0;
  const dotStart = Math.max(0, Math.min(imageIndex - 3, images.length - 7));
  const heading = listing.title || [listing.brand, listing.model].filter(Boolean).join(' ');
  const ago = timeAgo(listing.createdAt);
  const chips = [
    listing.mileage ? `${listing.mileage.toLocaleString()} km` : null,
    listing.year ? String(listing.year) : null,
    listing.fuel,
    listing.transmission
  ].filter(Boolean) as string[];

  return (
    <motion.div
      initial={{ opacity: 0, y: 24, scale: 0.98 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1], delay: (index % 4) * 0.06 }}
      className={`h-full${compact ? ' listing-card--compact' : ''}`}
      data-listing-id={listing.id}
      onClickCapture={() => rememberOpenedListing(listing.id)}
    >
      <div className={`listing-card group flex h-full flex-col overflow-hidden border bg-[#121416] ${listing.sellerPremium ? 'border-amber-400/50' : 'border-white/10'}`}>
        <div className="listing-card__media relative overflow-hidden">
          {festive && <SnowCap seed={listing.id} variant="card" />}
          {images.length > 0 ? (
            <div
              className="listing-gallery"
              tabIndex={images.length > 1 ? 0 : undefined}
              role={images.length > 1 ? 'region' : undefined}
              aria-label={images.length > 1 ? `Photos de ${heading} : ${imageIndex + 1} sur ${images.length}` : undefined}
              onScroll={(event) => {
                const container = event.currentTarget;
                const first = container.firstElementChild;
                if (first) setActiveImage(Math.min(images.length - 1, Math.round(Math.abs(first.getBoundingClientRect().left - container.getBoundingClientRect().left) / container.clientWidth)));
              }}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                event.preventDefault();
                event.currentTarget.scrollBy({ left: event.key === 'ArrowRight' ? event.currentTarget.clientWidth : -event.currentTarget.clientWidth, behavior: 'smooth' });
              }}
            >
              {images.map((image, index) => (
                <Link key={`${image.slice(0, 80)}-${index}`} to={`/listing/${listing.id}`} className="listing-gallery__slide" draggable={false}>
                  <LoadingImage src={thumbUrl(image)} alt={`${heading} — ${index + 1} / ${images.length}`} loading="lazy" className={`aspect-square w-full ${status === 'sold' ? 'opacity-60' : ''}`} imageClassName={status === 'sold' ? 'grayscale' : ''} />
                </Link>
              ))}
            </div>
          ) : <Link to={`/listing/${listing.id}`} aria-label={heading} className="block aspect-square bg-black/20" />}
          {images.length > 1 && (
            <div className="listing-gallery__dots" aria-hidden="true">
              {images.slice(dotStart, dotStart + 7).map((image, index) => (
                <span key={`${image.slice(0, 80)}-${index + dotStart}`} className={index + dotStart === imageIndex ? 'is-active' : ''} />
              ))}
            </div>
          )}
          {compact && listing.sellerCertified && <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2 py-1 text-[10px] font-semibold text-white"><ShieldCheck size={13} /> Certifié</span>}
          {giftIdea && <span className={`gift-badge absolute ${compact ? 'left-2' : 'left-3'} ${listing.urgent ? (compact ? 'bottom-9' : 'bottom-11') : (compact ? 'bottom-2' : 'bottom-3')}`}><Gift size={12} aria-hidden="true" /> Idée cadeau</span>}
          {listing.urgent && <span className={`urgent-badge absolute ${compact ? 'bottom-2 left-2' : 'bottom-3 left-3'}`}><Siren size={12} aria-hidden="true" /> Urgent</span>}
          {listing.sellerPremium && <span role="img" aria-label={t('Annonce mise en avant')} title={t('Annonce mise en avant')} className="absolute bottom-2 right-2 rounded-full bg-black/70 p-1 text-amber-400"><Star size={12} className="fill-current" aria-hidden="true" /></span>}
          {!compact && (!isPart || status === 'sold' || status === 'reserved') && (
            <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md"><span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${status === 'sold' ? 'bg-neutral-400' : status === 'reserved' ? 'bg-amber-400' : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'}`} />{status === 'sold' ? 'Vendu' : status === 'reserved' ? 'Réservé' : 'Disponible'}</span>
          )}
          <button
            type="button"
            aria-label={liked ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            aria-pressed={liked}
            onClick={() => { if (!liked) setPopKey((value) => value + 1); trackFavorite(listing.id, !liked); toggleFavorite(userKey, listing.id); }}
            className="press absolute right-3 top-3 rounded-full bg-black/40 p-2 text-white backdrop-blur-md hover:bg-black/60"
          >
            <Heart key={popKey} size={18} className={`${liked ? 'fill-ember text-ember' : ''}${popKey > 0 && liked ? ' heart-pop' : ''}`} />
          </button>
        </div>
        <Link to={`/listing/${listing.id}`} className={`flex flex-1 flex-col gap-2 p-3 sm:p-4${compact ? ' listing-card__content' : ''}`}>
          <h3 translate="no" className={`line-clamp-1 font-semibold text-white ${compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'}`}>{heading}</h3>
          <span className="text-[11px] tracking-wide text-stone/60">Réf. #{listing.id}</span>
          {!compact && listing.sellerCertified && <CertifiedBadge />}
          {listing.storeId && <StoreBadge />}
          {listing.availability && <AvailabilityBadge value={listing.availability} className="self-start" />}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone/80 sm:text-sm">
            {compact && listing.year && <span className="inline-flex items-center gap-1"><CalendarDays size={13} />{listing.year}</span>}
            {listing.city && <span className="inline-flex items-center gap-1"><MapPin size={compact ? 13 : 14} />{listing.city}</span>}
            {!compact && ago && <span className="inline-flex items-center gap-1"><Clock size={14} />{ago}</span>}
          </div>
          <PriceDrop price={listing.price} previous={listing.previousPrice} />
          <div className={`tabular font-bold tracking-tight text-white ${compact ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'}`}>{formatPrice(listing.price)}</div>
          {!compact && chips.length > 0 && (
            <div className="mt-auto flex flex-wrap gap-1.5 border-t border-white/5 pt-3">
              {chips.map((chip) => <span key={chip} className="rounded-full bg-white/5 px-2.5 py-1 text-[11px] font-medium text-stone">{chip}</span>)}
            </div>
          )}
        </Link>
      </div>
    </motion.div>
  );
});

export function AvailabilityBadge({ value, className = '' }: { value?: string | null; className?: string }) {
  const option = availabilityOptions.find((item) => item.value === value);
  if (!option) return null;
  return <span className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold text-white ${option.style} ${className}`}>{option.label}</span>;
}
