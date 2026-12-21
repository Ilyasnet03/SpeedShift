import { type ChangeEvent, type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Camera, ImagePlus, Loader2, Star, Trash2, X } from 'lucide-react';
import {
  ApiError, assetUrl, saveRentalAgency, saveRentalVehicle, thumbUrl, uploadImage,
  type RentalAgency, type RentalAgencyInput, type RentalVehicle, type RentalVehicleInput
} from '../services/api';
import { MOROCCAN_CITIES } from '../lib/moroccoCities';
import { EASE, RENTAL_CATEGORIES, errorText } from './shared';

const MAX_PHOTOS = 5;
const PHONE = /^(?:\+212|0)[567]\d{8}$/;
const cleanPhone = (value: string) => value.replace(/[\s.\-()]/g, '').replace(/^00212/, '+212');

export function Field({ label, hint, error, children, className = '' }: { label: string; hint?: ReactNode; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`profile-field ${className}`}>
      <span className="profile-field__label">{label}</span>
      {children}
      {error ? <span className="profile-field__error">{error}</span> : hint ? <span className="profile-field__help">{hint}</span> : null}
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (value: T) => void; label: string }) {
  return (
    <div className="rent-seg rent-seg--full" role="group" aria-label={label}>
      {options.map(([id, text]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>)}
    </div>
  );
}

const emptyAgency: RentalAgencyInput = { name: '', logo: '', phone: '', email: '', city: '', address: '', description: '' };

/** Vitrine de l'agence : logo, coordonnées et présentation. */
export function AgencyForm({ agency, defaults, onSaved, submitLabel = 'Enregistrer ma vitrine', onChange }: {
  agency?: RentalAgency; defaults?: Partial<RentalAgencyInput>; onSaved: (agency: RentalAgency) => void; submitLabel?: string;
  onChange?: (draft: RentalAgencyInput) => void;
}) {
  const [form, setForm] = useState<RentalAgencyInput>(() => agency
    ? { name: agency.name, logo: agency.logo, phone: agency.phone, email: agency.email, city: agency.city, address: agency.address, description: agency.description }
    : { ...emptyAgency, ...defaults });
  const [touched, setTouched] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const mutation = useMutation({ mutationFn: saveRentalAgency, onSuccess: onSaved });
  useEffect(() => { onChange?.(form); }, [form, onChange]);

  const set = (key: keyof RentalAgencyInput) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const errors = {
    name: form.name.trim() ? '' : 'Indiquez le nom de votre agence.',
    city: form.city.trim() ? '' : 'Indiquez votre ville.',
    phone: PHONE.test(cleanPhone(form.phone)) ? '' : 'Numéro marocain attendu : 06, 07 ou 05…',
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) ? '' : 'Adresse e-mail invalide.',
    address: form.address.trim() ? '' : 'Indiquez l’adresse de l’agence.',
    description: form.description.trim().length >= 20 ? '' : 'Présentez votre agence en quelques phrases (20 caractères minimum).',
    logo: form.logo ? '' : 'Ajoutez le logo de votre agence.'
  };
  const invalid = Object.values(errors).some(Boolean);
  const show = (key: keyof typeof errors) => (touched ? errors[key] : '');

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadError(''); setUploading(true);
    try { const result = await uploadImage(file); setForm((current) => ({ ...current, logo: result.url })); }
    catch (error) { setUploadError(errorText(error)); }
    finally { setUploading(false); }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (invalid) return;
    mutation.mutate({ ...form, phone: cleanPhone(form.phone), name: form.name.trim(), email: form.email.trim() });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" className={`rent-logo-upload${show('logo') ? ' is-invalid' : ''}`} onClick={() => fileInput.current?.click()} disabled={uploading} aria-label={form.logo ? 'Changer le logo' : 'Ajouter le logo'}>
          {form.logo ? <img src={assetUrl(form.logo)} alt="" /> : <Camera size={22} aria-hidden="true" />}
          <span className="rent-logo-upload__overlay">{uploading ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Camera size={16} aria-hidden="true" />}</span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">Logo de l’agence</p>
          <p className="text-xs text-stone">Carré de préférence, JPG, PNG ou WebP. Il apparaît sur votre vitrine et sur chaque véhicule.</p>
          {(show('logo') || uploadError) && <p className="profile-field__error mt-1">{uploadError || show('logo')}</p>}
        </div>
        <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={upload} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom de l’agence" error={show('name')}><input maxLength={120} value={form.name} onChange={set('name')} placeholder="Atlas Car Rental" /></Field>
        <Field label="Ville" error={show('city')}>
          <input maxLength={120} list="agency-cities" value={form.city} onChange={set('city')} placeholder="Casablanca" />
          <datalist id="agency-cities">{MOROCCAN_CITIES.map((city) => <option key={city} value={city} />)}</datalist>
        </Field>
        <Field label="Téléphone / WhatsApp" error={show('phone')} hint="Les clients vous contactent sur ce numéro."><input type="tel" inputMode="tel" maxLength={20} value={form.phone} onChange={set('phone')} placeholder="06 12 34 56 78" /></Field>
        <Field label="E-mail de contact" error={show('email')}><input type="email" maxLength={255} value={form.email} onChange={set('email')} placeholder="contact@agence.ma" /></Field>
        <Field label="Adresse" error={show('address')} className="sm:col-span-2"><input maxLength={255} value={form.address} onChange={set('address')} placeholder="12 boulevard Zerktouni" /></Field>
        <Field label="Présentation" error={show('description')} className="sm:col-span-2" hint={`${form.description.length}/2000 · horaires, livraison à l’aéroport, conditions de caution…`}>
          <textarea rows={4} maxLength={2000} value={form.description} onChange={set('description')} placeholder="Agence familiale depuis 2012, livraison gratuite à l’aéroport Mohammed V, véhicules récents…" />
        </Field>
      </div>
      {mutation.isError && <p role="alert" className="text-sm text-red-400">Enregistrement impossible. Vérifiez les informations et réessayez.</p>}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <AnimatePresence>{mutation.isSuccess && <motion.span key="ok" role="status" className="text-sm text-emerald-400" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>Vitrine enregistrée</motion.span>}</AnimatePresence>
        <button type="submit" className="press btn-accent inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold disabled:opacity-60" disabled={uploading || mutation.isPending}>
          {mutation.isPending && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}{submitLabel}
        </button>
      </div>
    </form>
  );
}

const emptyVehicle = (): RentalVehicleInput => ({
  title: '', brand: '', model: '', year: new Date().getFullYear(), category: 'Citadine',
  dailyPrice: 0, fuel: 'Diesel', transmission: 'Manuelle', status: 'ACTIVE', photos: []
});

/** Ajout ou modification d'un véhicule : photos, caractéristiques, prix et statut. */
export function VehicleForm({ vehicle, onSaved, onCancel, limitReached, onLimit }: {
  vehicle?: RentalVehicle; onSaved: (vehicle: RentalVehicle) => void; onCancel?: () => void; limitReached?: boolean; onLimit?: () => void;
}) {
  const [form, setForm] = useState<RentalVehicleInput>(() => vehicle
    ? { title: vehicle.title, brand: vehicle.brand, model: vehicle.model, year: vehicle.year, category: vehicle.category, dailyPrice: vehicle.dailyPrice, fuel: vehicle.fuel, transmission: vehicle.transmission, status: vehicle.status, photos: [...vehicle.photos] }
    : emptyVehicle());
  const [titleEdited, setTitleEdited] = useState(Boolean(vehicle));
  const [touched, setTouched] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const mutation = useMutation({
    mutationFn: () => saveRentalVehicle({ ...form, title: form.title.trim(), brand: form.brand.trim(), model: form.model.trim() }, vehicle?.id),
    onSuccess: onSaved,
    onError: (error) => { if (error instanceof ApiError && error.status === 409) onLimit?.(); }
  });
  const autoTitle = (next: RentalVehicleInput) => (titleEdited ? next : { ...next, title: [next.brand, next.model, next.year].filter(Boolean).join(' ').trim() });
  const patch = (changes: Partial<RentalVehicleInput>) => setForm((current) => autoTitle({ ...current, ...changes }));
  const year = new Date().getFullYear();
  const errors = {
    photos: form.photos.length ? '' : 'Ajoutez au moins une photo.',
    brand: form.brand.trim() ? '' : 'Indiquez la marque.',
    model: form.model.trim() ? '' : 'Indiquez le modèle.',
    title: form.title.trim() ? '' : 'Donnez un titre à l’annonce.',
    year: form.year >= 1990 && form.year <= year + 1 ? '' : `Entre 1990 et ${year + 1}.`,
    dailyPrice: form.dailyPrice > 0 ? '' : 'Indiquez le prix par jour.'
  };
  const invalid = Object.values(errors).some(Boolean);
  const show = (key: keyof typeof errors) => (touched ? errors[key] : '');

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    const room = MAX_PHOTOS - form.photos.length;
    if (!files.length) return;
    if (files.length > room) setUploadError(`${MAX_PHOTOS} photos maximum : seules les ${room} premières sont ajoutées.`); else setUploadError('');
    for (const file of files.slice(0, room)) {
      setUploading((count) => count + 1);
      try {
        const result = await uploadImage(file);
        setForm((current) => ({ ...current, photos: [...current.photos, result.url].slice(0, MAX_PHOTOS) }));
      } catch (error) { setUploadError(errorText(error)); }
      finally { setUploading((count) => count - 1); }
    }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (invalid || (!vehicle && limitReached)) return;
    mutation.mutate();
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div>
        <p className="profile-field__label mb-2">Photos <span className="font-normal text-stone">({form.photos.length}/{MAX_PHOTOS})</span></p>
        <div className="rent-photos">
          <AnimatePresence initial={false}>
            {form.photos.map((photo, index) => (
              <motion.div key={photo} layout className={`rent-photos__item${index === 0 ? ' is-main' : ''}`} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }} transition={{ duration: 0.2, ease: EASE }}>
                <img src={thumbUrl(assetUrl(photo))} alt={`Photo ${index + 1}`} />
                {index === 0 ? <span className="rent-photos__main">Principale</span> : (
                  <button type="button" className="rent-photos__star" title="Mettre en photo principale" aria-label={`Mettre la photo ${index + 1} en principale`}
                    onClick={() => setForm((current) => ({ ...current, photos: [photo, ...current.photos.filter((item) => item !== photo)] }))}><Star size={13} /></button>
                )}
                <button type="button" className="rent-photos__remove" aria-label={`Retirer la photo ${index + 1}`} onClick={() => setForm((current) => ({ ...current, photos: current.photos.filter((item) => item !== photo) }))}><Trash2 size={13} /></button>
              </motion.div>
            ))}
            {Array.from({ length: uploading }, (_, index) => <div key={`up-${index}`} className="rent-photos__item rent-photos__item--loading"><Loader2 size={18} className="animate-spin" aria-hidden="true" /></div>)}
          </AnimatePresence>
          {form.photos.length + uploading < MAX_PHOTOS && (
            <button type="button" className={`rent-photos__add${show('photos') ? ' is-invalid' : ''}`} onClick={() => fileInput.current?.click()}>
              <ImagePlus size={20} aria-hidden="true" /><span>Ajouter</span>
            </button>
          )}
        </div>
        <input ref={fileInput} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={upload} />
        {(uploadError || show('photos')) && <p className="profile-field__error mt-2">{uploadError || show('photos')}</p>}
        <p className="profile-field__help mt-1">Extérieur, intérieur, coffre : des photos nettes reçoivent nettement plus de demandes.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Marque" error={show('brand')}><input maxLength={100} value={form.brand} onChange={(event) => patch({ brand: event.target.value })} placeholder="Dacia" /></Field>
        <Field label="Modèle" error={show('model')}><input maxLength={100} value={form.model} onChange={(event) => patch({ model: event.target.value })} placeholder="Logan" /></Field>
        <Field label="Titre de l’annonce" error={show('title')} className="sm:col-span-2" hint={titleEdited ? undefined : 'Rempli automatiquement, modifiable.'}>
          <input maxLength={180} value={form.title} onChange={(event) => { setTitleEdited(true); setForm((current) => ({ ...current, title: event.target.value })); }} placeholder="Dacia Logan 2023 – climatisée" />
        </Field>
        <Field label="Année" error={show('year')}><input type="number" inputMode="numeric" min={1990} max={year + 1} value={form.year || ''} onChange={(event) => patch({ year: Number(event.target.value) })} /></Field>
        <Field label="Prix par jour (DH)" error={show('dailyPrice')}><input type="number" inputMode="decimal" min={1} step="1" value={form.dailyPrice || ''} onChange={(event) => setForm((current) => ({ ...current, dailyPrice: Number(event.target.value) }))} placeholder="250" /></Field>
        <div className="profile-field sm:col-span-2">
          <span className="profile-field__label">Catégorie</span>
          <div className="rent-chips rent-chips--wrap" role="group" aria-label="Catégorie">
            {RENTAL_CATEGORIES.map((name) => <button key={name} type="button" aria-pressed={form.category === name} onClick={() => setForm((current) => ({ ...current, category: name }))}><span className="relative">{name}</span></button>)}
          </div>
        </div>
        <div className="profile-field">
          <span className="profile-field__label">Carburant</span>
          <select value={form.fuel} onChange={(event) => setForm((current) => ({ ...current, fuel: event.target.value }))}>
            {['Diesel', 'Essence', 'Hybride', 'Électrique'].map((fuel) => <option key={fuel}>{fuel}</option>)}
          </select>
        </div>
        <div className="profile-field">
          <span className="profile-field__label">Boîte de vitesses</span>
          <Segmented label="Boîte de vitesses" value={form.transmission} options={[['Manuelle', 'Manuelle'], ['Automatique', 'Automatique']]} onChange={(transmission) => setForm((current) => ({ ...current, transmission }))} />
        </div>
        <div className="profile-field sm:col-span-2">
          <span className="profile-field__label">Disponibilité</span>
          <Segmented label="Disponibilité" value={form.status} options={[['ACTIVE', 'Disponible'], ['RENTED', 'Loué'], ['PAUSED', 'En pause']]} onChange={(status) => setForm((current) => ({ ...current, status }))} />
          <span className="profile-field__help">Seuls les véhicules « Disponible » apparaissent dans la recherche.</span>
        </div>
      </div>

      {!vehicle && limitReached && <p role="alert" className="text-sm text-amber-400">Votre plafond de véhicules est atteint : passez à une offre supérieure pour en ajouter.</p>}
      {mutation.isError && <p role="alert" className="text-sm text-red-400">{mutation.error instanceof ApiError && mutation.error.status === 409 ? 'Plafond de véhicules atteint. Passez à une offre supérieure.' : 'Enregistrement impossible. Vérifiez les informations et réessayez.'}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && <button type="button" className="my-btn h-11 px-4" onClick={onCancel}>Annuler</button>}
        <button type="submit" className="press btn-accent inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold disabled:opacity-60" disabled={uploading > 0 || mutation.isPending || (!vehicle && limitReached)}>
          {mutation.isPending && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}{vehicle ? 'Enregistrer les modifications' : 'Publier le véhicule'}
        </button>
      </div>
    </form>
  );
}

/** Panneau latéral (bas de l'écran sur mobile) qui contient le formulaire de véhicule. */
export function Drawer({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { root.style.overflow = overflow; window.removeEventListener('keydown', onKey); };
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="rent-drawer" role="dialog" aria-modal="true" aria-label={title}>
          <motion.div className="rent-sheet__backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.aside className="rent-drawer__panel"
            initial={reduce ? { opacity: 0 } : { x: '100%' }} animate={reduce ? { opacity: 1 } : { x: 0 }} exit={reduce ? { opacity: 0 } : { x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 38 }}>
            <header className="rent-drawer__head">
              <h2 className="text-lg font-semibold text-white">{title}</h2>
              <button type="button" className="rent-sheet__close !static" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
            </header>
            <div className="rent-drawer__body">{children}</div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
