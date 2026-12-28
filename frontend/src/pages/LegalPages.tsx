import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { InfoPage } from '../components/InfoPage';
import { reopenConsent } from '../lib/consent';
import { LEGAL, legalValue } from '../lib/legal';

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="space-y-2 scroll-mt-24">
      <h2 className="pt-2 font-display text-2xl uppercase text-white">{title}</h2>
      {children}
    </section>
  );
}

function LastUpdated() {
  return <p className="text-xs text-stone/70">Dernière mise à jour : {LEGAL.lastUpdated}</p>;
}

const contactLine = (
  <>
    <a href={`mailto:${LEGAL.email}`} className="text-ember underline">{LEGAL.email}</a> ou <Link to="/contact" className="text-ember underline">la page Contact</Link>
  </>
);

export function LegalNoticePage() {
  return (
    <InfoPage eyebrow="Informations légales" title="Mentions légales">
      <LastUpdated />
      <Section title="Contact">
        <ul className="list-disc space-y-1 pl-5">
          <li>E-mail : <a href={`mailto:${LEGAL.email}`} className="text-ember underline">{LEGAL.email}</a></li>
          <li>Téléphone : <a href={`tel:${LEGAL.phone.replace(/\s+/g, '')}`} className="text-ember underline">{LEGAL.phone}</a></li>
          <li>Formulaire : <Link to="/contact" className="text-ember underline">page Contact</Link></li>
        </ul>
      </Section>
      <Section title="Hébergement">
        <p>Le site et l’API sont hébergés par Render Services, Inc. (San Francisco, États-Unis), sur des serveurs situés à Francfort (Allemagne). La base de données est hébergée par Neon, Inc. Les photos des annonces peuvent être stockées par Cloudinary Ltd.</p>
      </Section>
      <Section title="Propriété intellectuelle">
        <p>La marque, le logo et les éléments graphiques de {LEGAL.siteName} sont protégés. Les annonces, photos et textes publiés par les utilisateurs restent leur propriété ; ils accordent à {LEGAL.siteName} le droit de les afficher sur le site pour la durée de publication.</p>
      </Section>
      <Section title="Données personnelles">
        <p>Le traitement des données personnelles est décrit dans la <Link to="/confidentialite" className="text-ember underline">politique de confidentialité</Link>. Déclaration CNDP : {legalValue(LEGAL.cndpNumber)}.</p>
      </Section>
    </InfoPage>
  );
}

export function TermsPage() {
  return (
    <InfoPage eyebrow="Informations légales" title="Conditions générales d’utilisation">
      <LastUpdated />
      <Section title="1. Objet">
        <p>{LEGAL.siteName} est une plateforme de petites annonces qui met en relation des particuliers et des professionnels pour la vente de véhicules (motos, voitures, jet-skis, quads, buggys), de pièces et d’accessoires, ainsi que la location de véhicules par des agences. Les présentes conditions s’appliquent à toute personne qui utilise le site.</p>
      </Section>
      <Section title="2. Compte">
        <p>La publication d’annonces, la messagerie et les favoris nécessitent un compte vérifié par e-mail. Vous devez fournir des informations exactes, notamment un numéro de téléphone qui vous appartient, et garder votre mot de passe confidentiel. Un compte est personnel.</p>
      </Section>
      <Section title="3. Rôle de la plateforme">
        <p>{LEGAL.siteName} n’est ni vendeur, ni acheteur, ni loueur. La vente ou la location se conclut directement entre les utilisateurs, hors de la plateforme : {LEGAL.siteName} ne garantit ni l’état des biens, ni la solvabilité des parties, ni la bonne fin des transactions. Consultez nos <Link to="/safety" className="text-ember underline">conseils anti-arnaque</Link>.</p>
      </Section>
      <Section title="4. Annonces">
        <p>Le vendeur est seul responsable du contenu de ses annonces. Il s’engage à proposer un bien dont il a le droit de disposer, à le décrire honnêtement (prix, kilométrage, état, papiers) et à utiliser ses propres photos.</p>
        <p>Sont interdits notamment : les biens volés ou sans papiers, les annonces trompeuses ou en double, les contenus illicites, injurieux ou discriminatoires, et l’utilisation des coordonnées d’autrui. {LEGAL.siteName} peut refuser, retirer une annonce ou suspendre un compte qui ne respecte pas ces règles. Chaque annonce peut être signalée depuis sa fiche.</p>
      </Section>
      <Section title="5. Offres payantes">
        <p>Les offres Premium, Pro et Boost donnent une meilleure visibilité aux annonces pendant la durée choisie. Le paiement s’effectue hors plateforme, après échange avec notre équipe, et l’activation est faite manuellement. Le prix et la durée sont indiqués avant toute souscription. La visibilité accrue ne garantit pas un nombre de contacts ni une vente.</p>
      </Section>
      <Section title="6. Messagerie et avis">
        <p>La messagerie sert uniquement aux échanges relatifs aux annonces. Les avis sur les vendeurs doivent refléter une expérience réelle. Le démarchage, le spam et les tentatives d’escroquerie entraînent la suspension du compte.</p>
      </Section>
      <Section title="7. Responsabilité">
        <p>{LEGAL.siteName} s’efforce d’assurer l’accès au site mais ne peut garantir une disponibilité continue. Sa responsabilité ne saurait être engagée pour les échanges et transactions entre utilisateurs, ni pour le contenu publié par eux.</p>
      </Section>
      <Section title="8. Données personnelles">
        <p>Voir la <Link to="/confidentialite" className="text-ember underline">politique de confidentialité</Link>.</p>
      </Section>
      <Section title="9. Modification et droit applicable">
        <p>Ces conditions peuvent évoluer ; la version en vigueur est celle publiée sur cette page. Elles sont soumises au droit marocain. En cas de litige, une solution amiable sera recherchée avant toute action devant les tribunaux compétents du Maroc.</p>
      </Section>
      <Section title="Contact">
        <p>Pour toute question : {contactLine}.</p>
      </Section>
    </InfoPage>
  );
}

const storageItems: [string, string][] = [
  ['speedshift-auth', 'Garder votre session ouverte (jeton de connexion). Nécessaire.'],
  ['speedshift-theme, speedshift-lang', 'Mémoriser le thème clair/sombre et la langue. Nécessaire.'],
  ['speedshift-favorites, speedshift-compare', 'Mémoriser vos favoris et le comparateur sur cet appareil. Nécessaire.'],
  ['speedshift-visitor', 'Identifiant aléatoire pour les statistiques de fréquentation internes (pages vues, temps passé), conservées 90 jours.'],
  ['speedshift-boost-last-shown', 'Limiter l’affichage de l’offre Boost à une fois par heure.'],
  ['speedshift-push', 'Savoir que cet appareil reçoit les notifications de messages. Créé uniquement si vous les activez.'],
  ['speedshift-consent', 'Mémoriser votre choix concernant Google Analytics.'],
  ['speedshift-splash (session)', 'Ne montrer l’animation d’ouverture qu’une fois par visite.'],
  ['Cookies Google Analytics (_ga…)', 'Mesure d’audience par Google. Déposés uniquement si vous acceptez.']
];

export function PrivacyPage() {
  return (
    <InfoPage eyebrow="Informations légales" title="Politique de confidentialité">
      <LastUpdated />
      <p>Cette politique explique quelles données {LEGAL.siteName} collecte, pourquoi, et quels sont vos droits au titre de la loi n° 09-08 relative à la protection des personnes physiques à l’égard du traitement des données à caractère personnel.</p>
      <Section title="Responsable du traitement">
        <p>{legalValue(LEGAL.publisherName)}, {legalValue(LEGAL.address)}. Contact : {contactLine}. Déclaration CNDP : {legalValue(LEGAL.cndpNumber)}.</p>
      </Section>
      <Section title="Données collectées">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong className="text-white">Compte</strong> : prénom, nom, e-mail, téléphone, mot de passe (stocké chiffré, jamais en clair), type de compte (particulier ou agence), code de parrainage.</li>
          <li><strong className="text-white">Annonces et vitrines</strong> : contenu, photos, prix, ville, coordonnées de contact affichées si vous le choisissez.</li>
          <li><strong className="text-white">Messagerie, avis et signalements</strong> : contenu des échanges et date.</li>
          <li><strong className="text-white">Notifications</strong> : si vous les activez, adresse technique et clés de chiffrement fournies par votre navigateur, effacées à la déconnexion.</li>
          <li><strong className="text-white">Favoris et alertes</strong> : annonces mises en favori et critères des alertes de recherche, pour vous prévenir des nouvelles annonces et des baisses de prix.</li>
          <li><strong className="text-white">Navigation</strong> : pages consultées, consultations des annonces, temps de visite et identifiant aléatoire du navigateur.</li>
          <li><strong className="text-white">Mesure d’audience</strong> : données Google Analytics, seulement avec votre accord.</li>
        </ul>
      </Section>
      <Section title="Finalités">
        <p>Créer et sécuriser votre compte, publier et afficher les annonces, permettre le contact entre acheteurs et vendeurs, modérer la plateforme et lutter contre la fraude, gérer les offres payantes, envoyer les e-mails nécessaires (codes de vérification, réinitialisation du mot de passe), et produire des statistiques de fréquentation.</p>
      </Section>
      <Section title="Destinataires et sous-traitants">
        <p>Vos données ne sont pas vendues. Le nom et les coordonnées choisies sont visibles par les visiteurs sur vos annonces. Les prestataires techniques suivants traitent des données pour notre compte : Render (hébergement, serveurs en Allemagne), Neon (base de données), Cloudinary (photos), Brevo (envoi des e-mails) et, avec votre accord, Google (mesure d’audience). Si vous activez les notifications de messages, elles transitent, chiffrées, par le service de votre navigateur (Google, Apple, Mozilla ou Microsoft). Certains de ces prestataires sont situés hors du Maroc (Union européenne, États-Unis).</p>
        <p>Si vous utilisez la rédaction par IA (abonnés Pro), les photos et les informations saisies dans le formulaire sont envoyées à Google (service Gemini), qui peut les conserver 55 jours et, selon l’offre utilisée, les examiner pour améliorer ses services. N’y mettez pas de données personnelles inutiles.</p>
      </Section>
      <Section title="Durées de conservation">
        <ul className="list-disc space-y-1 pl-5">
          <li>Compte, annonces et messages : tant que le compte est actif, puis suppression à la fermeture du compte.</li>
          <li>Statistiques de visite détaillées : 90 jours.</li>
          <li>Journal des actions d’administration : conservé pour la sécurité de la plateforme.</li>
        </ul>
      </Section>
      <Section title="Vos droits">
        <p>Vous pouvez accéder à vos données, les rectifier, vous opposer à leur traitement pour un motif légitime et supprimer votre compte vous-même depuis Mon compte ou en écrivant à {contactLine} (voir <Link to="/suppression-compte" className="text-ember underline">Supprimer votre compte</Link>). Vous pouvez aussi saisir la Commission nationale de contrôle de la protection des données à caractère personnel (CNDP, www.cndp.ma).</p>
      </Section>
      <Section id="cookies" title="Cookies et stockage local">
        <p>Le site enregistre les éléments suivants dans votre navigateur :</p>
        <ul className="space-y-2">
          {storageItems.map(([key, purpose]) => (
            <li key={key} className="rounded-xl border border-white/10 bg-[#0d0f10] p-3">
              <code className="text-xs text-white">{key}</code>
              <p className="mt-1 text-sm">{purpose}</p>
            </li>
          ))}
        </ul>
        <button type="button" onClick={reopenConsent} className="inline-flex rounded-full border border-white/15 px-5 py-2 text-sm font-medium text-white hover:bg-white/5">Modifier mon choix sur les cookies</button>
      </Section>
    </InfoPage>
  );
}
