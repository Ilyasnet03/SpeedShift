import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Building2, CarFront, Mail, MapPin, Phone } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useGoBack } from '../hooks/useGoBack';
import { getRentalStore, type RentalVehicle } from '../services/api';
import { whatsappUrl } from '../lib/whatsapp';
import { AgencyBadge } from '../lib/agencyPlans';
import { AgencyLogo, DemoBadge, DemoNotice, EASE, VehicleCard, VehicleCardSkeleton, VehicleSheet, WhatsAppIcon, dh } from './shared';
import { demoStore } from './demoAgencies';
import { AgencyReviews, Stars, useReviewSummary } from '../features';
import { Contours } from './RouteMap';
import { LoginToContact, useCanContact } from '../components/LoginToContact';

export function RentalStorePage() {
  const { id = '' } = useParams();
  const reduce = useReducedMotion();
  const { goBack, hasPrevious } = useGoBack('/location');
  const canContact = useCanContact();
  // Vitrine d'exemple : données locales, aucun appel à l'API.
  const demo = useMemo(() => demoStore(id), [id]);
  const query = useQuery({ queryKey: ['rental-store', id], queryFn: () => getRentalStore(id), retry: false, enabled: !demo });
  const data = demo ?? query.data;
  const reviews = useReviewSummary({ kind: 'agency', id: Number(id) }, !demo && /^\d+$/.test(id));
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState<RentalVehicle | null>(null);
  const vehicles = data?.vehicles ?? [];
  const categories = useMemo(() => [...new Set(vehicles.map((vehicle) => vehicle.category))], [vehicles]);
  const visible = category ? vehicles.filter((vehicle) => vehicle.category === category) : vehicles;
  const cheapest = vehicles.length ? Math.min(...vehicles.map((vehicle) => vehicle.dailyPrice)) : null;

  if (!demo && query.isLoading) {
    return (
      <div className="rentx space-y-6" role="status" aria-label="Chargement">
        <div className="rx-store-hero rx-store-hero--skeleton" />
        <div className="rent-grid">{Array.from({ length: 3 }, (_, index) => <VehicleCardSkeleton key={index} />)}</div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="rentx rent-empty" role="alert">
        <span className="rent-empty__icon"><Building2 size={22} aria-hidden="true" /></span>
        <p className="font-semibold text-white">Cette agence est introuvable ou indisponible.</p>
        <Link to="/location" className="rent-btn mt-2">Voir toutes les locations</Link>
      </div>
    );
  }

  const { agency } = data;
  const wa = whatsappUrl(agency.phone, `Bonjour ${agency.name}, j’ai vu votre agence sur SpeedShift. Je souhaite louer un véhicule : pouvez-vous me dire ce qui est disponible ?`);
  return (
    <div className="rentx rx-store">
      <button type="button" onClick={goBack} className="rx-back"><ArrowLeft size={15} aria-hidden="true" /> {hasPrevious ? 'Retour' : 'Toutes les locations'}</button>

      <motion.section className={`rx-store-hero${agency.plan === 'PREMIUM' ? ' is-premium' : ''}`}
        initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
        <Contours className="rx-store-hero__lines" seed={agency.id + 11} rings={10} />
        <div className="rx-store-hero__inner">
          <motion.div className="rx-store-hero__logo" initial={reduce ? false : { scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 22, delay: 0.1 }}>
            <AgencyLogo agency={agency} size={84} />
          </motion.div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="rx-store-hero__name">{agency.name}</h1>
              {demo ? <DemoBadge /> : <AgencyBadge plan={agency.plan} size="md" />}
            </div>
            {reviews.data?.average != null && (
              <a href="#agency-reviews" className="rx-store-hero__rating">
                <Stars value={reviews.data.average} /> <strong>{reviews.data.average.toFixed(1)}</strong>
                <span>{`(${reviews.data.count} avis)`}</span>
              </a>
            )}
            <p className="rx-store-hero__address"><MapPin size={14} aria-hidden="true" />{agency.address}, {agency.city}</p>
            <dl className="rx-store-hero__facts">
              <div><dt>Véhicules disponibles</dt><dd className="tabular">{vehicles.length}</dd></div>
              {cheapest !== null && <div><dt>À partir de</dt><dd><span className="tabular">{dh(cheapest)}</span> <small>DH / jour</small></dd></div>}
            </dl>
          </div>
          <div className="rx-store-hero__actions">
            {demo ? null : canContact ? (<>
              {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="rent-btn rent-btn--wa"><WhatsAppIcon /> WhatsApp</a>}
              {agency.phone && <a href={`tel:${agency.phone}`} className="rent-btn"><Phone size={16} aria-hidden="true" /> Appeler</a>}
              {agency.email && <a href={`mailto:${agency.email}`} className="rent-btn"><Mail size={16} aria-hidden="true" /> E-mail</a>}
            </>) : <LoginToContact className="rent-btn rent-btn--wa" label="Se connecter pour contacter l’agence" hint={null} />}
          </div>
        </div>
        {agency.description && <p className="rx-store-hero__about">{agency.description}</p>}
        {demo && <div className="rx-store-hero__demo"><DemoNotice /></div>}
      </motion.section>

      <section className="rx-results" aria-labelledby="store-vehicles">
        <div className="rx-section-head">
          <h2 id="store-vehicles" className="rx-section-title">Véhicules disponibles</h2>
          {categories.length > 1 && (
            <LayoutGroup id="store-category">
              <div className="rx-tabs" role="group" aria-label="Catégorie">
                {['', ...categories].map((name) => (
                  <button key={name || 'all'} type="button" aria-pressed={category === name} onClick={() => setCategory(name)}>
                    {name || 'Tous'}
                    {category === name && <motion.span layoutId="store-cat-line" className="rx-tabs__line" transition={{ type: 'spring', stiffness: 480, damping: 38 }} />}
                  </button>
                ))}
              </div>
            </LayoutGroup>
          )}
        </div>
        {visible.length ? (
          <motion.div layout={!reduce} className="rent-grid">
            <AnimatePresence mode="popLayout">
              {visible.map((vehicle, index) => <VehicleCard key={vehicle.id} vehicle={vehicle} index={index} onOpen={setSelected} showAgency={false} />)}
            </AnimatePresence>
          </motion.div>
        ) : (
          <div className="rent-empty">
            <span className="rent-empty__icon"><CarFront size={22} aria-hidden="true" /></span>
            <p className="font-semibold text-white">Aucun véhicule disponible pour le moment</p>
            <p className="text-sm text-stone">Contactez l’agence : de nouveaux véhicules peuvent se libérer rapidement.</p>
          </div>
        )}
      </section>

      {!demo && <div id="agency-reviews"><AgencyReviews agencyId={agency.id} className="rx-reviews" /></div>}

      <VehicleSheet vehicle={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
