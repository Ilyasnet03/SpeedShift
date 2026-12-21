/**
 * Amène la barre de recherche du catalogue à l'écran, y place le curseur et la met en évidence.
 * Appelée dans le clic lui-même quand c'est possible : sur iPhone, le clavier ne s'ouvre
 * que si le focus est donné pendant le geste de l'utilisateur.
 */
export function revealSearch(input?: HTMLInputElement | null) {
  const field = input ?? (document.getElementById('catalog-query') as HTMLInputElement | null);
  const panel = document.getElementById('catalog-search');
  if (!field || !panel) return false;
  field.focus({ preventScroll: true });
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  panel.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  panel.classList.remove('is-highlighted');
  void panel.offsetWidth; // relance l'animation si on appuie plusieurs fois
  panel.classList.add('is-highlighted');
  window.setTimeout(() => panel.classList.remove('is-highlighted'), 1400);
  return true;
}
