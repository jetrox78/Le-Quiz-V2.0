import { COUNTRY_SEEDS } from './mapQuestions.ts';
import type { QuestionDifficulty, QuizQuestion, SanitizedQuestion } from './types.ts';
import { COUNTRY_SHAPE_CATEGORY } from './types.ts';

export function isCountryShapeQuestion(
  q: Pick<QuizQuestion | SanitizedQuestion, 'category' | 'shapeCountryId'> | null | undefined,
): boolean {
  if (!q) return false;
  if (q.category === COUNTRY_SHAPE_CATEGORY) return true;
  return Boolean(q.shapeCountryId && q.shapeCountryId.trim().length > 0);
}

const SHAPE_DIFFICULTY_WEIGHT: Record<QuestionDifficulty, number> = {
  facile: 5.0,
  moyen: 2.2,
  difficile: 0.65,
};

// Silhouettes très reconnaissables (bottes, îles, péninsules ou géants iconiques)
const ICONIC_SHAPE_IDS = new Set<string>([
  '250', // France
  '380', // Italie
  '840', // États-Unis
  '392', // Japon
  '036', // Australie
  '826', // Royaume-Uni
  '076', // Brésil
  '152', // Chili
  '450', // Madagascar
  '300', // Grèce
  '724', // Espagne
  '124', // Canada
  '156', // Chine
  '356', // Inde
  '643', // Russie
  '484', // Mexique
  '276', // Allemagne
  '032', // Argentine
  '192', // Cuba
  '352', // Islande
  '554', // Nouvelle-Zélande
  '620', // Portugal
  '578', // Norvège
  '752', // Suède
  '246', // Finlande
  '818', // Égypte
  '792', // Turquie
  '756', // Suisse
  '056', // Belgique
  '410', // Corée du Sud
  '360', // Indonésie
  '764', // Thaïlande
  '704', // Viêt Nam
  '710', // Afrique du Sud
  '372', // Irlande
  '504', // Maroc
  '804', // Ukraine
  '616', // Pologne
  '682', // Arabie saoudite
]);

const ICONIC_SHAPE_MULTIPLIER = 1.35;

/**
 * Retourne le poids de tirage pour une question "Devine le pays (forme)".
 * Favorise nettement les pays faciles (et encore un peu plus les silhouettes
 * iconiques), réduit les moyens, et rend les difficiles beaucoup plus rares.
 */
export function getCountryShapeWeight(
  q: Pick<QuizQuestion, 'difficulty' | 'shapeCountryId'>,
): number {
  const diff: QuestionDifficulty =
    q.difficulty === 'facile' || q.difficulty === 'difficile' ? q.difficulty : 'moyen';
  const base = SHAPE_DIFFICULTY_WEIGHT[diff];
  const id = q.shapeCountryId?.trim();
  if (diff === 'facile' && id && ICONIC_SHAPE_IDS.has(id)) {
    return base * ICONIC_SHAPE_MULTIPLIER;
  }
  return base;
}

const COUNTRY_ALIASES: Record<string, string[]> = {
  '840': ['USA', 'US', 'États Unis', 'Etats-Unis', 'Etats Unis', 'United States'],
  '826': ['Grande-Bretagne', 'Grande Bretagne', 'UK', 'Angleterre', 'Royaume Uni', 'United Kingdom'],
  '528': ['Hollande', 'Pays Bas', 'Netherlands'],
  '704': ['Vietnam', 'Viet Nam'],
  '104': ['Birmanie', 'Myanmar'],
  '410': ['Corée du Sud', 'Coree du Sud', 'South Korea'],
  '408': ['Corée du Nord', 'Coree du Nord', 'North Korea'],
  '203': ['République tchèque', 'Republique tcheque', 'Tchequie', 'Czechia'],
  '554': ['Nouvelle Zelande', 'New Zealand'],
  '784': ['EAU', 'UAE', 'Emirats arabes unis', 'Emirats'],
  '180': ['RDC', 'Congo-Kinshasa', 'Congo Kinshasa', 'Zaïre', 'Zaire', 'Republique democratique du Congo'],
  '178': ['Congo', 'Congo-Brazzaville', 'Congo Brazzaville', 'Republique du Congo'],
  '140': ['Centrafrique', 'RCA', 'Republique centrafricaine'],
  '070': ['Bosnie', 'Bosnie Herzegovine', 'Bosnie-Herzegovine'],
  '598': ['Papouasie', 'PNG', 'Papouasie Nouvelle Guinee'],
  '780': ['Trinidad-et-Tobago', 'Trinidad et Tobago', 'Trinite et Tobago', 'Trinite-et-Tobago'],
  '807': ['Macédoine', 'Macedoine', 'Macedoine du Nord'],
  '214': ['Republique dominicaine', 'République Dominicaine', 'Saint-Domingue'],
  '710': ['Afrique du sud', 'RSA', 'South Africa'],
  '682': ['Arabie Saoudite'],
  '384': ["Cote d'Ivoire", 'Cote d Ivoire', "Côte d'ivoire", 'Ivory Coast'],
  '364': ['Perse'],
  '792': ['Türkiye', 'Turkiye'],
  '626': ['Timor-Leste', 'Timor Leste'],
  '748': ['Swaziland'],
  '112': ['Belarus', 'Biélorussie', 'Bielorussie'],
  '643': ['Federation de Russie'],
  '276': ['Germany', 'Deutschland'],
  '724': ['Spain', 'España'],
  '380': ['Italy', 'Italia'],
  '392': ['Japan'],
  '156': ['China', 'RPC'],
  '076': ['Brazil', 'Brasil'],
  '484': ['Mexico'],
  '036': ['Australia'],
  '818': ['Egypt', 'Egypte'],
  '300': ['Greece', 'Grece'],
  '504': ['Morocco'],
  '012': ['Algeria', 'Algerie'],
  '788': ['Tunisia'],
  '756': ['Switzerland'],
  '056': ['Belgium'],
  '752': ['Sweden', 'Suede'],
  '578': ['Norway', 'Norvege'],
  '246': ['Finland'],
  '352': ['Iceland'],
  '208': ['Denmark'],
  '372': ['Ireland'],
  '616': ['Poland'],
  '040': ['Austria'],
  '642': ['Romania'],
  '348': ['Hungary'],
  '191': ['Croatia'],
  '688': ['Serbia'],
  '100': ['Bulgaria'],
  '703': ['Slovakia'],
  '705': ['Slovenia'],
  '233': ['Estonia'],
  '428': ['Latvia'],
  '440': ['Lithuania'],
  '268': ['Georgia', 'Georgie'],
  '051': ['Armenia', 'Armenie'],
  '031': ['Azerbaijan', 'Azerbaidjan'],
  '398': ['Kazakhstan'],
  '860': ['Uzbekistan', 'Ouzbekistan'],
  '764': ['Thailand', 'Thailande'],
  '360': ['Indonesia', 'Indonesie'],
  '458': ['Malaysia'],
  '608': ['Philippines'],
  '496': ['Mongolia'],
  '158': ['Taiwan'],
  '524': ['Nepal'],
  '144': ['Sri-Lanka'],
  '032': ['Argentina'],
  '152': ['Chile'],
  '170': ['Colombia'],
  '604': ['Peru', 'Perou'],
  '862': ['Venezuela'],
  '218': ['Ecuador', 'Equateur'],
  '068': ['Bolivia'],
  '858': ['Uruguay'],
  '600': ['Paraguay'],
  '450': ['Madagascar'],
  '686': ['Senegal'],
  '404': ['Kenya'],
  '231': ['Ethiopia', 'Ethiopie'],
  '566': ['Nigéria', 'Nigeria'],
  '508': ['Mozambique'],
  '834': ['Tanzania'],
  '120': ['Cameroon'],
  '024': ['Angola'],
  '434': ['Libya'],
  '729': ['Sudan'],
  '466': ['Mali'],
  '388': ['Jamaica', 'Jamaique'],
  '332': ['Haiti'],
  '442': ['Luxembourg'],
  '376': ['Israel'],
  '422': ['Lebanon'],
  '400': ['Jordan'],
  '368': ['Iraq', 'Irak'],
  '760': ['Syria'],
  '512': ['Oman'],
  '887': ['Yemen'],
  '634': ['Qatar'],
  '414': ['Koweit', 'Kuwait'],
  '064': ['Bhutan'],
  '096': ['Brunéi'],
  '242': ['Fiji'],
  '090': ['Salomon', 'Iles Salomon', 'Solomon Islands'],
  '548': ['Vanuatu'],
  '417': ['Kirghizstan', 'Kyrgyzstan'],
  '762': ['Tajikistan'],
  '795': ['Turkmenistan'],
  '478': ['Mauritania'],
  '270': ['Gambia'],
  '624': ['Guinee-Bissau', 'Guinea-Bissau'],
  '324': ['Guinee', 'Guinea'],
  '694': ['Sierra-Leone'],
  '430': ['Libéria'],
  '854': ['Burkina'],
  '288': ['Ghana'],
  '768': ['Togo'],
  '204': ['Benin'],
  '562': ['Niger'],
  '148': ['Chad'],
  '266': ['Gabon'],
  '226': ['Guinee equatoriale'],
  '800': ['Uganda'],
  '646': ['Rwanda'],
  '108': ['Burundi'],
  '232': ['Erythree', 'Eritrea'],
  '262': ['Djibouti'],
  '728': ['Sud-Soudan', 'South Sudan'],
  '894': ['Zambia'],
  '454': ['Malawi'],
  '716': ['Zimbabwe'],
  '072': ['Botswana'],
  '516': ['Namibia'],
  '426': ['Lesotho'],
  '008': ['Albania'],
  '499': ['Montenegro'],
  '498': ['Moldova'],
  '084': ['Belize'],
  '320': ['Guatemala'],
  '340': ['Honduras'],
  '222': ['El Salvador'],
  '558': ['Nicaragua'],
  '591': ['Panamá'],
  '188': ['Costa-Rica'],
  '044': ['Bahamas'],
  '328': ['Guyana'],
  '740': ['Surinam'],
};

function buildAcceptedAnswers(id: string, name: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(trimmed);
  };
  push(name);
  const aliases = COUNTRY_ALIASES[id];
  if (aliases) {
    for (const a of aliases) push(a);
  }
  return out;
}

export const COUNTRY_SHAPE_QUESTIONS: QuizQuestion[] = COUNTRY_SEEDS.map((c) => ({
  id: `proto-shape-${c.id}`,
  theme: 'Culture',
  category: COUNTRY_SHAPE_CATEGORY,
  difficulty: c.difficulty,
  prompt: 'Quel est ce pays ?',
  answerMode: 'free',
  mediaType: 'none',
  shapeCountryId: c.id,
  acceptedAnswers: buildAcceptedAnswers(c.id, c.name),
  correctAnswerDisplay: c.name,
  explanation: `${c.name} — Capitale : ${c.capital} (${c.region}).`,
}));
