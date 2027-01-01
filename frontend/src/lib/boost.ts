import { ArrowUpToLine, LayoutTemplate, Rocket, Siren, Star, Store, TrendingUp, type LucideIcon } from 'lucide-react';
import { type BoostDuration, type ListingOption } from '../services/api';
import { type AuthUser } from '../store/authStore';
import { whatsappUrl } from './whatsapp';
import { planById, planWhatsappUrl, PRO_TRIAL_DAYS, yearlyPrice } from './subscriptionOffers';
import { CONTACT_PHONE } from './contact';

export const BOOST_INTERVAL_MS = 60 * 60 * 1000;

export const BOOST_OPTIONS: BoostDuration[] = [7, 15, 30];

export const BOOST_PRICES: Record<BoostDuration, number> = { 7: 20, 15: 30, 30: 40 };

/** Options à l'unité — alignées sur ListingOptionService.ListingOption côté API. */
export const LISTING_OPTIONS: { id: ListingOption; label: string; price: number; days: number; description: string; Icon: LucideIcon }[] = [
  { id: 'BUMP', label: 'Remonter en tête', price: 10, days: 0, description: 'Votre annonce repasse en haut des résultats, comme si elle venait d’être publiée.', Icon: ArrowUpToLine },
  { id: 'URGENT', label: 'Badge Urgent', price: 15, days: 7, description: 'Un badge « Urgent » bien visible pendant 7 jours pour vendre plus vite.', Icon: Siren },
  { id: 'SHOWCASE', label: 'Vitrine accueil', price: 49, days: 7, description: 'Votre annonce en vitrine sur la page d’accueil pendant 7 jours.', Icon: LayoutTemplate }
];

export const listingOptionUrl = (user: AuthUser, listing: { id: number; title: string }, option: (typeof LISTING_OPTIONS)[number]) =>
  whatsappUrl(CONTACT_PHONE, `Bonjour SpeedShift, je suis ${user.firstName} ${user.lastName} (${user.email}). Je souhaite l’option « ${option.label} » à ${option.price} DH${option.days ? ` (${option.days} jours)` : ''} pour mon annonce #${listing.id} « ${listing.title} ». Pouvez-vous m’indiquer les étapes de paiement ?`);

const emailKey = (user: AuthUser) => encodeURIComponent(user.email.toLowerCase());
/** Ancienne clé (heure du dernier affichage), relue une fois pour ne pas réafficher l'offre à tout le monde. */
const legacyShownKey = (user: AuthUser) => `speedshift-boost-last-shown:${emailKey(user)}`;
const lastActiveKey = (user: AuthUser) => `speedshift-last-active:${emailKey(user)}`;

/** Note l'heure d'activité dans le navigateur (aucun appel réseau). */
export function touchActivity(user: AuthUser) {
  localStorage.setItem(lastActiveKey(user), String(Date.now()));
}

/**
 * À appeler quand l'utilisateur entre dans l'appli (ouverture ou retour sur l'onglet).
 * Vrai si sa dernière visite date d'au moins une heure (ou s'il n'en a pas) : l'offre d'abonnement s'affiche alors.
 */
export function enterApp(user: AuthUser) {
  const saved = localStorage.getItem(lastActiveKey(user)) ?? localStorage.getItem(legacyShownKey(user));
  touchActivity(user);
  localStorage.removeItem(legacyShownKey(user));
  const last = saved === null ? NaN : Number(saved);
  return !Number.isFinite(last) || Date.now() - last >= BOOST_INTERVAL_MS;
}

export const boostContactUrl = (user: AuthUser) => planWhatsappUrl(user, planById('premium'), 'MONTHLY');

const premium = planById('premium');
const pro = planById('pro');

/** Offres poussées dans la fenêtre « Boostez vos ventes » et le profil. */
export const boostOffers = [
  { id: 'premium', title: premium.name, price: `${premium.monthly} DH/mois`, note: `ou ${yearlyPrice(premium.monthly ?? 0)} DH/an`, Icon: Star, perks: premium.perks },
  { id: 'pro', title: pro.name, price: `${pro.monthly} DH/mois`, note: `${PRO_TRIAL_DAYS} jours d’essai gratuit`, Icon: Store, perks: pro.perks.slice(0, 4) },
  { id: 'single', title: 'Options à l’unité', price: 'Dès 10 DH', note: 'Sans abonnement', Icon: Rocket, perks: [...LISTING_OPTIONS.map((option) => `${option.label} — ${option.price} DH`), `Boost 7 jours — ${BOOST_PRICES[7]} DH`] },
  { id: 'referral', title: 'Parrainage', price: 'Gratuit', note: '7 jours de Premium offerts', Icon: TrendingUp, perks: ['Invitez un vendeur avec votre code', '7 jours de Premium pour vous deux', 'À sa 1re annonce publiée'] }
] as const;
