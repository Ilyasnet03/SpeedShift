import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Building2, CarFront, Mail, MapPin, Phone } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { getRentalStore, type RentalVehicle } from '../services/api';
import { whatsappUrl } from '../lib/whatsapp';
import { AgencyBadge } from '../lib/agencyPlans';
import { AgencyLogo, EASE, VehicleCard, VehicleCardSkeleton, VehicleSheet, WhatsAppIcon, dh } from './shared';

export function RentalStorePage() {
  const { id = '' } = useParams();
  const reduce = useReducedMotion();
  const query = useQuery({ queryKey: ['rental-store', id], queryFn: () => getRentalStore(id), retry: false });
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState<RentalVehicle | null>(null);
  const vehicles = query.data?.vehicles ?? [];
  const categories = useMemo(() => [...new Set(vehicles.map((vehicle) => vehicle.category))], [vehicles]);
  const visible = category ? vehicles.filter((vehicle) => vehicle.category === category) : vehicles;
  const cheapest = vehicles.length ? Math.min(...vehicles.map((vehicle) => vehicle.dailyPrice)) : null;

  if (query.isLoading) {
    return (
      <div className="space-y-6" role="status" aria-label="Chargement">
        <div className="rent-store-hero rent-store-hero--skeleton" />
        <div className="rent-grid">{Array.from({ length: 3 }, (_, index) => <VehicleCardSkeleton key={index} />)}</div>
      </div>
    );
  }
  if (query.isError || !query.data) {
    return (
      <div className="rent-empty" role="alert">
        <span className="rent-empty__icon"><Building2 size={22} aria-hidden="true" /></span>
        <p className="font-semibold text-white">Cette agence est introuvable ou indisponible.</p>
        <Link to="/location" className="rent-btn mt-2">Voir toutes les locations</Link>
      </div>
    );
  }

  const { agency } = query.data;
  const wa = whatsappUrl(agency.phone, `Bonjour ${agency.name}, j’ai vu votre agence sur SpeedShift. Je souhaite louer un véhicule : pouvez-vous me dire ce qui est disponible ?`);
  return (
    <div className="space-y-8">
      <Link to="/location" className="inline-flex items-center gap-1.5 text-sm text-stone hover:text-white"><ArrowLeft size={15} aria-hidden="true" /> Toutes les locations</Link>

      <motion.section className={`rent-store-hero${agency.plan === 'PREMIUM' ? ' is-premium' : agency.plan === 'PRO' ? ' is-pro' : ''}`}
        initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
        <div className="rent-store-hero__cover" aria-hidden="true" />
        <div className="rent-store-hero__content">
          <motion.div initial={reduce ? false : { scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 22, delay: 0.1 }} className="rent-store-hero__logo">
            <AgencyLogo agency={agency} size={88} />
          </motion.div>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="rent-store-hero__name">{agency.name}</h1>
              <AgencyBadge plan={agency.plan} size="md" />
            </div>
            <p className="flex items-center gap-1.5 text-sm text-stone"><MapPin size={14} aria-hidden="true" />{agency.address}, {agency.city}</p>
            <div className="flex flex-wrap gap-2 pt-1 text-xs">
              <span className="rent-pill"><CarFront size={13} aria-hidden="true" />{vehicles.length} véhicule{vehicles.length > 1 ? 's' : ''} disponible{vehicles.length > 1 ? 's' : ''}</span>
              {cheapest !== null && <span className="rent-pill">dès <strong className="tabular">{dh(cheapest)} DH</strong>/jour</span>}
            </div>
          </div>
          <div className="rent-store-hero__actions">
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="rent-btn rent-btn--wa"><WhatsAppIcon /> WhatsApp</a>}
            <a href={`tel:${agency.phone}`} className="rent-btn"><Phone size={16} aria-hidden="true" /> Appeler</a>
            <a href={`mailto:${agency.email}`} className="rent-btn"><Mail size={16} aria-hidden="true" /> E-mail</a>
          </div>
        </div>
        {agency.description && <p className="rent-store-hero__about">{agency.description}</p>}
      </motion.section>

      <section className="space-y-4" aria-labelledby="store-vehicles">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="store-vehicles" className="rent-section-title">Véhicules disponibles</h2>
          {categories.length > 1 && (
            <LayoutGroup id="store-category">
              <div className="rent-chips" role="group" aria-label="Catégorie">
                {['', ...categories].map((name) => (
                  <button key={name || 'all'} type="button" aria-pressed={category === name} onClick={() => setCategory(name)}>
                    {category === name && <motion.span layoutId="store-cat-pill" className="rent-chips__pill" transition={{ type: 'spring', stiffness: 480, damping: 36 }} />}
                    <span className="relative">{name || 'Tous'}</span>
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

      <VehicleSheet vehicle={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
