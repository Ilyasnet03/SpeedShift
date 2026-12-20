import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getListingsByIds } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useFavoritesStore } from '../store/favoritesStore';
import { ErrorPanel, LoadingPanel } from '../components/StatusPanels';
import { ListingCard } from '../components/listing/ListingCard';

export function FavoritesPage() {
  const userKey = useAuthStore((state) => state.user?.email) ?? 'guest';
  const favoriteIds = useFavoritesStore((state) => state.byUser[userKey]);
  const ids = favoriteIds ?? [];
  const { data, isLoading, isError } = useQuery({ queryKey: ['listings', 'favorites', ids], queryFn: () => getListingsByIds(ids) });

  if (isLoading) return <LoadingPanel />;
  if (isError || !data) return <ErrorPanel />;
  const favorites = data;

  return (
    <section className="space-y-6">
      <div>
        <div className="text-[10px] uppercase tracking-[0.28em] text-ember">Mon compte</div>
        <h1 className="mt-2 font-display text-4xl uppercase text-white sm:text-5xl">Mes favoris</h1>
      </div>
      {favorites.length === 0 ? (
        <div className="rounded-[24px] border border-white/10 bg-[#121416] p-10 text-center text-stone">
          Vous n’avez pas encore de favoris. Touchez le cœur d’une annonce pour la retrouver ici.
          <Link to="/catalog" className="mt-4 inline-flex rounded-full bg-ember px-5 py-3 text-sm font-medium text-white">Parcourir le Market</Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5">
          {favorites.map((item: any) => <ListingCard key={item.id} listing={item} />)}
        </div>
      )}
    </section>
  );
}
