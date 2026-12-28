import type { PhotoCredit } from '../lib/categories';
import type { RentalAgency, RentalVehicle } from '../services/api';

/**
 * Vitrines d'exemple de la section Location.
 *
 * Tant que moins de DEMO_UNTIL_AGENCIES vraies agences sont inscrites, le catalogue
 * montre ces 5 agences fictives pour donner une idée du rendu aux agences et aux
 * visiteurs. Elles sont signalées « Exemple » partout, n'ont aucun contact et ne
 * sont jamais envoyées à l'API (identifiants négatifs, aucune statistique).
 * Elles disparaissent d'elles-mêmes dès que les vraies agences sont assez nombreuses.
 *
 * Photos : Wikimedia Commons ; crédits affichés dans la fiche de chaque véhicule.
 */
export const DEMO_UNTIL_AGENCIES = 5;

const PHOTO_DIR = '/rentals/exemples';

export const DEMO_PHOTO_CREDITS: Record<string, PhotoCredit> = {
  [`${PHOTO_DIR}/dacia-sandero.jpg`]: { author: 'Vauxford', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0', source: 'https://commons.wikimedia.org/wiki/File:2021_Dacia_Sandero_Comfort_1.5.jpg' },
  [`${PHOTO_DIR}/dacia-duster.jpg`]: { author: 'Trop86', license: 'CC0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/deed.fr', source: 'https://commons.wikimedia.org/wiki/File:Dacia_Duster_175603.jpg' },
  [`${PHOTO_DIR}/dacia-logan.jpg`]: { author: 'ROCostiTheBunnyCZ', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0', source: 'https://commons.wikimedia.org/wiki/File:2021_Dacia_Logan_III_(front_angle_view).jpg' },
  [`${PHOTO_DIR}/renault-clio.jpg`]: { author: 'Alexander Migl', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0', source: 'https://commons.wikimedia.org/wiki/File:Renault_Clio_V_1X7A0392.jpg' },
  [`${PHOTO_DIR}/renault-megane.jpg`]: { author: 'Alexander Migl', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0', source: 'https://commons.wikimedia.org/wiki/File:Renault_Megane_IV_Sedan_1X7A0225.jpg' },
  [`${PHOTO_DIR}/vw-golf.jpg`]: { author: 'Vauxford', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0', source: 'https://commons.wikimedia.org/wiki/File:2020_Volkswagen_Golf_Life_1.0_Front.jpg' },
  [`${PHOTO_DIR}/vw-polo.jpg`]: { author: 'Vauxford', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0', source: 'https://commons.wikimedia.org/wiki/File:2018_Volkswagen_Polo_SE_1.0_Front.jpg' },
  [`${PHOTO_DIR}/mercedes-c.jpg`]: { author: 'Chanokchon', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0', source: 'https://commons.wikimedia.org/wiki/File:2022_Mercedes-Benz_C-Class_C220d_Avantgarde.jpg' },
  [`${PHOTO_DIR}/mercedes-c2.jpg`]: { author: 'Herranderssvensson', license: 'CC BY-SA 3.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0', source: 'https://commons.wikimedia.org/wiki/File:MB_W206_1.jpg' }
};

type Model = Pick<RentalVehicle, 'brand' | 'model' | 'category' | 'fuel' | 'transmission'> & { photo: string };
const MODELS = {
  sandero: { brand: 'Dacia', model: 'Sandero', category: 'Citadine', fuel: 'Essence', transmission: 'Manuelle', photo: 'dacia-sandero' },
  logan: { brand: 'Dacia', model: 'Logan', category: 'Berline', fuel: 'Diesel', transmission: 'Manuelle', photo: 'dacia-logan' },
  duster: { brand: 'Dacia', model: 'Duster', category: 'SUV', fuel: 'Diesel', transmission: 'Manuelle', photo: 'dacia-duster' },
  clio: { brand: 'Renault', model: 'Clio', category: 'Citadine', fuel: 'Diesel', transmission: 'Manuelle', photo: 'renault-clio' },
  megane: { brand: 'Renault', model: 'Mégane Sedan', category: 'Berline', fuel: 'Diesel', transmission: 'Automatique', photo: 'renault-megane' },
  polo: { brand: 'Volkswagen', model: 'Polo', category: 'Citadine', fuel: 'Essence', transmission: 'Manuelle', photo: 'vw-polo' },
  golf: { brand: 'Volkswagen', model: 'Golf', category: 'Berline', fuel: 'Essence', transmission: 'Automatique', photo: 'vw-golf' },
  classeC: { brand: 'Mercedes-Benz', model: 'Classe C', category: 'Berline', fuel: 'Diesel', transmission: 'Automatique', photo: 'mercedes-c' },
  classeC2: { brand: 'Mercedes-Benz', model: 'Classe C', category: 'Berline', fuel: 'Diesel', transmission: 'Automatique', photo: 'mercedes-c2' }
} satisfies Record<string, Model>;

type Fleet = [keyof typeof MODELS, number, number, Partial<Model>?][]; // modèle, année, prix/jour, variantes

const AGENCIES: (Pick<RentalAgency, 'name' | 'city' | 'address' | 'description'> & { fleet: Fleet })[] = [
  {
    name: 'Corniche Drive',
    city: 'Casablanca',
    address: 'Boulevard de la Corniche, Aïn Diab',
    description: 'Vitrine d’exemple. Citadines et berlines récentes, remise du véhicule en centre-ville ou à l’aéroport Mohammed V.',
    fleet: [['clio', 2023, 300], ['golf', 2022, 480], ['duster', 2023, 420], ['classeC', 2022, 950]]
  },
  {
    name: 'Palmeraie Mobilité',
    city: 'Marrakech',
    address: 'Route de Fès, Palmeraie',
    description: 'Vitrine d’exemple. Des voitures économiques pour la ville et des SUV pour l’Atlas, kilométrage illimité.',
    fleet: [['sandero', 2023, 250], ['duster', 2022, 400], ['polo', 2021, 350, { transmission: 'Automatique' }], ['classeC2', 2021, 900]]
  },
  {
    name: 'Bouregreg Location',
    city: 'Rabat',
    address: 'Avenue Mohammed VI, Souissi',
    description: 'Vitrine d’exemple. Location courte et longue durée pour particuliers et professionnels.',
    fleet: [['logan', 2023, 260], ['clio', 2022, 290], ['megane', 2022, 450], ['golf', 2023, 500]]
  },
  {
    name: 'Saïss Auto Location',
    city: 'Fès',
    address: 'Avenue des FAR, Ville nouvelle',
    description: 'Vitrine d’exemple. Un parc Dacia et Renault entretenu, idéal pour visiter la médina et le Moyen Atlas.',
    fleet: [['sandero', 2022, 240], ['logan', 2022, 250], ['megane', 2021, 420], ['duster', 2023, 410]]
  },
  {
    name: 'Détroit Rent',
    city: 'Tanger',
    address: 'Boulevard Mohammed V, Centre',
    description: 'Vitrine d’exemple. Véhicules disponibles au port Tanger Ville et à l’aéroport Ibn Battouta.',
    fleet: [['polo', 2023, 340], ['clio', 2023, 330, { transmission: 'Automatique', fuel: 'Essence' }], ['golf', 2022, 480], ['classeC', 2023, 980]]
  }
];

export const DEMO_AGENCIES: RentalAgency[] = AGENCIES.map(({ fleet, ...agency }, index) => ({
  ...agency,
  id: -(index + 1),
  logo: '',
  phone: '',
  email: '',
  plan: null,
  activeVehicles: fleet.length,
  demo: true
}));

export const DEMO_VEHICLES: RentalVehicle[] = AGENCIES.flatMap(({ fleet }, agencyIndex) => fleet.map(([key, year, dailyPrice, variant], vehicleIndex) => {
  const { photo, ...model } = { ...MODELS[key], ...variant };
  return {
    ...model,
    id: -((agencyIndex + 1) * 100 + vehicleIndex + 1),
    title: `${model.brand === 'Mercedes-Benz' ? 'Mercedes' : model.brand} ${model.model} ${year}`,
    year,
    dailyPrice,
    status: 'ACTIVE' as const,
    photos: [`${PHOTO_DIR}/${photo}.jpg`],
    agency: DEMO_AGENCIES[agencyIndex]
  };
}));

export const isDemoAgency = (agency: Pick<RentalAgency, 'id'> | null | undefined) => Boolean(agency && agency.id < 0);

export function demoStore(id: string) {
  const agency = DEMO_AGENCIES.find((item) => String(item.id) === id);
  return agency ? { agency, vehicles: DEMO_VEHICLES.filter((vehicle) => vehicle.agency.id === agency.id) } : null;
}
