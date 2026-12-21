import { Crown, Gem, KeyRound, type LucideIcon } from 'lucide-react';
import { type AgencyPlanTier, type Billing } from '../services/api';
import { type AuthUser } from '../store/authStore';
import { SUPPORT_PHONE, whatsappUrl } from './whatsapp';
import { PRO_TRIAL_DAYS } from './subscriptionOffers';

/**
 * Offres des agences de location. Prix et plafonds alignés sur
 * backend/.../service/AgencyPlans.java (paiement annuel = 10 mois).
 */
export type AgencyPlanId = 'essentiel' | 'pro' | 'premium';

export type AgencyPlan = {
  id: AgencyPlanId;
  tier: AgencyPlanTier | null;
  name: string;
  pitch: string;
  monthly: number;
  vehicleLimit: number | null;
  Icon: LucideIcon;
  perks: string[];
  highlight?: boolean;
  trial?: boolean;
};

export const AGENCY_FREE_LIMIT = 5;
export const AGENCY_PRO_LIMIT = 25;

export const AGENCY_PLANS: AgencyPlan[] = [
  {
    id: 'essentiel', tier: null, name: 'Essentiel', pitch: 'Pour démarrer et tester la plateforme', monthly: 0,
    vehicleLimit: AGENCY_FREE_LIMIT, Icon: KeyRound,
    perks: [`Jusqu’à ${AGENCY_FREE_LIMIT} véhicules en ligne`, 'Vitrine agence avec logo et contacts', 'Demandes illimitées par WhatsApp et téléphone', 'Statistiques globales (vues, contacts)']
  },
  {
    id: 'pro', tier: 'PRO', name: 'Agence Pro', pitch: 'Pour les agences qui veulent plus de réservations', monthly: 299,
    vehicleLimit: AGENCY_PRO_LIMIT, Icon: Crown, highlight: true, trial: true,
    perks: [`Jusqu’à ${AGENCY_PRO_LIMIT} véhicules en ligne`, 'Placement prioritaire dans les résultats', 'Badge « Agence Pro » sur la vitrine et les annonces', 'Statistiques détaillées par véhicule', `Essai gratuit de ${PRO_TRIAL_DAYS} jours`]
  },
  {
    id: 'premium', tier: 'PREMIUM', name: 'Agence Premium', pitch: 'Pour dominer votre ville', monthly: 599,
    vehicleLimit: null, Icon: Gem,
    perks: ['Véhicules illimités', 'En tête de tous les résultats de location', 'Mise en avant dans « Agences à la une »', 'Badge Premium et vitrine mise en valeur', 'Statistiques détaillées et assistance prioritaire']
  }
];

export const agencyPlanOf = (tier: AgencyPlanTier | null | undefined) =>
  AGENCY_PLANS.find((plan) => plan.tier === (tier ?? null)) as AgencyPlan;

export const agencyRank = (tier: AgencyPlanTier | null | undefined) => (tier === 'PREMIUM' ? 2 : tier === 'PRO' ? 1 : 0);

export const agencyYearly = (monthly: number) => monthly * 10;

/** Message WhatsApp prérempli pour souscrire une offre agence (paiement hors ligne, activation par l'équipe). */
export function agencyPlanWhatsappUrl(user: AuthUser | null, agencyName: string | undefined, plan: AgencyPlan, billing: Billing) {
  const who = user ? `${user.firstName} ${user.lastName}`.trim() : '';
  const agency = agencyName ? ` de l’agence « ${agencyName} »` : '';
  const what = billing === 'TRIAL'
    ? `l’essai gratuit de ${PRO_TRIAL_DAYS} jours de l’offre ${plan.name}`
    : billing === 'YEARLY'
      ? `l’offre ${plan.name} en paiement annuel à ${agencyYearly(plan.monthly)} DH/an (2 mois offerts)`
      : `l’offre ${plan.name} à ${plan.monthly} DH/mois`;
  const end = billing === 'TRIAL' ? 'Pouvez-vous activer mon essai ?' : 'Pouvez-vous m’indiquer les étapes de paiement ?';
  return whatsappUrl(SUPPORT_PHONE, `Bonjour SpeedShift, je suis ${who || 'une agence de location'}${agency}${user?.email ? ` (${user.email})` : ''}. Je souhaite activer ${what}. ${end}`);
}

export function AgencyBadge({ plan, size = 'sm' }: { plan: AgencyPlanTier | null | undefined; size?: 'sm' | 'md' }) {
  if (!plan) return null;
  const Icon = plan === 'PREMIUM' ? Gem : Crown;
  return (
    <span className={`agency-badge agency-badge--${plan.toLowerCase()}${size === 'md' ? ' agency-badge--md' : ''}`}>
      <Icon size={size === 'md' ? 14 : 12} aria-hidden="true" /> {plan === 'PREMIUM' ? 'Premium' : 'Agence Pro'}
    </span>
  );
}
