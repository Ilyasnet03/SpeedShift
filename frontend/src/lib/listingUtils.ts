import { whatsappUrl } from './whatsapp';

/** Une annonce sans prix (facultatif) affiche « Prix sur demande ». */
export const hasPrice = (value: number | string | null | undefined) => value != null && value !== '' && Number(value) > 0;

export const formatPrice = (value: number | string | null | undefined) =>
  hasPrice(value) ? `${new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 0 }).format(Number(value))} DH` : 'Prix sur demande';

export const getListingImages = (imageValue?: string | null): string[] => {
  if (!imageValue) return [];
  try {
    const parsed: unknown = JSON.parse(imageValue);
    if (Array.isArray(parsed) && parsed.every((image) => typeof image === 'string')) return parsed;
  } catch {
    return [imageValue];
  }
  return [imageValue];
};

export const getListingFirstImage = (imageValue?: string | null) => getListingImages(imageValue)[0];

export const imageFileToDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const image = new Image();
  const objectUrl = URL.createObjectURL(file);
  image.onload = () => {
    try {
      const scale = Math.min(1, 1440 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Impossible de traiter cette image.');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    } catch {
      reject(new Error('Impossible de traiter cette image. Essayez un autre fichier.'));
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };
  image.onerror = () => {
    URL.revokeObjectURL(objectUrl);
    reject(new Error('Une des photos ne peut pas être lue.'));
  };
  image.src = objectUrl;
});

export const statusLabels: Record<string, string> = {
  published: 'Publiée',
  reserved: 'Réservée',
  sold: 'Vendue',
  pending: 'En attente',
  rejected: 'Refusée',
  archived: 'Archivée',
  draft: 'Brouillon'
};

export const fuelOptions = ['Essence', 'Diesel', 'Hybride', 'Électrique'];

export const transmissionOptions = ['Manuelle', 'Automatique'];

/** Décodé localement (pas de fetch sur une URL data:, bloqué par la politique de sécurité du site). */
export const dataUrlToBlob = async (dataUrl: string) => {
  const [header, data = ''] = dataUrl.split(',', 2);
  const mime = /data:([^;]+)/.exec(header)?.[1] ?? 'application/octet-stream';
  if (!header.includes(';base64')) return new Blob([decodeURIComponent(data)], { type: mime });
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
};

export function timeAgo(value?: string | null) {
  if (!value) return null;
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (Number.isNaN(minutes)) return null;
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours} heure${hours > 1 ? 's' : ''}`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `il y a ${days} jour${days > 1 ? 's' : ''}`;
  const months = Math.floor(days / 30);
  return months < 12 ? `il y a ${months} mois` : `il y a ${Math.floor(months / 12)} an${months >= 24 ? 's' : ''}`;
}

export function buildWhatsAppUrl(phone: string | null | undefined, listing: any) {
  const details = [listing.brand, listing.model, listing.year].filter(Boolean).join(' ');
  const message = `Bonjour, je suis intéressé(e) par votre annonce « ${listing.title} »${details ? ` (${details})` : ''}${hasPrice(listing.price) ? ` à ${formatPrice(listing.price)}` : ''} sur SpeedShift. Est-elle toujours disponible ?`;
  return whatsappUrl(phone, message);
}

export const PARTS_CATEGORY = 'Pièces & Accessoires';

export const availabilityOptions = [
  { value: 'DISPONIBLE', label: 'Disponible', style: 'bg-emerald-500' },
  { value: 'SUR_COMMANDE', label: 'Sur commande', style: 'bg-amber-500' },
  { value: 'RUPTURE', label: 'Rupture de stock', style: 'bg-red-500' }
];
