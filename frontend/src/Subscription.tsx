import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { BadgeCheck, CalendarClock, CreditCard, MessageCircle, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getSubscriptionInfo } from './services/api';
import { useAuthStore } from './store/authStore';
import { PlanGrid, QuotaMeter } from './components/PlanCards';
import { LISTING_OPTIONS, BOOST_PRICES } from './lib/boost';
import { planOf, PRO_TRIAL_DAYS } from './lib/subscriptionOffers';
import { ReferralCard } from './growth';

const STEPS = [
  { Icon: BadgeCheck, title: 'Choisissez votre offre', text: 'Mensuel, annuel avec 2 mois offerts, ou essai gratuit pour les pros.' },
  { Icon: MessageCircle, title: 'Validez sur WhatsApp', text: 'Un message prérempli part vers notre équipe, qui vous indique comment payer.' },
  { Icon: ShieldCheck, title: 'Activation rapide', text: 'Dès réception du paiement, votre offre est activée et vous êtes notifié.' }
];

const FAQ = [
  ['Comment se passe le paiement ?', 'Notre équipe vous indique les modalités de paiement sur WhatsApp. Aucune carte bancaire n’est demandée sur le site.'],
  ['Que se passe-t-il à la fin de mon abonnement ?', 'Vous recevez un rappel 3 jours avant. Sans renouvellement, vos annonces restent en ligne mais vous ne pouvez plus en publier au-delà du quota gratuit.'],
  [`Comment marche l’essai de ${PRO_TRIAL_DAYS} jours ?`, `Les offres Pro et Pro+ peuvent être testées gratuitement pendant ${PRO_TRIAL_DAYS} jours. Aucun paiement n’est demandé pendant l’essai.`],
  ['Puis-je changer d’offre ?', 'Oui, à tout moment : contactez-nous sur WhatsApp et nous ajustons votre offre.']
];

export function SubscriptionPage() {
  const user = useAuthStore((state) => state.user);
  const query = useQuery({ queryKey: ['subscription', user?.email], queryFn: getSubscriptionInfo, enabled: Boolean(user) });
  const info = query.data;
  const current = user ? info?.currentPlan ?? (info?.isPremium ? 'PREMIUM' : info ? 'FREE' : undefined) : undefined;
  const plan = planOf(current);
  const until = info?.currentPlanUntil ?? (info?.isPremium ? info.premiumUntil : null);

  return (
    <div className="mx-auto max-w-6xl space-y-12">
      <motion.header initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="mx-auto max-w-2xl space-y-3 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ember">Offres SpeedShift</p>
        <h1 className="font-display text-4xl uppercase text-white sm:text-5xl">Vendez plus, plus vite</h1>
        <p className="text-stone">Commencez gratuitement, puis passez à l’offre qui correspond à votre activité. Sans engagement, payable au mois ou à l’année.</p>
      </motion.header>

      {user && (
        <section aria-label="Votre offre actuelle" className="surface-card mx-auto grid max-w-3xl gap-5 p-5 sm:grid-cols-[1fr_1fr] sm:p-6">
          {query.isLoading ? <p className="text-sm text-stone">Chargement de votre offre…</p> : query.isError || !info ? (
            <p role="alert" className="text-sm text-red-400">Impossible de charger votre offre. <button type="button" className="underline" onClick={() => void query.refetch()}>Réessayer</button></p>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <span className="plan-card__icon"><plan.Icon size={20} aria-hidden="true" /></span>
                <div>
                  <p className="text-xs text-stone">Votre offre actuelle</p>
                  <p className="text-xl font-semibold text-white">{plan.name}</p>
                  {until && <p className="inline-flex items-center gap-1 text-xs text-stone"><CalendarClock size={13} aria-hidden="true" /> Jusqu’au {new Date(until).toLocaleDateString('fr-MA')}</p>}
                </div>
              </div>
              <QuotaMeter used={info.activeListings ?? 0} limit={info.listingLimit === undefined ? plan.listingLimit : info.listingLimit} />
            </>
          )}
        </section>
      )}

      <PlanGrid current={current} />

      <section aria-labelledby="options-title" className="space-y-5">
        <div className="text-center">
          <h2 id="options-title" className="font-display text-3xl uppercase text-white">Options à l’unité</h2>
          <p className="mt-1 text-sm text-stone">Pas besoin d’abonnement : boostez une seule annonce depuis « Mes annonces ».</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {LISTING_OPTIONS.map(({ id, label, price, description, Icon }) => (
            <article key={id} className="surface-card flex flex-col gap-3 p-5">
              <span className="plan-card__icon"><Icon size={18} aria-hidden="true" /></span>
              <h3 className="font-semibold text-white">{label}</h3>
              <p className="flex-1 text-sm text-stone">{description}</p>
              <p className="tabular text-2xl font-bold text-white">{price} DH</p>
            </article>
          ))}
          <article className="surface-card flex flex-col gap-3 p-5">
            <span className="plan-card__icon"><CreditCard size={18} aria-hidden="true" /></span>
            <h3 className="font-semibold text-white">Boost d’annonce</h3>
            <p className="flex-1 text-sm text-stone">Votre annonce en priorité dans les résultats : 7, 15 ou 30 jours.</p>
            <p className="tabular text-2xl font-bold text-white">dès {BOOST_PRICES[7]} DH</p>
          </article>
        </div>
        {user && <div className="text-center"><Link to="/my-listings" className="press inline-flex rounded-full border border-white/15 px-5 py-2.5 text-sm text-white hover:bg-white/5">Choisir une annonce</Link></div>}
      </section>

      <section aria-labelledby="steps-title" className="space-y-5">
        <h2 id="steps-title" className="text-center font-display text-3xl uppercase text-white">Comment ça marche</h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map(({ Icon, title, text }, index) => (
            <li key={title} className="surface-card flex gap-4 p-5">
              <span className="tabular flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ember/15 text-sm font-bold text-ember">{index + 1}</span>
              <div>
                <p className="flex items-center gap-2 font-semibold text-white"><Icon size={16} className="text-ember" aria-hidden="true" /> {title}</p>
                <p className="mt-1 text-sm text-stone">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="faq-title" className="mx-auto max-w-3xl space-y-3">
        <h2 id="faq-title" className="text-center font-display text-3xl uppercase text-white">Questions fréquentes</h2>
        {FAQ.map(([question, answer]) => (
          <details key={question} className="surface-card group p-4 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium text-white">
              {question}<span aria-hidden="true" className="text-ember transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-sm text-stone">{answer}</p>
          </details>
        ))}
      </section>

      {user && <div id="referral" className="mx-auto max-w-3xl"><ReferralCard /></div>}
    </div>
  );
}
