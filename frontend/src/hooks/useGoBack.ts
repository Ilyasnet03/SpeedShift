import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * Retour vers la page consultée juste avant, comme le bouton retour du téléphone.
 * Si la page a été ouverte directement (lien partagé, nouvel onglet), il n'y a rien avant
 * dans l'appli : on va alors sur `fallback` sans laisser la page actuelle dans l'historique.
 */
export function useGoBack(fallback = '/catalog') {
  const navigate = useNavigate();
  const location = useLocation();
  const hasPrevious = location.key !== 'default';
  const goBack = useCallback(() => {
    if (hasPrevious) navigate(-1);
    else navigate(fallback, { replace: true });
  }, [fallback, hasPrevious, navigate]);
  return { goBack, hasPrevious };
}
