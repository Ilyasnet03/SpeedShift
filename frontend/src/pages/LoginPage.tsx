import { type FormEvent, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Building2, Sparkles, User } from 'lucide-react';
import { ApiError, loginUser, registerUser, requestPasswordReset, resendVerificationCode, resetPassword, verifyEmail } from '../services/api';
import { type AuthUser, useAuthStore } from '../store/authStore';
import { trackEvent, trackLogin } from '../lib/analytics';
import { LoadingIndicator } from '../LoadingIndicator';

export function LoginPage() {
  const { setUser } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(() => {
    const params = new URLSearchParams(location.search);
    return params.get('ref') || params.get('type') === 'agence' ? 'register' : 'login';
  });
  const [agency, setAgency] = useState(() => new URLSearchParams(location.search).get('type') === 'agence');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [referralCode, setReferralCode] = useState(() => (new URLSearchParams(location.search).get('ref') ?? '').toUpperCase());
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: ''
  });
  const [error, setError] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [info, setInfo] = useState<string | null>(null);
  const [resetRequested, setResetRequested] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);

  const beginRequest = () => {
    if (pendingRef.current) return false;
    pendingRef.current = true;
    setPending(true);
    return true;
  };
  const endRequest = () => {
    pendingRef.current = false;
    setPending(false);
  };

  const finishLogin = (response: any) => {
    const user: AuthUser = {
      email: response.email,
      firstName: response.firstName,
      lastName: response.lastName,
      role: response.role,
      token: response.token,
      refreshToken: response.refreshToken
    };
    setUser(user);
    trackLogin();
    const from = (location.state as { from?: string } | null)?.from;
    navigate(response.role === 'ADMIN' ? '/admin' : from && from.startsWith('/') ? from : response.role === 'AGENCY' ? '/agence' : '/catalog');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!beginRequest()) return;
    setError(null);
    setInfo(null);

    try {
      if (mode === 'login') {
        finishLogin(await loginUser(form.email, form.password));
        return;
      }
      await registerUser({
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        phone: `+212${form.phone.replace(/\D/g, '')}`,
        password: form.password,
        agency,
        referralCode: referralCode.trim() || undefined
      });
      setCode('');
      setPendingEmail(form.email);
      setInfo(`Un code à 6 chiffres a été envoyé à ${form.email}.`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 403 && mode === 'login') {
        setCode('');
        setPendingEmail(form.email);
        setInfo('Votre e-mail n’est pas encore vérifié. Saisissez le code reçu ou demandez-en un nouveau.');
        return;
      }
      if (e instanceof ApiError && e.status === 409) {
        setError('Un compte existe déjà avec cet e-mail. Connectez-vous.');
        return;
      }
      if (e instanceof ApiError && e.status === 429) {
        setError('Trop de tentatives. Patientez quelques minutes avant de réessayer.');
        return;
      }
      setError(mode === 'login' ? 'Identifiants invalides ou service indisponible.' : 'Inscription impossible. Vérifiez vos informations et réessayez.');
    } finally {
      endRequest();
    }
  };

  const handleVerify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!pendingEmail || !beginRequest()) return;
    setError(null);
    try {
      const verified = await verifyEmail(pendingEmail, code.trim());
      trackEvent('sign_up', { method: 'email' });
      finishLogin(verified);
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      setError(
        status === 410 ? 'Ce code a expiré. Demandez-en un nouveau.'
        : status === 429 ? 'Trop de tentatives. Demandez un nouveau code.'
        : status === 400 ? 'Code incorrect.'
        : 'Vérification impossible. Réessayez.'
      );
    } finally {
      endRequest();
    }
  };

  const handleResend = async () => {
    if (!pendingEmail || !beginRequest()) return;
    setError(null);
    setInfo(null);
    try {
      await resendVerificationCode(pendingEmail);
      setInfo(`Un nouveau code a été envoyé à ${pendingEmail}.`);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 429 ? 'Patientez une minute avant de redemander un code.' : 'Envoi impossible. Réessayez.');
    } finally {
      endRequest();
    }
  };

  const handlePasswordResetRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!beginRequest()) return;
    setError(null);
    setInfo(null);
    try {
      await requestPasswordReset(form.email);
      setResetRequested(true);
      setInfo('Si un compte vérifié existe pour cette adresse, un code de réinitialisation lui a été envoyé.');
    } catch {
      setError('Demande impossible. Vérifiez votre adresse e-mail et réessayez.');
    } finally {
      endRequest();
    }
  };

  const handlePasswordResetResend = async () => {
    if (!beginRequest()) return;
    setError(null);
    setInfo(null);
    try {
      await requestPasswordReset(form.email);
      setInfo('Si un compte vérifié existe pour cette adresse, un code de réinitialisation lui a été envoyé.');
    } catch {
      setError('Envoi impossible. Réessayez.');
    } finally {
      endRequest();
    }
  };

  const handlePasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setInfo(null);
    if (newPassword !== confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    if (!beginRequest()) return;
    try {
      await resetPassword(form.email, resetCode.trim(), newPassword);
      setMode('login');
      setResetRequested(false);
      setResetCode('');
      setNewPassword('');
      setConfirmPassword('');
      setForm((current) => ({ ...current, password: '' }));
      setInfo('Mot de passe modifié. Vous pouvez maintenant vous connecter.');
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      setError(
        status === 400 ? 'Code invalide ou expiré. Vérifiez le code reçu, ou demandez-en un nouveau.'
        : status === 429 ? 'Trop de tentatives. Patientez quelques minutes avant de réessayer.'
        : 'Réinitialisation impossible. Réessayez.'
      );
    } finally {
      endRequest();
    }
  };

  if (mode === 'forgot') {
    return (
      <div className="mx-auto max-w-lg rounded-[28px] border border-white/10 bg-[#121416] p-6 sm:p-8">
        <h1 className="font-display text-3xl uppercase text-white">Mot de passe oublié</h1>
        <p className="mt-3 text-sm text-stone">Recevez un code de vérification par e-mail pour choisir un nouveau mot de passe.</p>
        {pending && <div className="mt-4"><LoadingIndicator /></div>}
        {!resetRequested ? (
          <form onSubmit={handlePasswordResetRequest} className="mt-6 space-y-4">
            <input required type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Adresse email" />
            {info && <p role="status" className="text-sm text-emerald-400">{info}</p>}
            {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
            <button type="submit" disabled={pending} className="w-full rounded-full bg-ember px-5 py-3 text-sm font-medium text-white disabled:opacity-60">Envoyer un code</button>
          </form>
        ) : (
          <>
            <p className="mt-4 text-sm text-stone">{info}</p>
            <form onSubmit={handlePasswordReset} className="mt-6 space-y-4">
              <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={resetCode} onChange={(event) => setResetCode(event.target.value.replace(/\D/g, '').slice(0, 6))} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-center text-2xl tracking-[0.5em] text-white placeholder:text-stone/60" placeholder="000000" aria-label="Code de vérification" />
              <input required type="password" minLength={8} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Nouveau mot de passe" />
              <input required type="password" minLength={8} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Confirmer le mot de passe" />
              {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
              <button type="submit" disabled={pending || resetCode.length !== 6} className="w-full rounded-full bg-ember px-5 py-3 text-sm font-medium text-white disabled:opacity-60">Modifier le mot de passe</button>
            </form>
            <button type="button" disabled={pending} onClick={handlePasswordResetResend} className="mt-4 text-sm text-ember hover:underline disabled:opacity-60">Renvoyer le code</button>
          </>
        )}
        <button type="button" disabled={pending} onClick={() => { setMode('login'); setResetRequested(false); setError(null); setInfo(null); }} className="mt-5 block text-sm text-stone hover:text-white disabled:opacity-60">Retour à la connexion</button>
      </div>
    );
  }

  if (pendingEmail) {
    return (
      <div className="mx-auto max-w-lg rounded-[28px] border border-white/10 bg-[#121416] p-6 sm:p-8">
        <h1 className="font-display text-3xl uppercase text-white">Vérifiez votre e-mail</h1>
        <p className="mt-3 text-sm text-stone">Saisissez le code à 6 chiffres envoyé à <strong className="text-white">{pendingEmail}</strong>. Il est valable 15 minutes.</p>
        {pending && <div className="mt-4"><LoadingIndicator /></div>}
        <form onSubmit={handleVerify} className="mt-6 space-y-4">
          <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-center text-2xl tracking-[0.5em] text-white placeholder:text-stone/60" placeholder="000000" />
          {info && <p className="text-sm text-emerald-400">{info}</p>}
          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
          <button type="submit" disabled={pending || code.length !== 6} className="w-full rounded-full bg-ember px-5 py-3 text-sm font-medium text-white disabled:opacity-60">Valider</button>
        </form>
        <div className="mt-4 flex justify-between text-sm">
          <button type="button" disabled={pending} onClick={handleResend} className="text-ember hover:underline disabled:opacity-60">Renvoyer le code</button>
          <button type="button" disabled={pending} onClick={() => { setPendingEmail(null); setError(null); setInfo(null); }} className="text-stone hover:text-white disabled:opacity-60">Retour</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg rounded-[28px] border border-white/10 bg-[#121416] p-6 sm:p-8">
      <div className="flex gap-2 rounded-full border border-white/10 bg-[#0d0f10] p-1">
        <button type="button" disabled={pending} onClick={() => setMode('login')} className={`flex-1 rounded-full px-4 py-2 text-sm ${mode === 'login' ? 'bg-ember text-white' : 'text-stone'}`}>
          Connexion
        </button>
        <button type="button" disabled={pending} onClick={() => setMode('register')} className={`flex-1 rounded-full px-4 py-2 text-sm ${mode === 'register' ? 'bg-ember text-white' : 'text-stone'}`}>
          Inscription
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        {mode === 'register' && (
          <fieldset className="account-type">
            <legend className="account-type__legend">Type de compte</legend>
            <div className="account-type__grid">
              <button type="button" aria-pressed={!agency} onClick={() => setAgency(false)} className={`account-type__card press ${!agency ? 'is-active' : ''}`}>
                <User size={18} aria-hidden />
                <strong>Particulier</strong>
                <span>Acheter, vendre et louer</span>
              </button>
              <button type="button" aria-pressed={agency} onClick={() => setAgency(true)} className={`account-type__card press ${agency ? 'is-active' : ''}`}>
                <Building2 size={18} aria-hidden />
                <strong>Agence de location</strong>
                <span>Vitrine et flotte en ligne</span>
              </button>
            </div>
            {agency && (
              <p className="account-type__note">
                <Sparkles size={14} aria-hidden /> Vitrine gratuite jusqu’à 5 véhicules, contacts WhatsApp directs, essai Agence Pro 7 jours.{' '}
                <Link to="/location/partenaire" className="text-ember underline">Voir les offres</Link>
              </p>
            )}
          </fieldset>
        )}
        {mode === 'register' && (
          <input value={referralCode} maxLength={20} onChange={(e) => setReferralCode(e.target.value.toUpperCase())} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Code de parrainage (facultatif)" />
        )}
        {mode === 'register' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Prénom" />
            <input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Nom" />
          </div>
        )}

        {mode === 'register' && (
          <label className="block space-y-2 text-sm text-stone">
            Téléphone marocain
            <span className="flex overflow-hidden rounded-xl border border-white/10 bg-[#0d0f10]">
              <span className="flex items-center border-r border-white/10 px-4 text-stone">+212</span>
              <input
                required
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                pattern="[67][0-9]{8}"
                maxLength={9}
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value.replace(/\D/g, '').slice(0, 9) })}
                className="w-full bg-transparent p-3 text-white placeholder:text-stone/60"
                placeholder="6 12 34 56 78"
                title="Saisissez les 9 chiffres après +212 (commence par 6 ou 7)."
              />
            </span>
            <span className="block text-xs text-stone/60">Saisissez les 9 chiffres après +212.</span>
          </label>
        )}

        <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Adresse email" />
        <input required type="password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full rounded-xl border border-white/10 bg-[#0d0f10] p-3 text-white placeholder:text-stone/60" placeholder="Mot de passe" />

        {mode === 'register' && (
          <label className="flex items-start gap-2 text-sm text-stone">
            <input type="checkbox" required checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} className="mt-1" />
            <span>J’accepte les <Link to="/cgu" target="_blank" className="text-ember underline">conditions générales d’utilisation</Link> et j’ai lu la <Link to="/confidentialite" target="_blank" className="text-ember underline">politique de confidentialité</Link>.</span>
          </label>
        )}

        {error && <p className="text-sm text-red-400">{error}</p>}
        {info && <p role="status" className="text-sm text-emerald-400">{info}</p>}
        {pending && <LoadingIndicator />}

        <button type="submit" disabled={pending} className="w-full rounded-full bg-ember px-5 py-3 text-sm font-medium text-white disabled:opacity-60">
          {mode === 'login' ? 'Se connecter' : 'Créer mon compte'}
        </button>
      </form>
      {mode === 'login' && <button type="button" disabled={pending} onClick={() => { setMode('forgot'); setResetRequested(false); setError(null); setInfo(null); }} className="mt-4 text-sm text-ember hover:underline disabled:opacity-60">Mot de passe oublié ?</button>}
    </div>
  );
}
