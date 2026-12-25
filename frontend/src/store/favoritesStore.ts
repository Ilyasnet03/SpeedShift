import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { addFavoriteOnServer, removeFavoriteOnServer, syncFavorites } from '../services/api';
import { useAuthStore } from './authStore';

const GUEST = 'guest';

type FavoritesState = {
  byUser: Record<string, number[]>;
  toggle: (userKey: string, listingId: number) => void;
  replace: (userKey: string, ids: number[]) => void;
};

export const useFavoritesStore = create<FavoritesState>()(
  persist(
    (set, get) => ({
      byUser: {},
      toggle: (userKey, listingId) => {
        const current = get().byUser[userKey] ?? [];
        const adding = !current.includes(listingId);
        const next = adding ? [...current, listingId] : current.filter((id) => id !== listingId);
        set((state) => ({ byUser: { ...state.byUser, [userKey]: next } }));
        // Compte connecté : le favori est aussi enregistré sur le serveur (alertes de baisse de prix).
        if (userKey !== GUEST && useAuthStore.getState().user?.token) {
          void (adding ? addFavoriteOnServer(listingId) : removeFavoriteOnServer(listingId)).catch(() => undefined);
        }
      },
      replace: (userKey, ids) => set((state) => ({ byUser: { ...state.byUser, [userKey]: [...new Set(ids)] } }))
    }),
    { name: 'speedshift-favorites' }
  )
);

/**
 * À la connexion : envoie au serveur les favoris gardés sur l'appareil (y compris ceux ajoutés
 * avant de se connecter), puis reprend la liste complète du compte, commune à tous ses appareils.
 */
export function useFavoritesSync() {
  const email = useAuthStore((state) => state.user?.email);
  const token = useAuthStore((state) => state.user?.token);
  useEffect(() => {
    if (!email || !token) return;
    let cancelled = false;
    const { byUser, replace } = useFavoritesStore.getState();
    const local = [...new Set([...(byUser[email] ?? []), ...(byUser[GUEST] ?? [])])];
    syncFavorites(local)
      .then(({ ids }) => {
        if (cancelled) return;
        replace(email, ids);
        if ((useFavoritesStore.getState().byUser[GUEST] ?? []).length) replace(GUEST, []);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
    // Le jeton change à chaque rafraîchissement : seule la connexion d'un compte relance la synchronisation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email]);
}
