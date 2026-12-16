import { HISTORY_ORDER_CATEGORY } from './types.ts';
import type { OrderMusicItem, QuestionDifficulty, QuizQuestion } from './types.ts';

interface HistoryEventEntry {
  id: string;
  title: string;
  eraHint?: string;
  year: number; // Negative = av. J.-C.
  dateLabel: string;
}

interface HistoryOrderSeed {
  id: string;
  difficulty: QuestionDifficulty;
  subLabel: string;
  direction: 'asc' | 'desc';
  prompt: string;
  events: HistoryEventEntry[];
  explanation: string;
}

const HISTORY_ORDER_SEEDS: HistoryOrderSeed[] = [
  {
    id: 'hist-order-france-landmarks',
    difficulty: 'facile',
    subLabel: 'Histoire de France',
    direction: 'asc',
    prompt: 'Replace ces grands moments de l’histoire de France du plus ancien au plus récent',
    events: [
      { id: 'bastille', title: 'Prise de la Bastille', year: 1789, dateLabel: '14 juil. 1789' },
      { id: 'sacre-napoleon', title: 'Sacre de Napoléon Ier', year: 1804, dateLabel: '2 déc. 1804' },
      { id: 'abolition-1848', title: 'Abolition définitive de l’esclavage en France', year: 1848, dateLabel: '27 avr. 1848' },
      { id: 'tour-eiffel', title: 'Inauguration de la tour Eiffel', year: 1889, dateLabel: '31 mars 1889' },
      { id: 'vote-femmes-fr', title: 'Droit de vote accordé aux femmes en France', year: 1944, dateLabel: '21 avr. 1944' },
    ],
    explanation: 'De la Révolution française (1789) au droit de vote des femmes (1944), en passant par le sacre impérial (1804), 1848 et l’Exposition universelle de 1889.',
  },
  {
    id: 'hist-order-recent-to-old-20e',
    difficulty: 'facile',
    subLabel: 'XXe siècle',
    direction: 'desc',
    prompt: 'Replace ces événements du XXe siècle du plus récent au plus ancien',
    events: [
      { id: 'mur-berlin', title: 'Chute du mur de Berlin', year: 1989, dateLabel: '9 nov. 1989' },
      { id: 'lune-1969', title: 'Premier pas de l’Homme sur la Lune', year: 1969, dateLabel: '20 juil. 1969' },
      { id: 'fin-ww2', title: 'Fin de la Seconde Guerre mondiale', year: 1945, dateLabel: '2 sept. 1945' },
      { id: 'krach-1929', title: 'Krach boursier de Wall Street', year: 1929, dateLabel: 'oct. 1929' },
      { id: 'debut-ww1', title: 'Début de la Première Guerre mondiale', year: 1914, dateLabel: 'août 1914' },
    ],
    explanation: 'En remontant le XXe siècle : mur de Berlin (1989), Apollo 11 (1969), fin de la Seconde Guerre mondiale (1945), krach de 1929 et début de 14-18.',
  },
  {
    id: 'hist-order-antiquity',
    difficulty: 'moyen',
    subLabel: 'Antiquité',
    direction: 'asc',
    prompt: 'Replace ces repères de l’Antiquité du plus ancien au plus récent',
    events: [
      { id: 'pyramide-kheops', title: 'Construction de la Grande Pyramide de Khéops', year: -2560, dateLabel: '~2560 av. J.-C.' },
      { id: 'fondation-rome', title: 'Fondation légendaire de Rome', year: -753, dateLabel: '~753 av. J.-C.' },
      { id: 'mort-alexandre', title: 'Mort d’Alexandre le Grand à Babylone', year: -323, dateLabel: '323 av. J.-C.' },
      { id: 'mort-cesar', title: 'Assassinat de Jules César aux ides de mars', year: -44, dateLabel: '44 av. J.-C.' },
      { id: 'chute-rome-occ', title: 'Chute de l’Empire romain d’Occident', year: 476, dateLabel: '476 apr. J.-C.' },
    ],
    explanation: 'Plus de 3 000 ans séparent Khéops (~2560 av. J.-C.) de la déposition de Romulus Augustule en 476 apr. J.-C., qui marque traditionnellement la fin de l’Antiquité.',
  },
  {
    id: 'hist-order-middle-ages',
    difficulty: 'moyen',
    subLabel: 'Moyen Âge',
    direction: 'asc',
    prompt: 'Replace ces événements du Moyen Âge du plus ancien au plus récent',
    events: [
      { id: 'bapteme-clovis', title: 'Baptême de Clovis à Reims', year: 496, dateLabel: '~496' },
      { id: 'poitiers-732', title: 'Victoire de Charles Martel à Poitiers', year: 732, dateLabel: '732' },
      { id: 'sacre-charlemagne', title: 'Couronnement impérial de Charlemagne', year: 800, dateLabel: '25 déc. 800' },
      { id: 'hastings-1066', title: 'Conquête de l’Angleterre à Hastings par Guillaume', year: 1066, dateLabel: '1066' },
      { id: 'jeanne-orleans', title: 'Délivrance d’Orléans par Jeanne d’Arc', year: 1429, dateLabel: '1429' },
    ],
    explanation: 'De Clovis (~496) à Jeanne d’Arc (1429), en passant par Poitiers (732), Charlemagne (800) et la bataille d’Hastings (1066).',
  },
  {
    id: 'hist-order-renaissance-absolutism',
    difficulty: 'moyen',
    subLabel: 'Temps modernes',
    direction: 'asc',
    prompt: 'Replace ces dates de la Renaissance et de l’époque moderne du plus ancien au plus récent',
    events: [
      { id: 'gutenberg', title: 'Bible imprimée par Gutenberg à Mayence', year: 1454, dateLabel: '~1454' },
      { id: 'colomb-1492', title: 'Premier voyage de Christophe Colomb vers l’Amérique', year: 1492, dateLabel: '1492' },
      { id: 'marignan-1515', title: 'Victoire de François Ier à Marignan', year: 1515, dateLabel: '1515' },
      { id: 'edit-nantes', title: 'Signature de l’édit de Nantes par Henri IV', year: 1598, dateLabel: '1598' },
      { id: 'louis-xiv-1661', title: 'Début du règne personnel de Louis XIV', year: 1661, dateLabel: '1661' },
    ],
    explanation: 'L’imprimerie (~1454) ouvre la voie aux Grandes Découvertes (1492), suivies de Marignan (1515), de l’édit de Nantes (1598) et du Roi-Soleil (1661).',
  },
  {
    id: 'hist-order-french-kings-recent',
    difficulty: 'difficile',
    subLabel: 'Rois de France',
    direction: 'desc',
    prompt: 'Replace la fin du règne (ou la mort) de ces rois de France du plus récent au plus ancien',
    events: [
      { id: 'mort-louis16', title: 'Exécution de Louis XVI', year: 1793, dateLabel: '1793' },
      { id: 'mort-louis15', title: 'Mort de Louis XV', year: 1774, dateLabel: '1774' },
      { id: 'mort-louis14', title: 'Mort de Louis XIV après 72 ans de règne', year: 1715, dateLabel: '1715' },
      { id: 'mort-henri4', title: 'Assassinat d’Henri IV par Ravaillac', year: 1610, dateLabel: '1610' },
      { id: 'mort-francois1', title: 'Mort de François Ier', year: 1547, dateLabel: '1547' },
    ],
    explanation: 'En remontant la lignée : Louis XVI (1793), Louis XV (1774), Louis XIV (1715), Henri IV (1610) et François Ier (1547).',
  },
  {
    id: 'hist-order-inventions',
    difficulty: 'facile',
    subLabel: 'Grandes inventions',
    direction: 'asc',
    prompt: 'Replace ces grandes inventions du plus ancien au plus récent',
    events: [
      { id: 'paratonnerre', title: 'Invention du paratonnerre par Benjamin Franklin', year: 1752, dateLabel: '1752' },
      { id: 'vol-wright', title: 'Premier vol motorisé des frères Wright', year: 1903, dateLabel: '1903' },
      { id: 'penicilline', title: 'Découverte de la pénicilline par Alexander Fleming', year: 1928, dateLabel: '1928' },
      { id: 'spoutnik-inv', title: 'Lancement de Spoutnik 1, premier satellite artificiel', year: 1957, dateLabel: '1957' },
      { id: 'www-1989', title: 'Invention du World Wide Web par Tim Berners-Lee', year: 1989, dateLabel: '1989' },
    ],
    explanation: 'Du paratonnerre (1752) au Web au CERN (1989), en passant par l’aviation (1903), la pénicilline (1928) et l’ère spatiale (1957).',
  },
  {
    id: 'hist-order-tech-recent',
    difficulty: 'moyen',
    subLabel: 'Tech & numérique',
    direction: 'desc',
    prompt: 'Replace ces lancements numériques et consoles du plus récent au plus ancien',
    events: [
      { id: 'tiktok-intl', title: 'Lancement international de TikTok', year: 2017, dateLabel: '2017' },
      { id: 'ipad-2010', title: 'Sortie du premier iPad', year: 2010, dateLabel: '2010' },
      { id: 'youtube-2005', title: 'Création de YouTube', year: 2005, dateLabel: '2005' },
      { id: 'wikipedia-2001', title: 'Mise en ligne de Wikipédia', year: 2001, dateLabel: '2001' },
      { id: 'gameboy-1989', title: 'Sortie de la Game Boy au Japon', year: 1989, dateLabel: '1989' },
    ],
    explanation: 'Du plus récent au plus ancien : TikTok international (2017), iPad (2010), YouTube (2005), Wikipédia (2001) et la Game Boy (1989).',
  },
  {
    id: 'hist-order-space',
    difficulty: 'facile',
    subLabel: 'Conquête spatiale',
    direction: 'asc',
    prompt: 'Replace ces exploits spatiaux du plus ancien au plus récent',
    events: [
      { id: 'spoutnik-1', title: 'Spoutnik 1 mis en orbite par l’URSS', year: 1957, dateLabel: '1957' },
      { id: 'gagarine', title: 'Youri Gagarine, premier humain dans l’espace', year: 1961, dateLabel: '1961' },
      { id: 'apollo-11', title: 'Mission Apollo 11 sur la Lune', year: 1969, dateLabel: '1969' },
      { id: 'voyager-1', title: 'Lancement de la sonde Voyager 1', year: 1977, dateLabel: '1977' },
      { id: 'jwst-2022', title: 'Premières images du télescope James-Webb', year: 2022, dateLabel: '2022' },
    ],
    explanation: 'Spoutnik (1957), Gagarine (1961), Apollo 11 (1969), Voyager 1 (1977) et enfin les premières observations de James-Webb (2022).',
  },
  {
    id: 'hist-order-space-recent',
    difficulty: 'moyen',
    subLabel: 'Espace · Rétro',
    direction: 'desc',
    prompt: 'Replace ces jalons de l’exploration spatiale du plus récent au plus ancien',
    events: [
      { id: 'perseverance', title: 'Atterrissage du rover Perseverance sur Mars', year: 2021, dateLabel: '2021' },
      { id: 'philae-2014', title: 'Atterrissage du module Philae sur une comète', year: 2014, dateLabel: '2014' },
      { id: 'fin-navettes', title: 'Dernier vol des navettes spatiales américaines', year: 2011, dateLabel: '2011' },
      { id: 'hubble-1990', title: 'Mise en orbite du télescope Hubble', year: 1990, dateLabel: '1990' },
      { id: 'apollo-11-b', title: 'Premiers pas humains sur la Lune', year: 1969, dateLabel: '1969' },
    ],
    explanation: 'En remontant le fil spatial : Perseverance (2021), la mission Rosetta/Philae (2014), la fin des navettes Atlantis/NASA (2011), Hubble (1990) et Apollo 11 (1969).',
  },
  {
    id: 'hist-order-ww2',
    difficulty: 'moyen',
    subLabel: 'Seconde Guerre mondiale',
    direction: 'asc',
    prompt: 'Replace ces étapes de la Seconde Guerre mondiale du plus ancien au plus récent',
    events: [
      { id: 'pologne-1939', title: 'Invasion de la Pologne', year: 1939, dateLabel: 'sept. 1939' },
      { id: 'appel-18-juin', title: 'Appel du 18 Juin du général de Gaulle', year: 1940, dateLabel: '18 juin 1940' },
      { id: 'pearl-harbor', title: 'Attaque de Pearl Harbor', year: 1941, dateLabel: '7 déc. 1941' },
      { id: 'debarquement-1944', title: 'Débarquement allié en Normandie', year: 1944, dateLabel: '6 juin 1944' },
      { id: 'capitulation-japon', title: 'Capitulation officielle du Japon', year: 1945, dateLabel: '2 sept. 1945' },
    ],
    explanation: 'De septembre 1939 (Pologne) à septembre 1945 (Japon), en passant par l’appel du 18 Juin 1940, Pearl Harbor (1941) et le D-Day (1944).',
  },
  {
    id: 'hist-order-france-republics',
    difficulty: 'moyen',
    subLabel: 'Républiques françaises',
    direction: 'desc',
    prompt: 'Replace ces moments de l’histoire républicaine française du plus récent au plus ancien',
    events: [
      { id: 'cinquieme-rep', title: 'Proclamation de la Ve République', year: 1958, dateLabel: '1958' },
      { id: 'liberation-paris', title: 'Libération de Paris', year: 1944, dateLabel: 'août 1944' },
      { id: 'laicite-1905', title: 'Loi de séparation des Églises et de l’État', year: 1905, dateLabel: '1905' },
      { id: 'commune-1871', title: 'La Commune de Paris', year: 1871, dateLabel: '1871' },
      { id: 'premiere-rep', title: 'Proclamation de la Ire République', year: 1792, dateLabel: '1792' },
    ],
    explanation: 'De la Constitution de 1958 jusqu’à la Ire République (1792), en passant par la Libération (1944), la loi de 1905 et la Commune de Paris (1871).',
  },
  {
    id: 'hist-order-usa',
    difficulty: 'moyen',
    subLabel: 'États-Unis',
    direction: 'asc',
    prompt: 'Replace ces repères de l’histoire des États-Unis du plus ancien au plus récent',
    events: [
      { id: 'independance-us', title: 'Déclaration d’indépendance des États-Unis', year: 1776, dateLabel: '4 juil. 1776' },
      { id: 'fin-secession', title: 'Fin de la guerre de Sécession et abolition de l’esclavage', year: 1865, dateLabel: '1865' },
      { id: 'krach-us', title: 'Grand krach boursier de New York', year: 1929, dateLabel: '1929' },
      { id: 'mlk-dream', title: 'Discours « I Have a Dream » de Martin Luther King', year: 1963, dateLabel: '1963' },
      { id: 'obama-2008', title: 'Élection de Barack Obama à la présidence', year: 2008, dateLabel: '2008' },
    ],
    explanation: 'De 1776 à 2008 : l’indépendance précède la fin de la guerre de Sécession (1865), le krach de 1929 et le discours de Washington en 1963.',
  },
  {
    id: 'hist-order-monuments',
    difficulty: 'facile',
    subLabel: 'Grands monuments',
    direction: 'asc',
    prompt: 'Replace l’achèvement (ou le début) de ces monuments du plus ancien au plus récent',
    events: [
      { id: 'colisee-80', title: 'Inauguration du Colisée à Rome', year: 80, dateLabel: '80 apr. J.-C.' },
      { id: 'notre-dame-1163', title: 'Pose de la première pierre de Notre-Dame de Paris', year: 1163, dateLabel: '1163' },
      { id: 'taj-mahal-1648', title: 'Achèvement du mausolée du Taj Mahal', year: 1648, dateLabel: '1648' },
      { id: 'statue-liberte', title: 'Inauguration de la statue de la Liberté', year: 1886, dateLabel: '1886' },
      { id: 'opera-sydney', title: 'Inauguration de l’opéra de Sydney', year: 1973, dateLabel: '1973' },
    ],
    explanation: 'Le Colisée (80) devance Notre-Dame (débutée en 1163), le Taj Mahal (1648), la statue de la Liberté (1886) et l’opéra de Sydney (1973).',
  },
  {
    id: 'hist-order-europe-recent',
    difficulty: 'moyen',
    subLabel: 'Europe contemporaine',
    direction: 'desc',
    prompt: 'Replace ces jalons de l’Europe moderne du plus récent au plus ancien',
    events: [
      { id: 'brexit-2020', title: 'Sortie officielle du Royaume-Uni (Brexit)', year: 2020, dateLabel: '31 janv. 2020' },
      { id: 'euro-2002', title: 'Mise en circulation des billets et pièces en euro', year: 2002, dateLabel: '1er janv. 2002' },
      { id: 'maastricht-1992', title: 'Signature du traité de Maastricht', year: 1992, dateLabel: '1992' },
      { id: 'berlin-eu-1989', title: 'Chute du mur de Berlin', year: 1989, dateLabel: '1989' },
      { id: 'traite-rome-1957', title: 'Signature du traité de Rome fondant la CEE', year: 1957, dateLabel: '1957' },
    ],
    explanation: 'En remontant l’histoire européenne : Brexit (2020), euro fiduciaire (2002), Maastricht (1992), mur de Berlin (1989) et traité de Rome (1957).',
  },
  {
    id: 'hist-order-arts-literature',
    difficulty: 'difficile',
    subLabel: 'Arts & chefs-d’œuvre',
    direction: 'asc',
    prompt: 'Replace la création de ces chefs-d’œuvre du plus ancien au plus récent',
    events: [
      { id: 'joconde-1506', title: '« La Joconde » peinte par Léonard de Vinci', year: 1506, dateLabel: '~1506' },
      { id: 'moliere-1670', title: 'Première du « Bourgeois gentilhomme » de Molière', year: 1670, dateLabel: '1670' },
      { id: 'beethoven-9e', title: 'Création de la 9e Symphonie de Beethoven', year: 1824, dateLabel: '1824' },
      { id: 'nuit-etoilee', title: '« La Nuit étoilée » de Vincent van Gogh', year: 1889, dateLabel: '1889' },
      { id: 'guernica-1937', title: '« Guernica » peint par Pablo Picasso', year: 1937, dateLabel: '1937' },
    ],
    explanation: 'De la Renaissance italienne (~1506) au XXe siècle (Guernica, 1937), en passant par Molière (1670), Beethoven (1824) et Van Gogh (1889).',
  },
  {
    id: 'hist-order-science-discoveries',
    difficulty: 'difficile',
    subLabel: 'Sciences & découvertes',
    direction: 'asc',
    prompt: 'Replace ces percées scientifiques du plus ancien au plus récent',
    events: [
      { id: 'newton-1687', title: 'Lois de la gravitation publiées par Isaac Newton', year: 1687, dateLabel: '1687' },
      { id: 'darwin-1859', title: '« L’Origine des espèces » de Charles Darwin', year: 1859, dateLabel: '1859' },
      { id: 'curie-1898', title: 'Découverte du radium par Pierre et Marie Curie', year: 1898, dateLabel: '1898' },
      { id: 'adn-1953', title: 'Structure en double hélice de l’ADN élucidée', year: 1953, dateLabel: '1953' },
      { id: 'ondes-grav-2015', title: 'Première détection directe d’ondes gravitationnelles', year: 2015, dateLabel: '2015' },
    ],
    explanation: 'Des Principia de Newton (1687) aux ondes gravitationnelles (2015), en passant par Darwin (1859), les époux Curie (1898) et l’ADN (1953).',
  },
  {
    id: 'hist-order-asia-world',
    difficulty: 'difficile',
    subLabel: 'Histoire du monde',
    direction: 'asc',
    prompt: 'Replace ces tournants de l’histoire mondiale du plus ancien au plus récent',
    events: [
      { id: 'qin-221', title: 'Unification de la Chine par l’empereur Qin Shi Huang', year: -221, dateLabel: '221 av. J.-C.' },
      { id: 'gengis-khan', title: 'Proclamation de Gengis Khan comme souverain mongol', year: 1206, dateLabel: '1206' },
      { id: 'constantinople', title: 'Chute de Constantinople face aux Ottomans', year: 1453, dateLabel: '1453' },
      { id: 'meiji-1868', title: 'Début de l’ère Meiji au Japon', year: 1868, dateLabel: '1868' },
      { id: 'inde-1947', title: 'Indépendance de l’Inde', year: 1947, dateLabel: '1947' },
    ],
    explanation: 'De Qin Shi Huang (221 av. J.-C.) à l’indépendance de l’Inde (1947), en passant par Gengis Khan (1206), Constantinople (1453) et le Japon Meiji (1868).',
  },
  {
    id: 'hist-order-french-20e-recent',
    difficulty: 'facile',
    subLabel: 'Société française',
    direction: 'desc',
    prompt: 'Replace ces repères de la société française du plus récent au plus ancien',
    events: [
      { id: 'euro-fr-2002', title: 'Passage à l’euro en France', year: 2002, dateLabel: '2002' },
      { id: 'peine-mort-1981', title: 'Abolition de la peine de mort en France', year: 1981, dateLabel: '1981' },
      { id: 'mai-68', title: 'Mouvement social et étudiant de Mai 68', year: 1968, dateLabel: '1968' },
      { id: 'secu-1945', title: 'Création de la Sécurité sociale', year: 1945, dateLabel: '1945' },
      { id: 'conges-1936', title: 'Premiers congés payés sous le Front populaire', year: 1936, dateLabel: '1936' },
    ],
    explanation: 'En remontant dans le temps : euro (2002), abolition de la peine de mort (1981), Mai 68 (1968), Sécurité sociale (1945) et congés payés (1936).',
  },
  {
    id: 'hist-order-exploration',
    difficulty: 'difficile',
    subLabel: 'Grandes expéditions',
    direction: 'asc',
    prompt: 'Replace ces grandes expéditions du plus ancien au plus récent',
    events: [
      { id: 'marco-polo', title: 'Départ de Marco Polo vers l’Asie', year: 1271, dateLabel: '1271' },
      { id: 'magellan-1519', title: 'Départ du tour du monde de Magellan', year: 1519, dateLabel: '1519' },
      { id: 'cartier-1534', title: 'Arrivée de Jacques Cartier au Canada', year: 1534, dateLabel: '1534' },
      { id: 'amundsen-1911', title: 'Roald Amundsen atteint le pôle Sud', year: 1911, dateLabel: '1911' },
      { id: 'everest-1953', title: 'Première ascension de l’Everest (Hillary & Tenzing)', year: 1953, dateLabel: '1953' },
    ],
    explanation: 'Marco Polo (1271), Magellan (1519), Jacques Cartier (1534), Amundsen au pôle Sud (1911) et l’Everest vaincu en 1953.',
  },
  {
    id: 'hist-order-cinema-games',
    difficulty: 'facile',
    subLabel: 'Cinéma & pop culture',
    direction: 'desc',
    prompt: 'Replace ces dates de la culture populaire du plus récent au plus ancien',
    events: [
      { id: 'minecraft-2009', title: 'Première version publique de « Minecraft »', year: 2009, dateLabel: '2009' },
      { id: 'harry-potter-film', title: 'Sortie du premier film « Harry Potter »', year: 2001, dateLabel: '2001' },
      { id: 'star-wars-1977', title: 'Sortie du premier film « Star Wars »', year: 1977, dateLabel: '1977' },
      { id: 'steamboat-1928', title: 'Premier dessin animé parlant de Mickey (« Steamboat Willie »)', year: 1928, dateLabel: '1928' },
      { id: 'lumiere-1895', title: 'Première projection publique des frères Lumière', year: 1895, dateLabel: '1895' },
    ],
    explanation: 'De Minecraft (2009) au Cinématographe Lumière (1895), en passant par Harry Potter (2001), Star Wars (1977) et Mickey (1928).',
  },
  {
    id: 'hist-order-human-rights',
    difficulty: 'moyen',
    subLabel: 'Droits & société',
    direction: 'asc',
    prompt: 'Replace ces avancées des droits humains du plus ancien au plus récent',
    events: [
      { id: 'ddhc-1789', title: 'Déclaration des droits de l’homme et du citoyen', year: 1789, dateLabel: '1789' },
      { id: 'vote-nz-1893', title: 'La Nouvelle-Zélande accorde le vote aux femmes', year: 1893, dateLabel: '1893' },
      { id: 'dudh-1948', title: 'Déclaration universelle des droits de l’homme (ONU)', year: 1948, dateLabel: '1948' },
      { id: 'loi-veil-1975', title: 'Promulgation de la loi Veil sur l’IVG en France', year: 1975, dateLabel: '1975' },
      { id: 'mandela-1994', title: 'Élection de Nelson Mandela après la fin de l’apartheid', year: 1994, dateLabel: '1994' },
    ],
    explanation: 'De 1789 à l’élection de Nelson Mandela (1994), en passant par le pionnier néo-zélandais (1893), l’ONU (1948) et la loi Veil (1975).',
  },
  {
    id: 'hist-order-turning-points',
    difficulty: 'difficile',
    subLabel: 'Grandes catastrophes',
    direction: 'desc',
    prompt: 'Replace ces catastrophes marquantes du plus récent au plus ancien',
    events: [
      { id: 'fukushima-2011', title: 'Séisme et accident nucléaire de Fukushima', year: 2011, dateLabel: '2011' },
      { id: 'wtc-2001', title: 'Attentats du 11 septembre à New York', year: 2001, dateLabel: '2001' },
      { id: 'tchernobyl-1986', title: 'Catastrophe nucléaire de Tchernobyl', year: 1986, dateLabel: '1986' },
      { id: 'titanic-1912', title: 'Naufrage du paquebot Titanic', year: 1912, dateLabel: '1912' },
      { id: 'pompei-79', title: 'Éruption du Vésuve ensevelissant Pompéi', year: 79, dateLabel: '79 apr. J.-C.' },
    ],
    explanation: 'Du plus récent au plus ancien : Fukushima (2011), le 11-Septembre (2001), Tchernobyl (1986), le Titanic (1912) et Pompéi (79 apr. J.-C.).',
  },
  {
    id: 'hist-order-sport-history',
    difficulty: 'moyen',
    subLabel: 'Histoire du sport',
    direction: 'asc',
    prompt: 'Replace ces grands débuts du sport mondial du plus ancien au plus récent',
    events: [
      { id: 'jo-athenes-1896', title: 'Premiers Jeux olympiques modernes à Athènes', year: 1896, dateLabel: '1896' },
      { id: 'tour-france-1903', title: 'Première édition du Tour de France', year: 1903, dateLabel: '1903' },
      { id: 'cdm-uruguay-1930', title: 'Première Coupe du monde de football en Uruguay', year: 1930, dateLabel: '1930' },
      { id: 'beamon-1968', title: 'Saut historique de 8,90 m par Bob Beamon aux JO', year: 1968, dateLabel: '1968' },
      { id: 'cdm-fem-1991', title: 'Première Coupe du monde féminine de la FIFA', year: 1991, dateLabel: '1991' },
    ],
    explanation: 'Les JO modernes naissent en 1896, le Tour de France en 1903, le Mondial masculin en 1930, l’exploit de Bob Beamon à Mexico en 1968 et le Mondial féminin en 1991.',
  },
];

function buildHistoryOrderItems(seed: HistoryOrderSeed): OrderMusicItem[] {
  const sorted = [...seed.events].sort((a, b) =>
    seed.direction === 'desc' ? b.year - a.year : a.year - b.year,
  );
  return sorted.map((ev) => ({
    id: ev.id,
    title: ev.title,
    artist: seed.subLabel,
    subtitle: seed.subLabel,
    itemKind: 'history',
    metricValue: ev.year,
    metricDisplay: ev.dateLabel,
  }));
}

export const HISTORY_ORDER_QUESTIONS: QuizQuestion[] = HISTORY_ORDER_SEEDS.map((seed) => {
  const orderedItems = buildHistoryOrderItems(seed);
  return {
    id: seed.id,
    theme: 'Culture',
    category: HISTORY_ORDER_CATEGORY,
    difficulty: seed.difficulty,
    prompt: seed.prompt,
    answerMode: 'order',
    mediaType: 'none',
    orderItems: orderedItems,
    correctOrderIds: orderedItems.map((item) => item.id),
    orderGenreLabel: seed.subLabel,
    correctAnswerDisplay: orderedItems.map((item) => item.title).join(' › '),
    explanation: seed.explanation,
  };
});
