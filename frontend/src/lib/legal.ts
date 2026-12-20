/**
 * Informations légales affichées dans les mentions légales, les CGU et la politique de confidentialité.
 *
 * ⚠️ À COMPLÉTER avant la mise en ligne : les champs à null s'affichent « [à compléter] ».
 * Ces textes sont un modèle de départ ; faites-les relire par un juriste.
 */
import { CONTACT_EMAIL, CONTACT_PHONE } from './contact';

export const LEGAL = {
  siteName: 'SpeedShift',
  siteUrl: 'https://www.speedshift.ma',
  /** Raison sociale (SARL, auto-entrepreneur…) ou nom de la personne physique qui édite le site. */
  publisherName: null as string | null,
  /** Forme juridique et capital, ex. « SARL au capital de 10 000 DH ». */
  legalForm: null as string | null,
  /** Adresse du siège. */
  address: null as string | null,
  /** Registre du commerce (RC), identifiant commun de l'entreprise (ICE), identifiant fiscal (IF). */
  rc: null as string | null,
  ice: null as string | null,
  /** Responsable de la publication. */
  publicationDirector: null as string | null,
  /** Numéro de récépissé ou d'autorisation de la CNDP (loi 09-08). */
  cndpNumber: null as string | null,
  email: CONTACT_EMAIL,
  phone: CONTACT_PHONE,
  lastUpdated: '20 décembre 2026'
};

export const TO_COMPLETE = '[à compléter]';
export const legalValue = (value: string | null) => value ?? TO_COMPLETE;
