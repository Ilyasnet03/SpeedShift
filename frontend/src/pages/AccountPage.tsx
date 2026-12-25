import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowRight, Bell, Building2, CalendarClock, ChevronLeft, ChevronRight, FileText, Heart, LogOut, MessageCircle, MonitorSmartphone, PlusCircle, Shield, Sparkles, Store } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getProStatus, getSubscriptionInfo, revokeAllSessions, type CurrentPlan } from '../services/api';
import { DeleteAccountCard, SavedSearchesCard } from '../alerts';
import { type AuthUser, useAuthStore } from '../store/authStore';
import { useT } from '../lib/i18n';
import { planById, planOf, planWhatsappUrl, SubscriptionBadge, tierRank } from '../lib/subscriptionOffers';
import { ReferralCard } from '../growth';
import { boostOffers } from '../lib/boost';
import { QuotaMeter } from '../components/PlanCards';
import { ProfileInfoCard } from '../components/ProfileInfoCard';

const NEXT_PLAN: Record<CurrentPlan, { id: 'premium' | 'pro' | 'pro_plus'; pitch: string } | null> = {
  FREE: { id: 'premium', pitch: 'Passez Premium : 6 annonces dont 2 boostées en tête des résultats, et un badge sur votre profil.' },
  PREMIUM: { id: 'pro', pitch: 'Passez Pro : 12 annonces dont 4 boostées, votre boutique et une remontée automatique chaque jour.' },
  PRO: { id: 'pro_plus', pitch: 'Passez Pro+ : annonces illimitées, toutes boostées, et assistance prioritaire.' },
  PRO_PLUS: null
};

export function AccountOffers({ user, current }: { user: AuthUser; current: CurrentPlan | undefined }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const t = useT();
  const scrollBy = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    const step = (track.firstElementChild as HTMLElement | null)?.offsetWidth ?? track.clientWidth;
    track.scrollBy({ left: direction * (step + 16), behavior: 'smooth' });
  };
  const offers = boostOffers.filter((offer) => (offer.id === 'premium' ? tierRank(current) < tierRank('PREMIUM') : offer.id === 'pro' ? tierRank(current) < tierRank('PRO') : true));
  return (
    <section className="space-y-3" aria-labelledby="account-offers-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="account-offers-title" className="text-lg font-semibold text-white">Offres pour vous</h2>
        <div className="flex gap-2">
          <button type="button" aria-label="Offre précédente" onClick={() => scrollBy(-1)} className="press rounded-full border border-white/10 bg-white/5 p-2 text-white hover:bg-white/10"><ChevronLeft size={16} aria-hidden="true" /></button>
          <button type="button" aria-label="Offre suivante" onClick={() => scrollBy(1)} className="press rounded-full border border-white/10 bg-white/5 p-2 text-white hover:bg-white/10"><ChevronRight size={16} aria-hidden="true" /></button>
        </div>
      </div>
      <div ref={trackRef} className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2" style={{ scrollbarWidth: 'none' }}>
        {offers.map(({ id, title, price, note, Icon, perks }) => {
          const plan = id === 'premium' || id === 'pro' ? planById(id) : null;
          const url = plan ? planWhatsappUrl(user, plan, 'MONTHLY') : null;
          const cta = 'press mt-auto flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold';
          return (
            <article key={id} className="offer-chip-card">
              <div className="flex items-center justify-between">
                <span className="plan-card__icon"><Icon size={18} aria-hidden="true" /></span>
                <span className="rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-stone">{note}</span>
              </div>
              <div>
                <h3 className="font-semibold text-white">{title}</h3>
                <p className="tabular text-xl font-bold text-white">{price}</p>
              </div>
              <ul className="space-y-1.5 text-sm text-stone">{perks.map((perk) => <li key={perk} className="flex gap-2"><span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ember" />{t(perk)}</li>)}</ul>
              {id === 'single' ? (
                <Link to="/my-listings" className={`${cta} btn-accent`}>{t('Choisir une annonce')}</Link>
              ) : id === 'referral' ? (
                <a href="#referral" className={`${cta} border border-white/15 text-white hover:bg-white/5`}>Mon code de parrainage</a>
              ) : url ? (
                <a href={url} target="_blank" rel="noopener noreferrer" className={`${cta} btn-accent`}><MessageCircle size={15} aria-hidden="true" /> Activer</a>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function AccountPage() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const t = useT();
  const subscription = useQuery({ queryKey: ['subscription', user?.email], queryFn: getSubscriptionInfo, enabled: Boolean(user) });
  const pro = useQuery({ queryKey: ['pro-status', user?.email], queryFn: getProStatus, enabled: Boolean(user) });
  if (!user) return null;

  const info = subscription.data;
  const current: CurrentPlan | undefined = info
    ? info.currentPlan ?? (pro.data?.pro ? pro.data.plan ?? 'PRO' : info.isPremium ? 'PREMIUM' : 'FREE')
    : undefined;
  const plan = planOf(current);
  const until = info?.currentPlanUntil ?? (pro.data?.pro ? pro.data.proUntil : info?.isPremium ? info.premiumUntil : null);
  const next = current ? NEXT_PLAN[current] : null;
  const isPro = current === 'PRO' || current === 'PRO_PLUS';
  const initials = `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() || '?';

  const tiles = [
    { to: '/my-listings', label: t('Mes annonces'), Icon: FileText },
    { to: '/sell', label: 'Publier une annonce', Icon: PlusCircle },
    { to: '/favorites', label: t('Favoris'), Icon: Heart },
    { to: '/messages', label: 'Messages', Icon: MessageCircle },
    { to: '/notifications', label: 'Notifications', Icon: Bell },
    { to: '/subscription', label: 'Offres & abonnements', Icon: Sparkles },
    ...(isPro ? [{ to: '/ma-boutique', label: 'Ma boutique Pro', Icon: Store }] : []),
    ...(user.role === 'AGENCY' ? [{ to: '/agence', label: 'Mon agence de location', Icon: Building2 }] : []),
    ...(user.role === 'ADMIN' ? [{ to: '/admin', label: 'Administration', Icon: Shield }] : [])
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className="profile-hero p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-5">
          <span className="profile-avatar" aria-hidden="true">{initials}</span>
          <div className="min-w-0 flex-1 basis-48 space-y-1.5 pr-10 sm:pr-0">
            <h1 className="break-words text-2xl font-bold text-white sm:text-3xl">{user.firstName} {user.lastName}</h1>
            <p className="break-all text-sm text-stone">{user.email}</p>
            <div className="flex flex-wrap items-center gap-2">
              {current && current !== 'FREE' ? <SubscriptionBadge plan={current} /> : current === 'FREE' ? <span className="rounded-full bg-white/5 px-2 py-1 text-xs font-semibold text-stone">Compte gratuit</span> : null}
              {user.role === 'AGENCY' && <span className="rounded-full bg-sky-500/15 px-2 py-1 text-xs font-semibold text-sky-300">Agence de location</span>}
            </div>
          </div>
          <button type="button" onClick={logout} aria-label={t('Déconnexion')} className="press absolute right-4 top-4 inline-flex items-center gap-2 rounded-full border border-white/10 p-2.5 text-sm text-stone hover:bg-white/5 hover:text-white sm:static sm:px-4 sm:py-2">
            <LogOut size={15} aria-hidden="true" /> <span className="hidden sm:inline">{t('Déconnexion')}</span>
          </button>
        </div>
      </motion.section>

      <ProfileInfoCard />

      <SessionsCard />

      <section aria-labelledby="my-plan-title" className="surface-card grid gap-5 p-5 sm:p-6 md:grid-cols-[1.1fr_1fr]">
        {subscription.isLoading ? <p className="text-sm text-stone">Chargement de votre offre…</p> : subscription.isError || !info ? (
          <p role="alert" className="text-sm text-red-400">{t('Impossible de vérifier votre abonnement.')} <button type="button" className="underline" onClick={() => void subscription.refetch()}>{t('Réessayer')}</button></p>
        ) : (
          <>
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="plan-card__icon"><plan.Icon size={20} aria-hidden="true" /></span>
                <div>
                  <p id="my-plan-title" className="text-xs text-stone">Votre offre</p>
                  <p className="text-xl font-semibold text-white">{plan.name}</p>
                  {until && <p className="inline-flex items-center gap-1 text-xs text-stone"><CalendarClock size={13} aria-hidden="true" /> Jusqu’au {new Date(until).toLocaleDateString('fr-MA')}</p>}
                </div>
              </div>
              <QuotaMeter used={info.activeListings ?? 0} limit={info.listingLimit === undefined ? plan.listingLimit : info.listingLimit} />
            </div>
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/5 bg-white/[0.03] p-4">
              {next ? (
                <>
                  <p className="text-sm text-stone">{next.pitch}</p>
                  <Link to="/subscription" className="press btn-accent inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold">Voir les offres <ArrowRight size={15} aria-hidden="true" /></Link>
                </>
              ) : (
                <>
                  <p className="text-sm text-stone">Vous profitez de l’offre la plus complète. Merci de votre confiance !</p>
                  <Link to="/ma-boutique" className="press inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/5">Gérer ma boutique</Link>
                </>
              )}
            </div>
          </>
        )}
      </section>

      <nav aria-label="Raccourcis du compte" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map(({ to, label, Icon }) => (
          <Link key={to} to={to} className="profile-tile press"><Icon size={20} aria-hidden="true" />{label}</Link>
        ))}
      </nav>

      <SavedSearchesCard />
      <AccountOffers user={user} current={current} />
      <div id="referral"><ReferralCard /></div>
      <DeleteAccountCard />
    </div>
  );
}

/** Déconnexion de tous les appareils : utile après la perte d'un téléphone ou une connexion sur un appareil partagé. */
function SessionsCard() {
  const logout = useAuthStore((state) => state.logout);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const revoke = async () => {
    if (pending || !window.confirm('Vous serez déconnecté de tous vos appareils, y compris celui-ci. Continuer ?')) return;
    setPending(true);
    setError('');
    try {
      await revokeAllSessions();
      logout();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'La déconnexion a échoué. Réessayez.');
      setPending(false);
    }
  };
  return (
    <section aria-labelledby="sessions-title" className="surface-card flex flex-wrap items-center gap-4 p-5 sm:p-6">
      <span className="plan-card__icon"><MonitorSmartphone size={20} aria-hidden="true" /></span>
      <div className="min-w-0 flex-1 basis-56 space-y-1">
        <h2 id="sessions-title" className="text-base font-semibold text-white">Appareils connectés</h2>
        <p className="text-sm text-stone">Téléphone perdu ou connexion sur un appareil partagé ? Fermez toutes les sessions ouvertes sur votre compte.</p>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      </div>
      <button type="button" onClick={() => void revoke()} disabled={pending}
        className="press rounded-full border border-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/5 disabled:opacity-60">
        {pending ? 'Déconnexion…' : 'Déconnecter tous les appareils'}
      </button>
    </section>
  );
}
