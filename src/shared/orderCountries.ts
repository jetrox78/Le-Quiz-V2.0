import { ORDER_GENERAL_CATEGORY } from './types.ts';
import type { OrderMusicItem, QuestionDifficulty, QuizQuestion } from './types.ts';

export interface CountryCatalogEntry {
  code: string;
  name: string;
  region: string;
  population: number;
  areaKm2: number;
  flagColors: [string, string] | [string, string, string];
}

export const COUNTRY_CATALOG: CountryCatalogEntry[] = [
  { code: 'IN', name: 'Inde', region: 'Asie du Sud', population: 1_450_900_000, areaKm2: 3_287_263, flagColors: ['#FF9933', '#FFFFFF', '#138808'] },
  { code: 'CN', name: 'Chine', region: 'Asie de l’Est', population: 1_409_700_000, areaKm2: 9_596_961, flagColors: ['#DE2910', '#FFDE00'] },
  { code: 'US', name: 'États-Unis', region: 'Amérique du Nord', population: 345_400_000, areaKm2: 9_833_517, flagColors: ['#B22234', '#FFFFFF', '#3C3B6E'] },
  { code: 'ID', name: 'Indonésie', region: 'Asie du Sud-Est', population: 283_500_000, areaKm2: 1_904_569, flagColors: ['#CE1126', '#FFFFFF'] },
  { code: 'PK', name: 'Pakistan', region: 'Asie du Sud', population: 251_300_000, areaKm2: 881_913, flagColors: ['#01411C', '#FFFFFF'] },
  { code: 'NG', name: 'Nigéria', region: 'Afrique de l’Ouest', population: 232_700_000, areaKm2: 923_768, flagColors: ['#008751', '#FFFFFF'] },
  { code: 'BR', name: 'Brésil', region: 'Amérique du Sud', population: 212_000_000, areaKm2: 8_515_767, flagColors: ['#009C3B', '#FFDF00', '#002776'] },
  { code: 'BD', name: 'Bangladesh', region: 'Asie du Sud', population: 173_600_000, areaKm2: 148_460, flagColors: ['#006A4E', '#F42A41'] },
  { code: 'RU', name: 'Russie', region: 'Eurasie', population: 144_200_000, areaKm2: 17_098_242, flagColors: ['#FFFFFF', '#0039A6', '#D52B1E'] },
  { code: 'ET', name: 'Éthiopie', region: 'Afrique de l’Est', population: 132_100_000, areaKm2: 1_104_300, flagColors: ['#078930', '#FCDD09', '#DA121A'] },
  { code: 'MX', name: 'Mexique', region: 'Amérique du Nord', population: 130_900_000, areaKm2: 1_964_375, flagColors: ['#006847', '#FFFFFF', '#CE1126'] },
  { code: 'JP', name: 'Japon', region: 'Asie de l’Est', population: 123_800_000, areaKm2: 377_975, flagColors: ['#FFFFFF', '#BC002D'] },
  { code: 'EG', name: 'Égypte', region: 'Afrique du Nord', population: 116_500_000, areaKm2: 1_002_450, flagColors: ['#CE1126', '#FFFFFF', '#111111'] },
  { code: 'PH', name: 'Philippines', region: 'Asie du Sud-Est', population: 115_800_000, areaKm2: 300_000, flagColors: ['#0038A8', '#CE1126', '#FCD116'] },
  { code: 'CD', name: 'RD Congo', region: 'Afrique centrale', population: 109_300_000, areaKm2: 2_344_858, flagColors: ['#007FFF', '#F7D618', '#CE1021'] },
  { code: 'VN', name: 'Viêt Nam', region: 'Asie du Sud-Est', population: 101_000_000, areaKm2: 331_212, flagColors: ['#DA251D', '#FFFF00'] },
  { code: 'IR', name: 'Iran', region: 'Moyen-Orient', population: 91_600_000, areaKm2: 1_648_195, flagColors: ['#239F40', '#FFFFFF', '#DA0000'] },
  { code: 'TR', name: 'Turquie', region: 'Eurasie', population: 85_600_000, areaKm2: 783_562, flagColors: ['#E30A17', '#FFFFFF'] },
  { code: 'DE', name: 'Allemagne', region: 'Europe', population: 84_500_000, areaKm2: 357_588, flagColors: ['#111111', '#DD0000', '#FFCE00'] },
  { code: 'TH', name: 'Thaïlande', region: 'Asie du Sud-Est', population: 71_700_000, areaKm2: 513_120, flagColors: ['#A51931', '#FFFFFF', '#2D2A4A'] },
  { code: 'GB', name: 'Royaume-Uni', region: 'Europe', population: 69_200_000, areaKm2: 242_495, flagColors: ['#012169', '#FFFFFF', '#C8102E'] },
  { code: 'FR', name: 'France', region: 'Europe', population: 68_500_000, areaKm2: 643_801, flagColors: ['#0055A4', '#FFFFFF', '#EF4135'] },
  { code: 'ZA', name: 'Afrique du Sud', region: 'Afrique australe', population: 64_000_000, areaKm2: 1_221_037, flagColors: ['#007749', '#FFB81C', '#DE3831'] },
  { code: 'IT', name: 'Italie', region: 'Europe', population: 59_000_000, areaKm2: 301_340, flagColors: ['#009246', '#FFFFFF', '#CE2B37'] },
  { code: 'CO', name: 'Colombie', region: 'Amérique du Sud', population: 52_900_000, areaKm2: 1_141_748, flagColors: ['#FCD116', '#003893', '#CE1126'] },
  { code: 'KR', name: 'Corée du Sud', region: 'Asie de l’Est', population: 51_700_000, areaKm2: 100_210, flagColors: ['#FFFFFF', '#CD2E3A', '#0047A0'] },
  { code: 'ES', name: 'Espagne', region: 'Europe', population: 48_900_000, areaKm2: 505_990, flagColors: ['#AA151B', '#F1BF00'] },
  { code: 'DZ', name: 'Algérie', region: 'Afrique du Nord', population: 46_800_000, areaKm2: 2_381_741, flagColors: ['#006233', '#FFFFFF', '#D21034'] },
  { code: 'IQ', name: 'Irak', region: 'Moyen-Orient', population: 46_000_000, areaKm2: 438_317, flagColors: ['#CE1126', '#FFFFFF', '#007A3D'] },
  { code: 'AR', name: 'Argentine', region: 'Amérique du Sud', population: 45_700_000, areaKm2: 2_780_400, flagColors: ['#74ACDF', '#FFFFFF', '#F6B40E'] },
  { code: 'CA', name: 'Canada', region: 'Amérique du Nord', population: 41_300_000, areaKm2: 9_984_670, flagColors: ['#FF0000', '#FFFFFF'] },
  { code: 'MA', name: 'Maroc', region: 'Afrique du Nord', population: 38_100_000, areaKm2: 446_550, flagColors: ['#C1272D', '#006233'] },
  { code: 'PL', name: 'Pologne', region: 'Europe', population: 37_600_000, areaKm2: 312_696, flagColors: ['#FFFFFF', '#DC143C'] },
  { code: 'UA', name: 'Ukraine', region: 'Europe', population: 37_400_000, areaKm2: 603_550, flagColors: ['#005BBB', '#FFD500'] },
  { code: 'SA', name: 'Arabie saoudite', region: 'Moyen-Orient', population: 36_900_000, areaKm2: 2_149_690, flagColors: ['#006C35', '#FFFFFF'] },
  { code: 'MY', name: 'Malaisie', region: 'Asie du Sud-Est', population: 35_600_000, areaKm2: 330_803, flagColors: ['#CC0001', '#FFFFFF', '#010066'] },
  { code: 'PE', name: 'Pérou', region: 'Amérique du Sud', population: 34_200_000, areaKm2: 1_285_216, flagColors: ['#D91023', '#FFFFFF'] },
  { code: 'CI', name: 'Côte d’Ivoire', region: 'Afrique de l’Ouest', population: 31_900_000, areaKm2: 322_463, flagColors: ['#F77F00', '#FFFFFF', '#009E60'] },
  { code: 'AU', name: 'Australie', region: 'Océanie', population: 27_200_000, areaKm2: 7_692_024, flagColors: ['#012169', '#FFFFFF', '#E4002B'] },
  { code: 'CL', name: 'Chili', region: 'Amérique du Sud', population: 19_800_000, areaKm2: 756_102, flagColors: ['#0039A6', '#FFFFFF', '#D52B1E'] },
  { code: 'RO', name: 'Roumanie', region: 'Europe', population: 19_000_000, areaKm2: 238_397, flagColors: ['#002B7F', '#FCD116', '#CE1126'] },
  { code: 'SN', name: 'Sénégal', region: 'Afrique de l’Ouest', population: 18_500_000, areaKm2: 196_722, flagColors: ['#00853F', '#FDEF42', '#E31B23'] },
  { code: 'NL', name: 'Pays-Bas', region: 'Europe', population: 18_000_000, areaKm2: 41_850, flagColors: ['#AE1C28', '#FFFFFF', '#21468B'] },
  { code: 'BE', name: 'Belgique', region: 'Europe', population: 11_800_000, areaKm2: 30_688, flagColors: ['#111111', '#FAE042', '#ED2939'] },
  { code: 'AE', name: 'Émirats arabes unis', region: 'Moyen-Orient', population: 11_000_000, areaKm2: 83_600, flagColors: ['#FF0000', '#00732F', '#FFFFFF'] },
  { code: 'CZ', name: 'Tchéquie', region: 'Europe', population: 10_900_000, areaKm2: 78_866, flagColors: ['#11457E', '#FFFFFF', '#D7141A'] },
  { code: 'PT', name: 'Portugal', region: 'Europe', population: 10_600_000, areaKm2: 92_212, flagColors: ['#006600', '#FF0000', '#FFCC00'] },
  { code: 'SE', name: 'Suède', region: 'Europe', population: 10_600_000, areaKm2: 450_295, flagColors: ['#006AA7', '#FECC00'] },
  { code: 'GR', name: 'Grèce', region: 'Europe', population: 10_400_000, areaKm2: 131_957, flagColors: ['#0D5EAF', '#FFFFFF'] },
  { code: 'HU', name: 'Hongrie', region: 'Europe', population: 9_600_000, areaKm2: 93_028, flagColors: ['#CD2A3E', '#FFFFFF', '#436F4D'] },
  { code: 'AT', name: 'Autriche', region: 'Europe', population: 9_200_000, areaKm2: 83_871, flagColors: ['#ED2939', '#FFFFFF'] },
  { code: 'CH', name: 'Suisse', region: 'Europe', population: 9_000_000, areaKm2: 41_285, flagColors: ['#FF0000', '#FFFFFF'] },
  { code: 'DK', name: 'Danemark', region: 'Europe', population: 6_000_000, areaKm2: 42_933, flagColors: ['#C60C30', '#FFFFFF'] },
  { code: 'SG', name: 'Singapour', region: 'Asie du Sud-Est', population: 6_000_000, areaKm2: 734, flagColors: ['#EF3340', '#FFFFFF'] },
  { code: 'NO', name: 'Norvège', region: 'Europe', population: 5_600_000, areaKm2: 385_207, flagColors: ['#BA0C2F', '#FFFFFF', '#00205B'] },
  { code: 'FI', name: 'Finlande', region: 'Europe', population: 5_600_000, areaKm2: 338_424, flagColors: ['#FFFFFF', '#003580'] },
  { code: 'IE', name: 'Irlande', region: 'Europe', population: 5_400_000, areaKm2: 70_273, flagColors: ['#169B62', '#FFFFFF', '#FF883E'] },
  { code: 'NZ', name: 'Nouvelle-Zélande', region: 'Océanie', population: 5_300_000, areaKm2: 268_021, flagColors: ['#012169', '#FFFFFF', '#C8102E'] },
  { code: 'OM', name: 'Oman', region: 'Moyen-Orient', population: 5_200_000, areaKm2: 309_500, flagColors: ['#DB161B', '#FFFFFF', '#008000'] },
  { code: 'HR', name: 'Croatie', region: 'Europe', population: 3_900_000, areaKm2: 56_594, flagColors: ['#FF0000', '#FFFFFF', '#171796'] },
  { code: 'MN', name: 'Mongolie', region: 'Asie de l’Est', population: 3_500_000, areaKm2: 1_564_116, flagColors: ['#DA2032', '#0066B3', '#FFD900'] },
  { code: 'UY', name: 'Uruguay', region: 'Amérique du Sud', population: 3_400_000, areaKm2: 176_215, flagColors: ['#0038A8', '#FFFFFF', '#FCD116'] },
  { code: 'QA', name: 'Qatar', region: 'Moyen-Orient', population: 3_000_000, areaKm2: 11_586, flagColors: ['#8A1538', '#FFFFFF'] },
  { code: 'LT', name: 'Lituanie', region: 'Europe', population: 2_900_000, areaKm2: 65_300, flagColors: ['#FDB913', '#006A44', '#C1272D'] },
  { code: 'EE', name: 'Estonie', region: 'Europe', population: 1_370_000, areaKm2: 45_227, flagColors: ['#0072CE', '#111111', '#FFFFFF'] },
  { code: 'LU', name: 'Luxembourg', region: 'Europe', population: 675_000, areaKm2: 2_586, flagColors: ['#EA1E24', '#FFFFFF', '#00A1DE'] },
  { code: 'IS', name: 'Islande', region: 'Europe', population: 390_000, areaKm2: 103_000, flagColors: ['#02529C', '#FFFFFF', '#DC1E35'] },
  { code: 'MC', name: 'Monaco', region: 'Europe', population: 39_000, areaKm2: 2.02, flagColors: ['#CE1126', '#FFFFFF'] },
  { code: 'VA', name: 'Vatican', region: 'Europe', population: 800, areaKm2: 0.49, flagColors: ['#FFE000', '#FFFFFF'] },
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

export function formatAreaFr(areaKm2: number): string {
  if (!Number.isFinite(areaKm2) || areaKm2 <= 0) return '—';
  if (areaKm2 >= 1_000_000) {
    const millions = areaKm2 / 1_000_000;
    const formatted = millions.toFixed(2).replace('.', ',').replace(/,?0+$/, '');
    return `${formatted} M km²`;
  }
  if (areaKm2 >= 10) {
    const rounded = Math.round(areaKm2).toString();
    const withSpaces = rounded.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return `${withSpaces} km²`;
  }
  return `${areaKm2.toFixed(2).replace('.', ',')} km²`;
}

function buildCountryOrderItems(
  codes: string[],
  metric: 'population' | 'area' = 'population',
): OrderMusicItem[] {
  const entries = codes
    .map((code) => COUNTRY_BY_CODE.get(code))
    .filter((entry): entry is CountryCatalogEntry => Boolean(entry))
    .sort((a, b) => (metric === 'area' ? b.areaKm2 - a.areaKm2 : b.population - a.population));

  return entries.map((c) => {
    const value = metric === 'area' ? c.areaKm2 : c.population;
    return {
      id: `country-${metric}-${c.code.toLowerCase()}`,
      title: c.name,
      artist: c.region,
      subtitle: c.region,
      itemKind: 'country',
      countryCode: c.code,
      flagColors: [...c.flagColors],
      metricValue: value,
      metricDisplay: metric === 'area' ? formatAreaFr(c.areaKm2) : formatPopulationFr(c.population),
    };
  });
}

export interface CityCatalogEntry {
  id: string;
  name: string;
  countryCode: string;
  population: number;
  subtitle?: string;
}

export const CITY_CATALOG: CityCatalogEntry[] = [
  // World cities (population intra-muros / municipalité uniquement, hors aire urbaine)
  { id: 'shanghai', name: 'Shanghai', countryCode: 'CN', population: 24_870_000 },
  { id: 'istanbul', name: 'Istanbul', countryCode: 'TR', population: 15_660_000 },
  { id: 'saopaulo', name: 'São Paulo', countryCode: 'BR', population: 11_450_000 },
  { id: 'jakarta', name: 'Jakarta', countryCode: 'ID', population: 10_670_000 },
  { id: 'cairo', name: 'Le Caire', countryCode: 'EG', population: 10_200_000 },
  { id: 'lima', name: 'Lima', countryCode: 'PE', population: 10_100_000 },
  { id: 'tokyo', name: 'Tokyo', countryCode: 'JP', population: 9_800_000 },
  { id: 'tehran', name: 'Téhéran', countryCode: 'IR', population: 9_500_000 },
  { id: 'seoul', name: 'Séoul', countryCode: 'KR', population: 9_390_000 },
  { id: 'mexicocity', name: 'Mexico', countryCode: 'MX', population: 9_210_000 },
  { id: 'london', name: 'Londres', countryCode: 'GB', population: 8_900_000 },
  { id: 'newyork', name: 'New York', countryCode: 'US', population: 8_340_000 },
  { id: 'bogota', name: 'Bogota', countryCode: 'CO', population: 7_900_000 },
  { id: 'baghdad', name: 'Bagdad', countryCode: 'IQ', population: 7_700_000 },
  { id: 'riyadh', name: 'Riyad', countryCode: 'SA', population: 7_010_000 },
  { id: 'abidjan', name: 'Abidjan', countryCode: 'CI', population: 6_320_000 },
  { id: 'singapore', name: 'Singapour', countryCode: 'SG', population: 5_920_000 },
  { id: 'bangkok', name: 'Bangkok', countryCode: 'TH', population: 5_450_000 },
  { id: 'johannesburg', name: 'Johannesburg', countryCode: 'ZA', population: 4_800_000 },
  { id: 'losangeles', name: 'Los Angeles', countryCode: 'US', population: 3_820_000 },
  { id: 'berlin', name: 'Berlin', countryCode: 'DE', population: 3_780_000 },
  { id: 'dubai', name: 'Dubaï', countryCode: 'AE', population: 3_650_000 },
  { id: 'madrid', name: 'Madrid', countryCode: 'ES', population: 3_330_000 },
  { id: 'casablanca', name: 'Casablanca', countryCode: 'MA', population: 3_230_000 },
  { id: 'algiers', name: 'Alger', countryCode: 'DZ', population: 3_150_000 },
  { id: 'buenosaires', name: 'Buenos Aires', countryCode: 'AR', population: 3_120_000 },
  { id: 'toronto', name: 'Toronto', countryCode: 'CA', population: 2_930_000 },
  { id: 'rome', name: 'Rome', countryCode: 'IT', population: 2_750_000 },
  { id: 'chicago', name: 'Chicago', countryCode: 'US', population: 2_665_000 },
  { id: 'vienna', name: 'Vienne', countryCode: 'AT', population: 2_005_000 },
  { id: 'kualalumpur', name: 'Kuala Lumpur', countryCode: 'MY', population: 2_000_000 },
  { id: 'manila', name: 'Manille', countryCode: 'PH', population: 1_900_000 },
  { id: 'montreal', name: 'Montréal', countryCode: 'CA', population: 1_760_000 },
  { id: 'auckland', name: 'Auckland', countryCode: 'NZ', population: 1_700_000 },
  { id: 'barcelona', name: 'Barcelone', countryCode: 'ES', population: 1_700_000 },
  { id: 'ulaanbaatar', name: 'Oulan-Bator', countryCode: 'MN', population: 1_650_000 },
  { id: 'milan', name: 'Milan', countryCode: 'IT', population: 1_370_000 },
  { id: 'brisbane', name: 'Brisbane', countryCode: 'AU', population: 1_350_000 },
  { id: 'dakar', name: 'Dakar', countryCode: 'SN', population: 1_300_000 },
  { id: 'montevideo', name: 'Montevideo', countryCode: 'UY', population: 1_300_000 },
  { id: 'doha', name: 'Doha', countryCode: 'QA', population: 1_180_000 },
  { id: 'ottawa', name: 'Ottawa', countryCode: 'CA', population: 1_020_000 },
  { id: 'marrakesh', name: 'Marrakech', countryCode: 'MA', population: 1_010_000 },
  { id: 'stockholm', name: 'Stockholm', countryCode: 'SE', population: 985_000 },
  { id: 'amsterdam', name: 'Amsterdam', countryCode: 'NL', population: 930_000 },
  { id: 'naples', name: 'Naples', countryCode: 'IT', population: 910_000 },
  { id: 'zagreb', name: 'Zagreb', countryCode: 'HR', population: 767_000 },
  { id: 'oslo', name: 'Oslo', countryCode: 'NO', population: 717_000 },
  { id: 'lasvegas', name: 'Las Vegas', countryCode: 'US', population: 660_000 },
  { id: 'athens', name: 'Athènes', countryCode: 'GR', population: 643_000 },
  { id: 'dublin', name: 'Dublin', countryCode: 'IE', population: 593_000 },
  { id: 'lisbon', name: 'Lisbonne', countryCode: 'PT', population: 564_000 },
  { id: 'edinburgh', name: 'Édimbourg', countryCode: 'GB', population: 515_000 },
  { id: 'canberra', name: 'Canberra', countryCode: 'AU', population: 470_000 },
  { id: 'tallinn', name: 'Tallinn', countryCode: 'EE', population: 457_000 },
  { id: 'miami', name: 'Miami', countryCode: 'US', population: 456_000 },
  { id: 'zurich', name: 'Zurich', countryCode: 'CH', population: 430_000 },
  { id: 'nagasaki', name: 'Nagasaki', countryCode: 'JP', population: 390_000 },
  { id: 'florence', name: 'Florence', countryCode: 'IT', population: 362_000 },
  { id: 'salalah', name: 'Salalah', countryCode: 'OM', population: 330_000 },
  { id: 'venice', name: 'Venise', countryCode: 'IT', population: 250_000 },
  { id: 'porto', name: 'Porto', countryCode: 'PT', population: 232_000 },
  { id: 'wellington', name: 'Wellington', countryCode: 'NZ', population: 215_000 },
  { id: 'geneva', name: 'Genève', countryCode: 'CH', population: 206_000 },
  { id: 'reykjavik', name: 'Reykjavik', countryCode: 'IS', population: 140_000 },
  { id: 'bern', name: 'Berne', countryCode: 'CH', population: 140_000 },
  { id: 'luxembourg_city', name: 'Luxembourg', countryCode: 'LU', population: 135_000 },
  { id: 'ushuaia', name: 'Ushuaïa', countryCode: 'AR', population: 82_000 },
  { id: 'monaco_city', name: 'Monaco', countryCode: 'MC', population: 39_000 },

  // French cities (population municipale INSEE)
  { id: 'fr_paris', name: 'Paris', countryCode: 'FR', population: 2_103_000, subtitle: 'Île-de-France · commune' },
  { id: 'fr_marseille', name: 'Marseille', countryCode: 'FR', population: 877_000, subtitle: 'Provence-Alpes-Côte d’Azur · commune' },
  { id: 'fr_lyon', name: 'Lyon', countryCode: 'FR', population: 521_000, subtitle: 'Auvergne-Rhône-Alpes · commune' },
  { id: 'fr_nantes', name: 'Nantes', countryCode: 'FR', population: 325_000, subtitle: 'Pays de la Loire · commune' },
  { id: 'fr_strasbourg', name: 'Strasbourg', countryCode: 'FR', population: 291_000, subtitle: 'Grand Est · commune' },
  { id: 'fr_dijon', name: 'Dijon', countryCode: 'FR', population: 160_000, subtitle: 'Bourgogne-Franche-Comté · commune' },
  { id: 'fr_clermont', name: 'Clermont-Ferrand', countryCode: 'FR', population: 147_000, subtitle: 'Auvergne-Rhône-Alpes · commune' },
  { id: 'fr_ajaccio', name: 'Ajaccio', countryCode: 'FR', population: 75_000, subtitle: 'Corse · commune' },
  { id: 'fr_bastia', name: 'Bastia', countryCode: 'FR', population: 48_000, subtitle: 'Corse · commune' },
  { id: 'fr_biarritz', name: 'Biarritz', countryCode: 'FR', population: 26_000, subtitle: 'Nouvelle-Aquitaine · commune' },
];

export const CITY_BY_ID = new Map<string, CityCatalogEntry>(
  CITY_CATALOG.map((city) => [city.id, city]),
);

function buildCityOrderItems(cityIds: string[]): OrderMusicItem[] {
  const entries = cityIds
    .map((id) => CITY_BY_ID.get(id))
    .filter((entry): entry is CityCatalogEntry => Boolean(entry))
    .sort((a, b) => b.population - a.population);

  return entries.map((city) => {
    const country = COUNTRY_BY_CODE.get(city.countryCode);
    const subtitle = city.subtitle ?? (country ? `${country.name} · ${country.region}` : city.countryCode);
    return {
      id: `city-${city.id}`,
      title: city.name,
      artist: subtitle,
      subtitle,
      itemKind: 'country',
      countryCode: city.countryCode,
      flagColors: country ? [...country.flagColors] : ['#60A5FA', '#F8FAFC', '#38BDF8'],
      metricValue: city.population,
      metricDisplay: formatPopulationFr(city.population),
    };
  });
}

interface CountryQuestionSeed {
  id: string;
  difficulty: QuestionDifficulty;
  subLabel: string;
  prompt?: string;
  metric?: 'population' | 'area';
  codes: string[];
  explanation: string;
}

const COUNTRY_SEEDS: CountryQuestionSeed[] = [
  // --- POPULATION DES PAYS ---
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

  // --- SUPERFICIE DES PAYS ---
  {
    id: 'order-area-world-giants',
    difficulty: 'facile',
    metric: 'area',
    subLabel: 'Superficie · Géants mondiaux',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['RU', 'CA', 'CN', 'BR', 'IN'],
    explanation: 'La Russie (17,1 M km²) est de loin le plus vaste pays du monde, devant le Canada (~10 M km²) et la Chine (~9,6 M km²).',
  },
  {
    id: 'order-area-europe-west',
    difficulty: 'facile',
    metric: 'area',
    subLabel: 'Superficie · Europe de l’Ouest',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['FR', 'DE', 'GB', 'PT', 'BE'],
    explanation: 'La France (~644 000 km² avec outre-mer, ~552 000 km² en métropole) reste nettement plus vaste que l’Allemagne (358 000 km²).',
  },
  {
    id: 'order-area-mediterranean',
    difficulty: 'facile',
    metric: 'area',
    subLabel: 'Superficie · Méditerranée',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['DZ', 'TR', 'FR', 'IT', 'GR'],
    explanation: 'L’Algérie (2,38 M km²) est le plus grand pays du bassin méditerranéen et d’Afrique.',
  },
  {
    id: 'order-area-americas',
    difficulty: 'facile',
    metric: 'area',
    subLabel: 'Superficie · Amériques',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['CA', 'BR', 'AR', 'MX', 'PE'],
    explanation: 'Le Canada (~9,98 M km²) devance le Brésil (~8,52 M km²) et l’Argentine (~2,78 M km²).',
  },
  {
    id: 'order-area-asia',
    difficulty: 'facile',
    metric: 'area',
    subLabel: 'Superficie · Asie',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['CN', 'IN', 'ID', 'JP', 'KR'],
    explanation: 'L’archipel indonésien (1,90 M km²) est cinq fois plus étendu que le Japon (378 000 km²).',
  },
  {
    id: 'order-area-africa',
    difficulty: 'moyen',
    metric: 'area',
    subLabel: 'Superficie · Afrique',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['DZ', 'ET', 'MA', 'CI', 'SN'],
    explanation: 'Avec 2,38 M km², l’Algérie est plus de deux fois plus vaste que l’Éthiopie (1,10 M km²).',
  },
  {
    id: 'order-area-south-america',
    difficulty: 'moyen',
    metric: 'area',
    subLabel: 'Superficie · Amérique du Sud',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['BR', 'AR', 'CO', 'CL', 'UY'],
    explanation: 'Le Chili s’étire sur 4 300 km du nord au sud mais couvre 756 000 km², derrière la Colombie (1,14 M km²).',
  },
  {
    id: 'order-area-nordic-west',
    difficulty: 'moyen',
    metric: 'area',
    subLabel: 'Superficie · Nord & Europe',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['SE', 'RO', 'IS', 'IE', 'DK'],
    explanation: 'La Suède (450 000 km²) devance largement l’Islande (103 000 km²), l’Irlande (70 000 km²) et le Danemark métropolitain (43 000 km²).',
  },
  {
    id: 'order-area-middle-east',
    difficulty: 'moyen',
    metric: 'area',
    subLabel: 'Superficie · Moyen-Orient',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['SA', 'IR', 'IQ', 'OM', 'QA'],
    explanation: 'L’Arabie saoudite (2,15 M km²) domine la péninsule Arabique devant l’Iran (1,65 M km²) et l’Irak (438 000 km²).',
  },
  {
    id: 'order-area-ocean-islands',
    difficulty: 'moyen',
    metric: 'area',
    subLabel: 'Superficie · Îles & Océanie',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['AU', 'ID', 'JP', 'NZ', 'IE'],
    explanation: 'L’Australie (7,69 M km²) est presque 30 fois plus grande que la Nouvelle-Zélande (268 000 km²).',
  },
  {
    id: 'order-area-pop-traps',
    difficulty: 'moyen',
    metric: 'area',
    subLabel: 'Superficie · Pièges démographiques',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['AU', 'MN', 'JP', 'BD', 'KR'],
    explanation: 'La Mongolie (1,56 M km²) est 10 fois plus grande que le Bangladesh (148 000 km²), pourtant 50 fois plus peuplé !',
  },
  {
    id: 'order-area-europe-east',
    difficulty: 'moyen',
    metric: 'area',
    subLabel: 'Superficie · Europe centrale & Est',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['UA', 'PL', 'RO', 'HU', 'HR'],
    explanation: 'L’Ukraine (603 550 km²) est le plus grand pays situé intégralement en Europe.',
  },
  {
    id: 'order-area-mediterranean-south',
    difficulty: 'difficile',
    metric: 'area',
    subLabel: 'Superficie · Péninsules d’Europe',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['ES', 'IT', 'GR', 'PT', 'HR'],
    explanation: 'L’Espagne (506 000 km²) est nettement plus étendue que l’Italie (301 000 km²) et la Grèce (132 000 km²).',
  },
  {
    id: 'order-area-europe-compact',
    difficulty: 'difficile',
    metric: 'area',
    subLabel: 'Superficie · Pays compacts d’Europe',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['AT', 'IE', 'CH', 'BE', 'LU'],
    explanation: 'L’Autriche (83 871 km²) est deux fois plus grande que la Suisse (41 285 km²), qui dépasse la Belgique (30 688 km²).',
  },
  {
    id: 'order-area-se-asia',
    difficulty: 'difficile',
    metric: 'area',
    subLabel: 'Superficie · Asie du Sud-Est',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['ID', 'TH', 'PH', 'BD', 'SG'],
    explanation: 'La Thaïlande (513 000 km²) dépasse les Philippines (300 000 km²), tandis que Singapour ne couvre que 734 km².',
  },
  {
    id: 'order-area-microstates',
    difficulty: 'difficile',
    metric: 'area',
    subLabel: 'Superficie · Petits & Micro-États',
    prompt: 'Range ces pays du plus grand au plus petit (superficie)',
    codes: ['QA', 'LU', 'SG', 'MC', 'VA'],
    explanation: 'Du Qatar (11 586 km²) jusqu’au Vatican (0,49 km²), plus petit État souverain du monde.',
  },
];

interface CityQuestionSeed {
  id: string;
  difficulty: QuestionDifficulty;
  subLabel: string;
  prompt: string;
  cityIds: string[];
  explanation: string;
}

const CITY_SEEDS: CityQuestionSeed[] = [
  {
    id: 'order-city-world-megacities',
    difficulty: 'facile',
    subLabel: 'Villes · Mégapoles mondiales',
    prompt: 'Range ces villes de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['shanghai', 'saopaulo', 'newyork', 'fr_paris', 'amsterdam'],
    explanation: 'En population intra-muros (ville uniquement), Shanghai (~24,9 M) devance São Paulo (~11,5 M), New York (~8,3 M), Paris (~2,1 M) et Amsterdam (~930 000).',
  },
  {
    id: 'order-city-europe-capitals',
    difficulty: 'facile',
    subLabel: 'Villes · Europe & Eurasie',
    prompt: 'Range ces villes de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['istanbul', 'london', 'berlin', 'amsterdam', 'reykjavik'],
    explanation: 'La municipalité d’Istanbul (~15,7 M) devance Londres (~8,9 M), Berlin (~3,8 M), Amsterdam (~930 000) et Reykjavik (~140 000).',
  },
  {
    id: 'order-city-france-communes',
    difficulty: 'facile',
    subLabel: 'Villes · France (communes)',
    prompt: 'Range ces villes françaises de la plus peuplée à la moins peuplée (communes)',
    cityIds: ['fr_paris', 'fr_marseille', 'fr_strasbourg', 'fr_clermont', 'fr_ajaccio'],
    explanation: 'Paris (2,1 M) devance Marseille (877 000), Strasbourg (291 000), Clermont-Ferrand (147 000) et Ajaccio (75 000).',
  },
  {
    id: 'order-city-france-regions',
    difficulty: 'moyen',
    subLabel: 'Villes · Régions de France',
    prompt: 'Range ces villes françaises de la plus peuplée à la moins peuplée (communes)',
    cityIds: ['fr_lyon', 'fr_nantes', 'fr_dijon', 'fr_bastia', 'fr_biarritz'],
    explanation: 'Lyon (521 000 hab.) précède Nantes (325 000), Dijon (160 000), Bastia (48 000) et Biarritz (26 000).',
  },
  {
    id: 'order-city-north-america',
    difficulty: 'facile',
    subLabel: 'Villes · Amérique du Nord',
    prompt: 'Range ces villes de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['mexicocity', 'newyork', 'toronto', 'montreal', 'ottawa'],
    explanation: 'La ville de Mexico (~9,2 M) dépasse New York (~8,3 M), Toronto (~2,9 M), Montréal (~1,8 M) et Ottawa (~1 M).',
  },
  {
    id: 'order-city-asia-east',
    difficulty: 'facile',
    subLabel: 'Villes · Asie',
    prompt: 'Range ces villes de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['shanghai', 'tokyo', 'bangkok', 'kualalumpur', 'nagasaki'],
    explanation: 'Shanghai (~24,9 M) devance les 23 arrondissements de Tokyo (~9,8 M), Bangkok (~5,5 M), Kuala Lumpur (~2 M) et Nagasaki (~390 000).',
  },
  {
    id: 'order-city-south-america',
    difficulty: 'moyen',
    subLabel: 'Villes · Amérique du Sud',
    prompt: 'Range ces villes de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['saopaulo', 'bogota', 'buenosaires', 'montevideo', 'ushuaia'],
    explanation: 'Intra-muros, São Paulo (~11,5 M) et Bogota (~7,9 M) dépassent nettement Buenos Aires (~3,1 M), Montevideo (~1,3 M) et Ushuaïa (~82 000).',
  },
  {
    id: 'order-city-africa',
    difficulty: 'moyen',
    subLabel: 'Villes · Afrique',
    prompt: 'Range ces villes de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['cairo', 'abidjan', 'johannesburg', 'casablanca', 'marrakesh'],
    explanation: 'Le Caire (~10,2 M) devance Abidjan (~6,3 M), Johannesburg (~4,8 M), Casablanca (~3,2 M) et Marrakech (~1 M).',
  },
  {
    id: 'order-city-us',
    difficulty: 'moyen',
    subLabel: 'Villes · États-Unis',
    prompt: 'Range ces villes américaines de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['newyork', 'losangeles', 'chicago', 'lasvegas', 'miami'],
    explanation: 'Intra-muros, New York (~8,3 M), Los Angeles (~3,8 M) et Chicago (~2,7 M) précèdent Las Vegas (~660 000), plus peuplée que la ville de Miami (~456 000).',
  },
  {
    id: 'order-city-middle-east',
    difficulty: 'moyen',
    subLabel: 'Villes · Moyen-Orient',
    prompt: 'Range ces villes de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['tehran', 'riyadh', 'dubai', 'doha', 'salalah'],
    explanation: 'Téhéran (~9,5 M) et Riyad (~7 M) dépassent nettement Dubaï (~3,7 M), Doha (~1,2 M) et Salalah (~330 000).',
  },
  {
    id: 'order-city-europe-south',
    difficulty: 'moyen',
    subLabel: 'Villes · Europe du Sud',
    prompt: 'Range ces villes de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['madrid', 'rome', 'naples', 'athens', 'porto'],
    explanation: 'La commune de Madrid (~3,3 M) devance Rome (~2,8 M), Naples (~910 000), Athènes (~643 000) et Porto (~232 000).',
  },
  {
    id: 'order-city-central-benelux',
    difficulty: 'moyen',
    subLabel: 'Villes · Europe centrale & Benelux',
    prompt: 'Range ces villes de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['berlin', 'vienna', 'amsterdam', 'geneva', 'luxembourg_city'],
    explanation: 'Berlin (~3,8 M) précède Vienne (~2 M), Amsterdam (~930 000), Genève (~206 000) et Luxembourg (~135 000).',
  },
  {
    id: 'order-city-anglosphere',
    difficulty: 'moyen',
    subLabel: 'Villes · Monde anglophone',
    prompt: 'Range ces villes de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['london', 'toronto', 'brisbane', 'dublin', 'wellington'],
    explanation: 'Londres (~8,9 M) et Toronto (~2,9 M) devancent Brisbane (~1,4 M), Dublin (~593 000) et Wellington (~215 000).',
  },
  {
    id: 'order-city-mediterranean',
    difficulty: 'moyen',
    subLabel: 'Villes · Bassin méditerranéen',
    prompt: 'Range ces villes de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['istanbul', 'cairo', 'rome', 'barcelona', 'fr_marseille'],
    explanation: 'Intra-muros, Istanbul (~15,7 M) devance Le Caire (~10,2 M), Rome (~2,8 M), Barcelone (~1,7 M) et Marseille (877 000).',
  },
  {
    id: 'order-city-se-asia-pacific',
    difficulty: 'difficile',
    subLabel: 'Villes · Asie du Sud-Est & Océanie',
    prompt: 'Range ces villes de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['jakarta', 'bangkok', 'kualalumpur', 'canberra', 'wellington'],
    explanation: 'La ville de Jakarta (~10,7 M) devance Bangkok (~5,5 M), Kuala Lumpur (~2 M), Canberra (~470 000) et Wellington (~215 000).',
  },
  {
    id: 'order-city-nordic-baltic',
    difficulty: 'difficile',
    subLabel: 'Villes · Nord & Baltique',
    prompt: 'Range ces villes de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['stockholm', 'oslo', 'tallinn', 'reykjavik', 'monaco_city'],
    explanation: 'Stockholm (~985 000) et Oslo (~717 000) devancent Tallinn (~457 000), la commune de Reykjavik (~140 000) et Monaco (~39 000).',
  },
  {
    id: 'order-city-traps-capitals',
    difficulty: 'difficile',
    subLabel: 'Villes · Piège des capitales',
    prompt: 'Range ces villes de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['saopaulo', 'newyork', 'auckland', 'canberra', 'bern'],
    explanation: 'Les capitales Canberra (~470 000) et Berne (~140 000) sont bien moins peuplées que São Paulo (~11,5 M), New York (~8,3 M) ou Auckland (~1,7 M).',
  },
  {
    id: 'order-city-europe-non-capitals',
    difficulty: 'difficile',
    subLabel: 'Villes · Europe (hors capitales)',
    prompt: 'Range ces villes de la plus peuplée à la moins peuplée (ville uniquement)',
    cityIds: ['barcelona', 'milan', 'fr_lyon', 'florence', 'venice'],
    explanation: 'Intra-muros, Barcelone (~1,7 M) et Milan (~1,4 M) dépassent Lyon (521 000), Florence (~362 000) et Venise (~250 000).',
  },
];

const BUILT_COUNTRY_QUESTIONS: QuizQuestion[] = COUNTRY_SEEDS.map((seed) => {
  const metric = seed.metric ?? 'population';
  const orderedItems = buildCountryOrderItems(seed.codes, metric);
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

const BUILT_CITY_QUESTIONS: QuizQuestion[] = CITY_SEEDS.map((seed) => {
  const orderedItems = buildCityOrderItems(seed.cityIds);
  const correctOrderIds = orderedItems.map((i) => i.id);
  return {
    id: seed.id,
    theme: 'Thématiques',
    category: ORDER_GENERAL_CATEGORY,
    difficulty: seed.difficulty,
    prompt: seed.prompt,
    answerMode: 'order',
    mediaType: 'none',
    orderItems: orderedItems,
    correctOrderIds,
    orderGenreLabel: seed.subLabel,
    correctAnswerDisplay: orderedItems.map((i) => i.title).join(' › '),
    explanation: seed.explanation,
  };
});

export const ORDER_COUNTRY_QUESTIONS: QuizQuestion[] = [
  ...BUILT_COUNTRY_QUESTIONS,
  ...BUILT_CITY_QUESTIONS,
];
