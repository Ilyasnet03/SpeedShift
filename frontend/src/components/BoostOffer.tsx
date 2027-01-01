import logoSpeedshift from '../assets/logo-speedshift.jpeg';
import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronRight, Gift, Rocket, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getProStatus, getSubscriptionInfo } from '../services/api';
import { type AuthUser } from '../store/authStore';
import { useT } from '../lib/i18n';
import { planById, planWhatsappUrl, PRO_TRIAL_DAYS, yearlyPrice, type Plan } from '../lib/subscriptionOffers';

/**
 * Fenêtre des abonnements, montrée aux vendeurs non abonnés quand ils entrent dans l'appli
 * au moins une heure après leur dernière visite (voir enterApp dans lib/boost).
 */
export function BoostOffer({ user, onDismiss }: { user: AuthUser; onDismiss: () => void }) {
  const subscription = useQuery({ queryKey: ['subscription', user.email], queryFn: getSubscriptionInfo, staleTime: 0, refetchOnMount: 'always' });
  const pro = useQuery({ queryKey: ['pro-status', user.email], queryFn: getProStatus, staleTime: 0, refetchOnMount: 'always' });
  const failed = subscription.isError || pro.isError;
  // Un admin la voit même abonné, pour vérifier son affichage.
  const subscribed = user.role !== 'ADMIN' && Boolean(subscription.data?.isPremium || pro.data?.pro);

  useEffect(() => {
    // Une offre commerciale qui ne peut pas vérifier l'abonnement ne s'affiche pas : mieux vaut rien qu'une erreur.
    if (failed) console.error("Offre d'abonnement non affichée : statut d'abonnement indisponible", subscription.error ?? pro.error);
    if (failed || subscribed) onDismiss();
  }, [failed, subscribed, onDismiss, subscription.error, pro.error]);

  if (!subscription.data || !pro.data || failed || subscribed) return null;
  return <BoostDialog user={user} onDismiss={onDismiss} />;
}

function PlanOffer({ plan, perks, featured, user, onChoose }: { plan: Plan; perks: string[]; featured?: boolean; user: AuthUser; onChoose: () => void }) {
  const t = useT();
  const monthlyUrl = planWhatsappUrl(user, plan, 'MONTHLY') ?? undefined;
  const trialUrl = plan.trial ? planWhatsappUrl(user, plan, 'TRIAL') : null;
  const Icon = plan.Icon;
  return (
    <article className={`subscribe-plan${featured ? ' is-featured' : ''}`}>
      {featured && <span className="subscribe-plan__badge">Recommandé</span>}
      <div className="subscribe-plan__top">
        <span className="subscribe-plan__icon"><Icon size={18} aria-hidden="true" /></span>
        <div className="min-w-0">
          <h3>{plan.name}</h3>
          <p>{t(plan.audience)}</p>
        </div>
      </div>
      <p className="subscribe-plan__price">
        <strong className="tabular">{plan.monthly}</strong>
        <span>DH/mois</span>
      </p>
      <ul className="subscribe-plan__perks">
        {perks.map((perk) => <li key={perk}><Check size={15} aria-hidden="true" />{t(perk)}</li>)}
      </ul>
      <div className="subscribe-plan__actions">
        {trialUrl ? (
          <>
            <a href={trialUrl} target="_blank" rel="noopener noreferrer" onClick={onChoose} className="subscribe-plan__cta btn-accent press">{`Essayer ${PRO_TRIAL_DAYS} jours gratuits`}</a>
            <a href={monthlyUrl} target="_blank" rel="noopener noreferrer" onClick={onChoose} className="subscribe-plan__alt">{`ou s’abonner à ${plan.monthly} DH/mois`}</a>
          </>
        ) : (
          <>
            <a href={monthlyUrl} target="_blank" rel="noopener noreferrer" onClick={onChoose} className={`subscribe-plan__cta press${featured ? ' btn-accent' : ' is-outline'}`}>{`Activer ${plan.name}`}</a>
            <span className="subscribe-plan__alt is-note">{`ou ${yearlyPrice(plan.monthly ?? 0)} DH/an, 2 mois offerts`}</span>
          </>
        )}
      </div>
    </article>
  );
}

export function BoostDialog({ user, onDismiss }: { user: AuthUser; onDismiss: () => void }) {
  const t = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const reduceMotion = useReducedMotion();
  const premium = planById('premium');
  const pro = planById('pro');
  const close = () => dialogRef.current?.close();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      onClose={onDismiss}
      // Un clic sur le fond (hors du panneau) ferme la fenêtre.
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
      aria-labelledby="subscribe-offer-title"
      aria-describedby="subscribe-offer-text"
      className="subscribe-offer"
    >
      <motion.div
        className="subscribe-offer__panel"
        initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
      >
        <button type="button" onClick={close} aria-label={t('Fermer')} className="subscribe-offer__close">
          <X size={18} aria-hidden="true" />
        </button>
        <header className="subscribe-offer__head">
          <img src={logoSpeedshift} alt="" className="subscribe-offer__logo" />
          <h2 id="subscribe-offer-title">Vendez plus vite sur SpeedShift</h2>
          <p id="subscribe-offer-text">Vos annonces en tête des résultats, un badge qui rassure les acheteurs et des statistiques pour suivre vos contacts.</p>
        </header>
        <div className="subscribe-offer__plans">
          <PlanOffer plan={premium} perks={[premium.perks[0], premium.perks[1], premium.perks[3]]} user={user} onChoose={onDismiss} />
          <PlanOffer plan={pro} perks={pro.perks.slice(0, 3)} featured user={user} onChoose={onDismiss} />
        </div>
        <div className="subscribe-offer__extras">
          <Link to="/my-listings" onClick={close} className="subscribe-extra">
            <Rocket size={17} aria-hidden="true" />
            <span className="subscribe-extra__text">
              <span className="subscribe-extra__title">Options à l’unité</span>
              <span className="subscribe-extra__sub">Dès 10 DH, sans abonnement</span>
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
          <Link to="/account" onClick={close} className="subscribe-extra">
            <Gift size={17} aria-hidden="true" />
            <span className="subscribe-extra__text">
              <span className="subscribe-extra__title">Parrainage</span>
              <span className="subscribe-extra__sub">7 jours de Premium offerts</span>
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <footer className="subscribe-offer__foot">
          <Link to="/subscription" onClick={close}>Comparer toutes les offres</Link>
          <button type="button" autoFocus onClick={close}>{t('Plus tard')}</button>
        </footer>
      </motion.div>
    </dialog>
  );
}
