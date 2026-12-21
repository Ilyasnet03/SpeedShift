import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight, BarChart3, Building2, CalendarClock, CarFront, Check, CheckCircle2, Eye, ImageOff, Lock, MapPin,
  MessageCircle, Pencil, Phone, Plus, Rocket, Sparkles, Store, Trash2
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ApiError, assetUrl, deleteRentalVehicle, getAgencyStats, getMyRentalAgency, getMyRentalQuota, getMyRentalVehicles,
  saveRentalVehicle, thumbUrl, type RentalAgency, type RentalAgencyInput, type RentalVehicle
} from '../services/api';
import { useAuthStore } from '../store/authStore';
import { QuotaMeter } from '../components/PlanCards';
import { Delta, KpiCard, TrendChart, formatNumber } from '../components/charts';
import { daysBetween, localDay, shiftDay } from '../pages/admin/adminUtils';
import { AGENCY_PLANS, AgencyBadge, agencyPlanOf } from '../lib/agencyPlans';
import { AgencyForm, Drawer, VehicleForm } from './AgencyForms';
import { AgencyPlanGrid } from './AgencyOffers';
import { AgencyLogo, EASE, RENTAL_STATUS, dh } from './shared';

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
    return <div role="alert" className="rent-empty"><p className="font-semibold text-white">Impossible de charger votre espace agence.</p><button type="button" className="rent-btn mt-2" onClick={() => void agency.refetch()}>Réessayer</button></div>;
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
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="space-y-4">
        <div>
          <p className="rent-eyebrow">Espace agence</p>
          <h1 className="rent-dash-title">{step === 1 ? `Bienvenue${user?.firstName ? `, ${user.firstName}` : ''} !` : step === 2 ? 'Publiez votre premier véhicule' : 'Votre agence est en ligne'}</h1>
          <p className="mt-1 text-sm text-stone">{step === 1 ? 'Trois étapes pour recevoir vos premières demandes de location. Ça prend moins de 5 minutes.' : step === 2 ? 'Un véhicule bien présenté, c’est la première demande qui arrive.' : 'Les clients peuvent maintenant vous trouver et vous contacter sur WhatsApp.'}</p>
        </div>
        <ol className="rent-stepper" aria-label="Progression">
          {STEPS.map((label, index) => {
            const number = index + 1;
            const state = number < step ? 'done' : number === step ? 'current' : 'todo';
            return (
              <li key={label} className={`rent-stepper__item is-${state}`} aria-current={state === 'current' ? 'step' : undefined}>
                <span className="rent-stepper__dot">{state === 'done' ? <Check size={14} aria-hidden="true" /> : number}</span>
                <span className="rent-stepper__label">{label}</span>
              </li>
            );
          })}
          <motion.span className="rent-stepper__bar" initial={false} animate={{ scaleX: (step - 1) / (STEPS.length - 1) }} transition={{ duration: 0.6, ease: EASE }} aria-hidden="true" />
        </ol>
      </header>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={reduce ? false : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -24 }} transition={{ duration: 0.32, ease: EASE }}>
          {step === 1 && (
            <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
              <section className="surface-card p-5 sm:p-6">
                <h2 className="rent-block-title mb-4">Créez la vitrine de votre agence</h2>
                <AgencyForm defaults={{ email: user?.email ?? '' }} onChange={setDraft} onSaved={() => refresh()} submitLabel="Continuer" />
              </section>
              <aside className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-stone">Aperçu</p>
                <StorePreview draft={draft} />
              </aside>
            </div>
          )}
          {step === 2 && agency && (
            <section className="surface-card p-5 sm:p-6">
              <VehicleForm limitReached={limitReached} onSaved={() => { refresh(); onLaunched?.(); }} />
              <button type="button" className="mt-4 text-sm text-stone underline-offset-2 hover:text-white hover:underline" onClick={onSkip}>Je l’ajouterai plus tard</button>
            </section>
          )}
          {step === 3 && agency && (
            <section className="surface-card rent-launch p-6 sm:p-10">
              <motion.span className="rent-launch__icon" initial={reduce ? false : { scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.1 }}>
                <Rocket size={30} aria-hidden="true" />
              </motion.span>
              {!reduce && Array.from({ length: 14 }, (_, index) => (
                <motion.span key={index} className="rent-launch__spark" aria-hidden="true"
                  style={{ left: '50%', top: 64, background: index % 3 === 0 ? 'var(--accent)' : index % 3 === 1 ? '#fbbf24' : '#34d399' }}
                  initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                  animate={{ x: Math.cos((index / 14) * Math.PI * 2) * (90 + (index % 4) * 18), y: Math.sin((index / 14) * Math.PI * 2) * (60 + (index % 3) * 16), opacity: 0, scale: 0.4 }}
                  transition={{ duration: 1.1, delay: 0.25, ease: 'easeOut' }} />
              ))}
              <h2 className="mt-5 text-2xl font-bold text-white">Félicitations, votre premier véhicule est publié !</h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-stone">Partagez le lien de votre vitrine sur vos réseaux et sur WhatsApp pour recevoir vos premières demandes encore plus vite.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                <Link to={`/location/agence/${agency.id}`} className="rent-btn"><Store size={16} aria-hidden="true" /> Voir ma vitrine</Link>
                <button type="button" className="press btn-accent inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold" onClick={onDone}>Aller au tableau de bord <ArrowRight size={16} aria-hidden="true" /></button>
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
    <div className="rent-preview">
      <div className="rent-preview__cover" />
      <div className="rent-preview__body">
        <div className="-mt-10"><AgencyLogo agency={{ logo: draft?.logo ?? '', name: typed || '?' }} size={64} /></div>
        <p className="mt-2 truncate text-base font-semibold text-white">{name}</p>
        <p className="flex items-center gap-1 text-xs text-stone"><MapPin size={12} aria-hidden="true" />{draft?.city.trim() || 'Ville'}</p>
        <p className="mt-3 line-clamp-3 text-xs text-stone">{draft?.description.trim() || 'Votre présentation apparaîtra ici : services, horaires, livraison…'}</p>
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

  return (
    <div className="space-y-6">
      <motion.header className={`rent-dash-head${quota?.plan === 'PREMIUM' ? ' is-premium' : ''}`} initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }}>
        <AgencyLogo agency={agency} size={64} />
        <div className="min-w-0 flex-1">
          <p className="rent-eyebrow">Espace agence</p>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="rent-dash-title truncate">{agency.name}</h1>
            <AgencyBadge plan={quota?.plan} size="md" />
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone">
            <span className="inline-flex items-center gap-1"><MapPin size={12} aria-hidden="true" />{agency.city}</span>
            <span>Offre {plan.name}{quota?.planUntil ? ` · jusqu’au ${new Date(quota.planUntil).toLocaleDateString('fr-MA')}` : ''}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/location/agence/${agency.id}`} className="rent-btn"><Store size={16} aria-hidden="true" /> Ma vitrine</Link>
          <button type="button" className="press btn-accent inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold disabled:opacity-60" onClick={() => (limitReached ? setTab('offers') : setEditing('new'))}>
            <Plus size={16} aria-hidden="true" /> Ajouter un véhicule
          </button>
        </div>
      </motion.header>

      <LayoutGroup id="agency-tabs">
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <div className="notif-tabs my-tabs rent-tabs !mt-0" role="tablist" aria-label="Espace agence">
            {TABS.map(([id, label, Icon]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="whitespace-nowrap">
                {tab === id && <motion.span layoutId="agency-tab-pill" className="notif-tabs__pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                <Icon size={14} className="relative" aria-hidden="true" />{id === 'overview' ? <><span className="relative hidden sm:inline">{label}</span><span className="relative sm:hidden">Aperçu</span></> : <span className="relative">{label}</span>}
                {id === 'vehicles' && <span className="notif-tabs__count relative">{vehicles.length}</span>}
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
            <section className="surface-card p-5 sm:p-6">
              <h2 className="rent-block-title mb-1">Ma vitrine</h2>
              <p className="mb-5 text-sm text-stone">Ces informations sont visibles par les clients sur votre page agence et sur chaque véhicule.</p>
              <AgencyForm agency={agency} onSaved={() => refresh()} />
            </section>
          )}
          {tab === 'offers' && (
            <section className="space-y-6">
              <div className="text-center">
                <h2 className="rent-dash-title">Faites décoller vos réservations</h2>
                <p className="mx-auto mt-1 max-w-xl text-sm text-stone">Plus de véhicules en ligne, une meilleure place dans les résultats et des statistiques précises pour piloter votre parc.</p>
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
  const score = Math.round((checklist.filter((item) => item.done).length / checklist.length) * 100);
  const available = vehicles.filter((vehicle) => vehicle.status === 'ACTIVE').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="rent-block-title">Performances</h2>
        <div className="rent-seg" role="group" aria-label="Période">
          {([7, 30, 90] as const).map((value) => <button key={value} type="button" aria-pressed={days === value} onClick={() => setDays(value)}>{value} jours</button>)}
        </div>
      </div>
      {stats.isError ? (
        <p role="alert" className="text-sm text-red-400">Statistiques indisponibles. <button type="button" className="underline" onClick={() => void stats.refetch()}>Réessayer</button></p>
      ) : (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <KpiCard label="Fiches consultées" icon={<Eye size={15} />} value={data ? formatNumber(data.views) : '–'} delta={data ? <Delta current={data.views} previous={data.previousViews} /> : undefined} />
          <KpiCard label="Contacts reçus" icon={<MessageCircle size={15} />} value={data ? formatNumber(contacts) : '–'} delta={data ? <Delta current={contacts} previous={data.previousContacts} /> : undefined} />
          <KpiCard label="Demandes WhatsApp" icon={<MessageCircle size={15} />} value={data ? formatNumber(data.whatsapp) : '–'} hint={data && data.views ? `${Math.round((data.whatsapp / data.views) * 100)} % des fiches vues` : undefined} />
          <KpiCard label="Appels et e-mails" icon={<Phone size={15} />} value={data ? formatNumber(data.calls + data.emails) : '–'} hint={data ? `${data.calls} appel${data.calls > 1 ? 's' : ''} · ${data.emails} e-mail${data.emails > 1 ? 's' : ''}` : undefined} />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="surface-card relative overflow-hidden p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="rent-block-title">Fiches consultées par jour</h3>
            {data?.detailed && <span className="text-xs text-stone">{days} derniers jours</span>}
          </div>
          {data?.detailed ? (
            <>
              <TrendChart dates={series.dates} ariaLabel="Fiches consultées par jour" series={[{ label: 'Fiches consultées', values: series.values, color: 'var(--accent)' }]} height={200} />
              <h4 className="rent-card-heading mt-5 text-sm">Par véhicule</h4>
              <ul className="rent-vstats">
                {data.vehicles.slice(0, 6).map((item) => {
                  const max = Math.max(1, ...data.vehicles.map((entry) => entry.views));
                  return (
                    <li key={item.vehicleId}>
                      <span className="truncate">{item.title}</span>
                      <span className="rent-vstats__bar"><motion.i initial={{ width: 0 }} animate={{ width: `${(item.views / max) * 100}%` }} transition={{ duration: 0.7, ease: EASE }} /></span>
                      <span className="tabular text-xs text-stone">{item.views} vue{item.views > 1 ? 's' : ''} · <strong className="text-white">{item.contacts}</strong> contact{item.contacts > 1 ? 's' : ''}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <div className="rent-locked">
              <div className="rent-locked__fake" aria-hidden="true">{Array.from({ length: 14 }, (_, index) => <i key={index} style={{ height: `${25 + ((index * 37) % 70)}%` }} />)}</div>
              <div className="rent-locked__cta">
                <Lock size={18} aria-hidden="true" />
                <p className="font-semibold text-white">Courbe et détail par véhicule</p>
                <p className="text-xs text-stone">Voyez quels véhicules attirent le plus et ajustez vos prix. Inclus dans Agence Pro et Premium.</p>
                <button type="button" className="press btn-accent mt-2 inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold" onClick={() => onTab('offers')}>Débloquer <ArrowRight size={15} aria-hidden="true" /></button>
              </div>
            </div>
          )}
        </section>

        <div className="space-y-4">
          <section className="surface-card space-y-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="rent-block-title">Mon parc</h3>
              <span className="text-xs text-stone"><strong className="text-white">{available}</strong> disponible{available > 1 ? 's' : ''} sur {vehicles.length}</span>
            </div>
            {quota && <QuotaMeter used={quota.count} limit={quota.limit} label="Véhicules publiés" />}
            {quota?.plan ? (
              <p className="flex items-center gap-2 text-xs text-stone"><CalendarClock size={14} aria-hidden="true" />Offre {agencyPlanOf(quota.plan).name}{quota.planUntil ? ` jusqu’au ${new Date(quota.planUntil).toLocaleDateString('fr-MA')}` : ''}</p>
            ) : (
              <button type="button" onClick={() => onTab('offers')} className="rent-upsell">
                <Sparkles size={16} aria-hidden="true" />
                <span className="min-w-0 flex-1 text-left"><strong className="block text-white">Passez à Agence Pro</strong><span className="text-xs text-stone">{AGENCY_PLANS[1].vehicleLimit} véhicules et placement prioritaire</span></span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            )}
          </section>

          <section className="surface-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="rent-block-title">Vitrine complète</h3>
              <span className="tabular text-sm font-bold text-white">{score} %</span>
            </div>
            <div className="quota-meter mt-3" aria-hidden="true"><motion.span initial={{ width: 0 }} animate={{ width: `${score}%` }} transition={{ duration: 0.8, ease: EASE }} /></div>
            <ul className="mt-4 space-y-1.5">
              {checklist.map((item) => (
                <li key={item.label}>
                  <button type="button" onClick={() => !item.done && onTab(item.tab)} disabled={item.done} className={`rent-check${item.done ? ' is-done' : ''}`}>
                    {item.done ? <CheckCircle2 size={16} aria-hidden="true" /> : <span className="rent-check__dot" aria-hidden="true" />}
                    <span>{item.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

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
    <div className="space-y-4">
      <div className="surface-card flex flex-wrap items-center gap-4 p-4">
        <div className="min-w-[200px] flex-1">{quota && <QuotaMeter used={quota.count} limit={quota.limit} label="Véhicules publiés" />}</div>
        {limitReached ? (
          <button type="button" className="rent-upsell !w-auto" onClick={() => onTab('offers')}><Sparkles size={16} aria-hidden="true" /><span className="text-sm font-semibold text-white">Plafond atteint : passer à l’offre supérieure</span><ArrowRight size={16} aria-hidden="true" /></button>
        ) : (
          <button type="button" className="press btn-accent inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold" onClick={() => onEdit('new')}><Plus size={16} aria-hidden="true" /> Ajouter</button>
        )}
      </div>
      <div className="-mx-1 overflow-x-auto px-1">
        <div className="rent-chips" role="group" aria-label="Filtrer par disponibilité">
          {([['ALL', 'Tous'], ['ACTIVE', 'Disponibles'], ['RENTED', 'Loués'], ['PAUSED', 'En pause']] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {filter === id && <motion.span layoutId="vehicle-filter-pill" className="rent-chips__pill" transition={{ type: 'spring', stiffness: 480, damping: 36 }} />}
              <span className="relative">{label} <span className="opacity-60">{counts[id]}</span></span>
            </button>
          ))}
        </div>
      </div>
      {(status.isError || removal.isError) && <p role="alert" className="text-sm text-red-400">Action impossible. Réessayez.</p>}
      {visible.length === 0 ? (
        <div className="rent-empty">
          <span className="rent-empty__icon"><CarFront size={22} aria-hidden="true" /></span>
          <p className="font-semibold text-white">{vehicles.length ? 'Aucun véhicule dans cette catégorie' : 'Aucun véhicule publié'}</p>
          {!vehicles.length && <button type="button" className="rent-btn mt-2" onClick={() => onEdit('new')}><Plus size={16} aria-hidden="true" /> Publier un véhicule</button>}
        </div>
      ) : (
        <motion.ul layout={!reduce} className="rent-owner-grid">
          <AnimatePresence mode="popLayout" initial={false}>
            {visible.map((vehicle, index) => (
              <motion.li key={vehicle.id} layout={!reduce} initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { delay: Math.min(index, 8) * 0.04, duration: 0.35, ease: EASE } }} exit={reduce ? undefined : { opacity: 0, scale: 0.96 }}
                className={`rent-owner-card is-${vehicle.status.toLowerCase()}`}>
                <div className="rent-owner-card__media">
                  {vehicle.photos[0] ? <img src={thumbUrl(assetUrl(vehicle.photos[0]))} alt="" loading="lazy" /> : <span className="rent-card__noimg"><ImageOff size={20} aria-hidden="true" /></span>}
                  <span className={`my-status my-status--${vehicle.status === 'ACTIVE' ? 'published' : vehicle.status === 'RENTED' ? 'reserved' : 'sold'}`}>{RENTAL_STATUS[vehicle.status]}</span>
                </div>
                <div className="space-y-3 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">{vehicle.title}</p>
                      <p className="text-xs text-stone">{vehicle.category} · {vehicle.transmission} · {vehicle.photos.length} photo{vehicle.photos.length > 1 ? 's' : ''}</p>
                    </div>
                    <p className="rent-price shrink-0"><span className="tabular">{dh(vehicle.dailyPrice)}</span> DH<small>/j</small></p>
                  </div>
                  <div className="my-seg w-full" role="group" aria-label={`Disponibilité de ${vehicle.title}`} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}>
                    {(['ACTIVE', 'RENTED', 'PAUSED'] as const).map((value) => (
                      <button key={value} type="button" aria-pressed={vehicle.status === value} disabled={status.isPending || vehicle.status === value}
                        className={`my-seg__btn ${value === 'ACTIVE' ? 'is-published' : value === 'RENTED' ? 'is-reserved' : ''}`}
                        onClick={() => status.mutate({ vehicle, value })}>{RENTAL_STATUS[value]}</button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <button type="button" className="my-btn flex-1 justify-center" onClick={() => onEdit(vehicle)}><Pencil size={14} aria-hidden="true" /> Modifier</button>
                    <button type="button" className="my-btn my-btn--icon my-btn--danger" disabled={removal.isPending} aria-label={`Supprimer ${vehicle.title}`}
                      onClick={() => { if (window.confirm(`Supprimer « ${vehicle.title} » ?`)) removal.mutate(vehicle.id); }}><Trash2 size={15} aria-hidden="true" /></button>
                  </div>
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
    <div className="rent-empty mx-auto max-w-xl">
      <span className="rent-empty__icon"><Building2 size={22} aria-hidden="true" /></span>
      <p className="text-lg font-semibold text-white">Espace réservé aux agences de location</p>
      <p className="text-sm text-stone">{user ? 'Votre compte est un compte particulier. Pour publier un parc de location, créez un compte agence avec une autre adresse e-mail.' : 'Connectez-vous avec votre compte agence pour gérer votre parc.'}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Link to="/location/partenaire" className="rent-btn">Découvrir l’offre agences</Link>
        <Link to="/location" className="rent-btn">Voir les locations</Link>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5" role="status" aria-label="Chargement">
      <div className="rent-dash-head rent-skeleton h-24" />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[0, 1, 2, 3].map((item) => <div key={item} className="rent-skeleton h-28 rounded-2xl" />)}</div>
      <div className="rent-skeleton h-64 rounded-2xl" />
    </div>
  );
}

