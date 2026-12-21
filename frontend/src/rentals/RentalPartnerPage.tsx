import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, BarChart3, Building2, CarFront, MessageCircle, ShieldCheck, Smartphone, Sparkles, Store, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { AgencyPlanGrid } from './AgencyOffers';
import { EASE } from './shared';

const STEPS = [
  { Icon: UserPlus, title: 'Créez votre compte agence', text: 'Inscription gratuite en 1 minute, vérification par e-mail.' },
  { Icon: Store, title: 'Configurez votre vitrine', text: 'Logo, présentation, ville et contacts : votre page agence est prête.' },
  { Icon: CarFront, title: 'Publiez vos véhicules', text: 'Photos, prix par jour et disponibilité. Modifiables à tout moment.' },
  { Icon: MessageCircle, title: 'Recevez des demandes', text: 'Les clients vous écrivent directement sur WhatsApp, avec leurs dates.' }
];

const BENEFITS = [
  { Icon: MessageCircle, title: 'Zéro commission', text: 'Le client vous contacte directement : vous gardez 100 % de vos locations.' },
  { Icon: Smartphone, title: 'Pensé pour le mobile', text: 'Gérez votre parc depuis votre téléphone : un véhicule loué se met en pause en un geste.' },
  { Icon: BarChart3, title: 'Des chiffres clairs', text: 'Fiches consultées, demandes WhatsApp, appels : vous savez ce qui marche.' },
  { Icon: ShieldCheck, title: 'Des clients qualifiés', text: 'Les demandes arrivent avec le véhicule et les dates souhaitées.' }
];

const FAQ = [
  ['Combien coûte l’inscription ?', 'Rien. L’offre Essentiel est gratuite et sans limite de durée, avec jusqu’à 5 véhicules en ligne.'],
  ['Comment se passe le paiement d’une offre ?', 'Vous choisissez l’offre, un message WhatsApp prérempli nous est envoyé, puis vous payez par virement ou en agence. Nous activons l’offre dès réception.'],
  ['SpeedShift prend-il une commission sur les locations ?', 'Non. Le client vous contacte directement et vous fixez vos conditions (caution, kilométrage, assurance).'],
  ['Puis-je changer d’offre ?', 'Oui, à tout moment. Si une offre expire, vos véhicules restent en ligne dans la limite de l’offre Essentiel.']
];

export function RentalPartnerPage() {
  const reduce = useReducedMotion();
  const user = useAuthStore((state) => state.user);
  const isAgency = user?.role === 'AGENCY';
  const primary = isAgency ? { to: '/agence', label: 'Ouvrir mon espace agence' } : user ? { to: '/location', label: 'Voir les locations' } : { to: '/login?type=agence', label: 'Créer mon agence gratuitement' };
  const reveal = (delay = 0) => ({
    initial: reduce ? false : { opacity: 0, y: 18 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.3 },
    transition: { duration: 0.5, delay, ease: EASE }
  });

  return (
    <div className="space-y-16">
      <section className="rent-hero rent-hero--partner">
        <div className="rent-hero__glow" aria-hidden="true" />
        <motion.div className="relative max-w-3xl" initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, ease: EASE }}>
          <p className="rent-eyebrow"><Building2 size={14} className="mr-1 inline" aria-hidden="true" />Agences de location</p>
          <h1 className="rent-hero__title">Remplissez votre parc,<br className="hidden sm:block" /> sans commission.</h1>
          <p className="rent-hero__lead">Publiez vos véhicules sur SpeedShift et recevez les demandes de location directement sur WhatsApp, dans tout le Maroc.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to={primary.to} className="press btn-accent inline-flex h-12 items-center gap-2 rounded-xl px-6 text-sm font-bold">{primary.label} <ArrowRight size={16} aria-hidden="true" /></Link>
            <a href="#offres-agences" className="rent-btn !h-12 !px-5">Voir les offres</a>
          </div>
          {!user && <p className="mt-3 text-xs text-stone">Déjà inscrit ? <Link to="/login" className="text-white underline-offset-2 hover:underline">Connectez-vous</Link></p>}
        </motion.div>
      </section>

      <section aria-labelledby="partner-steps" className="space-y-6">
        <motion.h2 id="partner-steps" className="rent-section-title justify-center text-center" {...reveal()}>Comment ça marche</motion.h2>
        <ol className="rent-steps">
          {STEPS.map(({ Icon, title, text }, index) => (
            <motion.li key={title} className="rent-steps__item" {...reveal(index * 0.08)}>
              <span className="rent-steps__num">{index + 1}</span>
              <span className="rent-steps__icon"><Icon size={20} aria-hidden="true" /></span>
              <h3 className="rent-card-heading">{title}</h3>
              <p className="text-sm text-stone">{text}</p>
            </motion.li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="partner-benefits" className="grid gap-4 sm:grid-cols-2">
        <h2 id="partner-benefits" className="sr-only">Avantages</h2>
        {BENEFITS.map(({ Icon, title, text }, index) => (
          <motion.article key={title} className="surface-card flex gap-4 p-5" {...reveal(index * 0.06)}>
            <span className="rent-empty__icon !mb-0 shrink-0"><Icon size={20} aria-hidden="true" /></span>
            <div><h3 className="rent-card-heading">{title}</h3><p className="mt-1 text-sm text-stone">{text}</p></div>
          </motion.article>
        ))}
      </section>

      <section id="offres-agences" aria-labelledby="partner-plans" className="scroll-mt-24 space-y-6">
        <motion.div className="text-center" {...reveal()}>
          <p className="rent-eyebrow"><Sparkles size={14} className="mr-1 inline" aria-hidden="true" />Offres agences</p>
          <h2 id="partner-plans" className="rent-dash-title">Commencez gratuitement, grandissez à votre rythme</h2>
        </motion.div>
        <AgencyPlanGrid />
      </section>

      <section aria-labelledby="partner-faq" className="mx-auto max-w-3xl space-y-3">
        <h2 id="partner-faq" className="rent-section-title">Questions fréquentes</h2>
        {FAQ.map(([question, answer]) => (
          <details key={question} className="rent-faq">
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
