import { useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getProStatus, getSubscriptionInfo } from '../services/api';
import { type AuthUser, useAuthStore } from '../store/authStore';
import { useT } from '../lib/i18n';
import { whatsappUrl } from '../lib/whatsapp';
import { SubscriptionBadge } from '../lib/subscriptionOffers';
import { ReferralCard } from '../growth';
import { CONTACT_PHONE } from '../lib/contact';
import { boostOffers } from '../lib/boost';

export function AccountOffers({ user }: { user: AuthUser }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const t = useT();
  const subscription = useQuery({ queryKey: ['subscription', user.email], queryFn: getSubscriptionInfo });
  const pro = useQuery({ queryKey: ['pro-status', user.email], queryFn: getProStatus });
  const scrollBy = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    const step = (track.firstElementChild as HTMLElement | null)?.offsetWidth ?? track.clientWidth;
    track.scrollBy({ left: direction * (step + 16), behavior: 'smooth' });
  };
  const activeUntil: Record<string, string | null | undefined> = {
    premium: subscription.data?.isPremium ? subscription.data.premiumUntil : null,
    pro: pro.data?.pro ? pro.data.proUntil : null
  };
  return (
    <section className="mt-8 space-y-3" aria-labelledby="account-offers-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="account-offers-title" className="font-display text-2xl uppercase text-white">Abonnements & offres</h2>
        <div className="flex gap-2">
          <button type="button" aria-label="Offre précédente" onClick={() => scrollBy(-1)} className="rounded-full border border-white/10 bg-white/5 p-2 text-white hover:bg-white/10"><ChevronLeft size={18} aria-hidden="true" /></button>
          <button type="button" aria-label="Offre suivante" onClick={() => scrollBy(1)} className="rounded-full border border-white/10 bg-white/5 p-2 text-white hover:bg-white/10"><ChevronRight size={18} aria-hidden="true" /></button>
        </div>
      </div>
      <div ref={trackRef} className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2" style={{ scrollbarWidth: 'none' }}>
        {boostOffers.map(({ id, title, price, Icon, perks, message }) => {
          const until = activeUntil[id];
          const url = message ? whatsappUrl(CONTACT_PHONE, `Bonjour, je suis ${user.firstName} (${user.email}). Je souhaite ${message}. Pouvez-vous m’indiquer les étapes ?`) : null;
          return (
            <div key={id} className="relative w-[85%] shrink-0 snap-center space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5 sm:w-72">
              {until && <span className="absolute right-3 top-3 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">Actif</span>}
              <Icon className="text-ember" size={26} aria-hidden="true" />
              <h3 className="font-display text-xl uppercase text-white">{title}</h3>
              <p className="text-xl font-bold text-ember">{price}</p>
              <ul className="space-y-1 text-sm text-stone">{perks.map((perk) => <li key={perk}>• {t(perk)}</li>)}</ul>
              {until ? (
                <p className="text-xs text-stone">Jusqu’au {new Date(until).toLocaleDateString('fr-MA')}</p>
              ) : null}
              {id === 'pro' && until ? (
                <Link to="/ma-boutique" className="flex items-center justify-center rounded-xl border border-white/15 px-4 py-2.5 text-sm font-bold text-white">Gérer ma boutique</Link>
              ) : id === 'single' ? (
                <Link to="/my-listings" className="flex items-center justify-center rounded-xl bg-ember px-4 py-2.5 text-sm font-bold text-white hover:brightness-110">{t('Choisir une annonce')}</Link>
              ) : url ? (
                <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center rounded-xl bg-ember px-4 py-2.5 text-sm font-bold text-white hover:brightness-110">{until ? 'Prolonger' : 'Activer'}</a>
              ) : (
                <a href="#referral" className="flex items-center justify-center rounded-xl bg-ember px-4 py-2.5 text-sm font-bold text-white hover:brightness-110">Mon code de parrainage</a>
              )}
            </div>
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

  const linkClass = 'rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-center text-sm text-white transition hover:bg-white/10';
  return (
    <div className="mx-auto max-w-3xl rounded-[28px] border border-white/10 bg-[#121416] p-6 md:p-10">
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-ember text-xl font-bold text-white" aria-hidden="true">{(user.firstName?.[0] ?? '?').toUpperCase()}</span>
        <div>
          <h1 className="text-3xl uppercase text-white">{user.firstName} {user.lastName}</h1>
          <p className="text-sm text-stone">{user.email}</p>
          {pro.data?.pro ? <SubscriptionBadge plan="PRO" /> : pro.isSuccess && subscription.data?.isPremium ? <SubscriptionBadge plan="PREMIUM" /> : null}
          {(pro.isError || subscription.isError) && <p role="alert" className="text-xs text-red-400">{t('Impossible de vérifier votre abonnement.')} <button type="button" className="underline" onClick={() => { if (pro.isError) void pro.refetch(); if (subscription.isError) void subscription.refetch(); }}>{t('Réessayer')}</button></p>}
        </div>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Link to="/my-listings" className={linkClass}>{t('Mes annonces')}</Link>
        <Link to="/favorites" className={linkClass}>{t('Favoris')}</Link>
        <Link to="/subscription" className={linkClass}>{t('Abonnement Premium')}</Link>
        <Link to="/ma-boutique" className={linkClass}>Espace Pro</Link>
        {user.role === 'AGENCY' && <Link to="/agence" className={linkClass}>Mon magasin de location</Link>}
        <button type="button" onClick={logout} className={linkClass}>{t('Déconnexion')}</button>
      </div>
      <AccountOffers user={user} />
      <div id="referral"><ReferralCard /></div>
    </div>
  );
}
