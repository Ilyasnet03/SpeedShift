const BASE_TITLE = 'SpeedShift';
const DEFAULT_DESCRIPTION = 'SpeedShift — marketplace premium pour motos, voitures, jetski et quads au Maroc';

export function setPageMeta(title?: string, description?: string) {
  document.title = title ? `${title} | ${BASE_TITLE}` : BASE_TITLE;
  document.querySelector('meta[name="description"]')?.setAttribute('content', description || DEFAULT_DESCRIPTION);
}

const ROUTE_TITLES: Record<string, string> = {
  '/catalog': 'Annonces motos, voitures, jet-skis et quads au Maroc',
  '/accueil': 'Accueil',
  '/location': 'Location de véhicules au Maroc',
  '/location/partenaire': 'Agences de location : publiez votre parc',
  '/sell': 'Publier une annonce',
  '/login': 'Connexion',
  '/compare': 'Comparer des annonces',
  '/about': 'À propos',
  '/safety': 'Conseils anti-arnaque',
  '/contact': 'Contact',
  '/cgu': 'Conditions générales d’utilisation',
  '/confidentialite': 'Politique de confidentialité',
  '/suppression-compte': 'Supprimer votre compte',
  '/compte-supprime': 'Compte supprimé',
  '/mentions-legales': 'Mentions légales',
  '/favorites': 'Mes favoris',
  '/messages': 'Messages',
  '/my-listings': 'Mes annonces',
  '/account': 'Mon compte',
  '/notifications': 'Notifications',
  '/subscription': 'Abonnement Premium',
  '/agence': 'Espace agence',
  '/ma-boutique': 'Ma boutique',
  '/admin': 'Administration'
};

export function titleForPath(pathname: string): string | undefined {
  if (pathname.startsWith('/listing/') || pathname.startsWith('/location/agence/') || pathname.startsWith('/messages/') || pathname.startsWith('/boutique/')) return undefined;
  return ROUTE_TITLES[pathname];
}
