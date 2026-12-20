import { Rocket, Star, TrendingUp, Users } from 'lucide-react';
import { type BoostDuration } from '../services/api';
import { type AuthUser } from '../store/authStore';
import { whatsappUrl } from './whatsapp';
import { premiumBenefits, proBenefits } from './subscriptionOffers';
import { CONTACT_PHONE } from './contact';

export const BOOST_INTERVAL_MS = 60 * 60 * 1000;

export const BOOST_OPTIONS: BoostDuration[] = [7, 15, 30];

export const BOOST_PRICES: Record<BoostDuration, number> = { 7: 20, 15: 30, 30: 40 };

export const boostStorageKey = (user: AuthUser) => `speedshift-boost-last-shown:${encodeURIComponent(user.email.toLowerCase())}`;

export const isBoostDue = (user: AuthUser) => {
  const saved = localStorage.getItem(boostStorageKey(user));
  if (saved === null) return true;
  const lastShown = Number(saved);
  if (!Number.isFinite(lastShown) || lastShown < 0 || !saved.trim()) throw new Error('Horodatage Boost invalide');
  return Date.now() - lastShown >= BOOST_INTERVAL_MS;
};

export const boostContactUrl = (user: AuthUser) => whatsappUrl(CONTACT_PHONE,
  `Bonjour, je suis ${user.firstName} (${user.email}). Je souhaite activer l’offre Boost SpeedShift à 99 DH/mois. Pouvez-vous m’indiquer les étapes ?`);

export const boostOffers = [
  { id: 'premium', title: 'Premium', price: '99 DH/mois', Icon: Star, perks: premiumBenefits, message: 'activer l’offre Premium SpeedShift à 99 DH/mois' },
  { id: 'pro', title: 'Pro Concessionnaire', price: '124 DH/mois', Icon: Users, perks: proBenefits, message: 'activer l’abonnement Pro Concessionnaire SpeedShift à 124 DH/mois' },
  { id: 'single', title: 'Boost d’une annonce', price: `À partir de ${BOOST_PRICES[7]} DH`, Icon: Rocket, perks: [...BOOST_OPTIONS.map((days) => `${BOOST_PRICES[days]} DH — ${days} jours`), 'Sans abonnement', 'Depuis « Mes annonces »'], message: '' },
  { id: 'referral', title: 'Parrainage', price: 'Gratuit', Icon: TrendingUp, perks: ['Invitez un vendeur avec votre code', '7 jours de Premium pour vous deux', 'À sa 1re annonce publiée'], message: '' }
];
