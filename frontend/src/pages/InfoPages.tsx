import { Link } from 'react-router-dom';
import { CONTACT_EMAIL, CONTACT_PHONE } from '../lib/contact';
import { InfoPage } from '../components/InfoPage';

export function AboutPage() {
  return (
    <InfoPage eyebrow="SpeedShift" title="À propos">
      <p>SpeedShift est la marketplace marocaine dédiée aux passionnés de moteur : motos, voitures, jet-skis, quads, pièces et accessoires.</p>
      <p>Notre objectif est simple : mettre en relation acheteurs et vendeurs de façon rapide, claire et directe. Publiez une annonce en quelques minutes, ajoutez vos photos et laissez les acheteurs vous contacter, notamment sur WhatsApp.</p>
      <p>Retrouvez les annonces par catégorie, filtrez par prix, année, kilométrage ou carburant, et enregistrez vos coups de cœur dans vos favoris.</p>
      <Link to="/contact" className="inline-flex rounded-full bg-ember px-5 py-3 text-sm font-medium text-white">Nous contacter</Link>
    </InfoPage>
  );
}

export function SafetyPage() {
  const tips = [
    ['Rencontrez le vendeur', 'Voyez toujours le véhicule ou la pièce en personne, dans un lieu public et en journée.'],
    ['Ne payez jamais à l’avance', 'Méfiez-vous des demandes d’acompte, de virement ou de “frais de réservation” avant d’avoir vu le bien.'],
    ['Vérifiez les papiers', 'Contrôlez la carte grise, le numéro de châssis et l’identité du vendeur. Le nom doit correspondre.'],
    ['Méfiez-vous des prix trop bas', 'Une offre bien en dessous du marché est souvent un piège.'],
    ['Faites inspecter le véhicule', 'Essayez-le et, si possible, faites-le vérifier par un mécanicien de confiance.'],
    ['Sécurisez la transaction', 'Privilégiez un paiement le jour de la remise des clés, avec un reçu ou un contrat de vente signé.'],
    ['Gardez vos données privées', 'Ne communiquez jamais vos codes bancaires ni de codes reçus par SMS.']
  ];
  return (
    <InfoPage eyebrow="Sécurité" title="Conseils anti-arnaque">
      <ul className="space-y-4">
        {tips.map(([heading, text]) => (
          <li key={heading} className="rounded-2xl border border-white/10 bg-[#0d0f10] p-4">
            <div className="font-semibold text-white">{heading}</div>
            <p className="mt-1 text-sm">{text}</p>
          </li>
        ))}
      </ul>
      <p>Une annonce vous semble suspecte ? <Link to="/contact" className="text-ember underline">Signalez-la nous</Link>.</p>
    </InfoPage>
  );
}

export function ContactPage() {
  return (
    <InfoPage eyebrow="Une question ?" title="Contact">
      <p>Notre équipe vous répond avec plaisir.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <a href={`tel:${CONTACT_PHONE}`} className="rounded-2xl border border-white/10 bg-[#0d0f10] p-4 transition hover:border-ember/40">
          <div className="text-xs uppercase tracking-[0.2em] text-stone/70">Téléphone</div>
          <div className="mt-1 font-semibold text-white">{CONTACT_PHONE}</div>
        </a>
        <a href={`mailto:${CONTACT_EMAIL}`} className="rounded-2xl border border-white/10 bg-[#0d0f10] p-4 transition hover:border-ember/40">
          <div className="text-xs uppercase tracking-[0.2em] text-stone/70">E-mail</div>
          <div className="mt-1 break-all font-semibold text-white">{CONTACT_EMAIL}</div>
        </a>
      </div>
      <a href={`https://wa.me/212${CONTACT_PHONE.slice(1)}`} target="_blank" rel="noreferrer" className="inline-flex rounded-full bg-[#25D366] px-5 py-3 text-sm font-medium text-white">Écrire sur WhatsApp</a>
    </InfoPage>
  );
}
