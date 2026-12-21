import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Check, Gift, MessageCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { requestAgencyPlan, type AgencyPlanTier, type Billing } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { BillingToggle } from '../components/PlanCards';
import { PRO_TRIAL_DAYS } from '../lib/subscriptionOffers';
import { AGENCY_PLANS, agencyPlanWhatsappUrl, agencyRank, agencyYearly, type AgencyPlan } from '../lib/agencyPlans';
import { EASE } from './shared';

type Period = Exclude<Billing, 'TRIAL'>;

/**
 * Grille des offres agences. En mode « public » (page partenaire), le bouton mène à l'inscription ;
 * pour une agence connectée, il ouvre WhatsApp avec le message prérempli et prévient l'équipe.
 */
export function AgencyPlanGrid({ current, agencyName }: { current?: AgencyPlanTier | null; agencyName?: string }) {
  const [billing, setBilling] = useState<Period>('MONTHLY');
  return (
    <div className="space-y-6">
      <div className="flex justify-center"><BillingToggle value={billing} onChange={setBilling} /></div>
      <div className="plan-grid plan-grid--3">
        {AGENCY_PLANS.map((plan, index) => <AgencyPlanCard key={plan.id} plan={plan} billing={billing} current={current} agencyName={agencyName} index={index} />)}
      </div>
      <p className="text-center text-xs text-stone">Paiement par virement ou en agence, sans engagement. L’offre est activée par notre équipe dès réception, en général le jour même.</p>
    </div>
  );
}

function AgencyPlanCard({ plan, billing, current, agencyName, index }: { plan: AgencyPlan; billing: Period; current?: AgencyPlanTier | null; agencyName?: string; index: number }) {
  const reduce = useReducedMotion();
  const isCurrent = (current ?? null) === plan.tier;
  const price = plan.monthly === 0 ? 'Gratuit' : billing === 'YEARLY' ? `${agencyYearly(plan.monthly)}` : `${plan.monthly}`;
  return (
    <motion.article
      className={`plan-card${plan.highlight ? ' plan-card--highlight' : ''}${isCurrent ? ' plan-card--current' : ''}${plan.id === 'premium' ? ' plan-card--premium' : ''}`}
      initial={reduce ? false : { opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.45, delay: index * 0.08, ease: EASE }}
    >
      {plan.highlight && <span className="plan-card__ribbon">Le plus choisi</span>}
      {isCurrent && <span className="plan-card__current">Votre offre</span>}
      <div className="flex items-center gap-3">
        <span className="plan-card__icon"><plan.Icon size={20} aria-hidden="true" /></span>
        <div>
          <h3 className="text-lg font-semibold text-white">{plan.name}</h3>
          <p className="plan-card__audience text-xs text-stone">{plan.pitch}</p>
        </div>
      </div>
      <p className="tabular mt-5 flex items-baseline gap-1 text-white">
        <span className="text-4xl font-bold tracking-tight">{price}</span>
        {plan.monthly > 0 && <span className="text-sm text-stone">DH/{billing === 'YEARLY' ? 'an' : 'mois'}</span>}
      </p>
      <p className="mt-1 min-h-[1.25rem] text-xs text-stone">
        {plan.monthly === 0 ? 'Sans engagement, pour toujours' : billing === 'YEARLY' ? `Soit ${Math.round(agencyYearly(plan.monthly) / 12)} DH/mois · ${plan.monthly * 2} DH économisés` : `ou ${agencyYearly(plan.monthly)} DH/an, 2 mois offerts`}
      </p>
      <ul className="mt-5 flex-1 space-y-2.5 text-sm">
        {plan.perks.map((perk) => <li key={perk} className="flex gap-2.5 text-stone"><Check size={16} className="mt-0.5 shrink-0 text-ember" aria-hidden="true" /><span>{perk}</span></li>)}
      </ul>
      <div className="mt-6 space-y-2">
        <PlanButton plan={plan} billing={billing} current={current} agencyName={agencyName} />
        {plan.trial && !current && <PlanButton plan={plan} billing="TRIAL" current={current} agencyName={agencyName} ghost />}
      </div>
    </motion.article>
  );
}

function PlanButton({ plan, billing, current, agencyName, ghost = false }: { plan: AgencyPlan; billing: Billing; current?: AgencyPlanTier | null; agencyName?: string; ghost?: boolean }) {
  const user = useAuthStore((state) => state.user);
  const notify = useMutation({ mutationFn: () => requestAgencyPlan(plan.tier!, billing) });
  const className = `plan-card__cta press${ghost ? ' plan-card__cta--ghost' : plan.highlight ? ' btn-accent' : ''}`;

  if (user?.role !== 'AGENCY') {
    if (user) return <Link to="/agence" className={className}>Réservé aux comptes agence</Link>;
    return (
      <Link to="/login?type=agence" className={className}>
        {billing === 'TRIAL' ? <><Gift size={16} aria-hidden="true" /> Essai {PRO_TRIAL_DAYS} jours offert</> : plan.tier ? <>Commencer avec {plan.name}</> : <>Créer mon agence gratuitement <ArrowRight size={16} aria-hidden="true" /></>}
      </Link>
    );
  }
  if (!plan.tier) return (current ?? null) === null ? <span className={`${className} is-current`}>Votre offre actuelle</span> : <span className={`${className} is-current`}>Inclus dans votre offre</span>;
  if (agencyRank(current) > agencyRank(plan.tier)) return <span className={`${className} is-current`}>Inclus dans votre offre</span>;
  const url = agencyPlanWhatsappUrl(user, agencyName, plan, billing);
  if (!url) return <p role="alert" className="text-xs text-red-400">Numéro WhatsApp indisponible.</p>;
  const isCurrent = current === plan.tier;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={className} onClick={() => { if (!notify.isPending) notify.mutate(); }}>
      {billing === 'TRIAL' ? <Gift size={16} aria-hidden="true" /> : <MessageCircle size={16} aria-hidden="true" />}
      {billing === 'TRIAL' ? `Essayer ${PRO_TRIAL_DAYS} jours gratuits` : isCurrent ? 'Prolonger' : `Passer à ${plan.name}`}
    </a>
  );
}
