import logoSpeedshift from '../assets/logo-speedshift.jpeg';
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Plus, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getProStatus, getSubscriptionInfo } from '../services/api';
import { type AuthUser } from '../store/authStore';
import { useT } from '../lib/i18n';
import { planById, planWhatsappUrl, PRO_TRIAL_DAYS } from '../lib/subscriptionOffers';
import { boostOffers, boostStorageKey, isBoostDue } from '../lib/boost';

export function BoostOffer({ user, onDismiss }: { user: AuthUser; onDismiss: () => void }) {
  const t = useT();
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [retry, setRetry] = useState(0);
  const claimed = useRef(false);
  const subscription = useQuery({
    queryKey: ['subscription', user.email],
    queryFn: getSubscriptionInfo,
    staleTime: 0,
    refetchOnMount: 'always'
  });
  const pro = useQuery({
    queryKey: ['pro-status', user.email],
    queryFn: getProStatus,
    staleTime: 0,
    refetchOnMount: 'always'
  });

  useEffect(() => {
    if (subscription.isFetching || pro.isFetching || !subscription.data || !pro.data) return;
    if (subscription.data.isPremium || pro.data.pro) {
      onDismiss();
      return;
    }
    if (claimed.current) return;
    try {
      if (!isBoostDue(user)) {
        onDismiss();
        return;
      }
      localStorage.setItem(boostStorageKey(user), String(Date.now()));
      claimed.current = true;
      setStorageError(false);
      setReady(true);
    } catch (error) {
      console.error("Impossible de mémoriser l'affichage de Boost", error);
      setStorageError(true);
    }
  }, [subscription.isFetching, subscription.data, pro.isFetching, pro.data, user, onDismiss, retry]);

  if (subscription.isFetching || subscription.isPending || pro.isFetching || pro.isPending) return null;
  if (storageError) {
    return (
      <div role="alert" className="mx-auto mt-4 flex max-w-3xl flex-wrap items-center gap-3 rounded-xl border border-red-500/40 bg-[#121416] p-4 text-sm text-white">
        <span>{t("Impossible de mémoriser l'affichage de l'offre Boost.")}</span>
        <button type="button" className="underline" onClick={() => setRetry((value) => value + 1)}>{t('Réessayer')}</button>
        <button type="button" className="underline" onClick={onDismiss}>{t('Plus tard')}</button>
      </div>
    );
  }
  if (subscription.isError || !subscription.data || pro.isError || !pro.data) {
    return (
      <div role="alert" className="mx-auto mt-4 flex max-w-3xl flex-wrap items-center gap-3 rounded-xl border border-red-500/40 bg-[#121416] p-4 text-sm text-white">
        <span>{t("Impossible de vérifier l'offre Boost.")}</span>
        <button type="button" className="underline" onClick={() => { if (subscription.isError) void subscription.refetch(); if (pro.isError) void pro.refetch(); }}>{t('Réessayer')}</button>
        <button type="button" className="underline" onClick={onDismiss}>{t('Plus tard')}</button>
      </div>
    );
  }
  if (subscription.data.isPremium || pro.data.pro || !ready) return null;
  return <BoostDialog user={user} onDismiss={onDismiss} />;
}

export function BoostDialog({ user, onDismiss }: { user: AuthUser; onDismiss: () => void }) {
  const t = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const offers = boostOffers.filter((offer) => !hidden.includes(offer.id));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    if (offers.length === 0) dialogRef.current?.close();
  }, [offers.length]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || offers.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      const step = (track.firstElementChild as HTMLElement | null)?.offsetWidth ?? track.clientWidth;
      const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 8;
      track.scrollTo({ left: atEnd ? 0 : track.scrollLeft + step + 16, behavior: 'smooth' });
    }, 3500);
    return () => window.clearInterval(timer);
  }, [offers.length]);

  return (
    <dialog ref={dialogRef} onClose={onDismiss} onKeyDown={(event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dialogRef.current?.close();
      }
    }} aria-labelledby="boost-title" className="boost-dialog m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-[28px] border border-white/10 bg-[#121416] p-0 text-white shadow-2xl backdrop:bg-black/80">
      <div className="space-y-4 bg-gradient-to-b from-[#28201e] via-[#161719] to-[#121416] p-5 text-center sm:p-6">
        <img src={logoSpeedshift} alt="SpeedShift" className="mx-auto h-14 w-14 rounded-full border border-white/10 object-cover shadow-lg" />
        <h2 id="boost-title" className="font-display text-3xl font-bold uppercase sm:text-4xl">{t('Boostez vos ventes !')}</h2>
        <div ref={trackRef} className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2" style={{ scrollbarWidth: 'none' }}>
          {offers.map(({ id, title, price, note, Icon, perks }) => {
            const plan = id === 'premium' || id === 'pro' ? planById(id) : null;
            const url = plan ? planWhatsappUrl(user, plan, 'MONTHLY') : null;
            const trialUrl = id === 'pro' && plan ? planWhatsappUrl(user, plan, 'TRIAL') : null;
            const cta = 'press flex items-center justify-center gap-2 rounded-xl px-4 py-3 font-bold';
            return (
              <div key={id} className="offer-chip-card relative !w-full snap-center text-left">
                <button type="button" aria-label={`Fermer l’offre ${title}`} onClick={() => setHidden((current) => [...current, id])} className="absolute right-3 top-3 rounded-full p-1 text-stone hover:bg-white/10 hover:text-white">
                  <X size={18} aria-hidden="true" />
                </button>
                <span className="plan-card__icon"><Icon size={20} aria-hidden="true" /></span>
                <div>
                  <h3 className="pr-8 text-xl font-semibold">{title}</h3>
                  <p className="tabular text-2xl font-bold">{price} <span className="text-xs font-normal text-stone">{note}</span></p>
                </div>
                <ul className="space-y-1.5 text-sm text-stone">{perks.map((perk) => <li key={perk} className="flex gap-2"><span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ember" />{t(perk)}</li>)}</ul>
                {id === 'single' ? (
                  <Link to="/my-listings" onClick={() => dialogRef.current?.close()} className={`${cta} btn-accent`}>{t('Choisir une annonce')}</Link>
                ) : id === 'referral' ? (
                  <Link to="/account" onClick={() => dialogRef.current?.close()} className={`${cta} btn-accent`}>Obtenir mon code</Link>
                ) : url ? (
                  <>
                    <a href={url} target="_blank" rel="noopener noreferrer" onClick={onDismiss} className={`${cta} btn-accent`}>{t('Activer')}</a>
                    {trialUrl && <a href={trialUrl} target="_blank" rel="noopener noreferrer" onClick={onDismiss} className="text-center text-sm font-semibold text-ember">Essayer {PRO_TRIAL_DAYS} jours gratuits</a>}
                  </>
                ) : null}
                <Link to="/subscription" onClick={() => dialogRef.current?.close()} className="text-center text-xs text-stone underline hover:text-white">Comparer toutes les offres</Link>
              </div>
            );
          })}
        </div>
        <button type="button" autoFocus onClick={() => dialogRef.current?.close()} className="text-sm text-stone underline hover:text-white">{t('Plus tard')}</button>
      </div>
    </dialog>
  );
}
