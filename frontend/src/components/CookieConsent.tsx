import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getConsent, onConsentChange, setConsent } from '../lib/consent';

/** Bandeau de consentement : Google Analytics n'est chargé qu'après « Accepter ». */
export function CookieConsent() {
  const [open, setOpen] = useState(() => getConsent() === null);

  useEffect(() => onConsentChange((consent) => setOpen(consent === null)), []);

  if (!open) return null;
  return (
    <div role="dialog" aria-modal="false" aria-labelledby="cookie-consent-title" className="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-2xl rounded-2xl border border-white/10 bg-[#121416] p-5 text-sm text-stone shadow-2xl md:bottom-6">
      <h2 id="cookie-consent-title" className="font-semibold text-white">Cookies et mesure d’audience</h2>
      <p className="mt-2">
        SpeedShift utilise le stockage de votre navigateur pour vous garder connecté et mémoriser vos préférences (nécessaire au fonctionnement).
        Avec votre accord, nous utilisons aussi Google Analytics pour mesurer l’audience. Vous pouvez changer d’avis à tout moment depuis le pied de page.
        {' '}<Link to="/confidentialite#cookies" className="text-ember underline">En savoir plus</Link>
      </p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => setConsent(false)} className="rounded-full border border-white/15 px-5 py-2 font-medium text-white hover:bg-white/5">Refuser</button>
        <button type="button" onClick={() => setConsent(true)} className="rounded-full bg-ember px-5 py-2 font-medium text-white hover:brightness-110">Accepter</button>
      </div>
    </div>
  );
}
