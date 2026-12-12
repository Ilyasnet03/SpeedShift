import { useState, type ChangeEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { assetUrl, getAdminBoosts, getAdminListings, getAdminUsers, getMyListings, getMyListingStats, getProStatus, getPublicStore, getReferral, requestProSubscription, saveDealerStore, setAdminListingBoost, setAdminUserPremium, setAdminUserPro, uploadImage, type AdminUser, type DealerStoreInput } from './services/api';
import { useAuthStore } from './store/authStore';
import { SUPPORT_PHONE, whatsappUrl } from './lib/whatsapp';
import { MOROCCAN_CITIES } from './lib/moroccoCities';
import { proBenefits, SubscriptionBadge } from './lib/subscriptionOffers';
import { useT } from './lib/i18n';

const fieldClass = 'w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white';
const panelClass = 'rounded-[28px] border border-white/10 bg-[#121416] p-5 sm:p-6';
const buttonClass = 'rounded-full bg-ember px-5 py-3 text-sm font-medium text-white disabled:opacity-60';

export function referralLink(code: string) {
  return `${window.location.origin}/login?ref=${code}`;
}

export function ReferralCard() {
  const query = useQuery({ queryKey: ['referral'], queryFn: getReferral });
  const [copied, setCopied] = useState(false);
  if (!query.data) return null;
  const link = referralLink(query.data.code);
  const message = `Rejoins SpeedShift, la marketplace auto & moto au Maroc ! Inscris-toi avec mon lien : ${link}`;
  return (
    <div className="mt-6 space-y-3 rounded-2xl border border-ember/30 bg-ember/5 p-4">
      <h2 className="text-lg text-white">Parrainez un vendeur</h2>
      <p className="text-sm text-stone">
        Quand un ami s’inscrit avec votre code et publie sa première annonce, vous gagnez chacun {query.data.rewardDays} jours de Premium (Boost).
      </p>
      <p className="text-sm text-white">Votre code : <span className="font-mono text-lg text-ember">{query.data.code}</span></p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-white"
          onClick={() => { void navigator.clipboard?.writeText(link); setCopied(true); }}>
          {copied ? 'Lien copié ✓' : 'Copier mon lien'}
        </button>
        <a className="rounded-full bg-emerald-600 px-4 py-2 text-sm text-white" target="_blank" rel="noreferrer"
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}>WhatsApp</a>
      </div>
      <p className="text-xs text-stone">{query.data.invited} invité(s) · {query.data.rewarded} récompensé(s)</p>
    </div>
  );
}

export function ProPlanCard() {
  const user = useAuthStore((state) => state.user);
  const t = useT();
  const query = useQuery({ queryKey: ['pro-status', user?.email], queryFn: getProStatus, enabled: Boolean(user) });
  const request = useMutation({ mutationFn: requestProSubscription });
  if (query.isLoading) return <p className="text-stone">{t('Chargement en cours…')}</p>;
  if (query.isError || !query.data) return <p role="alert" className="text-red-400">{t('Impossible de charger ces données.')} <button type="button" className="underline" onClick={() => void query.refetch()}>{t('Réessayer')}</button></p>;
  const price = query.data.price;
  const name = user ? `${user.firstName} ${user.lastName}`.trim() : '';
  const url = whatsappUrl(SUPPORT_PHONE, `Bonjour SpeedShift, je suis ${name || 'un concessionnaire'}${user?.email ? ` (${user.email})` : ''}. Je souhaite souscrire à l’abonnement Espace Pro (${price} DH/mois) pour avoir ma boutique et des annonces illimitées. Pouvez-vous m’indiquer les étapes ?`);
  return (
    <div className="space-y-3 rounded-2xl border border-amber-400/30 bg-amber-400/5 p-5">
      <h2 className="font-display text-2xl uppercase text-white">Abonnement Pro Concessionnaire</h2>
      <p className="text-2xl text-amber-400">{price} DH <span className="text-sm text-stone">/ mois</span></p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-stone">
        {proBenefits.map((benefit) => <li key={benefit}>{t(benefit)}</li>)}
      </ul>
      {query.data?.pro && query.data.proUntil ? (
        <>
          <p className="text-sm text-white">Pro actif jusqu’au {new Date(query.data.proUntil).toLocaleDateString('fr-MA')}</p>
          <Link to="/ma-boutique" className={`${buttonClass} inline-flex`}>Gérer ma boutique</Link>
        </>
      ) : (
        url ? <a href={url} target="_blank" rel="noopener noreferrer" className={`${buttonClass} inline-flex`} onClick={() => { if (user && !request.isPending) request.mutate(); }}>{t('Souscrire sur WhatsApp')}</a>
          : <p role="alert" className="text-red-400">{t('Numéro WhatsApp indisponible.')}</p>
      )}
      {request.isError && <p role="alert" className="text-sm text-red-400">{t('Impossible de notifier l’administrateur. Vous pouvez envoyer votre demande sur WhatsApp.')}</p>}
    </div>
  );
}

const emptyStore: DealerStoreInput = { name: '', logo: '', phone: '', city: '', address: '', description: '' };

export function DealerDashboardPage() {
  const client = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const t = useT();
  const query = useQuery({ queryKey: ['pro-status', user?.email], queryFn: getProStatus, enabled: Boolean(user) });
  const myListings = useQuery({ queryKey: ['my-listings', user?.email], queryFn: getMyListings, enabled: Boolean(query.data?.pro) });
  const myStats = useQuery({ queryKey: ['my-listing-stats', user?.email], queryFn: getMyListingStats, enabled: Boolean(query.data?.pro), staleTime: 0, refetchInterval: 30000 });
  const statsById = new Map((myStats.data ?? []).map((item) => [item.listingId, item]));
  const [draft, setDraft] = useState<DealerStoreInput | null>(null);
  const [uploading, setUploading] = useState(false);
  const mutation = useMutation({
    mutationFn: saveDealerStore,
    onSuccess: async () => { setDraft(null); await client.invalidateQueries({ queryKey: ['pro-status'] }); }
  });
  if (query.isLoading) return <p className="text-stone">Chargement…</p>;
  if (!query.data) return <p role="alert" className="text-red-400">Impossible de charger ces données.</p>;
  if (!query.data.pro) {
    return <section className="mx-auto max-w-2xl"><ProPlanCard /></section>;
  }
  const form = draft ?? query.data.store ?? emptyStore;
  const totals = myStats.data?.reduce((sum, item) => ({
    views: sum.views + item.views,
    whatsapp: sum.whatsapp + item.whatsapp,
    calls: sum.calls + item.calls,
    shares: sum.shares + item.shares,
    conversations: sum.conversations + item.messages
  }), { views: 0, whatsapp: 0, calls: 0, shares: 0, conversations: 0 });
  const storeUrl = query.data.store ? `${window.location.origin}/boutique/${query.data.store.id}` : null;
  const supportUrl = user ? whatsappUrl(SUPPORT_PHONE, `Bonjour SpeedShift, je suis ${user.firstName} ${user.lastName} (${user.email}), abonné Pro. Je souhaite une assistance prioritaire.`) : null;
  const set = (patch: Partial<DealerStoreInput>) => setDraft({ ...form, ...patch });
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try { set({ logo: (await uploadImage(file)).url }); } finally { setUploading(false); event.target.value = ''; }
  }
  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <div className={`${panelClass} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h1 className="font-display text-3xl uppercase text-white">{query.data.store?.name ?? 'Ma boutique'}</h1>
          <div className="mt-1"><SubscriptionBadge plan="PRO" /></div>
          <p className="text-sm text-stone">Pro actif jusqu’au {query.data.proUntil ? new Date(query.data.proUntil).toLocaleDateString('fr-MA') : ''} · annonces illimitées et mises en avant.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {query.data.store
            ? <Link to="/sell" className={buttonClass}>+ Ajouter une annonce à ma boutique</Link>
            : <span className="text-sm text-amber-300">Enregistrez d’abord votre boutique pour publier.</span>}
          {query.data.store && <Link to={`/boutique/${query.data.store.id}`} className="rounded-full border border-white/10 px-5 py-3 text-sm text-white">Voir ma boutique</Link>}
          {storeUrl && <a href={`https://wa.me/?text=${encodeURIComponent(`Découvrez ma boutique ${query.data.store?.name} sur SpeedShift : ${storeUrl}`)}`} target="_blank" rel="noopener noreferrer" className="rounded-full border border-emerald-500/50 px-5 py-3 text-sm text-emerald-400">{t('Partager ma boutique sur WhatsApp')}</a>}
          {supportUrl ? <a href={supportUrl} target="_blank" rel="noopener noreferrer" className="rounded-full border border-amber-400/50 px-5 py-3 text-sm text-amber-400">{t('Assistance prioritaire sur WhatsApp')}</a> : <p role="alert" className="text-sm text-red-400">{t('Numéro WhatsApp indisponible.')}</p>}
        </div>
      </div>

      <div className={`${panelClass} space-y-3`}>
        <h2 className="font-display text-2xl uppercase text-white">{t('Statistiques globales des annonces')}</h2>
        {myStats.isLoading ? <p>{t('Chargement en cours…')}</p> : myStats.isError || !totals ? (
          <p role="alert" className="text-red-400">{t('Impossible de charger ces données.')} <button type="button" className="underline" onClick={() => void myStats.refetch()}>{t('Réessayer')}</button></p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {([['Vues', totals.views], ['WhatsApp', totals.whatsapp], ['Appels', totals.calls], ['Partages', totals.shares], ['Conversations', totals.conversations]] as [string, number][]).map(([label, count]) => (
              <div key={label} className="rounded-xl border border-white/10 p-3"><p className="text-xs text-stone">{t(label)}</p><p className="text-xl font-semibold text-white">{count}</p></div>
            ))}
          </div>
        )}
      </div>

      <div className={`${panelClass} space-y-3`}>
        <h2 className="font-display text-2xl uppercase text-white">Annonces de la boutique{myListings.data && ` (${myListings.data.length})`}</h2>
        {myListings.isLoading || myStats.isLoading ? <p>{t('Chargement en cours…')}</p> : myListings.isError || myStats.isError || !myListings.data || !myStats.data ? (
          <p role="alert" className="text-red-400">{t('Impossible de charger ces données.')} <button type="button" className="underline" onClick={() => { if (myListings.isError) void myListings.refetch(); if (myStats.isError) void myStats.refetch(); }}>{t('Réessayer')}</button></p>
        ) : myListings.data.length === 0 ? <p className="text-sm text-stone">Aucune annonce pour le moment.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-stone">
              <thead className="text-xs uppercase text-stone/70">
                <tr><th className="py-2 pr-3">Annonce</th><th className="pr-3">Statut</th><th className="pr-3">Vues</th><th className="pr-3">WhatsApp</th><th className="pr-3">Appels</th><th className="pr-3">Conversations</th><th /></tr>
              </thead>
              <tbody>
                {myListings.data.map((listing) => {
                  const stats = statsById.get(listing.id);
                  return (
                    <tr key={listing.id} className="border-t border-white/10">
                      <td className="py-2 pr-3 text-white"><Link to={`/listing/${listing.id}`}>{listing.title}</Link></td>
                      <td className="pr-3">{listing.status}</td>
                      <td className="pr-3 text-white">{stats?.views ?? 0}</td>
                      <td className="pr-3">{stats?.whatsapp ?? 0}</td>
                      <td className="pr-3">{stats?.calls ?? 0}</td>
                      <td className="pr-3">{stats?.messages ?? 0}</td>
                      <td><Link to={`/listing/${listing.id}/edit`} className="text-xs text-ember">Modifier</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <form className={`${panelClass} space-y-4 text-stone`} onSubmit={(event) => { event.preventDefault(); mutation.mutate(form); }}>
        <h2 className="font-display text-2xl uppercase text-white">Informations de la boutique</h2>
        <label className="block">Nom de la boutique<input required maxLength={120} className={fieldClass} value={form.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="block">Ville<input required maxLength={120} list="store-cities" className={fieldClass} value={form.city} onChange={(e) => set({ city: e.target.value })} /></label>
        <datalist id="store-cities">{MOROCCAN_CITIES.map((city) => <option key={city} value={city} />)}</datalist>
        <label className="block">Téléphone<input required maxLength={50} placeholder="+212612345678" className={fieldClass} value={form.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
        <label className="block">Adresse<input maxLength={255} className={fieldClass} value={form.address ?? ''} onChange={(e) => set({ address: e.target.value })} /></label>
        <label className="block">Description<textarea maxLength={2000} rows={4} className={fieldClass} value={form.description ?? ''} onChange={(e) => set({ description: e.target.value })} /></label>
        <label className="block">Logo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={upload} className="mt-2 block w-full" /></label>
        {form.logo && <img src={assetUrl(form.logo)} alt="Logo" className="h-20 w-20 rounded-full object-cover" />}
        {mutation.isError && <p role="alert" className="text-red-400">Enregistrement impossible. Réessayez.</p>}
        {mutation.isSuccess && <p role="status" className="text-emerald-400">Boutique enregistrée.</p>}
        <div className="flex flex-wrap gap-3">
          <button className={buttonClass} disabled={uploading || mutation.isPending}>Enregistrer la boutique</button>
          {query.data.store && <Link to={`/boutique/${query.data.store.id}`} className="rounded-full border border-white/10 px-5 py-3 text-sm text-white">Voir ma boutique</Link>}
          <Link to="/sell" className="rounded-full border border-white/10 px-5 py-3 text-sm text-white">Publier une annonce</Link>
        </div>
        <p className="text-xs">Abonnement Pro actif jusqu’au {query.data.proUntil ? new Date(query.data.proUntil).toLocaleDateString('fr-MA') : ''} — annonces illimitées et boostées.</p>
      </form>
    </section>
  );
}

export function DealerStorePage({ renderListing }: { renderListing: (listing: any) => ReactNode }) {
  const { id = '' } = useParams();
  const query = useQuery({ queryKey: ['public-store', id], queryFn: () => getPublicStore(id) });
  if (query.isLoading) return <p className="text-stone">Chargement…</p>;
  if (!query.data) return <p role="alert" className="text-red-400">Boutique introuvable.</p>;
  const { store, listings, pro } = query.data;
  return (
    <section className="space-y-6">
      <div className={`${panelClass} flex flex-wrap items-center gap-4`}>
        {store.logo && <img src={assetUrl(store.logo)} alt={`Logo ${store.name}`} className="h-20 w-20 rounded-full object-cover" />}
        <div className="space-y-1">
          <h1 className="font-display text-4xl text-white">{store.name} {pro && <SubscriptionBadge plan="PRO" />}</h1>
          <p className="text-stone">{store.city}{store.address ? ` · ${store.address}` : ''}</p>
          <a className="text-sm text-ember" href={`tel:${store.phone}`}>{store.phone}</a>
        </div>
        {store.description && <p className="w-full text-sm text-stone">{store.description}</p>}
      </div>
      {listings.length === 0 ? <p className="text-stone">Aucune annonce pour le moment.</p> : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((listing) => <div key={listing.id}>{renderListing(listing)}</div>)}
        </div>
      )}
    </section>
  );
}

const DAY_MS = 86400000;
const isFuture = (value?: string | null) => Boolean(value) && new Date(value as string).getTime() > Date.now();
const fmtDate = (value?: string | null) => (value ? new Date(value).toLocaleDateString('fr-MA') : '—');
const extendFrom = (current: string | null | undefined, days: number) => {
  const base = isFuture(current) ? new Date(current as string).getTime() : Date.now();
  return new Date(base + days * DAY_MS).toISOString();
};
const smallBtn = 'rounded-full border border-white/15 px-3 py-1.5 text-xs text-white disabled:opacity-50';

type Plan = 'premium' | 'pro' | 'boost';

export function AdminSubscriptionsTab() {
  const client = useQueryClient();
  const users = useQuery({ queryKey: ['admin', 'users'], queryFn: getAdminUsers });
  const listings = useQuery({ queryKey: ['admin', 'listings'], queryFn: getAdminListings });
  const boosts = useQuery({ queryKey: ['admin', 'boosts'], queryFn: getAdminBoosts });
  const [plan, setPlan] = useState<Plan>('premium');
  const [search, setSearch] = useState('');
  const [days, setDays] = useState(30);
  const [notice, setNotice] = useState('');
  const refresh = async () => { await client.invalidateQueries({ queryKey: ['admin'] }); await client.invalidateQueries({ queryKey: ['listings'] }); await client.invalidateQueries({ queryKey: ['home'] }); };
  const run = useMutation({
    mutationFn: async (action: () => Promise<unknown>) => action(),
    onSuccess: async () => { setNotice('Modification enregistrée ✓'); await refresh(); },
    onError: () => setNotice('Action impossible. Réessayez.')
  });
  const needle = search.trim().toLowerCase();
  const userMatches = (users.data ?? []).filter((u) => needle && `${u.firstName} ${u.lastName} ${u.email} ${u.phone ?? ''}`.toLowerCase().includes(needle)).slice(0, 6);
  const listingMatches = (listings.data ?? []).filter((l) => needle && `${l.id} ${l.title} ${l.sellerName ?? ''}`.toLowerCase().includes(needle)).slice(0, 6);
  const durations = plan === 'boost' ? [7, 15, 30] : [30, 90, 365];
  const planLabel = plan === 'premium' ? 'Premium' : plan === 'pro' ? 'Pro (124 DH)' : 'Boost annonce';
  const changePlan = (next: Plan) => { setPlan(next); setSearch(''); setDays(next === 'boost' ? 7 : 30); setNotice(''); };
  const activateUser = (user: AdminUser) => run.mutate(() => plan === 'pro'
    ? setAdminUserPro(user.id, extendFrom(user.proUntil, days))
    : setAdminUserPremium(user.id, extendFrom(user.premiumUntil, days)));
  const premiumUsers = (users.data ?? []).filter((u) => isFuture(u.premiumUntil));
  const proUsers = (users.data ?? []).filter((u) => isFuture(u.proUntil));
  const activeBoosts = boosts.data ?? [];
  const userName = (id: number | null) => { const u = (users.data ?? []).find((item) => item.id === id); return u ? `${u.firstName} ${u.lastName}` : ''; };

  return (
    <section className="space-y-6">
      <div className={`${panelClass} space-y-4`}>
        <h2 className="font-display text-2xl uppercase text-white">Activer un abonnement ou un boost</h2>
        <div className="flex flex-wrap gap-2">
          {(['premium', 'pro', 'boost'] as Plan[]).map((item) => (
            <button key={item} type="button" aria-pressed={plan === item} onClick={() => changePlan(item)}
              className={`rounded-full border px-4 py-2 text-sm ${plan === item ? 'border-ember bg-ember text-white' : 'border-white/15 text-stone'}`}>
              {item === 'premium' ? 'Premium' : item === 'pro' ? 'Espace Pro' : 'Boost annonce'}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-stone">
          <span>Durée :</span>
          {durations.map((value) => (
            <button key={value} type="button" aria-pressed={days === value} onClick={() => setDays(value)}
              className={`rounded-full border px-3 py-1.5 text-xs ${days === value ? 'border-amber-400 text-amber-300' : 'border-white/15 text-stone'}`}>{value} j</button>
          ))}
        </div>
        <input value={search} onChange={(event) => setSearch(event.target.value)} className={fieldClass}
          placeholder={plan === 'boost' ? 'Rechercher une annonce (n°, titre, vendeur)…' : 'Rechercher un utilisateur (nom, email, téléphone)…'} />
        {needle && plan !== 'boost' && (
          <ul className="space-y-2">
            {userMatches.map((user) => (
              <li key={user.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 p-3 text-sm">
                <span className="text-white">{user.firstName} {user.lastName} <span className="text-xs text-stone">· {user.email}{user.phone ? ` · ${user.phone}` : ''}</span></span>
                <button type="button" disabled={run.isPending} className={smallBtn} onClick={() => activateUser(user)}>Activer {planLabel} +{days} j</button>
              </li>
            ))}
            {userMatches.length === 0 && <li className="text-sm text-stone">Aucun utilisateur trouvé.</li>}
          </ul>
        )}
        {needle && plan === 'boost' && (
          <ul className="space-y-2">
            {listingMatches.map((listing) => (
              <li key={listing.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 p-3 text-sm">
                <span className="text-white">#{listing.id} {listing.title} <span className="text-xs text-stone">· {listing.sellerName ?? 'Vendeur inconnu'}</span></span>
                <button type="button" disabled={run.isPending} className={smallBtn} onClick={() => run.mutate(() => setAdminListingBoost(listing.id, days))}>Booster +{days} j</button>
              </li>
            ))}
            {listingMatches.length === 0 && <li className="text-sm text-stone">Aucune annonce trouvée.</li>}
          </ul>
        )}
        {notice && <p role="status" className="text-sm text-emerald-400">{notice}</p>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <ActiveList title={`Premium actifs (${premiumUsers.length})`} empty="Aucun abonnement Premium actif.">
          {premiumUsers.map((u) => (
            <ActiveRow key={u.id} label={`${u.firstName} ${u.lastName}`} sub={u.email} until={u.premiumUntil}
              onExtend={() => run.mutate(() => setAdminUserPremium(u.id, extendFrom(u.premiumUntil, 30)))}
              onRemove={() => run.mutate(() => setAdminUserPremium(u.id, null))} busy={run.isPending} />
          ))}
        </ActiveList>
        <ActiveList title={`Pro actifs (${proUsers.length})`} empty="Aucun abonnement Pro actif.">
          {proUsers.map((u) => (
            <ActiveRow key={u.id} label={`${u.firstName} ${u.lastName}`} sub={u.email} until={u.proUntil}
              onExtend={() => run.mutate(() => setAdminUserPro(u.id, extendFrom(u.proUntil, 30)))}
              onRemove={() => run.mutate(() => setAdminUserPro(u.id, null))} busy={run.isPending} />
          ))}
        </ActiveList>
        <ActiveList title={`Annonces boostées (${activeBoosts.length})`} empty="Aucune annonce boostée.">
          {activeBoosts.map((b) => (
            <ActiveRow key={b.id} label={`#${b.id} ${b.title}`} sub={userName(b.sellerId)} until={b.boostedUntil}
              onExtend={() => run.mutate(() => setAdminListingBoost(b.id, 7))}
              onRemove={() => run.mutate(() => setAdminListingBoost(b.id, 0))} busy={run.isPending} extendLabel="+7 j" />
          ))}
        </ActiveList>
      </div>
    </section>
  );
}

function ActiveList({ title, empty, children }: { title: string; empty: string; children: ReactNode }) {
  const items = Array.isArray(children) ? children : [children];
  return (
    <div className={`${panelClass} space-y-3`}>
      <h3 className="font-display text-lg uppercase text-white">{title}</h3>
      {items.filter(Boolean).length === 0 ? <p className="text-sm text-stone">{empty}</p> : <ul className="space-y-2">{children}</ul>}
    </div>
  );
}

function ActiveRow({ label, sub, until, onExtend, onRemove, busy, extendLabel = '+30 j' }: { label: string; sub: string; until: string | null; onExtend: () => void; onRemove: () => void; busy: boolean; extendLabel?: string }) {
  return (
    <li className="space-y-2 rounded-xl border border-white/10 p-3 text-sm">
      <p className="text-white">{label}</p>
      <p className="text-xs text-stone">{sub} · jusqu’au {fmtDate(until)}</p>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={onExtend} className={smallBtn}>Prolonger {extendLabel}</button>
        <button type="button" disabled={busy} onClick={onRemove} className="rounded-full border border-red-500/40 px-3 py-1.5 text-xs text-red-400 disabled:opacity-50">Retirer</button>
      </div>
    </li>
  );
}
