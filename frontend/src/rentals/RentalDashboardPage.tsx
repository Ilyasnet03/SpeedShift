import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight, BarChart3, Building2, CalendarClock, CarFront, Check, Eye, Lock, MapPin,
  Pencil, Plus, Sparkles, Store, Trash2
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ApiError, assetUrl, deleteRentalVehicle, getAgencyStats, getMyRentalAgency, getMyRentalQuota, getMyRentalVehicles,
  saveRentalVehicle, thumbUrl, type RentalAgency, type RentalAgencyInput, type RentalVehicle
} from '../services/api';
import { useAuthStore } from '../store/authStore';
import { QuotaMeter } from '../components/PlanCards';
import { Delta, TrendChart, formatNumber } from '../components/charts';
import { daysBetween, localDay, shiftDay } from '../pages/admin/adminUtils';
import { AGENCY_PLANS, AgencyBadge, agencyPlanOf } from '../lib/agencyPlans';
import { AgencyForm, Drawer, VehicleForm } from './AgencyForms';
import { AgencyPlanGrid } from './AgencyOffers';
import { AgencyLogo, EASE, RENTAL_STATUS, dh } from './shared';
import { Contours } from './RouteMap';

type Tab = 'overview' | 'vehicles' | 'store' | 'offers';
const TABS: [Tab, string, typeof Eye][] = [['overview', 'Vue d’ensemble', BarChart3], ['vehicles', 'Véhicules', CarFront], ['store', 'Ma vitrine', Store], ['offers', 'Offres', Sparkles]];
const SKIP_KEY = 'speedshift-agency-skip-first-vehicle';

function useAgencyData(enabled: boolean, email?: string) {
  const agency = useQuery({ queryKey: ['my-rental-agency', email], queryFn: getMyRentalAgency, enabled, retry: false });
  const vehicles = useQuery({ queryKey: ['my-rental-vehicles', email], queryFn: getMyRentalVehicles, enabled: enabled && agency.isSuccess, retry: false });
  const quota = useQuery({ queryKey: ['my-rental-quota', email], queryFn: getMyRentalQuota, enabled: enabled && agency.isSuccess, retry: false });
  return { agency, vehicles, quota };
}

function useRefreshRentals() {
  const client = useQueryClient();
  return useCallback(() => {
    for (const key of ['my-rental-agency', 'my-rental-vehicles', 'my-rental-quota', 'agency-stats', 'rentals', 'rental-store', 'rental-agencies']) {
      void client.invalidateQueries({ queryKey: [key] });
    }
  }, [client]);
}

export function RentalDashboardPage() {
  const user = useAuthStore((state) => state.user);
  const isAgency = user?.role === 'AGENCY';
  const { agency, vehicles, quota } = useAgencyData(isAgency, user?.email);
  const [skipped, setSkipped] = useState(() => sessionStorage.getItem(SKIP_KEY) === '1');
  const [launched, setLaunched] = useState(false);

  if (!isAgency) return <NotAgency />;
  const missingStore = agency.isError && agency.error instanceof ApiError && agency.error.status === 404;
  if (agency.isLoading || (agency.isSuccess && vehicles.isLoading)) return <DashboardSkeleton />;
  if (agency.isError && !missingStore) {
    return <div className="rentx"><div role="alert" className="rx-empty"><p className="rx-empty__title">Impossible de charger votre espace agence.</p><button type="button" className="rent-btn mt-2" onClick={() => void agency.refetch()}>Réessayer</button></div></div>;
  }
  const list = vehicles.data ?? [];
  if (missingStore || !agency.data) return <Onboarding step={1} />;
  if (launched) return <Onboarding step={3} agency={agency.data} onDone={() => setLaunched(false)} />;
  if (list.length === 0 && !skipped) {
    return <Onboarding step={2} agency={agency.data} limitReached={false}
      onSkip={() => { sessionStorage.setItem(SKIP_KEY, '1'); setSkipped(true); }} onLaunched={() => setLaunched(true)} />;
  }
  return <Dashboard agency={agency.data} vehicles={list} quota={quota.data} />;
}

/* ---------------------------------------------------------------- Onboarding */

const STEPS = ['Votre agence', 'Premier véhicule', 'En ligne'];

function Onboarding({ step, agency, onSkip, onLaunched, onDone, limitReached }: {
  step: 1 | 2 | 3; agency?: RentalAgency; onSkip?: () => void; onLaunched?: () => void; onDone?: () => void; limitReached?: boolean;
}) {
  const user = useAuthStore((state) => state.user);
  const refresh = useRefreshRentals();
  const reduce = useReducedMotion();
  const [draft, setDraft] = useState<RentalAgencyInput | null>(null);
  return (
    <div className="rentx rx-dash rx-onboard mx-auto max-w-5xl">
      <header className="rx-onboard__head">
        <p className="rx-dash__kicker">Espace agence</p>
        <h1 className="rx-dash__title">{step === 1 ? `Bienvenue${user?.firstName ? `, ${user.firstName}` : ''}` : step === 2 ? 'Votre premier véhicule' : 'Votre agence est en ligne'}</h1>
        <p className="rx-dash__lead">{step === 1 ? 'Trois étapes pour recevoir vos premières demandes de location. Comptez moins de 5 minutes.' : step === 2 ? 'Un véhicule bien présenté, c’est la première demande qui arrive.' : 'Les clients peuvent maintenant vous trouver et vous contacter sur WhatsApp.'}</p>
        <ol className="rx-route" aria-label="Progression">
          <span className="rx-route__track" aria-hidden="true" />
          <motion.span className="rx-route__line" aria-hidden="true" initial={false} animate={{ scaleX: (step - 1) / (STEPS.length - 1) }} transition={{ duration: reduce ? 0 : 0.7, ease: EASE }} />
          {STEPS.map((label, index) => {
            const number = index + 1;
            const state = number < step ? 'done' : number === step ? 'current' : 'todo';
            return (
              <li key={label} className={`rx-route__stop is-${state}`} aria-current={state === 'current' ? 'step' : undefined}>
                <span className="rx-route__node">{state === 'done' ? <Check size={14} aria-hidden="true" /> : number}</span>
                <span className="rx-route__label">{label}</span>
              </li>
            );
          })}
        </ol>
      </header>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={reduce ? false : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -24 }} transition={{ duration: 0.32, ease: EASE }}>
          {step === 1 && (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
              <section className="rx-panel">
                <h2 className="rx-panel__title mb-5">Créez la vitrine de votre agence</h2>
                <AgencyForm defaults={{ email: user?.email ?? '' }} onChange={setDraft} onSaved={() => refresh()} submitLabel="Continuer" />
              </section>
              <aside className="space-y-3">
                <p className="rx-dash__kicker">Aperçu de votre vitrine</p>
                <StorePreview draft={draft} />
              </aside>
            </div>
          )}
          {step === 2 && agency && (
            <section className="rx-panel">
              <VehicleForm limitReached={limitReached} onSaved={() => { refresh(); onLaunched?.(); }} />
              <button type="button" className="rx-link mt-4" onClick={onSkip}>Je l’ajouterai plus tard</button>
            </section>
          )}
          {step === 3 && agency && (
            <section className="rx-panel rx-launch">
              <Contours className="rx-launch__lines" seed={agency.id + 3} rings={9} />
              <svg className="rx-launch__route" viewBox="0 0 240 60" aria-hidden="true">
                <path className="rx-launch__track" d="M12 44 C 70 44, 80 14, 120 14 S 180 44, 228 30" />
                <motion.path className="rx-launch__line" d="M12 44 C 70 44, 80 14, 120 14 S 180 44, 228 30"
                  initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.3, ease: EASE, delay: 0.15 }} />
                <circle className="rx-launch__start" cx="12" cy="44" r="4" />
                <motion.circle className="rx-launch__end" cx="228" cy="30" r="6"
                  initial={reduce ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 16, delay: 1.35 }} />
              </svg>
              <h2 className="rx-launch__title">Votre premier véhicule est publié</h2>
              <p className="rx-launch__text">Partagez le lien de votre vitrine sur vos réseaux et sur WhatsApp pour recevoir vos premières demandes plus vite.</p>
              <div className="mt-7 flex flex-wrap justify-center gap-2">
                <Link to={`/location/agence/${agency.id}`} className="rent-btn"><Store size={16} aria-hidden="true" /> Voir ma vitrine</Link>
                <button type="button" className="press btn-accent inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold" onClick={onDone}>Ouvrir le tableau de bord <ArrowRight size={16} aria-hidden="true" /></button>
              </div>
            </section>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function StorePreview({ draft }: { draft: RentalAgencyInput | null }) {
  const typed = draft?.name.trim() ?? '';
  const name = typed || 'Nom de votre agence';
  return (
    <div className="rx-preview">
      <Contours className="rx-preview__lines" seed={typed.length + 5} rings={8} />
      <div className="relative">
        <AgencyLogo agency={{ logo: draft?.logo ?? '', name: typed || '?' }} size={56} />
        <p className="rx-preview__name">{name}</p>
        <p className="rx-preview__city"><MapPin size={12} aria-hidden="true" />{draft?.city.trim() || 'Ville'}</p>
        <p className="rx-preview__about">{draft?.description.trim() || 'Votre présentation apparaîtra ici : services, horaires, livraison…'}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <span className="rent-btn rent-btn--wa pointer-events-none !h-9 !text-xs">WhatsApp</span>
          <span className="rent-btn pointer-events-none !h-9 !text-xs">Appeler</span>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Tableau de bord */

function Dashboard({ agency, vehicles, quota }: { agency: RentalAgency; vehicles: RentalVehicle[]; quota?: Awaited<ReturnType<typeof getMyRentalQuota>> }) {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'overview') as Tab;
  const setTab = (next: Tab) => setParams(next === 'overview' ? {} : { tab: next }, { replace: true });
  const [editing, setEditing] = useState<RentalVehicle | 'new' | null>(null);
  const closeDrawer = useCallback(() => setEditing(null), []);
  const refresh = useRefreshRentals();
  const plan = agencyPlanOf(quota?.plan);
  const limitReached = Boolean(quota && quota.limit !== null && quota.count >= quota.limit);
  const reduce = useReducedMotion();
  const online = vehicles.filter((vehicle) => vehicle.status === 'ACTIVE').length;

  return (
    <div className="rentx rx-dash">
      <motion.header className={`rx-store-hero rx-dash-hero${quota?.plan === 'PREMIUM' ? ' is-premium' : ''}`} initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }}>
        <Contours className="rx-store-hero__lines" seed={agency.id + 11} rings={10} />
        <div className="rx-store-hero__inner">
          <div className="rx-store-hero__logo"><AgencyLogo agency={agency} size={72} /></div>
          <div className="min-w-0 flex-1">
            <p className="rx-dash__kicker">Espace agence</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
              <h1 className="rx-store-hero__name rx-dash-hero__name">{agency.name}</h1>
              <AgencyBadge plan={quota?.plan} size="md" />
            </div>
            <p className="rx-store-hero__address"><MapPin size={14} aria-hidden="true" />{agency.city}</p>
            <dl className="rx-store-hero__facts">
              <div><dt>Disponibles</dt><dd className="tabular">{online}<small> / {vehicles.length} véhicule{vehicles.length > 1 ? 's' : ''}</small></dd></div>
              <div><dt>Offre</dt><dd>{plan.name}{quota?.planUntil && <small> jusqu’au {new Date(quota.planUntil).toLocaleDateString('fr-MA')}</small>}</dd></div>
            </dl>
          </div>
          <div className="rx-store-hero__actions">
            <Link to={`/location/agence/${agency.id}`} className="rent-btn"><Store size={16} aria-hidden="true" /> Ma vitrine</Link>
            <button type="button" className="press btn-accent inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold" onClick={() => (limitReached ? setTab('offers') : setEditing('new'))}>
              <Plus size={16} aria-hidden="true" /> <span>Ajouter<span className="hidden sm:inline"> un véhicule</span></span>
            </button>
          </div>
        </div>
      </motion.header>

      <LayoutGroup id="agency-tabs">
        <div className="rx-dash__tabs">
          <div className="rx-tabs" role="tablist" aria-label="Espace agence">
            {TABS.map(([id, label, Icon]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
                <Icon size={15} aria-hidden="true" />
                {id === 'overview' ? <><span className="hidden sm:inline">{label}</span><span className="sm:hidden">Aperçu</span></> : label}
                {id === 'vehicles' && <span className="rx-tabs__count tabular">{vehicles.length}</span>}
                {tab === id && <motion.span layoutId="agency-tab-line" className="rx-tabs__line" transition={{ type: 'spring', stiffness: 480, damping: 38 }} />}
              </button>
            ))}
          </div>
        </div>
      </LayoutGroup>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -6 }} transition={{ duration: 0.25, ease: EASE }}>
          {tab === 'overview' && <Overview agency={agency} vehicles={vehicles} quota={quota} onTab={setTab} />}
          {tab === 'vehicles' && <VehiclesTab vehicles={vehicles} quota={quota} limitReached={limitReached} onEdit={setEditing} onTab={setTab} />}
          {tab === 'store' && (
            <section className="rx-panel">
              <h2 className="rx-panel__title">Ma vitrine</h2>
              <p className="rx-panel__sub mb-6">Ces informations sont visibles par les clients sur votre page agence et sur chaque véhicule.</p>
              <AgencyForm agency={agency} onSaved={() => refresh()} />
            </section>
          )}
          {tab === 'offers' && (
            <section className="space-y-8">
              <div className="max-w-2xl">
                <h2 className="rx-section-title">Plus de véhicules, une meilleure place</h2>
                <p className="mt-2 text-[15px] leading-relaxed text-[var(--rx-mute)]">Mettez plus de véhicules en ligne, apparaissez plus haut dans les résultats et suivez les statistiques de votre parc.</p>
              </div>
              <AgencyPlanGrid current={quota?.plan ?? null} agencyName={agency.name} />
            </section>
          )}
        </motion.div>
      </AnimatePresence>

      <Drawer open={editing !== null} title={editing === 'new' ? 'Ajouter un véhicule' : 'Modifier le véhicule'} onClose={closeDrawer}>
        {editing !== null && (
          <VehicleForm key={editing === 'new' ? 'new' : editing.id} vehicle={editing === 'new' ? undefined : editing} limitReached={limitReached}
            onCancel={closeDrawer} onLimit={refresh} onSaved={() => { refresh(); closeDrawer(); }} />
        )}
      </Drawer>
    </div>
  );
}

function Overview({ agency, vehicles, quota, onTab }: { agency: RentalAgency; vehicles: RentalVehicle[]; quota?: Awaited<ReturnType<typeof getMyRentalQuota>>; onTab: (tab: Tab) => void }) {
  const user = useAuthStore((state) => state.user);
  const reduce = useReducedMotion();
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const stats = useQuery({ queryKey: ['agency-stats', user?.email, days], queryFn: () => getAgencyStats(days), placeholderData: (previous) => previous });
  const data = stats.data;
  const contacts = data ? data.whatsapp + data.calls + data.emails : 0;
  const series = useMemo(() => {
    const dates = daysBetween(shiftDay(localDay(new Date()), -(days - 1)), localDay(new Date()));
    const map = new Map((data?.dailyViews ?? []).map((item) => [item.date, item.count]));
    return { dates, values: dates.map((date) => map.get(date) ?? 0) };
  }, [data, days]);
  const checklist = [
    { done: Boolean(agency.logo), label: 'Ajouter le logo de l’agence', tab: 'store' as Tab },
    { done: agency.description.trim().length >= 80, label: 'Rédiger une présentation complète (80 caractères ou plus)', tab: 'store' as Tab },
    { done: vehicles.length >= 3, label: 'Publier au moins 3 véhicules', tab: 'vehicles' as Tab },
    { done: vehicles.length > 0 && vehicles.every((vehicle) => vehicle.photos.length >= 3), label: 'Mettre 3 photos ou plus sur chaque véhicule', tab: 'vehicles' as Tab },
    { done: Boolean(quota?.plan), label: 'Passer à Agence Pro pour être mieux placé', tab: 'offers' as Tab }
  ];
  const doneCount = checklist.filter((item) => item.done).length;
  const score = Math.round((doneCount / checklist.length) * 100);
  const available = vehicles.filter((vehicle) => vehicle.status === 'ACTIVE').length;
  const kpis = [
    { label: 'Fiches consultées', value: data?.views, delta: data ? <Delta current={data.views} previous={data.previousViews} /> : null },
    { label: 'Contacts reçus', value: data ? contacts : undefined, delta: data ? <Delta current={contacts} previous={data.previousContacts} /> : null },
    { label: 'Demandes WhatsApp', value: data?.whatsapp, delta: data && data.views ? <span className="rx-kpis__hint">{Math.round((data.whatsapp / data.views) * 100)} % des fiches vues</span> : null },
    { label: 'Appels et e-mails', value: data ? data.calls + data.emails : undefined, delta: data ? <span className="rx-kpis__hint">{data.calls} appel{data.calls > 1 ? 's' : ''}, {data.emails} e-mail{data.emails > 1 ? 's' : ''}</span> : null }
  ];

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="rx-section-head">
          <h2 className="rx-section-title">Performances</h2>
          <div className="rent-seg" role="group" aria-label="Période">
            {([7, 30, 90] as const).map((value) => <button key={value} type="button" aria-pressed={days === value} onClick={() => setDays(value)}>{value} jours</button>)}
          </div>
        </div>
        {stats.isError ? (
          <p role="alert" className="text-sm text-red-400">Statistiques indisponibles. <button type="button" className="underline" onClick={() => void stats.refetch()}>Réessayer</button></p>
        ) : (
          <dl className="rx-kpis">
            {kpis.map((item) => (
              <div key={item.label} className="rx-kpis__item">
                <dt>{item.label}</dt>
                <dd className="tabular">{item.value === undefined ? '–' : formatNumber(item.value)}</dd>
                <div className="rx-kpis__delta">{item.delta}</div>
              </div>
            ))}
          </dl>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="rx-panel">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="rx-panel__title">Fiches consultées par jour</h3>
            {data?.detailed && <span className="text-xs text-[var(--rx-mute)]">{days} derniers jours</span>}
          </div>
          {data?.detailed ? (
            <>
              <TrendChart dates={series.dates} ariaLabel="Fiches consultées par jour" series={[{ label: 'Fiches consultées', values: series.values, color: 'var(--rx-route)' }]} height={200} />
              <h4 className="rx-panel__title mt-7 text-sm">Par véhicule</h4>
              <ul className="rx-vstats">
                {data.vehicles.slice(0, 6).map((item) => {
                  const max = Math.max(1, ...data.vehicles.map((entry) => entry.views));
                  return (
                    <li key={item.vehicleId}>
                      <span className="rx-vstats__name">{item.title}</span>
                      <span className="rx-vstats__bar"><motion.i initial={reduce ? false : { scaleX: 0 }} animate={{ scaleX: item.views / max }} transition={{ duration: 0.7, ease: EASE }} /></span>
                      <span className="rx-vstats__value tabular">{item.views} vue{item.views > 1 ? 's' : ''}, <strong>{item.contacts}</strong> contact{item.contacts > 1 ? 's' : ''}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <div className="rx-locked">
              <div className="rx-locked__fake" aria-hidden="true">{Array.from({ length: 18 }, (_, index) => <i key={index} style={{ height: `${25 + ((index * 37) % 70)}%` }} />)}</div>
              <div className="rx-locked__cta">
                <Lock size={18} aria-hidden="true" />
                <p className="font-semibold text-[var(--rx-ink)]">Courbe et détail par véhicule</p>
                <p className="max-w-xs text-sm text-[var(--rx-mute)]">Voyez quels véhicules attirent le plus et ajustez vos prix. Inclus dans Agence Pro et Premium.</p>
                <button type="button" className="press btn-accent mt-2 inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold" onClick={() => onTab('offers')}>Voir les offres <ArrowRight size={15} aria-hidden="true" /></button>
              </div>
            </div>
          )}
        </section>

        <div className="space-y-6">
          <section className="rx-panel space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="rx-panel__title">Mon parc</h3>
              <span className="text-xs text-[var(--rx-mute)]"><strong className="text-[var(--rx-ink)]">{available}</strong> disponible{available > 1 ? 's' : ''} sur {vehicles.length}</span>
            </div>
            {quota && <QuotaMeter used={quota.count} limit={quota.limit} label="Véhicules publiés" />}
            {quota?.plan ? (
              <p className="flex items-center gap-2 text-xs text-[var(--rx-mute)]"><CalendarClock size={14} aria-hidden="true" />Offre {agencyPlanOf(quota.plan).name}{quota.planUntil ? ` jusqu’au ${new Date(quota.planUntil).toLocaleDateString('fr-MA')}` : ''}</p>
            ) : (
              <button type="button" onClick={() => onTab('offers')} className="rx-upsell">
                <span className="min-w-0 flex-1 text-left"><strong>Passez à Agence Pro</strong><span>{AGENCY_PLANS[1].vehicleLimit} véhicules et placement prioritaire</span></span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            )}
          </section>

          <section className="rx-panel">
            <div className="flex items-end justify-between gap-2">
              <div>
                <h3 className="rx-panel__title">Vitrine complète</h3>
                <p className="mt-0.5 text-xs text-[var(--rx-mute)]">{doneCount} étape{doneCount > 1 ? 's' : ''} sur {checklist.length}</p>
              </div>
              <span className="rx-score tabular">{score}<small> %</small></span>
            </div>
            <ol className="rx-checkroute">
              {checklist.map((item) => (
                <li key={item.label} className={item.done ? 'is-done' : ''}>
                  <button type="button" onClick={() => !item.done && onTab(item.tab)} disabled={item.done}>
                    <span className="rx-checkroute__node" aria-hidden="true">{item.done && <Check size={11} strokeWidth={3} />}</span>
                    <span className="rx-checkroute__label">{item.label}</span>
                    {!item.done && <ArrowRight size={14} className="rx-checkroute__go" aria-hidden="true" />}
                    <span className="sr-only">{item.done ? ' (fait)' : ' (à faire)'}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}

const FILTERS = [['ALL', 'Tous'], ['ACTIVE', 'Disponibles'], ['RENTED', 'Loués'], ['PAUSED', 'En pause']] as const;

function VehiclesTab({ vehicles, quota, limitReached, onEdit, onTab }: {
  vehicles: RentalVehicle[]; quota?: Awaited<ReturnType<typeof getMyRentalQuota>>; limitReached: boolean;
  onEdit: (vehicle: RentalVehicle | 'new') => void; onTab: (tab: Tab) => void;
}) {
  const reduce = useReducedMotion();
  const refresh = useRefreshRentals();
  const [filter, setFilter] = useState<'ALL' | RentalVehicle['status']>('ALL');
  const status = useMutation({
    mutationFn: ({ vehicle, value }: { vehicle: RentalVehicle; value: RentalVehicle['status'] }) => saveRentalVehicle({
      title: vehicle.title, brand: vehicle.brand, model: vehicle.model, year: vehicle.year, category: vehicle.category,
      dailyPrice: vehicle.dailyPrice, fuel: vehicle.fuel, transmission: vehicle.transmission, status: value, photos: vehicle.photos
    }, vehicle.id),
    onSuccess: refresh
  });
  const removal = useMutation({ mutationFn: deleteRentalVehicle, onSuccess: refresh });
  const counts = { ALL: vehicles.length, ACTIVE: 0, RENTED: 0, PAUSED: 0 } as Record<'ALL' | RentalVehicle['status'], number>;
  vehicles.forEach((vehicle) => { counts[vehicle.status] += 1; });
  const visible = filter === 'ALL' ? vehicles : vehicles.filter((vehicle) => vehicle.status === filter);

  return (
    <div className="space-y-6">
      <div className="rx-panel rx-fleetbar">
        <div className="min-w-[200px] flex-1">{quota && <QuotaMeter used={quota.count} limit={quota.limit} label="Véhicules publiés" />}</div>
        {limitReached ? (
          <button type="button" className="rx-upsell !w-auto" onClick={() => onTab('offers')}><span className="text-sm font-semibold">Plafond atteint : voir les offres</span><ArrowRight size={16} aria-hidden="true" /></button>
        ) : (
          <button type="button" className="press btn-accent inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold" onClick={() => onEdit('new')}><Plus size={16} aria-hidden="true" /> Ajouter un véhicule</button>
        )}
      </div>
      <LayoutGroup id="vehicle-filter">
        <div className="rx-tabs rx-tabs--ruled" role="group" aria-label="Filtrer par disponibilité">
          {FILTERS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label} <span className="rx-tabs__count tabular">{counts[id]}</span>
              {filter === id && <motion.span layoutId="vehicle-filter-line" className="rx-tabs__line" transition={{ type: 'spring', stiffness: 480, damping: 38 }} />}
            </button>
          ))}
        </div>
      </LayoutGroup>
      {(status.isError || removal.isError) && <p role="alert" className="text-sm text-red-400">Action impossible. Réessayez.</p>}
      {visible.length === 0 ? (
        <div className="rx-empty">
          <Contours className="rx-empty__lines" seed={7} rings={7} />
          <CarFront size={26} className="relative text-[var(--rx-route)]" aria-hidden="true" />
          <p className="rx-empty__title">{vehicles.length ? 'Aucun véhicule avec ce statut' : 'Aucun véhicule publié'}</p>
          {!vehicles.length && <button type="button" className="rent-btn relative mt-2" onClick={() => onEdit('new')}><Plus size={16} aria-hidden="true" /> Publier un véhicule</button>}
        </div>
      ) : (
        <motion.ul layout={!reduce} className="rx-fleet">
          <AnimatePresence mode="popLayout" initial={false}>
            {visible.map((vehicle, index) => (
              <motion.li key={vehicle.id} layout={!reduce} initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { delay: Math.min(index, 8) * 0.04, duration: 0.35, ease: EASE } }} exit={reduce ? undefined : { opacity: 0, scale: 0.96 }}
                className={`rx-fleet__item is-${vehicle.status.toLowerCase()}`}>
                <div className="rx-card__media">
                  {vehicle.photos[0] ? <img src={thumbUrl(assetUrl(vehicle.photos[0]))} alt="" loading="lazy" /> : (
                    <span className="rx-card__noimg"><Contours className="rx-card__noimg-lines" seed={vehicle.id} rings={7} /><CarFront size={26} aria-hidden="true" /></span>
                  )}
                  <span className={`rx-fleet__status is-${vehicle.status.toLowerCase()}`}><i aria-hidden="true" />{RENTAL_STATUS[vehicle.status]}</span>
                </div>
                <div className="rx-card__row">
                  <div className="min-w-0">
                    <p className="rx-card__title">{vehicle.title}</p>
                    <p className="rx-fleet__meta">{vehicle.category}<span className="rx-dot" />{vehicle.transmission}<span className="rx-dot" />{vehicle.photos.length} photo{vehicle.photos.length > 1 ? 's' : ''}</p>
                  </div>
                  <p className="rx-price"><span className="tabular">{dh(vehicle.dailyPrice)}</span><small>DH / jour</small></p>
                </div>
                <div className="rx-fleet__seg" role="group" aria-label={`Disponibilité de ${vehicle.title}`}>
                  {(['ACTIVE', 'RENTED', 'PAUSED'] as const).map((value) => (
                    <button key={value} type="button" aria-pressed={vehicle.status === value} disabled={status.isPending || vehicle.status === value}
                      className={`is-${value.toLowerCase()}`} onClick={() => status.mutate({ vehicle, value })}>{RENTAL_STATUS[value]}</button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <button type="button" className="rx-fleet__btn flex-1" onClick={() => onEdit(vehicle)}><Pencil size={14} aria-hidden="true" /> Modifier</button>
                  <button type="button" className="rx-fleet__btn rx-fleet__btn--danger" disabled={removal.isPending} aria-label={`Supprimer ${vehicle.title}`}
                    onClick={() => { if (window.confirm(`Supprimer « ${vehicle.title} » ?`)) removal.mutate(vehicle.id); }}><Trash2 size={15} aria-hidden="true" /></button>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </motion.ul>
      )}
    </div>
  );
}

function NotAgency() {
  const user = useAuthStore((state) => state.user);
  return (
    <div className="rentx">
      <div className="rx-empty mx-auto max-w-xl">
        <Contours className="rx-empty__lines" seed={19} rings={9} />
        <Building2 size={26} className="relative text-[var(--rx-route)]" aria-hidden="true" />
        <p className="rx-empty__title">Espace réservé aux agences de location</p>
        <p className="relative max-w-md text-sm text-[var(--rx-mute)]">{user ? 'Votre compte est un compte particulier. Pour publier un parc de location, créez un compte agence avec une autre adresse e-mail.' : 'Connectez-vous avec votre compte agence pour gérer votre parc.'}</p>
        <div className="relative mt-3 flex flex-wrap justify-center gap-2">
          <Link to="/location/partenaire" className="rent-btn">Découvrir l’offre agences</Link>
          <Link to="/location" className="rent-btn">Voir les locations</Link>
        </div>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="rentx rx-dash" role="status" aria-label="Chargement">
      <div className="rx-store-hero rx-store-hero--skeleton" />
      <div className="rx-kpis">{[0, 1, 2, 3].map((item) => <div key={item} className="rx-kpis__item"><span className="rx-skel h-3 w-24" /><span className="rx-skel mt-3 h-8 w-16" /></div>)}</div>
      <div className="rx-store-hero--skeleton h-64 rounded-[20px]" />
    </div>
  );
}
