import logoSpeedshift from '../assets/logo-speedshift.jpeg';
import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { motion } from 'framer-motion';
import { ChevronRight, Rocket, Search, ShieldCheck, SlidersHorizontal, Zap } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { getListings, getProStatus, getSubscriptionInfo, type ListingFilters } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useT } from '../lib/i18n';
import { CityCombobox } from '../CityCombobox';
import { availabilityOptions, fuelOptions, transmissionOptions } from '../lib/listingUtils';
import { boostContactUrl } from '../lib/boost';
import { ErrorPanel, LoadingPanel } from '../components/StatusPanels';
import { ListingCard } from '../components/listing/ListingCard';
import { CategoryWheel } from '../components/CategoryWheel';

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
            {contactUrl ? <a href={contactUrl} target="_blank" rel="noopener noreferrer">{t('Activer mon Boost (99 DH/mois)')} <ChevronRight size={16} /></a> : <p role="alert">{t('Numéro WhatsApp indisponible.')}</p>}
          </div>
        ) : (
          <div className="catalog-banner__content catalog-banner__slide" key="market">
            <h1>{t('Achetez & vendez')}<br /><span>{t('en toute confiance !')}</span></h1>
            <p><ShieldCheck size={15} /> {t('Sécurisé')} <Zap size={15} /> {t('Rapide')}</p>
            <Link to="/safety">{t('Voir plus')} <ChevronRight size={16} /></Link>
          </div>
        )}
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
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const focusedSearchLocation = useRef<string | null>(null);
  const category = searchParams.get('category') ?? undefined;
  const [query, setQuery] = useState(searchParams.get('query') ?? '');
  const [city, setCity] = useState(searchParams.get('city') ?? '');
  const appliedQuery = searchParams.get('query') ?? '';
  const appliedCity = searchParams.get('city') ?? '';
  const [sort, setSort] = useState('newest');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const emptyFilters = { priceMin: '', priceMax: '', yearMin: '', yearMax: '', mileageMax: '', fuel: '', transmission: '', availability: '' };
  const [filters, setFilters] = useState(emptyFilters);
  const setFilter = (field: keyof typeof emptyFilters, value: string) => setFilters((previous) => ({ ...previous, [field]: value }));
  const selectCity = (next: string) => {
    setCity(next);
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous);
      if (next) params.set('city', next); else params.delete('city');
      return params;
    });
  };
  const t = useT();

  const debouncedFilters = useDebouncedValue(filters, 400);
  const listingFilters: ListingFilters = { category, city: appliedCity, query: appliedQuery, sort, ...debouncedFilters };
  const listingsQuery = useInfiniteQuery({
    queryKey: ['listings', listingFilters],
    queryFn: ({ pageParam }) => getListings(listingFilters, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
    placeholderData: keepPreviousData
  });
  const { isLoading } = listingsQuery;
  const data = listingsQuery.data?.pages.flatMap((page) => page.content);
  const totalResults = listingsQuery.data?.pages[0]?.totalElements ?? 0;
  const recentCount = listingsQuery.data?.pages[0]?.recentCount ?? 0;

  useEffect(() => {
    setQuery(appliedQuery);
    setCity(appliedCity);
  }, [appliedQuery, appliedCity]);

  useEffect(() => {
    if ((location.state as { focusSearch?: boolean } | null)?.focusSearch && data && focusedSearchLocation.current !== location.key) {
      searchInputRef.current?.focus();
      focusedSearchLocation.current = location.key;
    }
  }, [location.key, location.state, data]);

  const activeFilterCount = Object.values(filters).filter(Boolean).length;
  const filterInput = 'w-full rounded-xl border border-white/10 bg-black/20 p-3 text-white placeholder:text-stone/60';

  if (isLoading || !data) {
    if (!isLoading) return <ErrorPanel />;
    return <LoadingPanel />;
  }

  const applySearch = () => setSearchParams((previous) => {
    const next = new URLSearchParams(previous);
    query.trim() ? next.set('query', query.trim()) : next.delete('query');
    return next;
  });
  const resetSearch = () => {
    setQuery('');
    setCity('');
    setFilters(emptyFilters);
    setSort('newest');
    setSearchParams({});
  };

  return (
    <div className="catalog-page space-y-5">
      <CatalogBanner />
      <section className="catalog-search-panel rounded-[26px] border border-white/10 bg-[#121416] p-5">
        <div className="text-[10px] uppercase tracking-[0.28em] text-ember">Recherche</div>
        <h1 className="mt-1 font-display text-4xl uppercase text-white">Marketplace</h1>
        <div className="catalog-search-bar mt-4 flex w-full items-center gap-2 rounded-xl border border-white/10 bg-black/20 p-1.5">
          <Search size={18} className="ml-2 shrink-0 text-stone" />
          <input ref={searchInputRef} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') applySearch(); }} placeholder="Marque, modèle ou mots-clés…" className="w-full bg-transparent text-sm text-white placeholder:text-stone/60 focus:outline-none" />
          <button type="button" onClick={applySearch} className="rounded-lg bg-ember px-4 py-2 text-sm font-semibold text-white">GO</button>
        </div>
      </section>

      <section className="space-y-4">
        {filtersOpen && <aside id="catalog-detailed-filters" className="rounded-[26px] border border-white/10 bg-[#121416] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-[10px] uppercase tracking-[0.3em] text-ember">Critères de recherche</div>
            <button type="button" onClick={() => setFiltersOpen(false)} className="text-xs uppercase tracking-[0.2em] text-stone hover:text-white">Fermer</button>
          </div>
          <div className="grid gap-4 text-sm text-stone sm:grid-cols-2 lg:grid-cols-3">
            <label className="block space-y-2">
              <span>Catégorie</span>
              <select value={category ?? ''} onChange={(event) => setSearchParams((previous) => { const next = new URLSearchParams(previous); event.target.value ? next.set('category', event.target.value) : next.delete('category'); return next; })} className="w-full rounded-xl border border-white/10 bg-[#0b0c0e] p-3 text-white">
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
        </aside>}

        <div className="space-y-5">
          <div className="catalog-controls">
            <div className="catalog-select-row">
              <CityCombobox value={city} onChange={selectCity} placeholder="Toutes les villes" aria-label="Rechercher une ville" className="catalog-select catalog-city-combobox" />
              <label className="sr-only" htmlFor="catalog-sort">Trier par</label>
              <select id="catalog-sort" value={sort} onChange={(e) => setSort(e.target.value)} className="catalog-select">
                <option value="featured">À la une</option>
                <option value="price_asc">Prix ↑</option>
                <option value="price_desc">Prix ↓</option>
                <option value="newest">Nouveautés</option>
                <option value="popular">Populaires</option>
              </select>
            </div>
            <CategoryWheel value={category ?? ''} onChange={(value) => setSearchParams((previous) => {
              const next = new URLSearchParams(previous);
              if (value) next.set('category', value); else next.delete('category');
              return next;
            })} />
            <div className="catalog-result-row">
              <button type="button" onClick={() => setFiltersOpen((open) => !open)} className="inline-flex items-center gap-1 text-sm text-stone hover:text-white" aria-expanded={filtersOpen} aria-controls="catalog-detailed-filters">
                <SlidersHorizontal size={14} /> Filtres{activeFilterCount ? ` (${activeFilterCount})` : ''}
              </button>
              <button type="button" onClick={resetSearch} className="text-sm text-ember hover:text-white">Réinitialiser</button>
            </div>
          </div>
          {sort === 'featured' && recentCount > 0 && (
            <p className="flex items-center gap-2 rounded-[24px] border border-ember/40 bg-ember/10 px-4 py-3 text-sm text-white">
              <Zap size={16} className="text-ember" /> Annonces récentes affichées en premier — {recentCount} publiée{recentCount > 1 ? 's' : ''} il y a moins de 24 h
            </p>
          )}
          {totalResults > 0 && (
            <p className="text-sm text-stone" aria-live="polite">{totalResults} annonce{totalResults > 1 ? 's' : ''}</p>
          )}
          <div className={`grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4${listingsQuery.isPlaceholderData ? ' opacity-60' : ''}`}>
            {data.map((item: any) => (
              <ListingCard key={item.id} listing={item} compact />
            ))}
          </div>
          {data.length === 0 && <div className="rounded-[24px] border border-white/10 bg-[#121416] p-8 text-center text-stone">Aucune annonce ne correspond à votre recherche.</div>}
          {listingsQuery.hasNextPage && (
            <div className="flex justify-center">
              <button type="button" onClick={() => void listingsQuery.fetchNextPage()} disabled={listingsQuery.isFetchingNextPage} className="rounded-full border border-white/10 px-6 py-3 text-sm font-medium text-white hover:border-ember disabled:opacity-60">
                {listingsQuery.isFetchingNextPage ? 'Chargement…' : `Voir plus (${data.length} / ${totalResults})`}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
