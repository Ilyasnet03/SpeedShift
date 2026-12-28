import logoSpeedshift from '../assets/logo-speedshift.jpeg';
import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { trackCategory, trackSearch } from '../lib/analytics';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ChevronRight, Rocket, RotateCcw, Search, SearchX, ShieldCheck, SlidersHorizontal, Zap } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { getListings, getProStatus, getSubscriptionInfo, type ListingFilters } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useT } from '../lib/i18n';
import { CityCombobox } from '../CityCombobox';
import { availabilityOptions, fuelOptions, transmissionOptions } from '../lib/listingUtils';
import { boostContactUrl } from '../lib/boost';
import { ErrorPanel } from '../components/StatusPanels';
import { CatalogSkeleton, ListingCardSkeleton } from '../components/Skeletons';
import { ListingCard } from '../components/listing/ListingCard';
import { CategoryWheel } from '../components/CategoryWheel';
import { Snowfall } from '../components/Snowfall';
import { isFestiveSeason, useSnowEnabled } from '../lib/festive';
import { FestiveBannerDecor, NewYearFireworks } from '../components/Festive';

const CATALOG_UI_KEY = 'speedshift-catalog-ui';
// Tri choisi par le visiteur : gardé d'une visite à l'autre. Sans choix, le catalogue est mélangé.
const CATALOG_SORT_KEY = 'speedshift-catalog-sort';
const CATALOG_SEED_KEY = 'speedshift-catalog-seed';
const DEFAULT_SORT = 'random';
const SORTS = ['random', 'featured', 'price_asc', 'price_desc', 'newest', 'popular'];
function readSavedSort(): string {
  try {
    const saved = localStorage.getItem(CATALOG_SORT_KEY);
    return saved && SORTS.includes(saved) ? saved : DEFAULT_SORT;
  } catch {
    return DEFAULT_SORT;
  }
}
function saveSort(sort: string) {
  try {
    if (sort === DEFAULT_SORT) localStorage.removeItem(CATALOG_SORT_KEY);
    else localStorage.setItem(CATALOG_SORT_KEY, sort);
  } catch { /* stockage indisponible */ }
}
/** Graine du mélange, une par visite (onglet) : l'ordre reste le même au défilement et au retour d'une annonce. */
function visitSeed(): number {
  try {
    const saved = Number(sessionStorage.getItem(CATALOG_SEED_KEY));
    if (Number.isInteger(saved) && saved > 0) return saved;
    const seed = 1 + Math.floor(Math.random() * 2_000_000_000);
    sessionStorage.setItem(CATALOG_SEED_KEY, String(seed));
    return seed;
  } catch {
    return 1 + Math.floor(Math.random() * 2_000_000_000);
  }
}
type CatalogUi = { filtersOpen?: boolean; filters?: Record<string, string> };
function readCatalogUi(): CatalogUi | null {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(CATALOG_UI_KEY) ?? 'null') as CatalogUi | null;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}
import { revealSearch } from '../lib/searchFocus';
import { SavedSearchButton } from '../alerts';

export function CatalogBanner() {
  const t = useT();
  const user = useAuthStore((state) => state.user);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [slide, setSlide] = useState(0);
  const [pointerInside, setPointerInside] = useState(false);
  const [focusInside, setFocusInside] = useState(false);
  const subscription = useQuery({
    queryKey: ['subscription', user?.email],
    queryFn: getSubscriptionInfo,
    enabled: Boolean(user)
  });
  const pro = useQuery({ queryKey: ['pro-status', user?.email], queryFn: getProStatus, enabled: Boolean(user) });
  const showBoost = Boolean(user && subscription.data && pro.data && !subscription.isFetching && !pro.isFetching && !subscription.data.isPremium && !pro.data.pro);
  const contactUrl = user ? boostContactUrl(user) : null;

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setReducedMotion(preference.matches);
    preference.addEventListener('change', updatePreference);
    updatePreference();
    return () => preference.removeEventListener('change', updatePreference);
  }, []);

  useEffect(() => {
    if (!showBoost) {
      setSlide(0);
      return;
    }
    if (pointerInside || focusInside || reducedMotion) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setSlide((value) => (value + 1) % 2);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [showBoost, pointerInside, focusInside, reducedMotion]);

  return (
    <>
      <section className="catalog-banner" aria-label={t('Bannière du Market')} aria-roledescription={t('carrousel')} onMouseEnter={() => setPointerInside(true)} onMouseLeave={() => setPointerInside(false)} onFocusCapture={() => setFocusInside(true)} onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocusInside(false);
      }}>
        <img className="catalog-banner__image" src={logoSpeedshift} alt="" />
        {showBoost && slide === 1 ? (
          <div className="catalog-banner__content catalog-banner__slide" key="boost">
            <h1>{t('Boostez vos ventes !')}<br /><span>{t('Soyez vu en premier !')}</span></h1>
            <p><Rocket size={15} /> {t('Annonces prioritaires dans les résultats')}</p>
            {contactUrl ? <a href={contactUrl} target="_blank" rel="noopener noreferrer">{t('Passer Premium (99 DH/mois)')} <ChevronRight size={16} /></a> : <p role="alert">{t('Numéro WhatsApp indisponible.')}</p>}
          </div>
        ) : (
          <div className="catalog-banner__content catalog-banner__slide" key="market">
            <h1>{t('Achetez & vendez')}<br /><span>{t('en toute confiance !')}</span></h1>
            <p><ShieldCheck size={15} /> {t('Sécurisé')} <Zap size={15} /> {t('Rapide')}</p>
            <Link to="/safety">{t('Voir plus')} <ChevronRight size={16} /></Link>
          </div>
        )}
        {isFestiveSeason() && <FestiveBannerDecor shiftToggle={showBoost} />}
        {showBoost && (
          <div className="catalog-banner__controls" role="group" aria-label={t('Choisir une bannière')}>
            <button type="button" aria-label={t('Bannière Market')} aria-pressed={slide === 0} onClick={() => setSlide(0)} />
            <button type="button" aria-label={t('Bannière Boost')} aria-pressed={slide === 1} onClick={() => setSlide(1)} />
          </div>
        )}
      </section>
      {user && subscription.isError && <p role="alert" className="text-sm text-red-400">{t("Impossible de vérifier l'offre Boost.")} <button type="button" className="underline" onClick={() => void subscription.refetch()}>{t('Réessayer')}</button></p>}
    </>
  );
}

export function CatalogPage() {
  const festive = isFestiveSeason();
  const snowEnabled = useSnowEnabled();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const focusedSearchLocation = useRef<string | null>(null);
  const category = searchParams.get('category') ?? undefined;
  const [query, setQuery] = useState(searchParams.get('query') ?? '');
  const [city, setCity] = useState(searchParams.get('city') ?? '');
  const appliedQuery = searchParams.get('query') ?? '';
  const appliedCity = searchParams.get('city') ?? '';
  const emptyFilters = { priceMin: '', priceMax: '', yearMin: '', yearMax: '', mileageMax: '', fuel: '', transmission: '', availability: '' };
  // Tri et filtres gardés pour l'onglet : en revenant d'une annonce, on retrouve la même liste (et la même position).
  const [savedUi] = useState(readCatalogUi);
  const [sort, setSortState] = useState(readSavedSort);
  const [seed] = useState(visitSeed);
  const setSort = (next: string) => { setSortState(next); saveSort(next); };
  const [filtersOpen, setFiltersOpen] = useState(savedUi?.filtersOpen ?? false);
  const [filters, setFilters] = useState<typeof emptyFilters>({ ...emptyFilters, ...savedUi?.filters });
  useEffect(() => {
    try { sessionStorage.setItem(CATALOG_UI_KEY, JSON.stringify({ filtersOpen, filters })); } catch { /* stockage indisponible */ }
  }, [filtersOpen, filters]);
  const setFilter = (field: keyof typeof emptyFilters, value: string) => setFilters((previous) => ({ ...previous, [field]: value }));
  const selectCity = (next: string) => {
    setCity(next);
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous);
      if (next) params.set('city', next); else params.delete('city');
      return params;
    }, { replace: true });
  };
  const t = useT();

  const debouncedFilters = useDebouncedValue(filters, 400);
  const listingFilters: ListingFilters = { category, city: appliedCity, query: appliedQuery, sort, ...(sort === 'random' ? { seed } : {}), ...debouncedFilters };
  const listingsQuery = useInfiniteQuery({
    queryKey: ['listings', listingFilters],
    queryFn: ({ pageParam }) => getListings(listingFilters, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
    // Garde les pages déjà chargées 30 min : au retour d'une annonce, la liste réapparaît telle quelle.
    gcTime: 30 * 60_000
  });
  const { isLoading } = listingsQuery;
  const data = listingsQuery.data?.pages.flatMap((page) => page.content);
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = listingsQuery;
  const loadMoreRef = useInfiniteScroll(() => { void fetchNextPage(); }, Boolean(hasNextPage) && !isFetchingNextPage && !isFetchNextPageError);
  const recentCount = listingsQuery.data?.pages[0]?.recentCount ?? 0;

  useEffect(() => {
    setQuery(appliedQuery);
    setCity(appliedCity);
  }, [appliedQuery, appliedCity]);

  useEffect(() => {
    if ((location.state as { focusSearch?: boolean } | null)?.focusSearch && data && focusedSearchLocation.current !== location.key) {
      focusedSearchLocation.current = location.key;
      revealSearch(searchInputRef.current);
    }
  }, [location.key, location.state, data]);

  const activeFilterCount = Object.values(filters).filter(Boolean).length;
  const filterInput = 'w-full rounded-xl border border-white/10 bg-black/20 p-3 text-white placeholder:text-stone/60';

  if (isLoading || !data) {
    if (!isLoading) return <ErrorPanel />;
    return <CatalogSkeleton />;
  }

  const applySearch = () => { trackSearch(query, { category: category ?? 'Toutes', city: appliedCity || undefined }); setSearchParams((previous) => {
    const next = new URLSearchParams(previous);
    query.trim() ? next.set('query', query.trim()) : next.delete('query');
    return next;
  }, { replace: true }); };
  const resetSearch = () => {
    setQuery('');
    setCity('');
    setFilters(emptyFilters);
    setSort(DEFAULT_SORT);
    setSearchParams({}, { replace: true });
  };

  return (
    <div className={`catalog-page space-y-5${festive ? ' is-festive' : ''}`}>
      {festive && snowEnabled && <Snowfall />}
      {festive && <NewYearFireworks />}
      <CatalogBanner />
      <section id="catalog-search" className="catalog-search-panel surface-card p-3 sm:p-4" aria-label="Recherche">
        <div className="catalog-search-bar flex w-full items-center gap-2 rounded-2xl border border-white/10 bg-black/20 p-1.5">
          <Search size={18} className="ml-2.5 shrink-0 text-stone" aria-hidden="true" />
          <label htmlFor="catalog-query" className="sr-only">Rechercher</label>
          <input id="catalog-query" ref={searchInputRef} type="search" enterKeyHint="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') applySearch(); }} placeholder="Marque, modèle ou mots-clés…" className="w-full bg-transparent text-[15px] text-white placeholder:text-stone/60 focus:outline-none focus-visible:outline-none" />
          <button type="button" onClick={applySearch} className="btn-accent inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"><span className="hidden sm:inline">Rechercher</span><ArrowRight size={16} aria-hidden="true" /><span className="sr-only sm:hidden">Rechercher</span></button>
        </div>
        <div className="catalog-toolbar">
          <div className="catalog-toolbar__city"><CityCombobox value={city} onChange={selectCity} placeholder="Ville" aria-label="Rechercher une ville" className="catalog-select catalog-city-combobox" /></div>
          <label className="sr-only" htmlFor="catalog-sort">Trier par</label>
          <select id="catalog-sort" value={sort} onChange={(e) => setSort(e.target.value)} className="catalog-select catalog-toolbar__sort">
            <option value="random">Découverte</option>
            <option value="featured">À la une</option>
            <option value="price_asc">Prix ↑</option>
            <option value="price_desc">Prix ↓</option>
            <option value="newest">Nouveautés</option>
            <option value="popular">Populaires</option>
          </select>
          <CategoryWheel value={category ?? ''} onChange={(value) => {
            trackCategory(value);
            setSearchParams((previous) => {
              const next = new URLSearchParams(previous);
              if (value) next.set('category', value); else next.delete('category');
              return next;
            }, { replace: true });
          }} />
          <button type="button" onClick={() => setFiltersOpen((open) => !open)} className="catalog-filter-toggle catalog-toolbar__filters press" aria-label={activeFilterCount ? `Filtres (${activeFilterCount} actifs)` : "Filtres"} aria-expanded={filtersOpen} aria-controls="catalog-detailed-filters">
            <SlidersHorizontal size={16} aria-hidden="true" /> <span className="catalog-toolbar__filters-label">Filtres</span>
            {activeFilterCount > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-ember px-1.5 text-[11px] font-bold text-white">{activeFilterCount}</span>}
          </button>
        </div>
        <AnimatePresence initial={false}>
          {filtersOpen && (
            <motion.div id="catalog-detailed-filters" key="filters" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
              <div className="mt-4 border-t border-white/10 pt-4">
              <div className="grid gap-4 text-sm text-stone sm:grid-cols-2 lg:grid-cols-3">
                <label className="block space-y-2">
                  <span>Catégorie</span>
                  <select value={category ?? ''} onChange={(event) => setSearchParams((previous) => { const next = new URLSearchParams(previous); event.target.value ? next.set('category', event.target.value) : next.delete('category'); return next; }, { replace: true })} className="w-full rounded-xl border border-white/10 bg-[#0b0c0e] p-3 text-white">
                    <option value="">Toutes</option>
                    {['Motos', 'Voitures', 'Jet Skis', 'Quads', 'Buggys', 'Pièces & Accessoires'].map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                <div className="space-y-2">
                  <span>Prix (DH)</span>
                  <div className="grid grid-cols-2 gap-2">
                    <input type="number" min="0" inputMode="numeric" value={filters.priceMin} onChange={(event) => setFilter('priceMin', event.target.value)} placeholder="Min" aria-label="Prix minimum" className={filterInput} />
                    <input type="number" min="0" inputMode="numeric" value={filters.priceMax} onChange={(event) => setFilter('priceMax', event.target.value)} placeholder="Max" aria-label="Prix maximum" className={filterInput} />
                  </div>
                </div>
                <div className="space-y-2">
                  <span>Année</span>
                  <div className="grid grid-cols-2 gap-2">
                    <input type="number" min="1900" max="2100" value={filters.yearMin} onChange={(event) => setFilter('yearMin', event.target.value)} placeholder="De" aria-label="Année minimum" className={filterInput} />
                    <input type="number" min="1900" max="2100" value={filters.yearMax} onChange={(event) => setFilter('yearMax', event.target.value)} placeholder="À" aria-label="Année maximum" className={filterInput} />
                  </div>
                </div>
                <label className="block space-y-2">
                  <span>Kilométrage max</span>
                  <input type="number" min="0" inputMode="numeric" value={filters.mileageMax} onChange={(event) => setFilter('mileageMax', event.target.value)} placeholder="Ex. 80000" className={filterInput} />
                </label>
                <label className="block space-y-2">
                  <span>Carburant</span>
                  <select value={filters.fuel} onChange={(event) => setFilter('fuel', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0b0c0e] p-3 text-white">
                    <option value="">Tous</option>
                    {fuelOptions.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                <label className="block space-y-2">
                  <span>Boîte de vitesses</span>
                  <select value={filters.transmission} onChange={(event) => setFilter('transmission', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0b0c0e] p-3 text-white">
                    <option value="">Toutes</option>
                    {transmissionOptions.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                {(!category || category === 'Pièces & Accessoires') && (
                  <label className="block space-y-2">
                    <span>Disponibilité (pièces)</span>
                    <select value={filters.availability} onChange={(event) => setFilter('availability', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0b0c0e] p-3 text-white">
                      <option value="">Toutes</option>
                      {availabilityOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  </label>
                )}
                {activeFilterCount > 0 && (
                  <button type="button" onClick={() => setFilters(emptyFilters)} className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/10 px-4 py-2 text-sm text-white">
                    <SlidersHorizontal size={14} /> Réinitialiser ({activeFilterCount})
                  </button>
                )}
              </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <section className="space-y-4">
        <div className="space-y-4">
          {(appliedQuery || appliedCity || category || activeFilterCount > 0 || sort !== DEFAULT_SORT) && (
            <div className="catalog-actions">
              <SavedSearchButton criteria={{
                category: category || undefined,
                city: appliedCity || undefined,
                query: appliedQuery || undefined,
                priceMin: Number(debouncedFilters.priceMin) > 0 ? Number(debouncedFilters.priceMin) : undefined,
                priceMax: Number(debouncedFilters.priceMax) > 0 ? Number(debouncedFilters.priceMax) : undefined
              }} />
              <button type="button" onClick={resetSearch} className="press inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm text-ember hover:bg-ember/10"><RotateCcw size={14} aria-hidden="true" /> Réinitialiser</button>
            </div>
          )}
          {sort === 'featured' && recentCount > 0 && (
            <p className="flex items-center gap-2 rounded-2xl border border-ember/30 bg-ember/10 px-4 py-3 text-sm text-white">
              <Zap size={16} className="text-ember" /> Annonces récentes affichées en premier — {recentCount} publiée{recentCount > 1 ? 's' : ''} il y a moins de 24 h
            </p>
          )}
          <div className={`grid grid-cols-2 gap-3 transition-opacity duration-300 sm:gap-5 lg:grid-cols-4${listingsQuery.isPlaceholderData ? ' opacity-50' : ''}`} aria-busy={listingsQuery.isPlaceholderData}>
            {data.map((item: any, index: number) => (
              <ListingCard key={item.id} listing={item} compact index={index} />
            ))}
            {isFetchingNextPage && Array.from({ length: 4 }, (_, index) => <ListingCardSkeleton key={`more-${index}`} />)}
          </div>
          {data.length === 0 && (
            <div className="surface-card flex flex-col items-center gap-3 p-10 text-center text-stone">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ember/10 text-ember"><SearchX size={22} aria-hidden="true" /></span>
              <p className="font-medium text-white">Aucune annonce ne correspond à votre recherche.</p>
              <button type="button" onClick={resetSearch} className="press rounded-full border border-white/10 px-4 py-2 text-sm text-white hover:border-ember">Effacer les critères</button>
            </div>
          )}
          {hasNextPage && <div ref={loadMoreRef} aria-hidden="true" className="h-px" />}
          <p className="sr-only" aria-live="polite">{isFetchingNextPage ? 'Chargement des annonces suivantes…' : ''}</p>
          {isFetchNextPageError && (
            <div className="flex flex-col items-center gap-2 text-sm text-stone">
              <p>Impossible de charger la suite.</p>
              <button type="button" onClick={() => void fetchNextPage()} className="press rounded-full border border-white/10 bg-white/5 px-5 py-2 text-white hover:border-ember/60">Réessayer</button>
            </div>
          )}
          {!hasNextPage && data.length > 8 && <p className="pt-2 text-center text-xs uppercase tracking-[0.2em] text-stone/50">Fond de 6e atteint, plus rien sur la route.</p>}
        </div>
      </section>
    </div>
  );
}
