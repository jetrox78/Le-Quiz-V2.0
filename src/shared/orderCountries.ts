import { ORDER_GENERAL_CATEGORY } from './types.ts';
import type { OrderMusicItem, QuestionDifficulty, QuizQuestion } from './types.ts';

export interface CountryCatalogEntry {
  code: string;
  name: string;
  region: string;
  population: number;
  flagColors: [string, string] | [string, string, string];
}

export const COUNTRY_CATALOG: CountryCatalogEntry[] = [
  { code: 'IN', name: 'Inde', region: 'Asie du Sud', population: 1_450_900_000, flagColors: ['#FF9933', '#FFFFFF', '#138808'] },
  { code: 'CN', name: 'Chine', region: 'Asie de l’Est', population: 1_409_700_000, flagColors: ['#DE2910', '#FFDE00'] },
  { code: 'US', name: 'États-Unis', region: 'Amérique du Nord', population: 345_400_000, flagColors: ['#B22234', '#FFFFFF', '#3C3B6E'] },
  { code: 'ID', name: 'Indonésie', region: 'Asie du Sud-Est', population: 283_500_000, flagColors: ['#CE1126', '#FFFFFF'] },
  { code: 'PK', name: 'Pakistan', region: 'Asie du Sud', population: 251_300_000, flagColors: ['#01411C', '#FFFFFF'] },
  { code: 'NG', name: 'Nigéria', region: 'Afrique de l’Ouest', population: 232_700_000, flagColors: ['#008751', '#FFFFFF'] },
  { code: 'BR', name: 'Brésil', region: 'Amérique du Sud', population: 212_000_000, flagColors: ['#009C3B', '#FFDF00', '#002776'] },
  { code: 'BD', name: 'Bangladesh', region: 'Asie du Sud', population: 173_600_000, flagColors: ['#006A4E', '#F42A41'] },
  { code: 'RU', name: 'Russie', region: 'Eurasie', population: 144_200_000, flagColors: ['#FFFFFF', '#0039A6', '#D52B1E'] },
  { code: 'ET', name: 'Éthiopie', region: 'Afrique de l’Est', population: 132_100_000, flagColors: ['#078930', '#FCDD09', '#DA121A'] },
  { code: 'MX', name: 'Mexique', region: 'Amérique du Nord', population: 130_900_000, flagColors: ['#006847', '#FFFFFF', '#CE1126'] },
  { code: 'JP', name: 'Japon', region: 'Asie de l’Est', population: 123_800_000, flagColors: ['#FFFFFF', '#BC002D'] },
  { code: 'EG', name: 'Égypte', region: 'Afrique du Nord', population: 116_500_000, flagColors: ['#CE1126', '#FFFFFF', '#111111'] },
  { code: 'PH', name: 'Philippines', region: 'Asie du Sud-Est', population: 115_800_000, flagColors: ['#0038A8', '#CE1126', '#FCD116'] },
  { code: 'CD', name: 'RD Congo', region: 'Afrique centrale', population: 109_300_000, flagColors: ['#007FFF', '#F7D618', '#CE1021'] },
  { code: 'VN', name: 'Viêt Nam', region: 'Asie du Sud-Est', population: 101_000_000, flagColors: ['#DA251D', '#FFFF00'] },
  { code: 'IR', name: 'Iran', region: 'Moyen-Orient', population: 91_600_000, flagColors: ['#239F40', '#FFFFFF', '#DA0000'] },
  { code: 'TR', name: 'Turquie', region: 'Eurasie', population: 85_600_000, flagColors: ['#E30A17', '#FFFFFF'] },
  { code: 'DE', name: 'Allemagne', region: 'Europe', population: 84_500_000, flagColors: ['#111111', '#DD0000', '#FFCE00'] },
  { code: 'TH', name: 'Thaïlande', region: 'Asie du Sud-Est', population: 71_700_000, flagColors: ['#A51931', '#FFFFFF', '#2D2A4A'] },
  { code: 'GB', name: 'Royaume-Uni', region: 'Europe', population: 69_200_000, flagColors: ['#012169', '#FFFFFF', '#C8102E'] },
  { code: 'FR', name: 'France', region: 'Europe', population: 68_500_000, flagColors: ['#0055A4', '#FFFFFF', '#EF4135'] },
  { code: 'ZA', name: 'Afrique du Sud', region: 'Afrique australe', population: 64_000_000, flagColors: ['#007749', '#FFB81C', '#DE3831'] },
  { code: 'IT', name: 'Italie', region: 'Europe', population: 59_000_000, flagColors: ['#009246', '#FFFFFF', '#CE2B37'] },
  { code: 'CO', name: 'Colombie', region: 'Amérique du Sud', population: 52_900_000, flagColors: ['#FCD116', '#003893', '#CE1126'] },
  { code: 'KR', name: 'Corée du Sud', region: 'Asie de l’Est', population: 51_700_000, flagColors: ['#FFFFFF', '#CD2E3A', '#0047A0'] },
  { code: 'ES', name: 'Espagne', region: 'Europe', population: 48_900_000, flagColors: ['#AA151B', '#F1BF00'] },
  { code: 'DZ', name: 'Algérie', region: 'Afrique du Nord', population: 46_800_000, flagColors: ['#006233', '#FFFFFF', '#D21034'] },
  { code: 'IQ', name: 'Irak', region: 'Moyen-Orient', population: 46_000_000, flagColors: ['#CE1126', '#FFFFFF', '#007A3D'] },
  { code: 'AR', name: 'Argentine', region: 'Amérique du Sud', population: 45_700_000, flagColors: ['#74ACDF', '#FFFFFF', '#F6B40E'] },
  { code: 'CA', name: 'Canada', region: 'Amérique du Nord', population: 41_300_000, flagColors: ['#FF0000', '#FFFFFF'] },
  { code: 'MA', name: 'Maroc', region: 'Afrique du Nord', population: 38_100_000, flagColors: ['#C1272D', '#006233'] },
  { code: 'PL', name: 'Pologne', region: 'Europe', population: 37_600_000, flagColors: ['#FFFFFF', '#DC143C'] },
  { code: 'UA', name: 'Ukraine', region: 'Europe', population: 37_400_000, flagColors: ['#005BBB', '#FFD500'] },
  { code: 'SA', name: 'Arabie saoudite', region: 'Moyen-Orient', population: 36_900_000, flagColors: ['#006C35', '#FFFFFF'] },
  { code: 'MY', name: 'Malaisie', region: 'Asie du Sud-Est', population: 35_600_000, flagColors: ['#CC0001', '#FFFFFF', '#010066'] },
  { code: 'PE', name: 'Pérou', region: 'Amérique du Sud', population: 34_200_000, flagColors: ['#D91023', '#FFFFFF'] },
  { code: 'CI', name: 'Côte d’Ivoire', region: 'Afrique de l’Ouest', population: 31_900_000, flagColors: ['#F77F00', '#FFFFFF', '#009E60'] },
  { code: 'AU', name: 'Australie', region: 'Océanie', population: 27_200_000, flagColors: ['#012169', '#FFFFFF', '#E4002B'] },
  { code: 'CL', name: 'Chili', region: 'Amérique du Sud', population: 19_800_000, flagColors: ['#0039A6', '#FFFFFF', '#D52B1E'] },
  { code: 'RO', name: 'Roumanie', region: 'Europe', population: 19_000_000, flagColors: ['#002B7F', '#FCD116', '#CE1126'] },
  { code: 'SN', name: 'Sénégal', region: 'Afrique de l’Ouest', population: 18_500_000, flagColors: ['#00853F', '#FDEF42', '#E31B23'] },
  { code: 'NL', name: 'Pays-Bas', region: 'Europe', population: 18_000_000, flagColors: ['#AE1C28', '#FFFFFF', '#21468B'] },
  { code: 'BE', name: 'Belgique', region: 'Europe', population: 11_800_000, flagColors: ['#111111', '#FAE042', '#ED2939'] },
  { code: 'AE', name: 'Émirats arabes unis', region: 'Moyen-Orient', population: 11_000_000, flagColors: ['#FF0000', '#00732F', '#FFFFFF'] },
  { code: 'CZ', name: 'Tchéquie', region: 'Europe', population: 10_900_000, flagColors: ['#11457E', '#FFFFFF', '#D7141A'] },
  { code: 'PT', name: 'Portugal', region: 'Europe', population: 10_600_000, flagColors: ['#006600', '#FF0000', '#FFCC00'] },
  { code: 'SE', name: 'Suède', region: 'Europe', population: 10_600_000, flagColors: ['#006AA7', '#FECC00'] },
  { code: 'GR', name: 'Grèce', region: 'Europe', population: 10_400_000, flagColors: ['#0D5EAF', '#FFFFFF'] },
  { code: 'HU', name: 'Hongrie', region: 'Europe', population: 9_600_000, flagColors: ['#CD2A3E', '#FFFFFF', '#436F4D'] },
  { code: 'AT', name: 'Autriche', region: 'Europe', population: 9_200_000, flagColors: ['#ED2939', '#FFFFFF'] },
  { code: 'CH', name: 'Suisse', region: 'Europe', population: 9_000_000, flagColors: ['#FF0000', '#FFFFFF'] },
  { code: 'DK', name: 'Danemark', region: 'Europe', population: 6_000_000, flagColors: ['#C60C30', '#FFFFFF'] },
  { code: 'SG', name: 'Singapour', region: 'Asie du Sud-Est', population: 6_000_000, flagColors: ['#EF3340', '#FFFFFF'] },
  { code: 'NO', name: 'Norvège', region: 'Europe', population: 5_600_000, flagColors: ['#BA0C2F', '#FFFFFF', '#00205B'] },
  { code: 'FI', name: 'Finlande', region: 'Europe', population: 5_600_000, flagColors: ['#FFFFFF', '#003580'] },
  { code: 'IE', name: 'Irlande', region: 'Europe', population: 5_400_000, flagColors: ['#169B62', '#FFFFFF', '#FF883E'] },
  { code: 'NZ', name: 'Nouvelle-Zélande', region: 'Océanie', population: 5_300_000, flagColors: ['#012169', '#FFFFFF', '#C8102E'] },
  { code: 'OM', name: 'Oman', region: 'Moyen-Orient', population: 5_200_000, flagColors: ['#DB161B', '#FFFFFF', '#008000'] },
  { code: 'HR', name: 'Croatie', region: 'Europe', population: 3_900_000, flagColors: ['#FF0000', '#FFFFFF', '#171796'] },
  { code: 'MN', name: 'Mongolie', region: 'Asie de l’Est', population: 3_500_000, flagColors: ['#DA2032', '#0066B3', '#FFD900'] },
  { code: 'UY', name: 'Uruguay', region: 'Amérique du Sud', population: 3_400_000, flagColors: ['#0038A8', '#FFFFFF', '#FCD116'] },
  { code: 'QA', name: 'Qatar', region: 'Moyen-Orient', population: 3_000_000, flagColors: ['#8A1538', '#FFFFFF'] },
  { code: 'LT', name: 'Lituanie', region: 'Europe', population: 2_900_000, flagColors: ['#FDB913', '#006A44', '#C1272D'] },
  { code: 'EE', name: 'Estonie', region: 'Europe', population: 1_370_000, flagColors: ['#0072CE', '#111111', '#FFFFFF'] },
  { code: 'LU', name: 'Luxembourg', region: 'Europe', population: 675_000, flagColors: ['#EA1E24', '#FFFFFF', '#00A1DE'] },
  { code: 'IS', name: 'Islande', region: 'Europe', population: 390_000, flagColors: ['#02529C', '#FFFFFF', '#DC1E35'] },
  { code: 'MC', name: 'Monaco', region: 'Europe', population: 39_000, flagColors: ['#CE1126', '#FFFFFF'] },
  { code: 'VA', name: 'Vatican', region: 'Europe', population: 800, flagColors: ['#FFE000', '#FFFFFF'] },
];

export const COUNTRY_BY_CODE = new Map<string, CountryCatalogEntry>(
  COUNTRY_CATALOG.map((c) => [c.code, c]),
);

export function formatPopulationFr(pop: number): string {
  if (!Number.isFinite(pop) || pop <= 0) return '—';
  if (pop >= 1_000_000_000) {
    return `${(pop / 1_000_000_000).toFixed(2).replace('.', ',')} Md hab.`;
  }
  if (pop >= 1_000_000) {
    const millions = pop / 1_000_000;
    const formatted = millions >= 100
      ? Math.round(millions).toString()
      : millions.toFixed(1).replace('.', ',').replace(/,0$/, '');
    return `${formatted} M hab.`;
  }
  if (pop >= 1_000) {
    return `${Math.round(pop / 1_000)} k hab.`;
  }
  return `${Math.round(pop)} hab.`;
}

function buildCountryOrderItems(codes: string[]): OrderMusicItem[] {
  const entries = codes
    .map((code) => COUNTRY_BY_CODE.get(code))
    .filter((entry): entry is CountryCatalogEntry => Boolean(entry))
    .sort((a, b) => b.population - a.population);

  return entries.map((c) => ({
    id: `country-${c.code.toLowerCase()}`,
    title: c.name,
    artist: c.region,
    subtitle: c.region,
    itemKind: 'country',
    countryCode: c.code,
    flagColors: [...c.flagColors],
    metricValue: c.population,
    metricDisplay: formatPopulationFr(c.population),
  }));
}

interface CountryQuestionSeed {
  id: string;
  difficulty: QuestionDifficulty;
  subLabel: string;
  prompt?: string;
  codes: string[];
  explanation: string;
}

const COUNTRY_SEEDS: CountryQuestionSeed[] = [
  {
    id: 'order-pop-world-giants',
    difficulty: 'facile',
    subLabel: 'Géants mondiaux',
    codes: ['IN', 'CN', 'US', 'ID', 'BR'],
    explanation: 'L’Inde a dépassé la Chine en 2023 pour devenir le pays le plus peuplé de la planète.',
  },
  {
    id: 'order-pop-europe-majors',
    difficulty: 'facile',
    subLabel: 'Grands d’Europe',
    codes: ['DE', 'FR', 'ES', 'PL', 'PT'],
    explanation: 'L’Allemagne (~84,5 M) reste largement en tête dans l’Union européenne devant la France (~68,5 M).',
  },
  {
    id: 'order-pop-asia-pacific',
    difficulty: 'facile',
    subLabel: 'Asie & Pacifique',
    codes: ['JP', 'VN', 'KR', 'AU', 'NZ'],
    explanation: 'Le Japon (123,8 M) et le Viêt Nam (101 M) dépassent chacun les 100 millions d’habitants.',
  },
  {
    id: 'order-pop-americas',
    difficulty: 'facile',
    subLabel: 'Amériques',
    codes: ['US', 'BR', 'MX', 'CO', 'CL'],
    explanation: 'Les trois géants du continent américain (USA, Brésil, Mexique) dépassent tous les 130 millions.',
  },
  {
    id: 'order-pop-africa',
    difficulty: 'moyen',
    subLabel: 'Afrique en chiffres',
    codes: ['NG', 'ET', 'ZA', 'MA', 'SN'],
    explanation: 'Le Nigéria dépasse les 230 millions d’habitants, devant l’Éthiopie qui franchit les 130 millions.',
  },
  {
    id: 'order-pop-europe-west-north',
    difficulty: 'moyen',
    subLabel: 'Europe de l’Ouest & Nord',
    codes: ['IT', 'NL', 'CH', 'NO', 'IS'],
    explanation: 'Malgré sa vaste superficie, l’Islande ne compte qu’environ 390 000 habitants.',
  },
  {
    id: 'order-pop-asia-density',
    difficulty: 'moyen',
    subLabel: 'Densités d’Asie',
    codes: ['ID', 'BD', 'JP', 'KR', 'MY'],
    explanation: 'Le Bangladesh (173,6 M) est plus peuplé que le Japon et la Russie sur un territoire grand comme un quart de la France.',
  },
  {
    id: 'order-pop-mediterranean',
    difficulty: 'moyen',
    subLabel: 'Bassin méditerranéen',
    codes: ['EG', 'TR', 'ES', 'GR', 'HR'],
    explanation: 'L’Égypte (~116,5 M) est le pays le plus peuplé du pourtour méditerranéen.',
  },
  {
    id: 'order-pop-latam',
    difficulty: 'moyen',
    subLabel: 'Amérique latine',
    codes: ['BR', 'MX', 'CO', 'PE', 'UY'],
    explanation: 'L’Uruguay (3,4 M) compte environ 60 fois moins d’habitants que son voisin brésilien.',
  },
  {
    id: 'order-pop-francophonie',
    difficulty: 'moyen',
    subLabel: 'Espace francophone',
    codes: ['CD', 'FR', 'SN', 'BE', 'LU'],
    explanation: 'La RD Congo (~109 M) est le pays francophone le plus peuplé au monde devant la France.',
  },
  {
    id: 'order-pop-central-east-europe',
    difficulty: 'moyen',
    subLabel: 'Europe centrale & Est',
    codes: ['DE', 'UA', 'RO', 'CZ', 'HR'],
    explanation: 'La Roumanie (19 M) reste nettement devant la Tchéquie (10,9 M) et la Croatie (3,9 M).',
  },
  {
    id: 'order-pop-traps-area',
    difficulty: 'difficile',
    subLabel: 'Piège de superficie',
    codes: ['BD', 'RU', 'CA', 'AU', 'MN'],
    explanation: 'Les plus grands pays en superficie (Russie, Canada, Australie) sont parfois bien moins peuplés qu’un pays compact comme le Bangladesh !',
  },
  {
    id: 'order-pop-nordic-baltic',
    difficulty: 'difficile',
    subLabel: 'Nord & Baltique',
    codes: ['SE', 'DK', 'LT', 'EE', 'IS'],
    explanation: 'La Suède (10,6 M) devance le Danemark (6 M), les pays baltes et l’Islande.',
  },
  {
    id: 'order-pop-se-asia',
    difficulty: 'difficile',
    subLabel: 'Asie du Sud-Est',
    codes: ['ID', 'PH', 'TH', 'MY', 'SG'],
    explanation: 'Les Philippines (115,8 M) dépassent largement la Thaïlande (71,7 M), tandis que Singapour atteint 6 M sur une île-cité.',
  },
  {
    id: 'order-pop-middle-east',
    difficulty: 'difficile',
    subLabel: 'Moyen-Orient & Golfe',
    codes: ['IR', 'IQ', 'AE', 'OM', 'QA'],
    explanation: 'L’Iran (91,6 M) et l’Irak (46 M) dominent démographiquement la région devant les monarchies du Golfe.',
  },
  {
    id: 'order-pop-small-europe',
    difficulty: 'difficile',
    subLabel: 'Petits États d’Europe',
    codes: ['PT', 'IE', 'LU', 'MC', 'VA'],
    explanation: 'Du Portugal (10,6 M) jusqu’au Vatican (~800 habitants), chaque marche divise presque la population par 10 !',
  },
];

export const ORDER_COUNTRY_QUESTIONS: QuizQuestion[] = COUNTRY_SEEDS.map((seed) => {
  const orderedItems = buildCountryOrderItems(seed.codes);
  const correctOrderIds = orderedItems.map((i) => i.id);
  return {
    id: seed.id,
    theme: 'Thématiques',
    category: ORDER_GENERAL_CATEGORY,
    difficulty: seed.difficulty,
    prompt: seed.prompt ?? 'Range ces pays du plus peuplé au moins peuplé',
    answerMode: 'order',
    mediaType: 'none',
    orderItems: orderedItems,
    correctOrderIds,
    orderGenreLabel: seed.subLabel,
    correctAnswerDisplay: orderedItems.map((i) => i.title).join(' › '),
    explanation: seed.explanation,
  };
});
