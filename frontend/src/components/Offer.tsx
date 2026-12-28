import { type FormEvent, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { HandCoins } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ApiError, startOffer, type ConversationDetail, type OfferStatus } from '../services/api';
import { formatPrice } from '../lib/listingUtils';
import { useAuthStore } from '../store/authStore';
import { Modal } from '../features';

export const OFFER_LABELS: Record<OfferStatus, string> = {
  PENDING: 'En attente de réponse',
  ACCEPTED: 'Offre acceptée',
  DECLINED: 'Offre refusée',
  REPLACED: 'Remplacée par une nouvelle offre'
};

export const offerError = (error: unknown) =>
  error instanceof ApiError && error.serverMessage ? error.serverMessage : 'L’offre n’a pas pu être envoyée. Réessayez.';

/** Saisie d'un montant en dirhams, dans la fiche annonce comme dans la messagerie. */
export function OfferForm({ price, submit, onDone, onCancel }: {
  price?: number | null; submit: (amount: number) => Promise<ConversationDetail>; onDone: (detail: ConversationDetail) => void; onCancel: () => void;
}) {
  const [value, setValue] = useState('');
  const amount = Number(value);
  const valid = Number.isInteger(amount) && amount >= 1 && amount <= 999999999;
  const mutation = useMutation({ mutationFn: submit, onSuccess: onDone });
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (valid && !mutation.isPending) mutation.mutate(amount);
  };
  return (
    <form onSubmit={onSubmit} className="offer-form">
      {price != null && <p className="offer-form__price"><span>Prix demandé</span> <strong>{formatPrice(price)}</strong></p>}
      <label>
        <span>Votre offre (DH)</span>
        <input type="text" inputMode="numeric" autoComplete="off" autoFocus maxLength={11} value={value ? new Intl.NumberFormat('fr-FR').format(amount) : ''}
          onChange={(event) => setValue(event.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9))} />
      </label>
      {mutation.isError && <p role="alert" className="text-sm text-red-400">{offerError(mutation.error)}</p>}
      <div className="offer-form__actions">
        <button type="submit" disabled={!valid || mutation.isPending} className="offer-btn offer-btn--main">{mutation.isPending ? 'Envoi…' : 'Envoyer l’offre'}</button>
        <button type="button" onClick={onCancel} className="offer-btn">Annuler</button>
      </div>
    </form>
  );
}

export function MakeOfferButton({ listingId, price }: { listingId: number; price?: number | null }) {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => (user ? setOpen(true) : navigate('/login', { state: { from: `/listing/${listingId}` } }))} className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-stone hover:text-white">
        <HandCoins size={16} aria-hidden="true" /> Faire une offre
      </button>
      {open && (
        <Modal title="Faire une offre" onClose={() => setOpen(false)}>
          <OfferForm price={price} submit={(amount) => startOffer(listingId, amount)} onCancel={() => setOpen(false)}
            onDone={(detail) => navigate(`/messages/${detail.conversation.id}`)} />
          <p className="mt-4 text-xs text-stone">Le vendeur peut accepter, refuser ou proposer un autre prix. Une offre acceptée n’est pas un paiement : voyez le véhicule avant de payer.</p>
        </Modal>
      )}
    </>
  );
}
