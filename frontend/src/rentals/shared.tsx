import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CalendarDays, CarFront, ChevronLeft, ChevronRight, Fuel, ImageOff, Mail, MapPin, Phone, Settings2, Tag, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { assetUrl, thumbUrl, trackRentalEvent, type RentalAgency, type RentalVehicle } from '../services/api';
import { whatsappUrl } from '../lib/whatsapp';
import { AgencyBadge } from '../lib/agencyPlans';
import { LoadingImage } from '../LoadingImage';
import { Contours } from './RouteMap';
import { LoginToContact, useCanContact } from '../components/LoginToContact';
import { DEMO_PHOTO_CREDITS, isDemoAgency } from './demoAgencies';

export const EASE = [0.22, 1, 0.36, 1] as const;
export const RENTAL_CATEGORIES = ['Citadine', 'Berline', 'SUV', 'Utilitaire', 'Autre'];
export const RENTAL_STATUS: Record<RentalVehicle['status'], string> = { ACTIVE: 'Disponible', RENTED: 'Loué', PAUSED: 'En pause' };

export const dh = (value: number) => new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 2 }).format(value);
export const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Une erreur est survenue. Réessayez.');

const DAY = 86400000;
/** Nombre de jours de location (au moins 1) entre deux dates « AAAA-MM-JJ ». */
export function rentalDays(start: string, end: string) {
  if (!start || !end) return 0;
  const diff = Math.round((new Date(end).getTime() - new Date(start).getTime()) / DAY);
  return diff < 0 ? -1 : Math.max(1, diff);
}

const todayIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** Message WhatsApp prérempli pour une demande de location. */
export function rentalMessage(vehicle: RentalVehicle, start = '', end = '') {
  const days = rentalDays(start, end);
  const lines = [
    `Bonjour ${vehicle.agency.name}, je suis intéressé(e) par la location de « ${vehicle.title} » (${vehicle.brand} ${vehicle.model}, ${vehicle.year}) à ${dh(vehicle.dailyPrice)} DH/jour, vue sur SpeedShift.`,
    start && end && days > 0 ? `Du ${start} au ${end} (${days} jour${days > 1 ? 's' : ''}).` : start ? `À partir du ${start}.` : '',
    'Est-il disponible ?'
  ];
  return lines.filter(Boolean).join('\n');
}

export function AgencyLogo({ agency, size = 40 }: { agency: Pick<RentalAgency, 'logo' | 'name'>; size?: number }) {
  const [failed, setFailed] = useState(false);
  const initials = agency.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
  return agency.logo && !failed
    ? <img src={assetUrl(agency.logo)} alt="" onError={() => setFailed(true)} className="rent-logo" style={{ width: size, height: size }} />
    : <span className="rent-logo rent-logo--fallback" style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden="true">{initials || '?'}</span>;
}

export function VehicleCard({ vehicle, index = 0, onOpen, showAgency = true }: { vehicle: RentalVehicle; index?: number; onOpen: (vehicle: RentalVehicle) => void; showAgency?: boolean }) {
  const reduce = useReducedMotion();
  const photo = vehicle.photos[0];
  return (
    <motion.article
      layout={!reduce}
      initial={reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0, transition: { duration: 0.4, delay: Math.min(index, 8) * 0.04, ease: EASE } }}
      exit={reduce ? undefined : { opacity: 0, scale: 0.97, transition: { duration: 0.18 } }}
      className={`rx-card${vehicle.agency.plan === 'PREMIUM' ? ' is-premium' : ''}`}
    >
      <button type="button" className="rx-card__hit" onClick={() => onOpen(vehicle)} aria-label={`Voir ${vehicle.title}, ${dh(vehicle.dailyPrice)} DH par jour`} />
      <div className="rx-card__media">
        {photo
          ? <LoadingImage src={thumbUrl(assetUrl(photo))} alt="" loading="lazy" className="h-full w-full" />
          : <span className="rx-card__noimg"><Contours seed={vehicle.id} rings={6} className="rx-card__noimg-lines" /><CarFront size={26} strokeWidth={1.5} aria-hidden="true" /></span>}
        <span className="rx-card__category">{vehicle.category}</span>
        {isDemoAgency(vehicle.agency)
          ? <span className="rx-card__badge"><DemoBadge /></span>
          : vehicle.agency.plan && <span className="rx-card__badge"><AgencyBadge plan={vehicle.agency.plan} /></span>}
        {vehicle.photos.length > 1 && <span className="rx-card__count">{vehicle.photos.length} photos</span>}
      </div>
      <div className="rx-card__body">
        <div className="rx-card__row">
          <h3 className="rx-card__title">{vehicle.title}</h3>
          <p className="rx-price"><span className="tabular">{dh(vehicle.dailyPrice)}</span><small>DH / jour</small></p>
        </div>
        <ul className="rx-specs" aria-label="Caractéristiques">
          <li><CalendarDays size={13} aria-hidden="true" />{vehicle.year}</li>
          <li><Fuel size={13} aria-hidden="true" />{vehicle.fuel}</li>
          <li><Settings2 size={13} aria-hidden="true" />{vehicle.transmission === 'Automatique' ? 'Automatique' : 'Manuelle'}</li>
        </ul>
        {showAgency && (
          <p className="rx-card__agency">
            <AgencyLogo agency={vehicle.agency} size={20} />
            <span className="truncate">{vehicle.agency.name}</span>
            <span className="rx-card__city">{vehicle.agency.city}</span>
          </p>
        )}
      </div>
    </motion.article>
  );
}

export function VehicleCardSkeleton() {
  return (
    <div className="rx-card rx-card--skeleton" aria-hidden="true">
      <div className="rx-card__media" />
      <div className="rx-card__body"><i /><i /><i /></div>
    </div>
  );
}

/** Fiche détaillée d'un véhicule : galerie, caractéristiques, estimation et contact de l'agence. */
export function VehicleSheet({ vehicle, onClose }: { vehicle: RentalVehicle | null; onClose: () => void }) {
  return createPortal(
    <AnimatePresence>{vehicle && <SheetContent key={vehicle.id} vehicle={vehicle} onClose={onClose} />}</AnimatePresence>,
    document.body
  );
}

function SheetContent({ vehicle, onClose }: { vehicle: RentalVehicle; onClose: () => void }) {
  const reduce = useReducedMotion();
  const [photo, setPhoto] = useState(0);
  const [direction, setDirection] = useState(1);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const closeRef = useRef<HTMLButtonElement>(null);
  const days = rentalDays(start, end);
  const total = days > 0 ? days * vehicle.dailyPrice : 0;
  const message = useMemo(() => rentalMessage(vehicle, start, end), [vehicle, start, end]);
  const wa = whatsappUrl(vehicle.agency.phone, message);
  const canContact = useCanContact();
  const demo = isDemoAgency(vehicle.agency);
  const credit = demo ? DEMO_PHOTO_CREDITS[vehicle.photos[0]] : undefined;
  const photos = vehicle.photos.length ? vehicle.photos : [''];
  const go = (step: number) => { setDirection(step); setPhoto((current) => (current + step + photos.length) % photos.length); };

  useEffect(() => {
    if (!demo) void trackRentalEvent(vehicle.id, 'VIEW');
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') go(1);
      if (event.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); root.style.overflow = overflow; previous?.focus?.(); };
  }, [vehicle.id]);

  return (
    <div className="rent-sheet rentx" role="dialog" aria-modal="true" aria-labelledby={`sheet-title-${vehicle.id}`}>
      <motion.div className="rent-sheet__backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
      <motion.div
        className="rent-sheet__panel"
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 48, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 380, damping: 36 } }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, y: 40, transition: { duration: 0.2, ease: EASE } }}
      >
        <button ref={closeRef} type="button" className="rent-sheet__close" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
        <div className="rent-sheet__gallery">
          <AnimatePresence initial={false} custom={direction} mode="popLayout">
            <motion.div key={photo} className="rent-sheet__photo" custom={direction}
              initial={reduce ? { opacity: 0 } : { opacity: 0, x: direction * 60 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, x: direction * -60 }}
              transition={{ duration: 0.3, ease: EASE }}
              drag={photos.length > 1 && !reduce ? 'x' : false} dragConstraints={{ left: 0, right: 0 }} dragElastic={0.4}
              onDragEnd={(_, info) => { if (info.offset.x < -60) go(1); else if (info.offset.x > 60) go(-1); }}>
              {photos[photo] ? <img src={assetUrl(photos[photo])} alt={`${vehicle.title}, photo ${photo + 1}`} draggable={false} /> : <span className="rent-card__noimg"><ImageOff size={28} aria-hidden="true" /></span>}
            </motion.div>
          </AnimatePresence>
          {photos.length > 1 && <>
            <button type="button" className="rent-sheet__nav is-prev" onClick={() => go(-1)} aria-label="Photo précédente"><ChevronLeft size={20} /></button>
            <button type="button" className="rent-sheet__nav is-next" onClick={() => go(1)} aria-label="Photo suivante"><ChevronRight size={20} /></button>
            <div className="rent-sheet__dots">{photos.map((_, index) => <span key={index} className={index === photo ? 'is-active' : ''} />)}</div>
          </>}
        </div>
        {photos.length > 1 && (
          <div className="rent-sheet__thumbs">
            {photos.map((item, index) => (
              <button key={`${item}-${index}`} type="button" aria-label={`Photo ${index + 1}`} aria-pressed={index === photo} onClick={() => { setDirection(index > photo ? 1 : -1); setPhoto(index); }}>
                <img src={thumbUrl(assetUrl(item))} alt="" />
              </button>
            ))}
          </div>
        )}

        <div className="rent-sheet__body">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id={`sheet-title-${vehicle.id}`} className="rent-sheet__title">{vehicle.title}</h2>
              <p className="text-sm text-stone">{vehicle.brand} {vehicle.model}, {vehicle.category.toLocaleLowerCase('fr')}</p>
            </div>
            <p className="rx-price rx-price--lg"><span className="tabular">{dh(vehicle.dailyPrice)}</span><small>DH / jour</small></p>
          </div>

          <dl className="rent-facts">
            <div><dt><CalendarDays size={14} aria-hidden="true" />Année</dt><dd>{vehicle.year}</dd></div>
            <div><dt><Fuel size={14} aria-hidden="true" />Carburant</dt><dd>{vehicle.fuel}</dd></div>
            <div><dt><Settings2 size={14} aria-hidden="true" />Boîte</dt><dd>{vehicle.transmission}</dd></div>
            <div><dt><Tag size={14} aria-hidden="true" />Catégorie</dt><dd>{vehicle.category}</dd></div>
          </dl>

          <section className="rent-estimate" aria-labelledby={`dates-${vehicle.id}`}>
            <h3 id={`dates-${vehicle.id}`} className="rent-block-title">Vos dates <span className="font-normal text-stone">(facultatif)</span></h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="profile-field"><span className="text-xs text-stone">Départ</span>
                <input type="date" min={todayIso()} value={start} onChange={(event) => { setStart(event.target.value); if (end && event.target.value > end) setEnd(''); }} />
              </label>
              <label className="profile-field"><span className="text-xs text-stone">Retour</span>
                <input type="date" min={start || todayIso()} value={end} onChange={(event) => setEnd(event.target.value)} />
              </label>
            </div>
            <AnimatePresence initial={false}>
              {days > 0 && (
                <motion.div key="total" className="rx-trip" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25, ease: EASE }}>
                  <div className="rx-trip__line" aria-hidden="true">
                    <span className="rx-trip__node" />
                    <motion.span className="rx-trip__bar" initial={reduce ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.5, ease: EASE }} />
                    <span className="rx-trip__node" />
                  </div>
                  <p className="rx-trip__summary">
                    <span>{days} jour{days > 1 ? 's' : ''} × {dh(vehicle.dailyPrice)} DH</span>
                    <strong className="tabular">≈ {dh(total)} DH</strong>
                  </p>
                </motion.div>
              )}
              {days < 0 && <motion.p key="err" role="alert" className="mt-2 text-xs text-red-400" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>La date de retour doit suivre la date de départ.</motion.p>}
            </AnimatePresence>
            <p className="mt-2 text-[11px] text-stone">Estimation indicative : le prix final (caution, kilométrage, assurance) est confirmé par l’agence.</p>
          </section>

          {credit && (
            <p className="text-[11px] text-stone">
              Photo : <a className="underline" href={credit.source} target="_blank" rel="noreferrer">{credit.author}</a>,{' '}
              <a className="underline" href={credit.licenseUrl} target="_blank" rel="noreferrer">{credit.license}</a>, via Wikimedia Commons
            </p>
          )}

          {demo ? <DemoNotice onNavigate={onClose} /> : !canContact ? (
            <div className="rent-contact">
              <LoginToContact className="rent-btn rent-btn--wa" label="Se connecter pour réserver" onNavigate={onClose}
                hint="Créez un compte gratuit ou connectez-vous pour contacter l’agence sur WhatsApp, par téléphone ou par e-mail." />
            </div>
          ) : <div className="rent-contact">
            {wa ? (
              <a href={days < 0 ? undefined : wa} target="_blank" rel="noopener noreferrer" aria-disabled={days < 0} className="rent-btn rent-btn--wa"
                onClick={(event) => { if (days < 0) { event.preventDefault(); return; } void trackRentalEvent(vehicle.id, 'WHATSAPP'); }}>
                <WhatsAppIcon /> Réserver sur WhatsApp
              </a>
            ) : <p role="status" className="text-xs text-stone">Numéro WhatsApp indisponible.</p>}
            <div className="grid grid-cols-2 gap-2">
              <a className="rent-btn" href={`tel:${vehicle.agency.phone}`} onClick={() => void trackRentalEvent(vehicle.id, 'CALL')}><Phone size={16} aria-hidden="true" /> Appeler</a>
              <a className="rent-btn" href={`mailto:${vehicle.agency.email}?subject=${encodeURIComponent(`Location : ${vehicle.title}`)}&body=${encodeURIComponent(message)}`} onClick={() => void trackRentalEvent(vehicle.id, 'EMAIL')}><Mail size={16} aria-hidden="true" /> E-mail</a>
            </div>
          </div>}

          <Link to={`/location/agence/${vehicle.agency.id}`} onClick={onClose} className="rent-agency-row">
            <AgencyLogo agency={vehicle.agency} size={44} />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2"><strong className="truncate text-white">{vehicle.agency.name}</strong>{demo ? <DemoBadge /> : <AgencyBadge plan={vehicle.agency.plan} />}</span>
              <span className="flex items-center gap-1 text-xs text-stone"><MapPin size={12} aria-hidden="true" />{vehicle.agency.city}</span>
            </span>
            <span className="text-xs font-semibold text-ember">Voir l’agence</span>
          </Link>
        </div>
      </motion.div>
    </div>
  );
}

export function WhatsAppIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.47-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.42.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.35zM12.05 21.5h-.01a9.43 9.43 0 0 1-4.8-1.31l-.35-.2-3.57.93.95-3.48-.22-.36a9.4 9.4 0 0 1-1.44-5.02c0-5.2 4.24-9.44 9.45-9.44a9.38 9.38 0 0 1 6.68 2.77 9.38 9.38 0 0 1 2.76 6.68c0 5.21-4.24 9.44-9.45 9.44zm8.04-17.48A11.3 11.3 0 0 0 12.04.7C5.78.7.67 5.8.67 12.07c0 2 .52 3.96 1.52 5.68L.57 23.7l6.08-1.6a11.33 11.33 0 0 0 5.4 1.38h.01c6.27 0 11.37-5.1 11.38-11.37a11.3 11.3 0 0 0-3.35-8.09z" />
    </svg>
  );
}

/** Pastille des vitrines d'exemple (agences fictives montrées tant que le catalogue est peu rempli). */
export function DemoBadge() {
  return <span className="rx-demo-badge" title="Agence fictive montrée en exemple">Exemple</span>;
}

/** Remplace les boutons de contact d'une vitrine d'exemple : rien n'y est réservable. */
export function DemoNotice({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="rx-demo-notice" role="note">
      <p className="rx-demo-notice__title">Vitrine d’exemple</p>
      <p className="rx-demo-notice__text">Cette agence est fictive : elle montre à quoi ressemble une vitrine sur SpeedShift. Ses véhicules ne sont pas réservables.</p>
      <Link to="/location/partenaire" onClick={onNavigate} className="rent-btn rx-demo-notice__cta">Vous êtes une agence ? Créez votre vitrine</Link>
    </div>
  );
}
