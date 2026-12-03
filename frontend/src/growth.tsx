import { useState, type ChangeEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { assetUrl, getProStatus, getPublicStore, getReferral, requestProSubscription, saveDealerStore, uploadImage, type DealerStoreInput } from './services/api';
import { useAuthStore } from './store/authStore';
import { SUPPORT_PHONE, whatsappUrl } from './lib/whatsapp';
import { MOROCCAN_CITIES } from './lib/moroccoCities';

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
  const query = useQuery({ queryKey: ['pro-status'], queryFn: getProStatus });
  const price = query.data?.price ?? 124;
  return (
    <div className="space-y-3 rounded-2xl border border-amber-400/30 bg-amber-400/5 p-5">
      <h2 className="font-display text-2xl uppercase text-white">Abonnement Pro Concessionnaire</h2>
      <p className="text-2xl text-amber-400">{price} DH <span className="text-sm text-stone">/ mois</span></p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-stone">
        <li>Votre boutique en ligne avec page dédiée</li>
        <li>Annonces illimitées</li>
        <li>Toutes vos annonces boostées (affichées en premier)</li>
      </ul>
      {query.data?.pro && query.data.proUntil ? (
        <>
          <p className="text-sm text-white">Pro actif jusqu’au {new Date(query.data.proUntil).toLocaleDateString('fr-MA')}</p>
          <Link to="/ma-boutique" className={`${buttonClass} inline-flex`}>Gérer ma boutique</Link>
        </>
      ) : (
        <button type="button" className={`${buttonClass} inline-flex`} onClick={() => {
          const name = user ? `${user.firstName} ${user.lastName}`.trim() : '';
          const url = whatsappUrl(SUPPORT_PHONE, `Bonjour SpeedShift, je suis ${name || 'un concessionnaire'}${user?.email ? ` (${user.email})` : ''}. Je souhaite souscrire à l’abonnement Espace Pro (${price} DH/mois) pour avoir ma boutique et des annonces illimitées. Pouvez-vous m’indiquer les étapes ?`);
          if (user) requestProSubscription().catch(() => undefined);
          if (url) window.open(url, '_blank', 'noopener,noreferrer');
        }}>Souscrire sur WhatsApp</button>
      )}
    </div>
  );
}

const emptyStore: DealerStoreInput = { name: '', logo: '', phone: '', city: '', address: '', description: '' };

export function DealerDashboardPage() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['pro-status'], queryFn: getProStatus });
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
  const set = (patch: Partial<DealerStoreInput>) => setDraft({ ...form, ...patch });
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try { set({ logo: (await uploadImage(file)).url }); } finally { setUploading(false); event.target.value = ''; }
  }
  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <form className={`${panelClass} space-y-4 text-stone`} onSubmit={(event) => { event.preventDefault(); mutation.mutate(form); }}>
        <h1 className="font-display text-3xl uppercase text-white">Ma boutique</h1>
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
          <h1 className="font-display text-4xl text-white">{store.name} {pro && <span className="ml-2 align-middle text-xs uppercase text-amber-400">Pro</span>}</h1>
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
