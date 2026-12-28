import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { BellPlus, BellRing, Trash2, TriangleAlert, X } from 'lucide-react';
import { ApiError, createSavedSearch, deleteMyAccount, deleteSavedSearch, getSavedSearches, type SavedSearch, type SavedSearchInput } from './services/api';
import { useAuthStore } from './store/authStore';
import { useFavoritesStore } from './store/favoritesStore';

const errorText = (error: unknown, fallback: string) =>
  error instanceof ApiError && error.serverMessage ? error.serverMessage : fallback;

/** Lien vers le catalogue filtré comme l'alerte. */
export function savedSearchLink(search: SavedSearch) {
  const params = new URLSearchParams();
  if (search.category) params.set('category', search.category);
  if (search.city) params.set('city', search.city);
  if (search.query) params.set('query', search.query);
  const qs = params.toString();
  return qs ? `/catalog?${qs}` : '/catalog';
}

/** « Créer une alerte » à partir de la recherche affichée dans le catalogue. */
export function SavedSearchButton({ criteria }: { criteria: SavedSearchInput }) {
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const hasCriteria = Boolean(criteria.category || criteria.city || criteria.query || criteria.priceMin || criteria.priceMax);
  const create = useMutation({
    mutationFn: () => createSavedSearch(criteria),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['saved-searches'] });
      setMessage({ ok: true, text: `Alerte active : « ${saved.label} ». Vous serez prévenu à chaque nouvelle annonce.` });
    },
    onError: (error) => setMessage({ ok: false, text: errorText(error, "L'alerte n'a pas pu être créée. Réessayez.") })
  });

  if (!hasCriteria) return null;
  const onClick = () => {
    if (!user) {
      navigate('/login', { state: { from: location.pathname + location.search } });
      return;
    }
    setMessage(null);
    create.mutate();
  };

  return (
    <div className="saved-search">
      <button type="button" onClick={onClick} disabled={create.isPending} className="saved-search__btn press">
        {create.isSuccess ? <BellRing size={15} aria-hidden="true" /> : <BellPlus size={15} aria-hidden="true" />}
        {create.isPending ? 'Création…' : create.isSuccess ? 'Alerte créée' : 'Créer une alerte'}
      </button>
      <AnimatePresence>
        {message && (
          <motion.p key={message.text} role={message.ok ? 'status' : 'alert'} className={`saved-search__msg${message.ok ? '' : ' is-error'}`}
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {message.text}{message.ok && <> <Link to="/account#alertes">Gérer mes alertes</Link></>}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Mon compte : liste des alertes de recherche. */
export function SavedSearchesCard() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['saved-searches'], queryFn: getSavedSearches });
  const remove = useMutation({
    mutationFn: deleteSavedSearch,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['saved-searches'] })
  });
  const items = query.data ?? [];

  return (
    <section id="alertes" aria-labelledby="alerts-title" className="surface-card scroll-mt-24 space-y-4 p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <span className="plan-card__icon"><BellRing size={20} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1 space-y-1">
          <h2 id="alerts-title" className="text-base font-semibold text-white">Mes alertes</h2>
          <p className="text-sm text-stone">Vous êtes prévenu dans vos notifications dès qu’une annonce correspond. Les baisses de prix de vos favoris arrivent au même endroit.</p>
        </div>
      </div>
      {query.isLoading && <p className="text-sm text-stone">Chargement…</p>}
      {query.isError && <p role="alert" className="text-sm text-red-400">Impossible de charger vos alertes. <button type="button" className="underline" onClick={() => void query.refetch()}>Réessayer</button></p>}
      {query.isSuccess && items.length === 0 && (
        <p className="rounded-2xl border border-dashed border-white/10 p-4 text-sm text-stone">
          Aucune alerte pour l’instant. Dans le <Link to="/catalog" className="text-ember underline">catalogue</Link>, choisissez une catégorie, une ville ou des mots-clés, puis touchez « Créer une alerte ».
        </p>
      )}
      {items.length > 0 && (
        <ul className="divide-y divide-white/5 rounded-2xl border border-white/10">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 p-3">
              <Link to={savedSearchLink(item)} className="min-w-0 flex-1 truncate text-sm font-medium text-white hover:text-ember">{item.label}</Link>
              <button type="button" onClick={() => remove.mutate(item.id)} disabled={remove.isPending && remove.variables === item.id}
                aria-label={`Supprimer l’alerte ${item.label}`} className="press rounded-full p-2 text-stone hover:bg-white/5 hover:text-red-400 disabled:opacity-50">
                <Trash2 size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {remove.isError && <p role="alert" className="text-sm text-red-400">{errorText(remove.error, 'La suppression a échoué. Réessayez.')}</p>}
    </section>
  );
}

/** Mon compte : suppression définitive du compte (exigée par Google Play). */
export function DeleteAccountCard() {
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="delete-account-title" className="surface-card delete-account flex flex-wrap items-center gap-4 p-5 sm:p-6">
      <span className="plan-card__icon delete-account__icon"><TriangleAlert size={20} aria-hidden="true" /></span>
      <div className="min-w-0 flex-1 basis-56 space-y-1">
        <h2 id="delete-account-title" className="text-base font-semibold text-white">Supprimer mon compte</h2>
        <p className="text-sm text-stone">Efface définitivement votre compte, vos annonces, vos messages, vos favoris et vos alertes.</p>
      </div>
      <button type="button" onClick={() => setOpen(true)} className="press delete-account__btn">Supprimer mon compte</button>
      <AnimatePresence>{open && <DeleteAccountDialog onClose={() => setOpen(false)} />}</AnimatePresence>
    </section>
  );
}

function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const user = useAuthStore((state) => state.user);
  const replaceFavorites = useFavoritesStore((state) => state.replace);
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [understood, setUnderstood] = useState(false);
  const remove = useMutation({
    mutationFn: () => deleteMyAccount(password),
    onSuccess: () => {
      if (user?.email) replaceFavorites(user.email, []);
      // La déconnexion se fait sur la page de confirmation : faite ici, Mon compte (réservé aux connectés)
      // renverrait vers la page de connexion avant que le changement de page ne soit appliqué.
      navigate('/compte-supprime', { replace: true, state: { signOut: true } });
    }
  });

  return (
    <motion.div className="delete-dialog" role="presentation" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={(event) => { if (event.target === event.currentTarget && !remove.isPending) onClose(); }}>
      <motion.form role="dialog" aria-modal="true" aria-labelledby="delete-dialog-title" className="delete-dialog__panel"
        initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16 }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        onKeyDown={(event) => { if (event.key === 'Escape' && !remove.isPending) onClose(); }}
        onSubmit={(event) => { event.preventDefault(); if (understood && password) remove.mutate(); }}>
        <button type="button" onClick={onClose} disabled={remove.isPending} className="delete-dialog__close" aria-label="Fermer"><X size={18} /></button>
        <h2 id="delete-dialog-title">Supprimer définitivement votre compte ?</h2>
        <p>Seront effacés tout de suite et sans retour possible :</p>
        <ul>
          <li>vos annonces en ligne, archivées et brouillons ;</li>
          <li>vos conversations, avis et signalements ;</li>
          <li>vos favoris, alertes et notifications ;</li>
          <li>votre boutique ou votre agence de location, s’il y en a une.</li>
        </ul>
        <p>Un abonnement en cours n’est pas remboursé.</p>
        <label className="delete-dialog__field">
          <span>Confirmez avec votre mot de passe</span>
          <input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} autoFocus required />
        </label>
        <label className="delete-dialog__check">
          <input type="checkbox" checked={understood} onChange={(event) => setUnderstood(event.target.checked)} />
          <span>J’ai compris que cette suppression est définitive.</span>
        </label>
        {remove.isError && <p role="alert" className="delete-dialog__error">{errorText(remove.error, 'La suppression a échoué. Vérifiez votre connexion et réessayez.')}</p>}
        <div className="delete-dialog__actions">
          <button type="button" onClick={onClose} disabled={remove.isPending} className="press delete-dialog__cancel">Garder mon compte</button>
          <button type="submit" disabled={!understood || !password || remove.isPending} className="press delete-account__btn is-solid">
            {remove.isPending ? 'Suppression…' : 'Supprimer définitivement'}
          </button>
        </div>
      </motion.form>
    </motion.div>
  );
}

/** Ancien prix barré et pourcentage de baisse. */
export function PriceDrop({ price, previous, size = 'sm' }: { price: unknown; previous: unknown; size?: 'sm' | 'lg' }) {
  const now = Number(price);
  const before = Number(previous);
  if (!previous || !Number.isFinite(before) || !Number.isFinite(now) || !(now > 0) || before <= now) return null;
  const percent = Math.max(1, Math.round((1 - now / before) * 100));
  return (
    <span className={`price-drop${size === 'lg' ? ' is-lg' : ''}`}>
      <s aria-label={`Ancien prix ${before.toLocaleString('fr-MA')} DH`}>{before.toLocaleString('fr-MA')} DH</s>
      <span className="price-drop__pct">−{percent} %</span>
    </span>
  );
}
