import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { trackPublishListing } from '../lib/analytics';
import { ApiError, createListing, type CreateListingPayload, getMyListings, updateListing, uploadImage } from '../services/api';
import { useT } from '../lib/i18n';
import { CityCombobox } from '../CityCombobox';
import { LoadingIndicator } from '../LoadingIndicator';
import { availabilityOptions, dataUrlToBlob, fuelOptions, imageFileToDataUrl, PARTS_CATEGORY, transmissionOptions } from '../lib/listingUtils';
import { ErrorPanel, LoadingPanel } from '../components/StatusPanels';

export function SellPage() {
  const t = useT();
  const { id } = useParams();
  const editingId = id ? Number(id) : null;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const myListingsQuery = useQuery({ queryKey: ['my-listings'], queryFn: getMyListings, enabled: editingId !== null });
  const editingListing = editingId !== null ? myListingsQuery.data?.find((item) => item.id === editingId) : undefined;
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [photoError, setPhotoError] = useState('');
  const [uploading, setUploading] = useState(false);
  const submitLock = useRef(false);
  const [form, setForm] = useState({
    title: '',
    category: 'Motos',
    brand: '',
    model: '',
    year: '',
    mileage: '',
    city: '',
    price: '',
    description: '',
    availability: 'DISPONIBLE',
    fuel: '',
    transmission: '',
    showPhone: true
  });
  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    if (!editingListing || prefilled) return;
    setForm({
      title: editingListing.title ?? '',
      category: editingListing.category ?? 'Motos',
      brand: editingListing.brand ?? '',
      model: editingListing.model ?? '',
      year: editingListing.year ? String(editingListing.year) : '',
      mileage: editingListing.mileage ? String(editingListing.mileage) : '',
      city: editingListing.city ?? '',
      price: String(editingListing.price ?? ''),
      description: editingListing.description ?? '',
      availability: editingListing.availability ?? 'DISPONIBLE',
      fuel: editingListing.fuel ?? '',
      transmission: editingListing.transmission ?? '',
      showPhone: editingListing.showPhone ?? true
    });
    setPrefilled(true);
  }, [editingListing, prefilled]);
  useEffect(() => () => photoPreviews.forEach((preview) => URL.revokeObjectURL(preview)), [photoPreviews]);

  const mutation = useMutation({
    mutationFn: (payload: CreateListingPayload) => editingId !== null ? updateListing(editingId, payload) : createListing(payload),
    onSuccess: (_result, payload) => {
      trackPublishListing(payload.category, editingId !== null);
      queryClient.invalidateQueries({ queryKey: ['listing'] });
      queryClient.invalidateQueries({ queryKey: ['home'] });
      queryClient.invalidateQueries({ queryKey: ['listings'] });
      queryClient.invalidateQueries({ queryKey: ['my-listings'] });
      navigate('/my-listings');
    }
  });

  const updateField = (field: keyof typeof form, value: string) => setForm((previous) => ({ ...previous, [field]: value }));
  const handlePhotoChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    setPhotoError('');
    if (selected.length > 5) {
      event.target.value = '';
      setPhotoError('Vous pouvez ajouter jusqu’à 5 photos.');
      return;
    }
    const invalidFile = selected.find((file) => !file.type.startsWith('image/') || file.size > 12 * 1024 * 1024);
    if (invalidFile) {
      event.target.value = '';
      setPhotoError('Choisissez des images de 12 Mo maximum chacune.');
      return;
    }
    setPhotos(selected);
    setPhotoPreviews(selected.map((file) => URL.createObjectURL(file)));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitLock.current || mutation.isPending) return;
    setPhotoError('');
    if (editingId === null && photos.length === 0) {
      setPhotoError('Ajoutez au moins une photo.');
      return;
    }
    submitLock.current = true;
    setUploading(true);
    let imageUrl: string | undefined;
    try {
      const uploaded: string[] = [];
      for (const photo of photos) {
        uploaded.push((await uploadImage(await dataUrlToBlob(await imageFileToDataUrl(photo)))).url);
      }
      imageUrl = uploaded.length > 1 ? JSON.stringify(uploaded) : uploaded[0];
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : 'Impossible de traiter les photos sélectionnées.');
      submitLock.current = false;
      setUploading(false);
      return;
    }
    const isPartsCategory = form.category === PARTS_CATEGORY;
    mutation.mutate({
      title: form.title.trim(),
      category: form.category,
      brand: form.brand.trim() || undefined,
      model: form.model.trim() || undefined,
      year: !isPartsCategory && form.year ? Number(form.year) : undefined,
      mileage: !isPartsCategory && form.mileage ? Number(form.mileage) : undefined,
      city: form.city.trim() || undefined,
      price: Number(form.price),
      imageUrl,
      description: form.description.trim() || undefined,
      fuel: !isPartsCategory ? form.fuel || undefined : undefined,
      transmission: !isPartsCategory ? form.transmission || undefined : undefined,
      availability: form.category === PARTS_CATEGORY ? form.availability : undefined,
      showPhone: form.showPhone
    }, {
      onSettled: () => {
        submitLock.current = false;
        setUploading(false);
      }
    });
  };

  if (editingId !== null && myListingsQuery.isLoading) return <LoadingPanel />;
  if (editingId !== null && myListingsQuery.isError) return <ErrorPanel error={myListingsQuery.error} onRetry={() => myListingsQuery.refetch()} />;
  if (editingId !== null && !editingListing) return <ErrorPanel />;
  if (editingId !== null && !prefilled) return <LoadingPanel />;

  return (
    <div className="max-w-4xl rounded-[28px] border border-white/10 bg-[#121416] p-6 md:p-10">
      <div className="mb-8">
        <div className="text-[10px] uppercase tracking-[0.28em] text-ember">Poster une annonce</div>
        <h1 className="mt-2 font-display text-4xl uppercase text-white sm:text-5xl">{editingId !== null ? 'Modifier mon annonce' : 'Publier une annonce'}</h1>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <label className="space-y-2 text-sm text-stone">Titre de l’annonce *
          <input required maxLength={255} value={form.title} onChange={(event) => updateField('title', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        <label className="space-y-2 text-sm text-stone">Catégorie *
          <select value={form.category} onChange={(event) => updateField('category', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white">
            {['Motos', 'Voitures', 'Jet Skis', 'Quads', 'Buggys', 'Pièces & Accessoires'].map((category) => <option key={category}>{category}</option>)}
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
          <input type="number" min="1900" max="2100" value={form.year} onChange={(event) => updateField('year', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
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
          <input type="number" min="0" value={form.mileage} onChange={(event) => updateField('mileage', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        </>)}
        <label className="space-y-2 text-sm text-stone">Prix (DH) *
          <input required type="number" min="0.01" step="0.01" value={form.price} onChange={(event) => updateField('price', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        <label className="space-y-2 text-sm text-stone">Ville
          <CityCombobox value={form.city} onChange={(city) => updateField('city', city)} className="bg-[#0d0f10]" />
        </label>
        <label className="space-y-2 text-sm text-stone md:col-span-2">
          Photos de l’annonce * (1 à 5)
          <input type="file" accept="image/*" multiple required={editingId === null} onChange={handlePhotoChange} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white file:mr-4 file:rounded-full file:border-0 file:bg-ember file:px-4 file:py-2 file:text-sm file:text-white" />
          <span className="block text-xs text-stone/70">{editingId !== null ? 'Laissez vide pour conserver les photos actuelles. ' : ''}Sélectionnez des photos dans votre téléphone. Elles seront redimensionnées automatiquement avant l’envoi.</span>
        </label>
        {photoPreviews.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:col-span-2">
            {photoPreviews.map((preview, index) => <img key={preview} src={preview} alt={`Aperçu de la photo ${index + 1}`} className="aspect-square w-full rounded-xl object-cover" />)}
          </div>
        )}
        {photoError && <p role="alert" className="text-sm text-red-400 md:col-span-2">{photoError}</p>}
        <label className="space-y-2 text-sm text-stone md:col-span-2">Description
          <textarea maxLength={2000} rows={5} value={form.description} onChange={(event) => updateField('description', event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white" />
        </label>
        <label className="flex items-center gap-3 text-sm text-stone md:col-span-2">
          <input type="checkbox" checked={form.showPhone} onChange={(event) => setForm((previous) => ({ ...previous, showPhone: event.target.checked }))} className="h-4 w-4 accent-ember" />
          {t('Afficher mon numéro de téléphone')}
        </label>
        
        {mutation.isError && (mutation.error instanceof ApiError && mutation.error.status === 403
          ? <p role="alert" className="text-sm text-red-400 md:col-span-2">Vous avez atteint le nombre maximal d’annonces actives de votre offre (3 en gratuit, 10 en Premium, 30 en Pro). <Link to="/subscription" className="underline">Voir les offres</Link> pour publier davantage.</p>
          : <p role="alert" className="text-sm text-red-400 md:col-span-2">L’annonce n’a pas pu être enregistrée. Vérifiez les champs et réessayez.</p>)}
        <button type="submit" disabled={mutation.isPending || uploading} className="rounded-full bg-ember px-5 py-3 text-sm font-medium text-white disabled:opacity-60 md:col-span-2">
          {mutation.isPending || uploading ? 'Envoi en cours…' : editingId !== null ? 'Enregistrer les modifications' : 'Publier'}
        </button>
        {uploading && !mutation.isPending && <div className="md:col-span-2"><LoadingIndicator /></div>}
      </form>
    </div>
  );
}
