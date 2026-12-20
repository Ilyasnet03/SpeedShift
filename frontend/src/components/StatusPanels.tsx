import { Link } from 'react-router-dom';
import { LoadingIndicator } from '../LoadingIndicator';

export function LoadingPanel() {
  return <LoadingIndicator panel />;
}

export function ErrorPanel({ error, onRetry }: { error?: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : '';
  const status = Number(message.match(/HTTP (\d+)/)?.[1]);
  const description = status === 401
    ? 'Votre session a expiré. Reconnectez-vous.'
    : status === 403
      ? 'Votre compte ne dispose pas du rôle administrateur requis. Déconnectez-vous puis reconnectez-vous avec le compte administrateur.'
      : status === 404
        ? 'Cette fonction n’est pas encore disponible sur l’API déployée. Déployez le dernier commit sur Render.'
        : 'Vérifiez votre connexion puis réessayez.';

  return (
    <div role="alert" className="space-y-4 rounded-[24px] border border-red-500/20 bg-[#121416] p-10 text-center text-red-300">
      <p>Impossible de charger ces données. {description}</p>
      {status === 401 && <Link to="/login" className="underline">Se reconnecter</Link>}
      {onRetry && <button type="button" onClick={onRetry} className="mx-auto block rounded-full border border-white/10 px-4 py-2 text-sm text-white">Réessayer</button>}
    </div>
  );
}
