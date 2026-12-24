import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { assetUrl, deleteAdminUser, getAdminAgencies, setAdminAgencyPlan, setAdminUserEnabled, setAgencyVehicleLimit, type AdminAgency, type AgencyPlanTier } from './services/api';
import { AGENCY_PRO_LIMIT, AgencyBadge } from './lib/agencyPlans';
import { ArrowLeft, ChevronRight, ExternalLink, Store, Trash2 } from 'lucide-react';
import { AdminCard, AdminEmpty, AdminFilters, AdminList, AdminListItem, AdminSearch, AdminSectionHeader, StatusChip } from './pages/admin/AdminShell';
import { LoadingPanel, ErrorPanel } from './components/StatusPanels';

const button = 'admin-button justify-center disabled:opacity-50';
const labels = { ACTIVE: 'Actif', RENTED: 'Loué', PAUSED: 'En pause' };
const planNames: Record<AgencyPlanTier, string> = { PRO: 'Agence Pro', PREMIUM: 'Agence Premium' };

function activePlan(agency: AdminAgency): AgencyPlanTier | null {
  if (!agency.agencyPlan || !agency.agencyPlanUntil) return null;
  return new Date(agency.agencyPlanUntil).getTime() > Date.now() ? agency.agencyPlan : null;
}

const planActions: { label: string; plan: AgencyPlanTier | null; days: number }[] = [
  { label: 'Essai Pro 7 j', plan: 'PRO', days: 7 },
  { label: 'Agence Pro 30 j', plan: 'PRO', days: 30 },
  { label: 'Agence Pro 1 an', plan: 'PRO', days: 365 },
  { label: 'Premium 30 j', plan: 'PREMIUM', days: 30 },
  { label: 'Premium 1 an', plan: 'PREMIUM', days: 365 }
];

function AgencyDetails({ agency, onBack }: { agency: AdminAgency; onBack: () => void }) {
  const client = useQueryClient();
  const [limit, setLimit] = useState(String(agency.vehicleLimit));
  const refresh = () => Promise.all([
    client.invalidateQueries({ queryKey: ['admin'] }),
    client.invalidateQueries({ queryKey: ['my-rental-quota'] }),
    client.invalidateQueries({ queryKey: ['rentals'] }),
    client.invalidateQueries({ queryKey: ['rental-agencies'] }),
    client.invalidateQueries({ queryKey: ['rental-store'] })
  ]);
  const limitMutation = useMutation({
    mutationFn: (value: number) => setAgencyVehicleLimit(agency.userId, value),
    onSuccess: refresh
  });
  const planMutation = useMutation({
    mutationFn: ({ plan, days }: { plan: AgencyPlanTier | null; days: number }) => setAdminAgencyPlan(agency.userId, plan, days),
    onSuccess: refresh
  });
  const current = activePlan(agency);
  const enabledMutation = useMutation({
    mutationFn: () => setAdminUserEnabled(agency.userId, !agency.enabled),
    onSuccess: refresh
  });
  const deleteMutation = useMutation({
    mutationFn: () => deleteAdminUser(agency.userId),
    onSuccess: async () => { await refresh(); onBack(); }
  });
  const handleLimit = (event: FormEvent) => {
    event.preventDefault();
    const value = Number(limit);
    if (!Number.isSafeInteger(value) || value < 1 || value > 2147483647) return;
    limitMutation.mutate(value);
  };
  const limitLabel = current === 'PREMIUM' ? 'illimité' : current === 'PRO' ? Math.max(AGENCY_PRO_LIMIT, agency.vehicleLimit) : agency.vehicleLimit;
  return <div className="space-y-4">
    <button type="button" onClick={onBack} className="admin-button"><ArrowLeft size={16} aria-hidden="true" /> Retour aux agences</button>
    <AdminCard title="Agence" as="h3">
      <div className="flex items-center gap-4">
        {agency.store?.logo ? <img src={assetUrl(agency.store.logo)} alt="" className="h-16 w-16 shrink-0 rounded-2xl object-cover" /> : <span className="admin-avatar admin-avatar--lg" aria-hidden="true"><Store size={22} /></span>}
        <div className="min-w-0">
          <h3 className="break-words text-xl font-semibold text-white">{agency.store?.name ?? 'Magasin non configuré'}</h3>
          <p className="truncate text-sm text-stone">{agency.firstName} {agency.lastName} · {agency.accountEmail}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <AgencyBadge plan={current} />
            <StatusChip tone={agency.enabled ? 'success' : 'danger'}>{agency.enabled ? 'Compte actif' : 'Compte suspendu'}</StatusChip>
            <StatusChip tone={agency.emailVerified ? 'info' : 'warning'}>{agency.emailVerified ? 'E-mail vérifié' : 'E-mail non vérifié'}</StatusChip>
          </div>
        </div>
      </div>
      <dl className="admin-facts mt-5">
        <div><dt>Contact du compte</dt><dd>{agency.accountPhone || '—'}</dd></div>
        {agency.store && <>
          <div><dt>Contact de l’agence</dt><dd>{agency.store.phone} · {agency.store.email}</dd></div>
          <div><dt>Adresse</dt><dd>{agency.store.address}, {agency.store.city}</dd></div>
          <div className="sm:col-span-2"><dt>Description</dt><dd className="whitespace-pre-wrap">{agency.store.description}</dd></div>
        </>}
      </dl>
      {agency.store && agency.enabled && <Link className="admin-button mt-4" to={`/location/agence/${agency.store.id}`}><ExternalLink size={14} aria-hidden="true" /> Voir la vitrine publique</Link>}
    </AdminCard>
    <AdminCard title="Forfait" as="h3" subtitle={current && agency.agencyPlanUntil
        ? `${planNames[current]} actif jusqu’au ${new Date(agency.agencyPlanUntil).toLocaleDateString('fr-MA', { day: 'numeric', month: 'long', year: 'numeric' })}. Prolonger le même forfait ajoute les jours à la date de fin.`
        : agency.agencyPlan && agency.agencyPlanUntil ? `${planNames[agency.agencyPlan]} expiré le ${new Date(agency.agencyPlanUntil).toLocaleDateString('fr-MA')}.` : 'Essentiel (gratuit). Activez un forfait après réception du paiement.'}>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {planActions.map((action) => <button key={action.label} type="button" className={`${button} ${action.plan === 'PREMIUM' ? 'admin-button--gold' : ''}`} disabled={planMutation.isPending}
          onClick={() => planMutation.mutate({ plan: action.plan, days: action.days })}>{action.label}</button>)}
        {current && <button type="button" className={`${button} admin-button--danger`} disabled={planMutation.isPending} onClick={() => {
          if (window.confirm('Retirer le forfait de cette agence ? Elle repassera au forfait Essentiel.')) planMutation.mutate({ plan: null, days: 0 });
        }}>Retirer le forfait</button>}
      </div>
      {planMutation.isSuccess && <p role="status" className="mt-3 text-sm text-emerald-400">Forfait mis à jour. L’agence a été notifiée.</p>}
      {planMutation.isError && <p role="alert" className="mt-3 text-sm text-red-400">Impossible de modifier le forfait. Réessayez.</p>}
    </AdminCard>
    <AdminCard title={`Véhicules (${agency.vehicles.length} / ${limitLabel})`} as="h3" subtitle={`Le plafond s’applique à l’offre Essentiel ; Agence Pro garantit au moins ${AGENCY_PRO_LIMIT} véhicules et Premium est illimité.`}>
      <form onSubmit={handleLimit} className="flex flex-wrap items-end gap-2">
        <label className="block text-xs text-stone" htmlFor="agency-limit">Plafond de véhicules
          <input id="agency-limit" required type="number" min="1" max="2147483647" step="1" value={limit} onChange={(event) => setLimit(event.target.value)} className="admin-select mt-1 w-32" />
        </label>
        <button className={button} disabled={limitMutation.isPending}>Enregistrer</button>
      </form>
      <p className="mt-2 text-xs text-stone/70">Réduire le plafond ne supprime aucun véhicule.</p>
      {limitMutation.isSuccess && <p role="status" className="mt-2 text-sm text-emerald-400">Plafond enregistré.</p>}
      {limitMutation.isError && <p role="alert" className="mt-2 text-sm text-red-400">Impossible d’enregistrer le plafond. Réessayez.</p>}
      {agency.vehicles.length === 0 ? <AdminEmpty>Aucun véhicule.</AdminEmpty> : (
        <ul className="mt-4 divide-y divide-white/5">{agency.vehicles.map((vehicle) => (
          <li key={vehicle.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <span className="min-w-0 truncate text-white">{vehicle.title}</span>
            <span className="flex shrink-0 items-center gap-2"><StatusChip tone={vehicle.status === 'ACTIVE' ? 'success' : vehicle.status === 'RENTED' ? 'info' : 'neutral'}>{labels[vehicle.status]}</StatusChip><span className="tabular-nums text-stone">{new Intl.NumberFormat('fr-MA').format(vehicle.dailyPrice)} DH/j</span></span>
          </li>
        ))}</ul>
      )}
    </AdminCard>
    <AdminCard title="Compte" as="h3" subtitle="La suppression retire aussi le magasin et les véhicules de location.">
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <button type="button" className={button} disabled={enabledMutation.isPending} onClick={() => enabledMutation.mutate()}>{agency.enabled ? 'Suspendre le compte' : 'Réactiver le compte'}</button>
        <button type="button" className={`${button} admin-button--danger`} disabled={deleteMutation.isPending} onClick={() => {
          if (window.confirm(`Supprimer définitivement le compte de ${agency.firstName} ${agency.lastName} ? Son magasin et ses véhicules de location seront supprimés. Ses annonces de vente resteront sans propriétaire associé.`)) deleteMutation.mutate();
        }}><Trash2 size={14} aria-hidden="true" /> Supprimer le compte</button>
      </div>
      {(enabledMutation.isError || deleteMutation.isError) && <p role="alert" className="mt-3 text-sm text-red-400">Action impossible. Réessayez.</p>}
    </AdminCard>
  </div>;
}

type AgencyFilter = 'all' | 'paid' | 'free' | 'suspended';

export function AdminAgenciesTab() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<AgencyFilter>('all');
  // Agence ouverte dans l'adresse : « retour » ramène à la liste, à la même position.
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const selectedId = Number(params.get('agency')) || null;
  const setSelectedId = (id: number | null) => {
    if (id === null && (location.state as { adminBack?: boolean } | null)?.adminBack) { navigate(-1); return; }
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (id === null) next.delete('agency'); else next.set('agency', String(id));
      return next;
    }, { replace: id === null, state: id === null ? undefined : { adminBack: true } });
  };
  const query = useQuery({ queryKey: ['admin', 'agencies'], queryFn: getAdminAgencies });
  const selected = query.data?.find((agency) => agency.userId === selectedId);
  const matching = (query.data ?? []).filter((agency) => `${agency.store?.name ?? ''} ${agency.store?.city ?? ''} ${agency.store?.email ?? ''} ${agency.store?.phone ?? ''} ${agency.firstName} ${agency.lastName} ${agency.accountEmail} ${agency.accountPhone ?? ''}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const tests: Record<AgencyFilter, (agency: AdminAgency) => boolean> = { all: () => true, paid: (agency) => activePlan(agency) !== null, free: (agency) => activePlan(agency) === null, suspended: (agency) => !agency.enabled };
  const shown = matching.filter(tests[filter]);
  return <section className="space-y-5">
    {selectedId === null && <AdminSectionHeader title="Agences de location" description="Magasins, forfaits, plafonds de véhicules et comptes.">
      <div className="w-full sm:w-80"><AdminSearch value={search} onChange={setSearch} placeholder="Agence, ville ou compte" label="Rechercher une agence" /></div>
    </AdminSectionHeader>}
    {query.isLoading ? <LoadingPanel /> : query.isError || !query.data ? <ErrorPanel error={query.error} onRetry={() => void query.refetch()} /> : selectedId !== null ? (
      selected ? <AgencyDetails key={selected.userId} agency={selected} onBack={() => setSelectedId(null)} /> : <div className="space-y-3"><AdminEmpty>Ce compte agence n’existe plus.</AdminEmpty><button type="button" className="admin-button" onClick={() => setSelectedId(null)}>Retour aux agences</button></div>
    ) : <>
      <AdminFilters id="agencies" label="Filtrer les agences" value={filter} onChange={setFilter} options={([['all', 'Toutes'], ['paid', 'Pro / Premium'], ['free', 'Essentiel'], ['suspended', 'Suspendues']] as [AgencyFilter, string][]).map(([value, label]) => ({ value, label, count: matching.filter(tests[value]).length }))} />
      {shown.length === 0 ? <AdminEmpty>Aucune agence trouvée.</AdminEmpty> : (
        <AdminList>{shown.map((agency) => {
          const plan = activePlan(agency);
          return <AdminListItem key={agency.userId} className="admin-item--button">
            <button type="button" onClick={() => setSelectedId(agency.userId)} className="admin-item__button">
              {agency.store?.logo ? <img src={assetUrl(agency.store.logo)} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" /> : <span className="admin-avatar" aria-hidden="true"><Store size={18} /></span>}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-white">{agency.store?.name ?? 'Magasin non configuré'}</span>
                <span className="block truncate text-xs text-stone">{agency.store?.city ?? 'Ville non renseignée'} · {agency.firstName} {agency.lastName}</span>
                <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <AgencyBadge plan={plan} />
                  {!agency.enabled && <StatusChip tone="danger">Suspendu</StatusChip>}
                  <StatusChip>{agency.vehicles.length} / {plan === 'PREMIUM' ? '∞' : plan === 'PRO' ? Math.max(AGENCY_PRO_LIMIT, agency.vehicleLimit) : agency.vehicleLimit} véhicules</StatusChip>
                </span>
              </span>
              <ChevronRight className="shrink-0 text-stone" size={18} aria-hidden="true" />
            </button>
          </AdminListItem>;
        })}</AdminList>
      )}
    </>}
  </section>;
}
