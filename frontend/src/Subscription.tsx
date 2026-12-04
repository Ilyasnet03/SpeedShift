import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getSubscriptionInfo } from './services/api';
import { useAuthStore } from './store/authStore';
import { useT } from './lib/i18n';
import { ProPlanCard } from './growth';
import { SUPPORT_PHONE, whatsappUrl } from './lib/whatsapp';
import { premiumBenefits } from './lib/subscriptionOffers';

export function SubscriptionPage() {
  const user = useAuthStore((state) => state.user);
  const t = useT();
  const query = useQuery({ queryKey: ['subscription', user?.email], queryFn: getSubscriptionInfo });
  const contactUrl = user && query.data ? whatsappUrl(SUPPORT_PHONE, `Bonjour SpeedShift, je suis ${user.firstName} ${user.lastName} (${user.email}). Je souhaite souscrire à l’abonnement Premium à ${query.data.pricePerMonth} DH/mois. Pouvez-vous m’indiquer les étapes de paiement ?`) : null;
  return (
    <section className="mx-auto max-w-2xl space-y-5 rounded-[28px] border border-white/10 bg-[#121416] p-6">
      <h1 className="font-display text-4xl uppercase text-white">{t('Abonnement Premium')}</h1>
      {query.isLoading ? <p>{t('Chargement en cours…')}</p> : query.isError || !query.data ? (
        <p role="alert">{t('Impossible de charger ces données.')} <button type="button" className="underline" onClick={() => void query.refetch()}>{t('Réessayer')}</button></p>
      ) : (
        <>
          <p className="text-white">{query.data.isPremium ? t('Premium actif') : t('Premium inactif')}</p>
          {query.data.isPremium && query.data.premiumUntil && <p className="text-sm text-stone">{t("Actif jusqu’au")} {new Date(query.data.premiumUntil).toLocaleDateString()}</p>}
          <p className="text-xl font-bold text-ember">{query.data.pricePerMonth} DH / mois</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-stone">{premiumBenefits.map((benefit) => <li key={benefit}>{t(benefit)}</li>)}</ul>
          <p className="text-sm text-stone">{t("Pour souscrire, contactez-nous. Après paiement externe, un administrateur activera votre abonnement.")}</p>
          {contactUrl ? <a href={contactUrl} target="_blank" rel="noopener noreferrer" className="inline-flex rounded-full bg-ember px-5 py-3 text-sm text-white">{t('Souscrire sur WhatsApp')}</a> : <Link to="/contact" className="inline-flex rounded-full bg-ember px-5 py-3 text-sm text-white">{t('Nous contacter')}</Link>}
        </>
      )}
      <ProPlanCard />
    </section>
  );
}
