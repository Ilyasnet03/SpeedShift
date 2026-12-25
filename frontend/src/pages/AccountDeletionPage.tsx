import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { InfoPage } from '../components/InfoPage';
import { LEGAL } from '../lib/legal';
import { useAuthStore } from '../store/authStore';

/**
 * Page publique de suppression de compte (adresse demandée par Google Play) :
 * explique comment supprimer son compte depuis l'appli, et comment le demander sans l'appli.
 */
export function AccountDeletionPage() {
  const user = useAuthStore((state) => state.user);
  const subject = encodeURIComponent('Suppression de mon compte SpeedShift');
  const body = encodeURIComponent("Bonjour,\n\nJe demande la suppression de mon compte SpeedShift et de toutes mes données.\nAdresse e-mail du compte : \n\nMerci.");
  return (
    <InfoPage eyebrow="SpeedShift" title="Supprimer votre compte">
      <p>Vous pouvez supprimer votre compte SpeedShift à tout moment, gratuitement. La suppression est immédiate et définitive.</p>

      <h2 className="pt-2 font-display text-2xl uppercase text-white">Depuis l’application ou le site</h2>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Connectez-vous à votre compte.</li>
        <li>Ouvrez <strong className="text-white">Mon compte</strong>.</li>
        <li>En bas de la page, touchez <strong className="text-white">Supprimer mon compte</strong>.</li>
        <li>Confirmez avec votre mot de passe.</li>
      </ol>
      <p>
        {user
          ? <Link to="/account" className="press btn-accent inline-flex rounded-xl px-4 py-2.5 text-sm font-bold">Aller à Mon compte</Link>
          : <Link to="/login" state={{ from: '/account' }} className="press btn-accent inline-flex rounded-xl px-4 py-2.5 text-sm font-bold">Se connecter</Link>}
      </p>

      <h2 className="pt-2 font-display text-2xl uppercase text-white">Sans accès à votre compte</h2>
      <p>
        Écrivez-nous depuis l’adresse e-mail de votre compte à{' '}
        <a href={`mailto:${LEGAL.email}?subject=${subject}&body=${body}`} className="text-ember underline">{LEGAL.email}</a>.
        Nous vérifions que la demande vient bien du titulaire du compte, puis nous le supprimons sous 7 jours au plus et vous le confirmons par e-mail.
      </p>

      <h2 className="pt-2 font-display text-2xl uppercase text-white">Ce qui est supprimé</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Votre compte : nom, e-mail, téléphone et mot de passe.</li>
        <li>Vos annonces (en ligne, archivées et brouillons) et leurs statistiques.</li>
        <li>Vos conversations, avis et signalements.</li>
        <li>Vos favoris, alertes de recherche et notifications.</li>
        <li>Votre boutique ou votre agence de location et ses véhicules.</li>
      </ul>

      <h2 className="pt-2 font-display text-2xl uppercase text-white">Ce qui peut être conservé</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Les fichiers photo de vos annonces chez notre hébergeur d’images : ils ne sont plus reliés à votre compte ni affichés sur SpeedShift. Écrivez-nous pour les faire effacer aussi.</li>
        <li>Les statistiques de visite du site, sans lien avec votre compte, jusqu’à 90 jours.</li>
        <li>Le journal des actions d’administration, pour la sécurité de la plateforme.</li>
      </ul>
      <p>Plus de détails dans la <Link to="/confidentialite" className="text-ember underline">politique de confidentialité</Link>.</p>
    </InfoPage>
  );
}

/** Affichée juste après la suppression du compte. */
export function AccountDeletedPage() {
  const location = useLocation();
  const queryClient = useQueryClient();
  const logout = useAuthStore((state) => state.logout);
  const signOut = Boolean((location.state as { signOut?: boolean } | null)?.signOut);
  useEffect(() => {
    if (!signOut) return;
    logout();
    queryClient.clear();
  }, [signOut, logout, queryClient]);
  return (
    <InfoPage eyebrow="SpeedShift" title="Compte supprimé">
      <p>Votre compte et vos données ont été supprimés. Un e-mail de confirmation vous a été envoyé.</p>
      <p>Merci d’avoir utilisé SpeedShift. Vous pouvez toujours consulter les annonces sans compte.</p>
      <p><Link to="/catalog" replace className="press btn-accent inline-flex rounded-xl px-4 py-2.5 text-sm font-bold">Voir les annonces</Link></p>
    </InfoPage>
  );
}
