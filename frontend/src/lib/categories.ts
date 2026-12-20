/**
 * Catégories du Market et photos affichées dans la roue de sélection.
 *
 * Photos : Wikimedia Commons, sous licences Creative Commons ; l'attribution est
 * affichée dans la roue (obligatoire pour CC BY / CC BY-SA). Pour changer une photo,
 * remplacez le fichier dans public/categories/ et mettez son crédit à jour ici.
 */
export type PhotoCredit = { author: string; license: string; licenseUrl: string; source: string };

export type MarketCategory = {
  /** Valeur envoyée à l'API (vide = toutes les catégories). */
  value: string;
  label: string;
  /** Modèle photographié, affiché en sous-titre. */
  model?: string;
  image?: string;
  /** Cadrage de la photo dans les cercles (CSS object-position). */
  focus?: string;
  credit?: PhotoCredit;
};

export const MARKET_CATEGORIES: MarketCategory[] = [
  { value: '', label: 'Toutes', model: 'Tout le Market' },
  {
    value: 'Voitures',
    label: 'Voitures',
    model: 'Porsche 911 Carrera S',
    image: '/categories/voitures.jpg',
    focus: '55% 60%',
    credit: { author: 'Carlos Delgado', license: 'CC BY-SA 3.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0', source: 'https://commons.wikimedia.org/wiki/File:Porsche_911_Carrera_S_-_Barrido.jpg' }
  },
  {
    value: 'Motos',
    label: 'Motos',
    model: 'Yamaha YZF-R1',
    image: '/categories/motos.jpg',
    focus: '50% 55%',
    credit: { author: 'PekePON', license: 'CC BY-SA 3.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0', source: 'https://commons.wikimedia.org/wiki/File:YAMAHA_YZF-R1_2010_right-front_Yamaha_Communication_Plaza.jpg' }
  },
  {
    value: 'Quads',
    label: 'Quads',
    model: 'KTM 990 Quad',
    image: '/categories/quads.jpg',
    focus: '45% 55%',
    credit: { author: 'Stefan Krause', license: 'CC BY 3.0', licenseUrl: 'https://creativecommons.org/licenses/by/3.0', source: 'https://commons.wikimedia.org/wiki/File:KTM_Quad_990_neutral.jpg' }
  },
  {
    value: 'Jet Skis',
    label: 'Jet skis',
    model: 'Yamaha FX SVHO WaveRunner',
    image: '/categories/jetskis.jpg',
    focus: '40% 60%',
    credit: { author: 'Yamaha Watercraft', license: 'CC BY 2.0', licenseUrl: 'https://creativecommons.org/licenses/by/2.0', source: 'https://commons.wikimedia.org/wiki/File:2020_Yamaha_FX_SVHO_WaveRunner.jpg' }
  },
  {
    value: 'Buggys',
    label: 'Buggys',
    model: 'Can-Am Maverick X3',
    image: '/categories/buggys.jpg',
    focus: '50% 62%',
    credit: { author: 'Calreyn88', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0', source: 'https://commons.wikimedia.org/wiki/File:Can-Am_Maverick_X3_Turbo_Talos_T2S.jpg' }
  },
  {
    value: 'Pièces & Accessoires',
    label: 'Pièces',
    model: 'Jantes & accessoires',
    image: '/categories/pieces.jpg',
    focus: '30% 50%',
    credit: { author: 'Cameronm125', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0', source: 'https://commons.wikimedia.org/wiki/File:Brushed_Wheel_Faces.jpg' }
  }
];

export const categoryFor = (value: string | undefined) =>
  MARKET_CATEGORIES.find((item) => item.value === (value ?? '')) ?? MARKET_CATEGORIES[0];
