import { type ChangeEvent, type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, CloudOff, FileClock, ImagePlus, Loader2, Star, Trash2, X } from 'lucide-react';
import { trackPublishListing } from '../lib/analytics';
import {
  ApiError,
  assetUrl,
  type CreateListingPayload,
  deleteMyListing,
  type DraftPayload,
  flushListingDraft,
  getMyListings,
  type ListingTextInput,
  publishListingDraft,
  saveListingDraft,
  updateListing,
  uploadImage
} from '../services/api';
import { useAuthStore } from '../store/authStore';
import { useT } from '../lib/i18n';
import { CityCombobox } from '../CityCombobox';
import { availabilityOptions, dataUrlToBlob, fuelOptions, getListingImages, imageFileToDataUrl, PARTS_CATEGORY, transmissionOptions } from '../lib/listingUtils';
import { ListingTextAssistant } from '../components/ListingTextAssistant';
import { ErrorPanel, LoadingPanel } from '../components/StatusPanels';

const MAX_PHOTOS = 5;
const AUTOSAVE_DELAY = 1200;
const RETRY_DELAY = 8000;
const CATEGORIES = ['Motos', 'Voitures', 'Jet Skis', 'Quads', 'Buggys', PARTS_CATEGORY];

type FormState = {
  title: string;
  category: string;
  brand: string;
  model: string;
  year: string;
  mileage: string;
  city: string;
  price: string;
  description: string;
  availability: string;
  fuel: string;
  transmission: string;
  showPhone: boolean;
};

type Photo = { key: string; url: string | null; preview: string; state: 'uploading' | 'done' | 'error'; objectUrl?: string };

const EMPTY_FORM: FormState = {
  title: '', category: 'Motos', brand: '', model: '', year: '', mileage: '', city: '', price: '',
  description: '', availability: 'DISPONIBLE', fuel: '', transmission: '', showPhone: true
};

let photoSeq = 0;
const nextKey = () => `photo-${(photoSeq += 1)}`;

function formFromListing(listing: any): FormState {
  const price = Number(listing.price ?? 0);
  return {
    title: listing.title ?? '',
    category: CATEGORIES.includes(listing.category) ? listing.category : 'Motos',
    brand: listing.brand ?? '',
    model: listing.model ?? '',
    year: listing.year ? String(listing.year) : '',
    mileage: listing.mileage != null ? String(listing.mileage) : '',
    city: listing.city ?? '',
    price: price > 0 ? String(price) : '',
    description: listing.description ?? '',
    availability: listing.availability ?? 'DISPONIBLE',
    fuel: listing.fuel ?? '',
    transmission: listing.transmission ?? '',
    showPhone: listing.showPhone ?? true
  };
}

const photosFromListing = (listing: any): Photo[] =>
  getListingImages(listing.imageUrl).map((url) => ({ key: nextKey(), url, preview: assetUrl(url), state: 'done' as const }));

const imageValue = (photos: Photo[]) => {
  const urls = photos.filter((photo) => photo.state === 'done' && photo.url).map((photo) => photo.url as string);
  return urls.length === 0 ? undefined : urls.length === 1 ? urls[0] : JSON.stringify(urls);
};

const numberOrNull = (value: string) => (value.trim() === '' || Number.isNaN(Number(value)) ? null : Number(value));

function toDraftPayload(form: FormState, photos: Photo[]): DraftPayload {
  const parts = form.category === PARTS_CATEGORY;
  return {
    title: form.title.trim(),
    category: form.category,
    brand: form.brand.trim() || undefined,
    model: form.model.trim() || undefined,
    year: parts ? null : numberOrNull(form.year),
    mileage: parts ? null : numberOrNull(form.mileage),
    city: form.city.trim() || undefined,
    price: numberOrNull(form.price),
    imageUrl: imageValue(photos),
    description: form.description.trim() || undefined,
    fuel: parts ? undefined : form.fuel || undefined,
    transmission: parts ? undefined : form.transmission || undefined,
    availability: parts ? form.availability : undefined,
    showPhone: form.showPhone
  };
}

function listingTextInput(form: FormState, photos: Photo[]): ListingTextInput {
  const { price: _price, imageUrl: _image, description, availability: _availability, showPhone: _phone, ...facts } = toDraftPayload(form, photos);
  return { ...facts, notes: description, photos: photos.flatMap((photo) => (photo.state === 'done' && photo.url ? [photo.url] : [])) };
}

const hasContent = (form: FormState, photos: Photo[]) => Boolean(
  form.title.trim() || form.brand.trim() || form.model.trim() || form.price.trim() || form.description.trim()
  || photos.some((photo) => photo.state === 'done')
);

/**
 * Page de publication. Une nouvelle annonce est enregistrée automatiquement en brouillon pendant la saisie :
 * si l'on quitte la page (ou si la publication échoue), elle reste dans « Mes annonces › Brouillons ».
 * L'URL devient /sell?draft=ID dès le premier enregistrement pour pouvoir reprendre après un rechargement.
 */
export function SellPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const draftParam = params.get('draft');
  const adopted = useRef<string | null>(draftParam);
  const [session, setSession] = useState(0);

  // Changer de brouillon (ou cliquer sur « Publier » depuis un brouillon) repart d'un formulaire neuf ;
  // l'URL mise à jour par le formulaire lui-même ne le recrée pas.
  useEffect(() => {
    if (draftParam !== adopted.current) {
      adopted.current = draftParam;
      setSession((value) => value + 1);
    }
  }, [draftParam]);
  const onDraftCreated = useCallback((draftId: number) => { adopted.current = String(draftId); }, []);

  const draftId = draftParam && /^\d+$/.test(draftParam) ? Number(draftParam) : null;
  return (
    <ListingForm
      key={`${id ?? 'new'}-${session}`}
      editingId={id ? Number(id) : null}
      initialDraftId={id ? null : draftId}
      onDraftCreated={onDraftCreated}
    />
  );
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

function ListingForm({ editingId, initialDraftId: draftFromUrl, onDraftCreated }: { editingId: number | null; initialDraftId: number | null; onDraftCreated: (id: number) => void }) {
  // Lu une seule fois : l'URL passe à ?draft=ID après le premier enregistrement sans recharger le formulaire.
  const [initialDraftId] = useState(draftFromUrl);
  const t = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const isDraftMode = editingId === null;
  const [sourceId] = useState(editingId ?? draftFromUrl);
  const myListings = useQuery({ queryKey: ['my-listings'], queryFn: getMyListings, enabled: Boolean(user) });
  const source = sourceId !== null ? myListings.data?.find((item: any) => item.id === sourceId) : undefined;

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [ready, setReady] = useState(sourceId === null);
  const [photoError, setPhotoError] = useState('');
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>(initialDraftId !== null ? 'saved' : 'idle');
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [saveMessage, setSaveMessage] = useState('');
  const [draftId, setDraftId] = useState<number | null>(initialDraftId);

  const draftIdRef = useRef<number | null>(initialDraftId);
  const latest = useRef({ form, photos });
  latest.current = { form, photos };
  const version = useRef(0);
  const savedVersion = useRef(0);
  const inflight = useRef<Promise<unknown> | null>(null);
  const publishing = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const skipNextChange = useRef(true);

  // Pré-remplissage : annonce à modifier ou brouillon à reprendre.
  useEffect(() => {
    if (ready || !source) return;
    setForm(formFromListing(source));
    setPhotos(photosFromListing(source));
    skipNextChange.current = true;
    setReady(true);
  }, [ready, source]);

  // Libère les aperçus locaux au démontage.
  useEffect(() => () => latest.current.photos.forEach((photo) => photo.objectUrl && URL.revokeObjectURL(photo.objectUrl)), []);

  const saveNow = useCallback(async () => {
    if (!isDraftMode || publishing.current) return;
    if (inflight.current) await inflight.current.catch(() => undefined);
    if (publishing.current) return;
    const { form: current, photos: currentPhotos } = latest.current;
    const target = version.current;
    if (target === savedVersion.current) return;
    if (draftIdRef.current === null && !hasContent(current, currentPhotos)) return;
    setSaveState('saving');
    const run = saveListingDraft(draftIdRef.current, toDraftPayload(current, currentPhotos));
    inflight.current = run;
    try {
      const saved = await run;
      if (draftIdRef.current === null && saved?.id) {
        draftIdRef.current = saved.id;
        setDraftId(saved.id);
        onDraftCreated(saved.id);
        navigate(`/sell?draft=${saved.id}`, { replace: true });
        void queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      }
      savedVersion.current = Math.max(savedVersion.current, target);
      setSavedAt(new Date());
      setSaveState('saved');
      setSaveMessage('');
    } catch (error) {
      setSaveState('error');
      setSaveMessage(error instanceof ApiError && error.serverMessage ? error.serverMessage : 'Brouillon non enregistré pour le moment (connexion ?). Nouvel essai automatique.');
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void saveNow(), RETRY_DELAY);
    } finally {
      if (inflight.current === run) inflight.current = null;
    }
  }, [isDraftMode, navigate, onDraftCreated, queryClient]);

  // Enregistrement automatique après chaque modification (pause de saisie).
  useEffect(() => {
    if (!ready || !isDraftMode) return;
    if (skipNextChange.current) { skipNextChange.current = false; return; }
    version.current += 1;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void saveNow(), AUTOSAVE_DELAY);
  }, [form, photos, ready, isDraftMode, saveNow]);

  // Départ de la page : onglet fermé, appli mise en arrière-plan ou navigation interne.
  useEffect(() => {
    if (!isDraftMode) return undefined;
    const flush = () => {
      if (publishing.current || version.current === savedVersion.current) return;
      const { form: current, photos: currentPhotos } = latest.current;
      if (draftIdRef.current === null && !hasContent(current, currentPhotos)) return;
      const send = () => flushListingDraft(draftIdRef.current, toDraftPayload(current, currentPhotos));
      if (inflight.current) void inflight.current.finally(send); else send();
      savedVersion.current = version.current;
    };
    const onHidden = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHidden);
      window.clearTimeout(timer.current);
      flush();
      window.setTimeout(() => void queryClient.invalidateQueries({ queryKey: ['my-listings'] }), 600);
    };
  }, [isDraftMode, queryClient]);

  const updateField = (field: keyof FormState, value: string | boolean) => setForm((previous) => ({ ...previous, [field]: value }));

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = '';
    setPhotoError('');
    if (selected.length === 0) return;
    const room = MAX_PHOTOS - latest.current.photos.length;
    if (room <= 0) { setPhotoError(`${MAX_PHOTOS} photos maximum. Retirez-en une pour en ajouter une autre.`); return; }
    if (selected.find((file) => !file.type.startsWith('image/') || file.size > 12 * 1024 * 1024)) {
      setPhotoError('Choisissez des images de 12 Mo maximum chacune.');
      return;
    }
    const files = selected.slice(0, room);
    if (selected.length > room) setPhotoError(`${MAX_PHOTOS} photos maximum : seules les ${room} premières ont été ajoutées.`);
    const items: Photo[] = files.map((file) => {
      const objectUrl = URL.createObjectURL(file);
      return { key: nextKey(), url: null, preview: objectUrl, objectUrl, state: 'uploading' };
    });
    setPhotos((previous) => [...previous, ...items]);
    // Envoi immédiat : les photos font partie du brouillon et la publication est instantanée.
    for (const [index, file] of files.entries()) {
      const key = items[index].key;
      try {
        const { url } = await uploadImage(await dataUrlToBlob(await imageFileToDataUrl(file)));
        setPhotos((previous) => previous.map((photo) => (photo.key === key ? { ...photo, url, state: 'done' } : photo)));
      } catch (error) {
        setPhotos((previous) => previous.map((photo) => (photo.key === key ? { ...photo, state: 'error' } : photo)));
        setPhotoError(error instanceof ApiError && error.serverMessage ? error.serverMessage : error instanceof Error ? error.message : 'Une photo n’a pas pu être envoyée.');
      }
    }
  };

  const removePhoto = (key: string) => setPhotos((previous) => {
    const photo = previous.find((item) => item.key === key);
    if (photo?.objectUrl) URL.revokeObjectURL(photo.objectUrl);
    return previous.filter((item) => item.key !== key);
  });
  const makeCover = (key: string) => setPhotos((previous) => {
    const photo = previous.find((item) => item.key === key);
    return photo ? [photo, ...previous.filter((item) => item.key !== key)] : previous;
  });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setPhotoError('');
    setSubmitError(null);
    if (photos.some((photo) => photo.state === 'uploading')) { setPhotoError('Patientez : les photos sont en cours d’envoi.'); return; }
    const image = imageValue(photos);
    if (!image) { setPhotoError('Ajoutez au moins une photo.'); return; }
    const parts = form.category === PARTS_CATEGORY;
    const payload: CreateListingPayload = {
      title: form.title.trim(),
      category: form.category,
      brand: form.brand.trim() || undefined,
      model: form.model.trim() || undefined,
      year: !parts && form.year ? Number(form.year) : undefined,
      mileage: !parts && form.mileage ? Number(form.mileage) : undefined,
      city: form.city.trim() || undefined,
      price: numberOrNull(form.price),
      imageUrl: image,
      description: form.description.trim() || undefined,
      fuel: !parts ? form.fuel || undefined : undefined,
      transmission: !parts ? form.transmission || undefined : undefined,
      availability: parts ? form.availability : undefined,
      showPhone: form.showPhone
    };
    setSubmitting(true);
    try {
      if (editingId !== null) {
        await updateListing(editingId, payload);
      } else {
        publishing.current = true;
        window.clearTimeout(timer.current);
        if (inflight.current) await inflight.current.catch(() => undefined);
        // Le brouillon existe avant la publication : quitter la page pendant l'envoi ne perd rien.
        let id = draftIdRef.current;
        if (id === null) {
          const saved = await saveListingDraft(null, toDraftPayload(form, photos));
          id = saved.id as number;
          draftIdRef.current = id;
          setDraftId(id);
          onDraftCreated(id);
          navigate(`/sell?draft=${id}`, { replace: true });
        }
        await publishListingDraft(id, payload);
        savedVersion.current = version.current;
      }
      trackPublishListing(payload.category, editingId !== null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['listing'] }),
        queryClient.invalidateQueries({ queryKey: ['home'] }),
        queryClient.invalidateQueries({ queryKey: ['listings'] }),
        queryClient.invalidateQueries({ queryKey: ['my-listings'] })
      ]);
      // Une annonce archivée modifiée reste archivée : on revient sur l'onglet où elle se trouve.
      navigate(String(source?.status).toLowerCase() === 'archived' ? '/my-listings?tab=archived' : '/my-listings', { replace: true });
    } catch (error) {
      publishing.current = false;
      setSubmitError(error);
    } finally {
      setSubmitting(false);
    }
  };

  const discardDraft = async () => {
    if (draftIdRef.current === null) return;
    if (!window.confirm('Supprimer ce brouillon ? Cette action est définitive.')) return;
    publishing.current = true;
    window.clearTimeout(timer.current);
    try {
      if (inflight.current) await inflight.current.catch(() => undefined);
      await deleteMyListing(draftIdRef.current);
      await queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      navigate('/my-listings', { replace: true });
    } catch (error) {
      publishing.current = false;
      setSubmitError(error);
    }
  };

  if (sourceId !== null && myListings.isLoading) return <LoadingPanel />;
  if (sourceId !== null && myListings.isError) return <ErrorPanel error={myListings.error} onRetry={() => myListings.refetch()} />;
  if (editingId !== null && !source) return <ErrorPanel />;
  if (initialDraftId !== null && (!source || source.status !== 'draft') && !ready) {
    return (
      <div className="sell-shell max-w-4xl rounded-[28px] border border-white/10 bg-[#121416] p-6 md:p-10">
        <p className="text-white">Ce brouillon n’existe plus : il a été publié ou supprimé.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link to="/my-listings" className="rounded-full border border-white/15 px-5 py-2.5 text-sm text-white">Mes annonces</Link>
          <Link to="/sell" className="rounded-full bg-ember px-5 py-2.5 text-sm font-medium text-white">Nouvelle annonce</Link>
        </div>
      </div>
    );
  }
  if (!ready) return <LoadingPanel />;

  const otherDrafts = isDraftMode
    ? (myListings.data ?? []).filter((item: any) => item.status === 'draft' && item.id !== draftId)
    : [];
  const uploading = photos.some((photo) => photo.state === 'uploading');
  const errorText = submitError instanceof ApiError
    ? submitError.serverMessage ?? (submitError.status === 400 ? 'Vérifiez les champs obligatoires (titre, photo) et réessayez.' : 'L’annonce n’a pas pu être enregistrée. Réessayez.')
    : submitError ? 'L’annonce n’a pas pu être enregistrée. Vérifiez votre connexion et réessayez.' : '';

  return (
    <div className="sell-shell max-w-4xl rounded-[28px] border border-white/10 bg-[#121416] p-6 md:p-10">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-[10px] uppercase tracking-[0.28em] text-ember">{draftId !== null ? 'Brouillon' : 'Poster une annonce'}</div>
          <h1 className="mt-2 font-display text-4xl uppercase text-white sm:text-5xl">{editingId !== null ? 'Modifier mon annonce' : 'Publier une annonce'}</h1>
        </div>
        {isDraftMode && <DraftStatus state={saveState} savedAt={savedAt} />}
      </div>

      {otherDrafts.length > 0 && draftId === null && (
        <div className="sell-banner" role="status">
          <FileClock size={18} aria-hidden="true" />
          <p>
            Vous avez {otherDrafts.length === 1 ? 'un brouillon non publié' : `${otherDrafts.length} brouillons non publiés`}.{' '}
            <Link to={`/sell?draft=${otherDrafts[0].id}`} className="font-medium text-ember underline-offset-2 hover:underline">
              Reprendre « {otherDrafts[0].title?.trim() || 'Sans titre'} »
            </Link>
            {otherDrafts.length > 1 && <> · <Link to="/my-listings?tab=draft" className="underline-offset-2 hover:underline">Tous mes brouillons</Link></>}
          </p>
        </div>
      )}

      {isDraftMode && (
        <p className="mb-6 text-sm text-stone">
          Votre annonce est enregistrée automatiquement en brouillon : vous pouvez quitter cette page et la reprendre plus tard depuis « Mes annonces ».
        </p>
      )}
      {saveState === 'error' && saveMessage && <p role="alert" className="mb-4 text-sm text-amber-300">{saveMessage}</p>}

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-2 text-sm text-stone">Titre de l’annonce *
          <input required maxLength={255} value={form.title} onChange={(event) => updateField('title', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        <label className="space-y-2 text-sm text-stone">Catégorie *
          <select value={form.category} onChange={(event) => updateField('category', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white">
            {CATEGORIES.map((category) => <option key={category}>{category}</option>)}
          </select>
        </label>
        {form.category === PARTS_CATEGORY && (
          <label className="space-y-2 text-sm text-stone md:col-span-2">Disponibilité
            <select value={form.availability} onChange={(event) => updateField('availability', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white">
              {availabilityOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        )}
        <label className="space-y-2 text-sm text-stone">Marque
          <input maxLength={100} value={form.brand} onChange={(event) => updateField('brand', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        <label className="space-y-2 text-sm text-stone">Modèle
          <input maxLength={100} value={form.model} onChange={(event) => updateField('model', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        {form.category !== PARTS_CATEGORY && (<>
          <label className="space-y-2 text-sm text-stone">Année
            <input type="number" inputMode="numeric" min="1900" max="2100" value={form.year} onChange={(event) => updateField('year', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
          </label>
          <label className="space-y-2 text-sm text-stone">Carburant
            <select value={form.fuel} onChange={(event) => updateField('fuel', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white">
              <option value="">Non précisé</option>
              {fuelOptions.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="space-y-2 text-sm text-stone">Boîte de vitesses
            <select value={form.transmission} onChange={(event) => updateField('transmission', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white">
              <option value="">Non précisée</option>
              {transmissionOptions.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="space-y-2 text-sm text-stone">Kilométrage
            <input type="number" inputMode="numeric" min="0" value={form.mileage} onChange={(event) => updateField('mileage', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
          </label>
        </>)}
        <label className="space-y-2 text-sm text-stone">Prix (DH)
          <input type="number" inputMode="decimal" min="0.01" step="0.01" value={form.price} onChange={(event) => updateField('price', event.target.value)} placeholder="Vide : prix sur demande" className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        <label className="space-y-2 text-sm text-stone">Ville
          <CityCombobox value={form.city} onChange={(city) => updateField('city', city)} className="bg-[#0d0f10]" />
        </label>

        <div className="space-y-2 text-sm text-stone md:col-span-2">
          <span>Photos de l’annonce * <span className="text-stone/70">({photos.length}/{MAX_PHOTOS})</span></span>
          <div className="sell-photos">
            {photos.map((photo, index) => (
              <figure key={photo.key} className={`sell-photo ${photo.state === 'error' ? 'is-error' : ''}`}>
                <img src={photo.preview} alt={`Photo ${index + 1}`} />
                {photo.state === 'uploading' && <span className="sell-photo__veil"><Loader2 size={20} className="animate-spin" aria-hidden="true" /><span className="sr-only">Envoi en cours</span></span>}
                {photo.state === 'error' && <span className="sell-photo__veil">Échec de l’envoi</span>}
                {index === 0 && photo.state === 'done' && <span className="sell-photo__cover"><Star size={11} aria-hidden="true" /> Principale</span>}
                <div className="sell-photo__actions">
                  {index > 0 && photo.state === 'done' && (
                    <button type="button" onClick={() => makeCover(photo.key)} aria-label={`Mettre la photo ${index + 1} en principale`} title="Mettre en principale"><Star size={14} aria-hidden="true" /></button>
                  )}
                  <button type="button" onClick={() => removePhoto(photo.key)} aria-label={`Retirer la photo ${index + 1}`} title="Retirer"><X size={14} aria-hidden="true" /></button>
                </div>
              </figure>
            ))}
            {photos.length < MAX_PHOTOS && (
              <label className="sell-photo sell-photo--add">
                <ImagePlus size={22} aria-hidden="true" />
                <span>Ajouter</span>
                <input type="file" accept="image/*" multiple onChange={(event) => void handlePhotoChange(event)} className="sr-only" />
              </label>
            )}
          </div>
          <span className="block text-xs text-stone/70">Jusqu’à {MAX_PHOTOS} photos, envoyées dès leur sélection et redimensionnées automatiquement. La première est la photo principale.</span>
        </div>
        {photoError && <p role="alert" className="text-sm text-red-400 md:col-span-2">{photoError}</p>}

        <ListingTextAssistant
          input={listingTextInput(form, photos)}
          disabled={uploading || submitting}
          title={form.title}
          description={form.description}
          onTitle={(value) => updateField('title', value)}
          onDescription={(value) => updateField('description', value)}
          price={form.price}
          onPrice={(value) => updateField('price', value)}
        />
        <label className="space-y-2 text-sm text-stone md:col-span-2">Description
          <textarea maxLength={2000} rows={5} value={form.description} onChange={(event) => updateField('description', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        <label className="flex items-center gap-3 text-sm text-stone md:col-span-2">
          <input type="checkbox" checked={form.showPhone} onChange={(event) => updateField('showPhone', event.target.checked)} className="h-4 w-4 accent-ember" />
          {t('Afficher mon numéro de téléphone')}
        </label>

        {errorText && (
          <p role="alert" className="text-sm text-red-400 md:col-span-2">
            {errorText}
            {submitError instanceof ApiError && submitError.status === 403 && <> <Link to="/subscription" className="underline">Voir les offres</Link></>}
            {isDraftMode && draftId !== null && <> Votre annonce reste enregistrée en brouillon.</>}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3 md:col-span-2">
          <button type="submit" disabled={submitting || uploading} className="flex-1 rounded-full bg-ember px-5 py-3 text-sm font-medium text-white disabled:opacity-60">
            {submitting ? 'Publication…' : uploading ? 'Envoi des photos…' : editingId !== null ? 'Enregistrer les modifications' : 'Publier'}
          </button>
          {isDraftMode && draftId !== null && (
            <button type="button" onClick={() => void discardDraft()} disabled={submitting} className="inline-flex items-center gap-2 rounded-full border border-white/10 px-4 py-3 text-sm text-stone hover:text-red-400 disabled:opacity-60">
              <Trash2 size={15} aria-hidden="true" /> Supprimer le brouillon
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

function DraftStatus({ state, savedAt }: { state: SaveState; savedAt: Date | null }) {
  if (state === 'idle') return null;
  const time = savedAt?.toLocaleTimeString('fr-MA', { hour: '2-digit', minute: '2-digit' });
  return (
    <span className={`sell-draft-chip is-${state}`} role="status" aria-live="polite">
      {state === 'saving' && <><Loader2 size={13} className="animate-spin" aria-hidden="true" /> Enregistrement…</>}
      {state === 'saved' && <><Check size={13} aria-hidden="true" /> Brouillon enregistré{time ? ` · ${time}` : ''}</>}
      {state === 'error' && <><CloudOff size={13} aria-hidden="true" /> Non enregistré</>}
    </span>
  );
}
