import { Building2, Crown, Gem, KeyRound, Star, Store, type LucideIcon } from 'lucide-react';
import { type Billing, type CurrentPlan, type PlanTier } from '../services/api';
import { type AuthUser } from '../store/authStore';
import { SUPPORT_PHONE, whatsappUrl } from './whatsapp';

/**
 * Grille des offres SpeedShift. Les prix et quotas doivent rester alignés sur
 * backend/.../service/SubscriptionPlans.java.
 */
export type SubscriptionPlan = PlanTier;

export const FREE_LISTING_LIMIT = 3;
export const PREMIUM_LISTING_LIMIT = 6;
export const PRO_LISTING_LIMIT = 12;
/** Annonces boostées au choix de l'abonné (Pro+ : toutes ses annonces). */
export const PREMIUM_BOOST_SLOTS = 2;
export const PRO_BOOST_SLOTS = 4;
export const PRO_TRIAL_DAYS = 7;
/** Paiement annuel : 10 mois payés, 2 offerts. */
export const YEARLY_MONTHS_PAID = 10;

export type PlanId = 'free' | 'premium' | 'pro' | 'pro_plus' | 'location';

export type Plan = {
  id: PlanId;
  tier?: PlanTier;
  name: string;
  audience: string;
  monthly: number | null;
  /** null = illimité */
  listingLimit: number | null;
  perks: string[];
  Icon: LucideIcon;
  highlight?: boolean;
  trial?: boolean;
};

export const PLANS: Plan[] = [
  {
    id: 'free', name: 'Gratuit', audience: 'Pour vendre de temps en temps', monthly: 0, listingLimit: FREE_LISTING_LIMIT, Icon: KeyRound,
    perks: [`${FREE_LISTING_LIMIT} annonces actives`, 'Messagerie et contact WhatsApp', 'Favoris et alertes de messages']
  },
  {
    id: 'premium', tier: 'PREMIUM', name: 'Premium', audience: 'Particuliers actifs', monthly: 99, listingLimit: PREMIUM_LISTING_LIMIT, Icon: Star,
    perks: [`${PREMIUM_LISTING_LIMIT} annonces actives`, `${PREMIUM_BOOST_SLOTS} annonces boostées au choix, en tête des résultats`, 'Vos autres annonces affichées sous chacune de vos annonces', 'Badge Premium sur le profil et les annonces', 'Statistiques des annonces']
  },
  {
    id: 'pro', tier: 'PRO', name: 'Pro', audience: 'Petits concessionnaires et garages', monthly: 249, listingLimit: PRO_LISTING_LIMIT, Icon: Store, highlight: true, trial: true,
    perks: [`${PRO_LISTING_LIMIT} annonces actives`, `${PRO_BOOST_SLOTS} annonces boostées au choix, en tête des résultats`, 'Boutique en ligne avec votre logo, ouverte depuis votre profil', '1 remontée automatique par jour', 'Suivi des contacts : vues, WhatsApp, appels', 'Rapport mensuel de performance']
  },
  {
    id: 'pro_plus', tier: 'PRO_PLUS', name: 'Pro+', audience: 'Grands concessionnaires', monthly: 499, listingLimit: null, Icon: Crown, trial: true,
    perks: ['Annonces illimitées', 'Toutes vos annonces boostées', 'Tout le contenu de l’offre Pro', 'Assistance prioritaire sur WhatsApp', 'Mise en ligne de votre stock par notre équipe']
  },
  {
    id: 'location', name: 'Location', audience: 'Agences de location', monthly: null, listingLimit: null, Icon: Building2,
    perks: ['Vitrine agence et catalogue de location', '5 véhicules gratuits', 'Agence Pro dès 299 DH/mois']
  }
];

export const planById = (id: PlanId) => PLANS.find((plan) => plan.id === id) as Plan;
export const planByTier = (tier: PlanTier) => PLANS.find((plan) => plan.tier === tier) as Plan;
export const planOf = (current: CurrentPlan | undefined) => (current && current !== 'FREE' ? planByTier(current) : planById('free'));

export const yearlyPrice = (monthly: number) => monthly * YEARLY_MONTHS_PAID;
export const tierRank = (current: CurrentPlan | undefined) => ['FREE', 'PREMIUM', 'PRO', 'PRO_PLUS'].indexOf(current ?? 'FREE');

export function priceLabel(plan: Plan, billing: Billing) {
  if (plan.monthly === null) return 'Sur devis';
  if (plan.monthly === 0) return 'Gratuit';
  return billing === 'YEARLY' ? `${yearlyPrice(plan.monthly)} DH/an` : `${plan.monthly} DH/mois`;
}

function billingText(plan: Plan, billing: Billing) {
  if (billing === 'TRIAL') return `l’essai gratuit de ${PRO_TRIAL_DAYS} jours`;
  if (plan.monthly === null) return 'un devis';
  return billing === 'YEARLY'
    ? `le paiement annuel à ${yearlyPrice(plan.monthly)} DH/an (2 mois offerts)`
    : `le paiement mensuel à ${plan.monthly} DH/mois`;
}

/** Message WhatsApp prérempli envoyé au support pour souscrire une offre. */
export function planWhatsappUrl(user: AuthUser | null, plan: Plan, billing: Billing, renew = false) {
  const who = user ? `${user.firstName} ${user.lastName}`.trim() : '';
  const intro = `Bonjour SpeedShift, je suis ${who || 'intéressé(e) par vos offres'}${user?.email ? ` (${user.email})` : ''}.`;
  const body = plan.id === 'location'
    ? 'Je gère une agence de location et je souhaite un devis pour l’offre Location (page agence, réservations, calendrier).'
    : `Je souhaite ${renew ? 'prolonger' : 'activer'} l’offre ${plan.name} avec ${billingText(plan, billing)}.`;
  const end = billing === 'TRIAL' ? ' Pouvez-vous activer mon essai ?' : ' Pouvez-vous m’indiquer les étapes de paiement ?';
  return whatsappUrl(SUPPORT_PHONE, `${intro} ${body}${end}`);
}

export function SubscriptionBadge({ plan }: { plan: SubscriptionPlan }) {
  const Icon = plan === 'PRO_PLUS' ? Gem : Star;
  const label = plan === 'PRO_PLUS' ? 'Pro+' : plan === 'PRO' ? 'Pro' : 'Premium';
  return <span className="inline-flex w-fit items-center gap-1 rounded-full bg-amber-400/15 px-2 py-1 text-xs font-semibold text-amber-400"><Icon size={13} aria-hidden="true" /> {label}</span>;
}
