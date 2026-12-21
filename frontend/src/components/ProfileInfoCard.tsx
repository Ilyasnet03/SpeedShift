import { type FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Mail, Pencil, Phone, User as UserIcon } from 'lucide-react';
import { getProfile, updateProfile } from '../services/api';
import { useAuthStore } from '../store/authStore';

const EASE = [0.22, 1, 0.36, 1] as const;

/** « +212612345678 » → « 06 12 34 56 78 » (affichage et saisie). */
export function localPhone(phone: string | null | undefined) {
  if (!phone) return '';
  const digits = phone.replace(/[^\d+]/g, '');
  const local = digits.startsWith('+212') ? `0${digits.slice(4)}` : digits;
  return /^0\d{9}$/.test(local) ? local.replace(/(\d{2})(?=\d)/g, '$1 ').trim() : phone;
}

const isMoroccanMobile = (value: string) => /^(?:\+212|0)[67]\d{8}$/.test(value.replace(/[\s.\-()]/g, '').replace(/^00212/, '+212'));

export function ProfileInfoCard() {
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const client = useQueryClient();
  const profile = useQuery({ queryKey: ['profile', user?.email], queryFn: getProfile, enabled: Boolean(user) });
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '' });
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (profile.data && !editing) {
      setForm({ firstName: profile.data.firstName ?? '', lastName: profile.data.lastName ?? '', phone: localPhone(profile.data.phone) });
    }
  }, [profile.data, editing]);

  const save = useMutation({
    mutationFn: updateProfile,
    onSuccess: (data) => {
      client.setQueryData(['profile', user?.email], data);
      if (user) setUser({ ...user, firstName: data.firstName, lastName: data.lastName });
      // Les annonces affichent le nom et le numéro du vendeur : on les recharge.
      void client.invalidateQueries({ queryKey: ['my-listings'] });
      void client.invalidateQueries({ queryKey: ['listing'] });
      setEditing(false);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2600);
    }
  });

  if (!user) return null;
  const errors = {
    firstName: !form.firstName.trim() ? 'Indiquez votre prénom.' : '',
    lastName: !form.lastName.trim() ? 'Indiquez votre nom.' : '',
    phone: !isMoroccanMobile(form.phone) ? 'Numéro mobile marocain attendu (06 ou 07).' : ''
  };
  const invalid = Boolean(errors.firstName || errors.lastName || errors.phone);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (invalid) return;
    save.mutate({ firstName: form.firstName.trim(), lastName: form.lastName.trim(), phone: form.phone });
  };
  const cancel = () => {
    setEditing(false);
    setTouched(false);
    save.reset();
  };

  return (
    <section className="surface-card p-5 sm:p-6" aria-labelledby="profile-info-title">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="profile-info-title" className="profile-info__title">Informations personnelles</h2>
          <p className="text-xs text-stone">Votre nom et votre numéro apparaissent sur vos annonces.</p>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          {saved ? (
            <motion.span key="saved" className="profile-info__saved" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} role="status">
              <Check size={14} aria-hidden="true" /> Enregistré
            </motion.span>
          ) : !editing && profile.data ? (
            <motion.button key="edit" type="button" className="my-btn" onClick={() => setEditing(true)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <Pencil size={14} aria-hidden="true" /> Modifier
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>

      {profile.isLoading ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-3" aria-label="Chargement">{[0, 1, 2].map((item) => <div key={item} className="profile-info__skeleton" />)}</div>
      ) : profile.isError || !profile.data ? (
        <p role="alert" className="mt-4 text-sm text-red-400">Impossible de charger vos informations. <button type="button" className="underline" onClick={() => void profile.refetch()}>Réessayer</button></p>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          {editing ? (
            <motion.form key="form" onSubmit={submit} noValidate className="mt-4 space-y-4"
              initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.22, ease: EASE }}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="profile-first" label="Prénom" autoComplete="given-name" value={form.firstName} error={touched ? errors.firstName : ''} onChange={(firstName) => setForm((current) => ({ ...current, firstName }))} />
                <Field id="profile-last" label="Nom" autoComplete="family-name" value={form.lastName} error={touched ? errors.lastName : ''} onChange={(lastName) => setForm((current) => ({ ...current, lastName }))} />
                <Field id="profile-phone" label="Téléphone (WhatsApp)" type="tel" inputMode="tel" autoComplete="tel" placeholder="06 12 34 56 78" value={form.phone} error={touched ? errors.phone : ''} onChange={(phone) => setForm((current) => ({ ...current, phone }))} />
                <div className="profile-field">
                  <label htmlFor="profile-email">E-mail</label>
                  <input id="profile-email" value={profile.data.email} disabled />
                  <p className="profile-field__help">L’adresse e-mail sert à vous connecter et ne peut pas être modifiée ici.</p>
                </div>
              </div>
              {save.isError && <p role="alert" className="text-sm text-red-400">Enregistrement impossible : {save.error.message}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className="my-btn" onClick={cancel} disabled={save.isPending}>Annuler</button>
                <button type="submit" className="press btn-accent inline-flex h-[34px] items-center gap-2 rounded-[10px] px-4 text-sm font-bold disabled:opacity-60" disabled={save.isPending}>
                  {save.isPending ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </div>
            </motion.form>
          ) : (
            <motion.dl key="view" className="profile-info__grid mt-4"
              initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.22, ease: EASE }}>
              <Info Icon={UserIcon} label="Nom" value={`${profile.data.firstName} ${profile.data.lastName}`.trim()} />
              <Info Icon={Phone} label="Téléphone" value={localPhone(profile.data.phone) || 'Non renseigné'} />
              <Info Icon={Mail} label="E-mail" value={profile.data.email} />
            </motion.dl>
          )}
        </AnimatePresence>
      )}
    </section>
  );
}

function Info({ Icon, label, value }: { Icon: typeof Mail; label: string; value: string }) {
  return (
    <div className="profile-info__item">
      <dt><Icon size={14} aria-hidden="true" /> {label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

type FieldProps = {
  id: string; label: string; value: string; error: string; onChange: (value: string) => void;
  type?: string; inputMode?: 'tel' | 'text'; autoComplete?: string; placeholder?: string;
};

function Field({ id, label, value, error, onChange, type = 'text', inputMode, autoComplete, placeholder }: FieldProps) {
  return (
    <div className="profile-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type={type} inputMode={inputMode} autoComplete={autoComplete} placeholder={placeholder} value={value} maxLength={type === 'tel' ? 20 : 120}
        aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} onChange={(event) => onChange(event.target.value)} />
      {error && <p id={`${id}-error`} className="profile-field__error">{error}</p>}
    </div>
  );
}
