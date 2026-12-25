import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, BarChart3, CarFront, MessageCircle, ShieldCheck, Smartphone, Store, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { AgencyPlanGrid } from './AgencyOffers';
import { EASE } from './shared';
import { Contours } from './RouteMap';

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

  return (
    <div className="rentx rx-partner">
      <section className="rx-partner-hero">
        <Contours className="rx-partner-hero__lines" seed={5} rings={11} />
        <motion.div className="relative max-w-2xl" initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, ease: EASE }}>
          <h1 className="rx-hero__title rx-hero__title--wide">Remplissez votre parc, sans commission.</h1>
          <p className="rx-hero__lead">Publiez vos véhicules sur SpeedShift et recevez les demandes de location directement sur WhatsApp, dans tout le Maroc.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to={primary.to} className="press btn-accent inline-flex h-12 items-center gap-2 rounded-xl px-6 text-sm font-bold">{primary.label} <ArrowRight size={16} aria-hidden="true" /></Link>
            <a href="#offres-agences" className="rent-btn !h-12 !px-5">Voir les offres</a>
          </div>
          {!user && <p className="mt-3 text-xs text-stone">Déjà inscrit ? <Link to="/login" className="text-white underline-offset-2 hover:underline">Connectez-vous</Link></p>}
        </motion.div>
      </section>

      <section aria-labelledby="partner-steps" className="rx-block">
        <h2 id="partner-steps" className="rx-section-title">Comment ça marche</h2>
        <ol className="rx-steps">
          {STEPS.map(({ Icon, title, text }, index) => (
            <li key={title} className="rx-steps__item">
              <span className="rx-steps__node" aria-hidden="true"><Icon size={18} /></span>
              <span className="rx-steps__num">Étape {index + 1}</span>
              <h3 className="rx-steps__title">{title}</h3>
              <p className="rx-steps__text">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="partner-benefits" className="rx-block">
        <h2 id="partner-benefits" className="rx-section-title">Pourquoi publier sur SpeedShift</h2>
        <div className="rx-benefits">
          {BENEFITS.map(({ Icon, title, text }) => (
            <article key={title} className="rx-benefits__item">
              <Icon size={20} className="rx-benefits__icon" aria-hidden="true" />
              <div>
                <h3 className="rx-benefits__title">{title}</h3>
                <p className="rx-benefits__text">{text}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section id="offres-agences" aria-labelledby="partner-plans" className="rx-block scroll-mt-24">
        <div>
          <h2 id="partner-plans" className="rx-section-title">Commencez gratuitement, grandissez à votre rythme</h2>
          <p className="mt-2 text-sm text-stone">L’offre Essentiel est gratuite, sans limite de durée. Passez à une offre supérieure quand votre parc grandit.</p>
        </div>
        <AgencyPlanGrid />
      </section>

      <section aria-labelledby="partner-faq" className="rx-block rx-faq">
        <h2 id="partner-faq" className="rx-section-title">Questions fréquentes</h2>
        {FAQ.map(([question, answer]) => (
          <details key={question} className="rx-faq__item">
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
