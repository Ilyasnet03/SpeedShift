import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

/** Vrai si le visiteur est connecté : seuls les membres voient les contacts (WhatsApp, téléphone, e-mail). */
export function useCanContact() {
  return useAuthStore((state) => Boolean(state.user));
}

/**
 * Remplace les boutons de contact pour un visiteur non connecté.
 * Il renvoie vers la connexion puis ramène à la page en cours.
 */
export function LoginToContact({ className, label = 'Se connecter pour contacter', hint, onNavigate }: {
  className: string;
  label?: string;
  hint?: ReactNode;
  onNavigate?: () => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const from = `${location.pathname}${location.search}`;
  return (
    <div className="login-to-contact">
      <button type="button" className={className} onClick={() => { onNavigate?.(); navigate('/login', { state: { from } }); }}>
        <Lock size={16} aria-hidden="true" /> {label}
      </button>
      {hint !== null && <p className="login-to-contact__hint">{hint ?? 'Créez un compte gratuit ou connectez-vous pour voir le numéro et écrire sur WhatsApp.'}</p>}
    </div>
  );
}
