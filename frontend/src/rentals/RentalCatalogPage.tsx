import { type FormEvent, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Building2, CarFront, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getRentalAgencies, getRentalVehicles, type RentalAgency, type RentalVehicle } from '../services/api';
import { CityCombobox } from '../CityCombobox';
import { AgencyBadge } from '../lib/agencyPlans';
import { useAuthStore } from '../store/authStore';
import { AgencyLogo, DemoBadge, EASE, RENTAL_CATEGORIES, VehicleCard, VehicleCardSkeleton, VehicleSheet } from './shared';
import { DEMO_AGENCIES, DEMO_UNTIL_AGENCIES, DEMO_VEHICLES, isDemoAgency } from './demoAgencies';
import { Contours, ROUTE_STOPS, RouteMap, RouteStops } from './RouteMap';

type Sort = 'recommended' | 'price-asc' | 'price-desc';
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
  // Vitrines d'exemple : seulement tant que peu de vraies agences sont inscrites, toujours après les vraies.
  const showDemo = agenciesQuery.isSuccess && agenciesQuery.data.length < DEMO_UNTIL_AGENCIES;
  const demoVehicles = useMemo(() => (showDemo ? DEMO_VEHICLES : []).filter((vehicle) =>
    (!city.trim() || normalize(vehicle.agency.city) === normalize(city.trim()))
    && (!min || vehicle.dailyPrice >= Number(min))
    && (!max || vehicle.dailyPrice <= Number(max))
    && (!transmission || vehicle.transmission === transmission)
  ), [showDemo, city, min, max, transmission]);
  const vehicles = useMemo(() => {
    const list = [...(vehiclesQuery.data ?? []), ...demoVehicles].filter((vehicle) => (!category || vehicle.category === category)
      && matches(`${vehicle.title} ${vehicle.brand} ${vehicle.model} ${vehicle.category} ${vehicle.agency.name} ${vehicle.agency.city}`));
    // Les vraies annonces passent toujours avant les exemples, quel que soit le tri.
    const realFirst = (a: RentalVehicle, b: RentalVehicle) => Number(isDemoAgency(a.agency)) - Number(isDemoAgency(b.agency));
    if (sort === 'price-asc') return [...list].sort((a, b) => realFirst(a, b) || a.dailyPrice - b.dailyPrice);
    if (sort === 'price-desc') return [...list].sort((a, b) => realFirst(a, b) || b.dailyPrice - a.dailyPrice);
    return list;
  }, [vehiclesQuery.data, demoVehicles, category, term, sort]);
  const agencies = useMemo(() => [...(agenciesQuery.data ?? []), ...(showDemo ? DEMO_AGENCIES : [])].filter((agency) =>
    (!city || normalize(agency.city) === normalize(city)) && matches(`${agency.name} ${agency.city} ${agency.description}`)
  ), [agenciesQuery.data, showDemo, city, term]);
  const featured = (agenciesQuery.data ?? []).filter((agency) => agency.plan === 'PREMIUM').slice(0, 8);
  const totalVehicles = (agenciesQuery.data ?? []).reduce((sum, agency) => sum + (agency.activeVehicles ?? 0), 0);
  // Véhicules disponibles par grande ville, affichés sur l'itinéraire.
  const cityCounts = useMemo(() => {
    if (!agenciesQuery.data) return {} as Record<string, number>;
    return Object.fromEntries(ROUTE_STOPS.map(({ city: name }) => [name, agenciesQuery.data
      .filter((agency) => normalize(agency.city) === normalize(name))
      .reduce((sum, agency) => sum + (agency.activeVehicles ?? 0), 0)]));
  }, [agenciesQuery.data]);
  const activeFilters = [min, max, transmission].filter(Boolean).length;
  const hasCriteria = Boolean(search || city || category || activeFilters);
  const loading = view === 'vehicles' ? vehiclesQuery.isLoading : agenciesQuery.isLoading;
  const failed = view === 'vehicles' ? vehiclesQuery.isError : agenciesQuery.isError;
  const count = view === 'vehicles' ? vehicles.length : agencies.length;

  const submit = (event: FormEvent) => { event.preventDefault(); setSearch(text.trim()); };
  const reset = () => { setText(''); setSearch(''); setCity(''); setCategory(''); setTransmission(''); setMin(''); setMax(''); setSort('recommended'); };

  return (
    <div className="rentx rent-page">
      {/* En-tête : recherche et itinéraire des villes */}
      <section className="rx-hero">
        <div className="rx-hero__text">
          <motion.h1 className="rx-hero__title" initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
            Louez une voiture, ville par ville.
          </motion.h1>
          <p className="rx-hero__lead">Comparez les agences locales et réservez directement avec elles sur WhatsApp, sans frais de service.</p>
          <form onSubmit={submit} className="rx-search" role="search">
            <label className="rx-search__field rx-search__field--grow">
              <Search size={18} aria-hidden="true" />
              <input aria-label="Marque, modèle ou agence" value={text} onChange={(event) => setText(event.target.value)} placeholder="Marque, modèle ou agence" />
              {text && <button type="button" className="rx-search__clear" onClick={() => { setText(''); setSearch(''); }} aria-label="Effacer la recherche"><X size={15} /></button>}
            </label>
            {/* Même sélecteur de ville que le catalogue : recherche tolérante et liste déroulante */}
            <div className="rx-search__field rx-search__city">
              <CityCombobox value={city} onChange={setCity} placeholder="Toutes les villes" aria-label="Rechercher une ville" />
            </div>
            <button type="submit" className="rx-search__submit press">Rechercher</button>
          </form>
          <RouteStops selected={city} counts={cityCounts} onSelect={setCity} />
          <dl className="rx-hero__figures">
            <div><dt>Véhicules disponibles</dt><dd className="tabular">{agenciesQuery.isSuccess ? totalVehicles : '–'}</dd></div>
            <div><dt>Agences</dt><dd className="tabular">{agenciesQuery.isSuccess ? agenciesQuery.data.length : '–'}</dd></div>
            <div><dt>Frais de service</dt><dd className="tabular">0 DH</dd></div>
          </dl>
        </div>
        <RouteMap selected={city} counts={cityCounts} onSelect={setCity} />
      </section>

      {/* Agences à la une (offre Premium) */}
      {featured.length > 0 && (
        <section aria-labelledby="featured-agencies" className="rx-featured">
          <div className="rx-section-head">
            <h2 id="featured-agencies" className="rx-section-title">Agences à la une</h2>
            <button type="button" className="rx-link" onClick={() => setView('agencies')}>Toutes les agences</button>
          </div>
          <ul className="rx-featured__list">
            {featured.map((agency) => (
              <li key={agency.id}>
                <Link to={`/location/agence/${agency.id}`} className="rx-featured__item">
                  <AgencyLogo agency={agency} size={44} />
                  <span className="min-w-0 flex-1">
                    <strong className="rx-featured__name">{agency.name}</strong>
                    <span className="rx-featured__meta"><MapPin size={12} aria-hidden="true" />{agency.city}<span className="rx-dot" aria-hidden="true" />{agency.activeVehicles ?? 0} véhicule{(agency.activeVehicles ?? 0) > 1 ? 's' : ''}</span>
                  </span>
                  <ArrowRight size={16} className="rx-featured__arrow" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Filtres */}
      <section className="rx-results" aria-label="Résultats">
        <div className="rent-toolbar rx-toolbar">
          <LayoutGroup id="rent-category">
            <div className="rx-tabs" role="group" aria-label="Catégorie">
              {['', ...RENTAL_CATEGORIES].map((name) => (
                <button key={name || 'all'} type="button" aria-pressed={category === name} onClick={() => setCategory(name)} disabled={view === 'agencies'}>
                  {name || 'Toutes'}
                  {category === name && view === 'vehicles' && <motion.span layoutId="rent-cat-line" className="rx-tabs__line" transition={{ type: 'spring', stiffness: 480, damping: 38 }} />}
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

        {showDemo && !failed && !loading && (view === 'vehicles' ? demoVehicles.length > 0 : agencies.some(isDemoAgency)) && (
          <p className="rx-demo-banner" role="note">
            <DemoBadge />
            <span>Les agences marquées « Exemple » sont fictives : elles montrent à quoi ressemble une vitrine et ne sont pas réservables.</span>
            <Link to="/location/partenaire" className="rx-demo-banner__link">Créer la vôtre</Link>
          </p>
        )}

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
        <section className="rx-cta">
          <Contours className="rx-cta__contours" seed={7} rings={6} />
          <div className="relative">
            <h2 className="rx-cta__title">Vous louez des véhicules&nbsp;?</h2>
            <p className="rx-cta__text">Publiez votre parc gratuitement et recevez les demandes de vos clients sur WhatsApp, sans commission.</p>
          </div>
          <Link to="/location/partenaire" className="press btn-accent relative inline-flex shrink-0 items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold">Devenir agence partenaire</Link>
        </section>
      )}

      <VehicleSheet vehicle={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function AgencyCard({ agency, index }: { agency: RentalAgency; index: number }) {
  const reduce = useReducedMotion();
  const count = agency.activeVehicles ?? 0;
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: Math.min(index, 8) * 0.04, ease: EASE }}>
      <Link to={`/location/agence/${agency.id}`} className={`rx-agency${agency.plan === 'PREMIUM' ? ' is-premium' : ''}`}>
        <Contours className="rx-agency__contours" seed={agency.id} rings={5} />
        <div className="rx-agency__head">
          <AgencyLogo agency={agency} size={52} />
          {isDemoAgency(agency) ? <DemoBadge /> : <AgencyBadge plan={agency.plan} />}
        </div>
        <h3 className="rx-agency__name">{agency.name}</h3>
        <p className="rx-agency__city"><MapPin size={13} aria-hidden="true" />{agency.city}</p>
        {agency.description && <p className="rx-agency__desc">{agency.description}</p>}
        <p className="rx-agency__foot"><span className="tabular">{count}</span> véhicule{count > 1 ? 's' : ''} disponible{count > 1 ? 's' : ''}</p>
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
