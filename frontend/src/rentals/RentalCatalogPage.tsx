import { type FormEvent, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Building2, CarFront, MapPin, MessageCircle, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getRentalAgencies, getRentalVehicles, type RentalAgency, type RentalVehicle } from '../services/api';
import { MOROCCAN_CITIES } from '../lib/moroccoCities';
import { AgencyBadge } from '../lib/agencyPlans';
import { useAuthStore } from '../store/authStore';
import { AgencyLogo, EASE, RENTAL_CATEGORIES, VehicleCard, VehicleCardSkeleton, VehicleSheet } from './shared';

type Sort = 'recommended' | 'price-asc' | 'price-desc';
const QUICK_CITIES = ['Casablanca', 'Marrakech', 'Rabat', 'Tanger', 'Agadir', 'Fès'];
const normalize = (value: string) => value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function RentalCatalogPage() {
  const reduce = useReducedMotion();
  const user = useAuthStore((state) => state.user);
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  const [transmission, setTransmission] = useState('');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [sort, setSort] = useState<Sort>('recommended');
  const [view, setView] = useState<'vehicles' | 'agencies'>('vehicles');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState<RentalVehicle | null>(null);

  const invalidPrices = Boolean((min && Number(min) < 0) || (max && Number(max) < 0) || (min && max && Number(min) > Number(max)));
  const params = useMemo(() => {
    const result = new URLSearchParams();
    if (city.trim()) result.set('city', city.trim());
    if (min) result.set('minPrice', min);
    if (max) result.set('maxPrice', max);
    if (transmission) result.set('transmission', transmission);
    return result.toString();
  }, [city, min, max, transmission]);
  const vehiclesQuery = useQuery({ queryKey: ['rentals', params], queryFn: () => getRentalVehicles(new URLSearchParams(params)), enabled: !invalidPrices, placeholderData: (previous) => previous });
  const agenciesQuery = useQuery({ queryKey: ['rental-agencies'], queryFn: getRentalAgencies, staleTime: 60_000 });

  const term = normalize(search.trim());
  const matches = (value: string) => !term || normalize(value).includes(term);
  const vehicles = useMemo(() => {
    const list = (vehiclesQuery.data ?? []).filter((vehicle) => (!category || vehicle.category === category)
      && matches(`${vehicle.title} ${vehicle.brand} ${vehicle.model} ${vehicle.category} ${vehicle.agency.name} ${vehicle.agency.city}`));
    if (sort === 'price-asc') return [...list].sort((a, b) => a.dailyPrice - b.dailyPrice);
    if (sort === 'price-desc') return [...list].sort((a, b) => b.dailyPrice - a.dailyPrice);
    return list;
  }, [vehiclesQuery.data, category, term, sort]);
  const agencies = useMemo(() => (agenciesQuery.data ?? []).filter((agency) =>
    (!city || normalize(agency.city) === normalize(city)) && matches(`${agency.name} ${agency.city} ${agency.description}`)
  ), [agenciesQuery.data, city, term]);
  const featured = (agenciesQuery.data ?? []).filter((agency) => agency.plan === 'PREMIUM').slice(0, 8);
  const totalVehicles = (agenciesQuery.data ?? []).reduce((sum, agency) => sum + (agency.activeVehicles ?? 0), 0);
  const activeFilters = [min, max, transmission].filter(Boolean).length;
  const hasCriteria = Boolean(search || city || category || activeFilters);
  const loading = view === 'vehicles' ? vehiclesQuery.isLoading : agenciesQuery.isLoading;
  const failed = view === 'vehicles' ? vehiclesQuery.isError : agenciesQuery.isError;
  const count = view === 'vehicles' ? vehicles.length : agencies.length;

  const submit = (event: FormEvent) => { event.preventDefault(); setSearch(text.trim()); };
  const reset = () => { setText(''); setSearch(''); setCity(''); setCategory(''); setTransmission(''); setMin(''); setMax(''); setSort('recommended'); };

  return (
    <div className="rent-page space-y-8">
      {/* En-tête et recherche */}
      <section className="rent-hero">
        <div className="rent-hero__glow" aria-hidden="true" />
        <motion.div initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }} className="relative">
          <p className="rent-eyebrow">Location de véhicules</p>
          <h1 className="rent-hero__title">Louez le bon véhicule,<br className="hidden sm:block" /> partout au Maroc.</h1>
          <p className="rent-hero__lead">Comparez les agences, choisissez vos dates et réservez directement avec l’agence sur WhatsApp.</p>
        </motion.div>
        <motion.form onSubmit={submit} className="rent-search" initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.08, ease: EASE }}>
          <label className="rent-search__field rent-search__field--grow">
            <Search size={18} aria-hidden="true" />
            <input aria-label="Marque, modèle ou agence" value={text} onChange={(event) => setText(event.target.value)} placeholder="Marque, modèle ou agence…" />
            {text && <button type="button" onClick={() => { setText(''); setSearch(''); }} aria-label="Effacer"><X size={15} /></button>}
          </label>
          <label className="rent-search__field">
            <MapPin size={18} aria-hidden="true" />
            <input aria-label="Ville" list="rent-cities" value={city} onChange={(event) => setCity(event.target.value)} placeholder="Toutes les villes" />
            <datalist id="rent-cities">{MOROCCAN_CITIES.map((name) => <option key={name} value={name} />)}</datalist>
          </label>
          <button type="submit" className="rent-search__submit press btn-accent">Rechercher</button>
        </motion.form>
        <div className="rent-cities" role="group" aria-label="Villes populaires">
          {QUICK_CITIES.map((name) => (
            <button key={name} type="button" aria-pressed={city === name} onClick={() => setCity(city === name ? '' : name)}>{name}</button>
          ))}
        </div>
        <div className="rent-hero__stats">
          <span><CarFront size={15} aria-hidden="true" /><strong className="tabular">{agenciesQuery.isSuccess ? totalVehicles : '–'}</strong> véhicules disponibles</span>
          <span><Building2 size={15} aria-hidden="true" /><strong className="tabular">{agenciesQuery.isSuccess ? agenciesQuery.data.length : '–'}</strong> agences</span>
          <span><MessageCircle size={15} aria-hidden="true" />Contact direct, sans frais</span>
        </div>
      </section>

      {/* Agences à la une (offre Premium) */}
      {featured.length > 0 && (
        <section aria-labelledby="featured-agencies" className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <h2 id="featured-agencies" className="rent-section-title"><Sparkles size={18} className="text-amber-400" aria-hidden="true" /> Agences à la une</h2>
            <button type="button" className="text-sm text-stone hover:text-white" onClick={() => setView('agencies')}>Toutes les agences</button>
          </div>
          <div className="rent-featured">
            {featured.map((agency, index) => (
              <motion.div key={agency.id} initial={reduce ? false : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.45, delay: index * 0.06, ease: EASE }}>
                <Link to={`/location/agence/${agency.id}`} className="rent-featured__card">
                  <AgencyLogo agency={agency} size={48} />
                  <span className="min-w-0">
                    <strong className="block truncate">{agency.name}</strong>
                    <span className="block truncate text-xs text-stone">{agency.city} · {agency.activeVehicles ?? 0} véhicule{(agency.activeVehicles ?? 0) > 1 ? 's' : ''}</span>
                  </span>
                  <ArrowRight size={16} className="rent-featured__arrow" aria-hidden="true" />
                </Link>
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {/* Filtres */}
      <section className="space-y-4" aria-label="Résultats">
        <div className="rent-toolbar">
          <LayoutGroup id="rent-category">
            <div className="rent-chips" role="group" aria-label="Catégorie">
              {['', ...RENTAL_CATEGORIES].map((name) => (
                <button key={name || 'all'} type="button" aria-pressed={category === name} onClick={() => setCategory(name)} disabled={view === 'agencies'}>
                  {category === name && <motion.span layoutId="rent-cat-pill" className="rent-chips__pill" transition={{ type: 'spring', stiffness: 480, damping: 36 }} />}
                  <span className="relative">{name || 'Toutes'}</span>
                </button>
              ))}
            </div>
          </LayoutGroup>
          <div className="flex flex-wrap items-center gap-2">
            <div className="rent-seg" role="group" aria-label="Affichage">
              <button type="button" aria-pressed={view === 'vehicles'} onClick={() => setView('vehicles')}>Véhicules</button>
              <button type="button" aria-pressed={view === 'agencies'} onClick={() => setView('agencies')}>Agences</button>
            </div>
            {view === 'vehicles' && (
              <>
                <label className="sr-only" htmlFor="rent-sort">Trier</label>
                <select id="rent-sort" className="rent-select" value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
                  <option value="recommended">Recommandés</option>
                  <option value="price-asc">Prix croissant</option>
                  <option value="price-desc">Prix décroissant</option>
                </select>
                <button type="button" className={`rent-filter-btn${filtersOpen || activeFilters ? ' is-active' : ''}`} aria-expanded={filtersOpen} aria-controls="rent-filters" onClick={() => setFiltersOpen((open) => !open)}>
                  <SlidersHorizontal size={15} aria-hidden="true" /> Filtres{activeFilters ? <span className="rent-filter-btn__count">{activeFilters}</span> : null}
                </button>
              </>
            )}
          </div>
        </div>

        <AnimatePresence initial={false}>
          {filtersOpen && view === 'vehicles' && (
            <motion.div id="rent-filters" className="overflow-hidden" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease: EASE }}>
              <div className="rent-filters">
                <div className="profile-field">
                  <span className="text-xs text-stone">Prix par jour (DH)</span>
                  <div className="grid grid-cols-2 gap-2">
                    <input aria-label="Prix minimum par jour" type="number" inputMode="numeric" min="0" value={min} onChange={(event) => setMin(event.target.value)} placeholder="Min" />
                    <input aria-label="Prix maximum par jour" type="number" inputMode="numeric" min="0" value={max} onChange={(event) => setMax(event.target.value)} placeholder="Max" />
                  </div>
                </div>
                <div className="profile-field">
                  <span className="text-xs text-stone">Boîte de vitesses</span>
                  <div className="rent-seg rent-seg--full" role="group" aria-label="Boîte de vitesses">
                    {[['', 'Toutes'], ['Manuelle', 'Manuelle'], ['Automatique', 'Automatique']].map(([value, label]) => (
                      <button key={label} type="button" aria-pressed={transmission === value} onClick={() => setTransmission(value)}>{label}</button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {invalidPrices && <p role="alert" className="text-sm text-red-400">Les prix doivent être positifs et le minimum ne peut pas dépasser le maximum.</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-stone">
          <span aria-live="polite">{loading || failed || invalidPrices ? '\u00a0' : `${count} ${view === 'vehicles' ? `véhicule${count > 1 ? 's' : ''}` : `agence${count > 1 ? 's' : ''}`}${city ? ` à ${city}` : ''}`}</span>
          {hasCriteria && <button type="button" onClick={reset} className="text-ember hover:text-white">Effacer les critères</button>}
        </div>

        {invalidPrices ? null : failed ? (
          <div role="alert" className="rent-empty">
            <p className="font-semibold text-white">Impossible de charger les locations.</p>
            <button type="button" className="rent-btn mt-2" onClick={() => { void vehiclesQuery.refetch(); void agenciesQuery.refetch(); }}>Réessayer</button>
          </div>
        ) : loading ? (
          <div className="rent-grid" role="status" aria-label="Chargement">{Array.from({ length: 6 }, (_, index) => <VehicleCardSkeleton key={index} />)}</div>
        ) : view === 'vehicles' ? (
          vehicles.length ? (
            <motion.div layout={!reduce} className="rent-grid">
              <AnimatePresence mode="popLayout">
                {vehicles.map((vehicle, index) => <VehicleCard key={vehicle.id} vehicle={vehicle} index={index} onOpen={setSelected} />)}
              </AnimatePresence>
            </motion.div>
          ) : <EmptyState onReset={hasCriteria ? reset : undefined} />
        ) : agencies.length ? (
          <div className="rent-agency-grid">{agencies.map((agency, index) => <AgencyCard key={agency.id} agency={agency} index={index} />)}</div>
        ) : <EmptyState agencies onReset={hasCriteria ? reset : undefined} />}
      </section>

      {/* Appel aux agences */}
      {user?.role !== 'AGENCY' && (
        <motion.section className="rent-partner-cta" initial={reduce ? false : { opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.4 }} transition={{ duration: 0.5, ease: EASE }}>
          <div>
            <p className="rent-eyebrow">Vous êtes une agence de location ?</p>
            <h2 className="rent-partner-cta__title">Publiez votre parc gratuitement et recevez vos demandes sur WhatsApp.</h2>
          </div>
          <Link to="/location/partenaire" className="press btn-accent inline-flex shrink-0 items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold">Devenir agence partenaire <ArrowRight size={16} aria-hidden="true" /></Link>
        </motion.section>
      )}

      <VehicleSheet vehicle={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function AgencyCard({ agency, index }: { agency: RentalAgency; index: number }) {
  const reduce = useReducedMotion();
  const count = agency.activeVehicles ?? 0;
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: Math.min(index, 8) * 0.05, ease: EASE }}>
      <Link to={`/location/agence/${agency.id}`} className={`rent-agency-card${agency.plan === 'PREMIUM' ? ' is-premium' : ''}`}>
        <div className="flex items-center gap-3">
          <AgencyLogo agency={agency} size={52} />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-base font-semibold text-white">{agency.name}</h3>
            <p className="flex items-center gap-1 text-xs text-stone"><MapPin size={12} aria-hidden="true" />{agency.city}</p>
          </div>
          <AgencyBadge plan={agency.plan} />
        </div>
        <p className="rent-agency-card__desc">{agency.description}</p>
        <div className="flex items-center justify-between text-sm">
          <span className="text-stone"><strong className="tabular text-white">{count}</strong> véhicule{count > 1 ? 's' : ''} disponible{count > 1 ? 's' : ''}</span>
          <span className="inline-flex items-center gap-1 font-semibold text-ember">Voir <ArrowRight size={14} aria-hidden="true" /></span>
        </div>
      </Link>
    </motion.div>
  );
}

function EmptyState({ agencies = false, onReset }: { agencies?: boolean; onReset?: () => void }) {
  return (
    <motion.div className="rent-empty" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }}>
      <span className="rent-empty__icon">{agencies ? <Building2 size={22} aria-hidden="true" /> : <CarFront size={22} aria-hidden="true" />}</span>
      <p className="font-semibold text-white">{agencies ? 'Aucune agence ne correspond' : 'Aucun véhicule ne correspond'}</p>
      <p className="text-sm text-stone">Essayez une autre ville ou élargissez votre budget.</p>
      {onReset && <button type="button" className="rent-btn mt-2" onClick={onReset}>Effacer les critères</button>}
    </motion.div>
  );
}
