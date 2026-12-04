import { Star } from 'lucide-react';

export type SubscriptionPlan = 'PREMIUM' | 'PRO';

export const premiumBenefits = [
  'Annonces illimitées et mises en avant',
  'Badge Premium sur le profil et les annonces',
  'Statistiques des annonces',
  'Rappel avant la fin de l’abonnement'
];

export const proBenefits = [
  'Tous les avantages Premium avec un badge Pro',
  'Boutique personnalisée et page dédiée',
  'Partage de la boutique sur WhatsApp',
  'Statistiques globales des annonces',
  'Assistance prioritaire sur WhatsApp'
];

export function SubscriptionBadge({ plan }: { plan: SubscriptionPlan }) {
  return <span className="inline-flex w-fit items-center gap-1 rounded-full bg-amber-400/15 px-2 py-1 text-xs font-semibold text-amber-400"><Star size={13} aria-hidden="true" /> {plan === 'PRO' ? 'Pro' : 'Premium'}</span>;
}
