import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Check, Gift, MessageCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { type Billing, type CurrentPlan, requestPlanSubscription } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { PLANS, PRO_TRIAL_DAYS, type Plan, planWhatsappUrl, priceLabel, tierRank, yearlyPrice } from '../lib/subscriptionOffers';

type Period = Exclude<Billing, 'TRIAL'>;

export function BillingToggle({ value, onChange }: { value: Period; onChange: (value: Period) => void }) {
  return (
    <div className="billing-toggle" role="radiogroup" aria-label="Période de paiement">
      {([['MONTHLY', 'Mensuel'], ['YEARLY', 'Annuel']] as [Period, string][]).map(([id, label]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)} className="billing-toggle__option press">
          {value === id && <motion.span layoutId="billing-pill" className="billing-toggle__pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
          <span className="relative">{label}</span>
          {id === 'YEARLY' && <span className="billing-toggle__save relative">2 mois offerts</span>}
        </button>
      ))}
    </div>
  );
}

/** Bouton qui ouvre WhatsApp avec le message prérempli et prévient l'administration. */
function PlanAction({ plan, billing, current, className }: { plan: Plan; billing: Billing; current: CurrentPlan | undefined; className: string }) {
  const user = useAuthStore((state) => state.user);
  const notify = useMutation({ mutationFn: () => requestPlanSubscription(plan.tier!, billing) });
  if (!user) return <Link to="/login" state={{ from: "/subscription" }} className={className}>Se connecter pour choisir</Link>;
  if (plan.id === 'free') {
    return current === 'FREE' ? <span className={`${className} is-current`}>Votre offre actuelle</span> : null;
  }
  const isCurrent = plan.tier !== undefined && current === plan.tier;
  if (plan.tier && tierRank(current) > tierRank(plan.tier)) return <span className={`${className} is-current`}>Inclus dans votre offre</span>;
  const url = planWhatsappUrl(user, plan, billing, isCurrent);
  if (!url) return <p role="alert" className="text-xs text-red-400">Numéro WhatsApp indisponible.</p>;
  const label = billing === 'TRIAL' ? `Essayer ${PRO_TRIAL_DAYS} jours gratuits` : plan.id === 'location' ? 'Demander un devis' : isCurrent ? 'Prolonger' : `Choisir ${plan.name}`;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={className}
      onClick={() => { if (plan.tier && !notify.isPending) notify.mutate(); }}>
      {billing === 'TRIAL' ? <Gift size={16} aria-hidden="true" /> : <MessageCircle size={16} aria-hidden="true" />} {label}
    </a>
  );
}

export function PlanCard({ plan, billing, current }: { plan: Plan; billing: Period; current: CurrentPlan | undefined }) {
  const isCurrent = plan.tier ? current === plan.tier : plan.id === 'free' && current === 'FREE';
  const price = priceLabel(plan, billing);
  const [amount, unit] = price.includes(' DH/') ? price.split(' DH/') : [price, ''];
  const showTrial = plan.trial && tierRank(current) < tierRank('PRO');
  return (
    <article className={`plan-card${plan.highlight ? ' plan-card--highlight' : ''}${isCurrent ? ' plan-card--current' : ''}`}>
      {plan.highlight && <span className="plan-card__ribbon">Le plus choisi</span>}
      {isCurrent && <span className="plan-card__current">Votre offre</span>}
      <div className="flex items-center gap-3">
        <span className="plan-card__icon"><plan.Icon size={20} aria-hidden="true" /></span>
        <div>
          <h3 className="text-lg font-semibold text-white">{plan.name}</h3>
          <p className="plan-card__audience text-xs text-stone">{plan.audience}</p>
        </div>
      </div>
      <p className="tabular mt-5 flex items-baseline gap-1 text-white">
        <span className="text-4xl font-bold tracking-tight">{amount}</span>
        {unit && <span className="text-sm text-stone">DH/{unit}</span>}
      </p>
      <p className="mt-1 min-h-[1.25rem] text-xs text-stone">
        {plan.monthly ? (billing === 'YEARLY' ? `Soit ${Math.round(yearlyPrice(plan.monthly) / 12)} DH/mois · ${plan.monthly * 2} DH économisés` : `ou ${yearlyPrice(plan.monthly)} DH/an, 2 mois offerts`) : plan.monthly === 0 ? 'Sans engagement' : 'Tarif selon la taille de votre parc'}
      </p>
      <ul className="mt-5 flex-1 space-y-2.5 text-sm">
        {plan.perks.map((perk) => (
          <li key={perk} className="flex gap-2.5 text-stone"><Check size={16} className="mt-0.5 shrink-0 text-ember" aria-hidden="true" /><span>{perk}</span></li>
        ))}
      </ul>
      <div className="mt-6 space-y-2">
        <PlanAction plan={plan} billing={billing} current={current} className={`plan-card__cta press${plan.highlight ? ' btn-accent' : ''}`} />
        {showTrial && <PlanAction plan={plan} billing="TRIAL" current={current} className="plan-card__cta plan-card__cta--ghost press" />}
      </div>
    </article>
  );
}

export function PlanGrid({ current, initialBilling = 'MONTHLY' }: { current: CurrentPlan | undefined; initialBilling?: Period }) {
  const [billing, setBilling] = useState<Period>(initialBilling);
  const main = PLANS.filter((plan) => plan.id !== 'location');
  const location = PLANS.find((plan) => plan.id === 'location') as Plan;
  return (
    <div className="space-y-6">
      <div className="flex justify-center"><BillingToggle value={billing} onChange={setBilling} /></div>
      <div className="plan-grid">
        {main.map((plan) => <PlanCard key={plan.id} plan={plan} billing={billing} current={current} />)}
      </div>
      <article className="plan-card plan-card--wide">
        <div className="flex items-center gap-3">
          <span className="plan-card__icon"><location.Icon size={20} aria-hidden="true" /></span>
          <div>
            <h3 className="text-lg font-semibold text-white">Offre {location.name}</h3>
            <p className="text-xs text-stone">{location.audience} · {location.perks.join(' · ')}</p>
          </div>
        </div>
        <div className="w-full sm:w-auto"><Link to="/location/partenaire" className="plan-card__cta press">Voir les offres agences</Link></div>
      </article>
    </div>
  );
}

/** Jauge « annonces utilisées / quota ». */
export function QuotaMeter({ used, limit, label = 'Annonces actives' }: { used: number; limit: number | null | undefined; label?: string }) {
  const unlimited = limit === null;
  const ratio = unlimited || !limit ? 0 : Math.min(1, used / limit);
  const full = !unlimited && limit !== undefined && used >= limit;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-stone">{label}</span>
        <span className={`tabular font-semibold ${full ? 'text-ember' : 'text-white'}`}>{used}{unlimited ? ' · illimité' : limit !== undefined ? ` / ${limit}` : ''}</span>
      </div>
      {!unlimited && limit !== undefined && (
        <div className="quota-meter" role="meter" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used} aria-label={label}>
          <motion.span className={full ? 'is-full' : ''} initial={{ width: 0 }} animate={{ width: `${ratio * 100}%` }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
        </div>
      )}
    </div>
  );
}
