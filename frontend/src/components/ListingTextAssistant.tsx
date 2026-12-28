import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Loader2, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiError, getListingTextStatus, writeListingText, type ListingText, type ListingTextInput, type TextLanguage } from '../services/api';
import { useLangStore } from '../lib/i18n';

const amount = (value: number) => value.toLocaleString('fr-FR');

const LANGUAGES: { id: TextLanguage; label: string }[] = [{ id: 'FR', label: 'Français' }, { id: 'AR', label: 'Arabe' }, { id: 'DARIJA', label: 'Darija' }];
/** Longueur maximale d'une description. */
const MAX_LENGTH = 2000;

/** « Rédiger avec l'IA » : le vendeur choisit la ou les langues, l'IA propose un texte, puis il relit et choisit la version à insérer. */
export function ListingTextAssistant({ input, disabled, description, title, price, onDescription, onTitle, onPrice }: {
  input: ListingTextInput; disabled: boolean; description: string; title: string; price: string;
  onDescription: (value: string) => void; onTitle: (value: string) => void; onPrice: (value: string) => void;
}) {
  const status = useQuery({ queryKey: ['listing-text-status'], queryFn: getListingTextStatus, staleTime: 5 * 60000, retry: false });
  const [languages, setLanguages] = useState<TextLanguage[]>(() => [useLangStore.getState().lang === 'ar' ? 'AR' : 'FR']);
  const [previous, setPrevious] = useState<string | null>(null);
  const write = useMutation({ mutationFn: (chosen: TextLanguage[]) => writeListingText({ ...input, languages: chosen }), onSuccess: () => setPrevious(null) });
  if (!status.data?.enabled) return null;
  if (!status.data.allowed) {
    return (
      <p className="ai-text ai-text--locked md:col-span-2">
        <Sparkles size={16} aria-hidden="true" /> <span>Rédaction par IA en français, arabe et darija, réservée aux abonnés Pro.</span> <Link to="/subscription">Voir les offres</Link>
      </p>
    );
  }
  const ready = input.photos.length > 0 || Boolean(input.title || input.brand || input.model);
  const toggle = (id: TextLanguage) => setLanguages((chosen) => LANGUAGES.map((language) => language.id)
    .filter((language) => (language === id ? !chosen.includes(id) : chosen.includes(language))));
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
  const all = versions.map((version) => version.value).join('\n\n');
  const incomplete = Boolean(text) && versions.length < (write.variables?.length ?? 0);
  const estimate = text?.price;
  const middle = estimate ? String(Math.round((estimate.min + estimate.max) / 2)) : '';
  return (
    <div className="ai-text md:col-span-2">
      <fieldset className="ai-text__languages" disabled={write.isPending}>
        <legend>Langue de l’annonce</legend>
        {LANGUAGES.map(({ id, label }) => (
          <label key={id}><input type="checkbox" checked={languages.includes(id)} onChange={() => toggle(id)} /> <span>{label}</span></label>
        ))}
      </fieldset>
      <div className="ai-text__head">
        <button type="button" disabled={!ready || !languages.length || disabled || write.isPending} onClick={() => write.mutate(languages)} className="offer-btn offer-btn--main">
          {write.isPending ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
          <span>{write.isPending ? 'Rédaction en cours…' : text ? 'Rédiger à nouveau' : 'Rédiger avec l’IA'}</span>
        </button>
        <p>{!languages.length ? 'Choisissez au moins une langue.' : ready ? 'Titre, description et prix estimé, d’après vos photos et les champs remplis.' : 'Ajoutez une photo, un titre ou une marque pour commencer.'}</p>
      </div>
      {write.isError && <p role="alert" className="text-sm text-red-400">{write.error instanceof ApiError && write.error.serverMessage ? write.error.serverMessage : 'Le texte n’a pas pu être rédigé. Réessayez.'}</p>}
      {text && !write.isPending && (
        <div className="ai-text__result" role="status">
          {[text.title, text.arabicTitle].map((value, index) => value && (
            <div className="ai-text__title" key={index}>
              <p><span>{index === 1 && text.title ? 'Titre en arabe' : 'Titre proposé'}</span> <strong translate="no" dir="auto">{value}</strong></p>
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
          {incomplete && <p>Une des langues choisies n’a pas pu être rédigée. Réessayez.</p>}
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
            {versions.length > 1 && all.length <= MAX_LENGTH && <button type="button" onClick={() => use(all)} className="offer-btn offer-btn--main">Insérer toutes les langues</button>}
            {previous !== null && <button type="button" onClick={() => { onDescription(previous); setPrevious(null); }} className="offer-btn">Rétablir mon texte</button>}
          </div>
          <p className="ai-text__note">Relisez avant de publier : l’IA peut se tromper, et vous restez responsable de votre annonce.</p>
        </div>
      )}
    </div>
  );
}
