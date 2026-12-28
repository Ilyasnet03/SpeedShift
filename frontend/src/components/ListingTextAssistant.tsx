import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Loader2, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiError, getListingTextStatus, writeListingText, type ListingText, type ListingTextInput } from '../services/api';

const amount = (value: number) => value.toLocaleString('fr-FR');

/** « Rédiger avec l'IA » : propose un texte, le vendeur relit et choisit la version à insérer. */
export function ListingTextAssistant({ input, disabled, description, title, price, onDescription, onTitle, onPrice }: {
  input: ListingTextInput; disabled: boolean; description: string; title: string; price: string;
  onDescription: (value: string) => void; onTitle: (value: string) => void; onPrice: (value: string) => void;
}) {
  const status = useQuery({ queryKey: ['listing-text-status'], queryFn: getListingTextStatus, staleTime: 5 * 60000, retry: false });
  const [previous, setPrevious] = useState<string | null>(null);
  const write = useMutation({ mutationFn: () => writeListingText(input), onSuccess: () => setPrevious(null) });
  if (!status.data?.enabled) return null;
  if (!status.data.allowed) {
    return (
      <p className="ai-text ai-text--locked md:col-span-2">
        <Sparkles size={16} aria-hidden="true" /> <span>Rédaction par IA en français, arabe et darija, réservée aux abonnés Pro.</span> <Link to="/subscription">Voir les offres</Link>
      </p>
    );
  }
  const ready = input.photos.length > 0 || Boolean(input.title || input.brand || input.model);
  const use = (text: string) => {
    if (previous === null) setPrevious(description);
    onDescription(text);
  };
  const text: ListingText | undefined = write.data;
  const versions = text ? [
    { label: 'Français', lang: 'fr', dir: 'ltr', value: text.french },
    { label: 'Arabe', lang: 'ar', dir: 'rtl', value: text.arabic },
    { label: 'Darija', lang: 'ary', dir: 'rtl', value: text.darija },
  ].filter((version) => version.value) : [];
  const estimate = text?.price;
  const middle = estimate ? String(Math.round((estimate.min + estimate.max) / 2)) : '';
  return (
    <div className="ai-text md:col-span-2">
      <div className="ai-text__head">
        <button type="button" disabled={!ready || disabled || write.isPending} onClick={() => write.mutate()} className="offer-btn offer-btn--main">
          {write.isPending ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
          <span>{write.isPending ? 'Rédaction en cours…' : text ? 'Rédiger à nouveau' : 'Rédiger avec l’IA'}</span>
        </button>
        <p>{ready ? 'Titre, description en français, arabe et darija, et prix estimé, d’après vos photos et les champs remplis.' : 'Ajoutez une photo, un titre ou une marque pour commencer.'}</p>
      </div>
      {write.isError && <p role="alert" className="text-sm text-red-400">{write.error instanceof ApiError && write.error.serverMessage ? write.error.serverMessage : 'Le texte n’a pas pu être rédigé. Réessayez.'}</p>}
      {text && !write.isPending && (
        <div className="ai-text__result" role="status">
          {[text.title, text.arabicTitle].map((value, index) => value && (
            <div className="ai-text__title" key={index}>
              <p><span>{index === 0 ? 'Titre proposé' : 'Titre en arabe'}</span> <strong translate="no" dir="auto">{value}</strong></p>
              <button type="button" disabled={title === value} onClick={() => onTitle(value)} className="offer-btn">Utiliser ce titre</button>
            </div>
          ))}
          {estimate && (
            <div className="ai-text__title">
              <p>
                <span>Prix estimé</span> <strong>{`Entre ${amount(estimate.min)} et ${amount(estimate.max)} DH`}</strong>
                <span>{estimate.comparables > 0 ? `D’après ${estimate.comparables} annonces semblables sur SpeedShift.` : 'Avis de l’IA, faute d’annonces semblables sur le site. Vérifiez avant de fixer votre prix.'}</span>
              </p>
              <button type="button" disabled={price === middle} onClick={() => onPrice(middle)} className="offer-btn">{`Mettre ${amount(Number(middle))} DH`}</button>
            </div>
          )}
          <div className="ai-text__versions">
            {versions.map((version) => (
              <div key={version.label}>
                <h3>{version.label}</h3>
                <p translate="no" lang={version.lang} dir={version.dir}>{version.value}</p>
                <button type="button" onClick={() => use(version.value ?? '')} className="offer-btn">Insérer ce texte</button>
              </div>
            ))}
          </div>
          <div className="ai-text__actions">
            {text.arabic && <button type="button" onClick={() => use(`${text.french}\n\n${text.arabic}`)} className="offer-btn offer-btn--main">Insérer français + arabe</button>}
            {text.darija && <button type="button" onClick={() => use(`${text.french}\n\n${text.darija}`)} className="offer-btn">Insérer français + darija</button>}
            {previous !== null && <button type="button" onClick={() => { onDescription(previous); setPrevious(null); }} className="offer-btn">Rétablir mon texte</button>}
          </div>
          <p className="ai-text__note">Relisez avant de publier : l’IA peut se tromper, et vous restez responsable de votre annonce.</p>
        </div>
      )}
    </div>
  );
}
