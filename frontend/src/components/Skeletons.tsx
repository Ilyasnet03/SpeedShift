/** Squelettes de chargement : la mise en page apparaît tout de suite, sans saut. */
export function ListingCardSkeleton() {
  return (
    <div className="surface-card flex h-full flex-col overflow-hidden" aria-hidden="true">
      <div className="skeleton aspect-square w-full" />
      <div className="flex flex-col gap-2 p-3 sm:p-4">
        <div className="skeleton h-4 w-4/5 rounded-md" />
        <div className="skeleton h-3 w-1/3 rounded-md" />
        <div className="skeleton mt-1 h-5 w-1/2 rounded-md" />
      </div>
    </div>
  );
}

export function CatalogSkeleton() {
  return (
    <div className="space-y-5" role="status" aria-live="polite">
      <span className="sr-only">Chargement des annonces…</span>
      <div className="skeleton h-40 rounded-[20px]" aria-hidden="true" />
      <div className="surface-card space-y-3 p-3 sm:p-4" aria-hidden="true">
        <div className="skeleton h-[52px] rounded-2xl" />
        <div className="grid grid-cols-2 gap-2.5 min-[900px]:grid-cols-4">
          <div className="skeleton h-12 rounded-xl" />
          <div className="skeleton h-12 rounded-xl" />
          <div className="skeleton h-12 rounded-xl" />
          <div className="skeleton h-12 rounded-xl" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => <ListingCardSkeleton key={index} />)}
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]" role="status" aria-live="polite">
      <span className="sr-only">Chargement de l'annonce…</span>
      <div className="skeleton aspect-[4/3] rounded-[20px]" aria-hidden="true" />
      <div className="space-y-4" aria-hidden="true">
        <div className="skeleton h-8 w-3/4 rounded-lg" />
        <div className="skeleton h-10 w-1/2 rounded-lg" />
        <div className="skeleton h-24 rounded-2xl" />
        <div className="skeleton h-40 rounded-2xl" />
      </div>
    </div>
  );
}
