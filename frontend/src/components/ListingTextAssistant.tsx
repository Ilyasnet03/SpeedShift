import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Loader2, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiError, getListingTextStatus, writeListingText, type ListingText, type ListingTextInput } from '../services/api';

/** « Rédiger avec l'IA » : propose un texte, le vendeur relit et choisit la version à insérer. */
export function ListingTextAssistant({ input, disabled, description, title, onDescription, onTitle }: {
  input: ListingTextInput; disabled: boolean; description: string; title: string;
  onDescription: (value: string) => void; onTitle: (value: string) => void;
}) {
  const status = useQuery({ queryKey: ['listing-text-status'], queryFn: getListingTextStatus, staleTime: 5 * 60000, retry: false });
  const [previous, setPrevious] = useState<string | null>(null);
  const write = useMutation({ mutationFn: () => writeListingText(input), onSuccess: () => setPrevious(null) });
  if (!status.data?.enabled) return null;
  if (!status.data.allowed) {
    return (
      <p className="ai-text ai-text--locked md:col-span-2">
        <Sparkles size={16} aria-hidden="true" /> <span>Rédaction par IA en français et en arabe, réservée aux abonnés Pro.</span> <Link to="/subscription">Voir les offres</Link>
      </p>
    );
  }
  const ready = input.photos.length > 0 || Boolean(input.title || input.brand || input.model);
  const use = (text: string) => {
    if (previous === null) setPrevious(description);
    onDescription(text);
  };
  const text: ListingText | undefined = write.data;
  return (
    <div className="ai-text md:col-span-2">
      <div className="ai-text__head">
        <button type="button" disabled={!ready || disabled || write.isPending} onClick={() => write.mutate()} className="offer-btn offer-btn--main">
          {write.isPending ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
          <span>{write.isPending ? 'Rédaction en cours…' : text ? 'Rédiger à nouveau' : 'Rédiger avec l’IA'}</span>
        </button>
        <p>{ready ? 'Titre et description en français et en arabe, d’après vos photos et les champs remplis.' : 'Ajoutez une photo, un titre ou une marque pour commencer.'}</p>
      </div>
      {write.isError && <p role="alert" className="text-sm text-red-400">{write.error instanceof ApiError && write.error.serverMessage ? write.error.serverMessage : 'Le texte n’a pas pu être rédigé. Réessayez.'}</p>}
      {text && !write.isPending && (
        <div className="ai-text__result" role="status">
          <div className="ai-text__title">
            <p><span>Titre proposé</span> <strong translate="no">{text.title}</strong></p>
            <button type="button" disabled={title === text.title} onClick={() => onTitle(text.title)} className="offer-btn">Utiliser ce titre</button>
          </div>
          <div className="ai-text__versions">
            <p translate="no" lang="fr" dir="ltr">{text.french}</p>
            <p translate="no" lang="ar" dir="rtl">{text.arabic}</p>
          </div>
          <div className="ai-text__actions">
            <button type="button" onClick={() => use(`${text.french}\n\n${text.arabic}`)} className="offer-btn offer-btn--main">Insérer les deux langues</button>
            <button type="button" onClick={() => use(text.french)} className="offer-btn">Français seul</button>
            <button type="button" onClick={() => use(text.arabic)} className="offer-btn">Arabe seul</button>
            {previous !== null && <button type="button" onClick={() => { onDescription(previous); setPrevious(null); }} className="offer-btn">Rétablir mon texte</button>}
          </div>
          <p className="ai-text__note">Relisez avant de publier : l’IA peut se tromper, et vous restez responsable de votre annonce.</p>
        </div>
      )}
    </div>
  );
}
