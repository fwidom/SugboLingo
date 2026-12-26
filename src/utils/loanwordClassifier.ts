/**
 * Linguistic classifier and curriculum re-orderer for SugboLingo.
 *
 * Identifies Spanish & English loanwords that are NOT pure Cebuano AND are
 * also actively used in Tagalog, then places them in earlier units (starting
 * right after Units 1–2 core grammar & everyday foundation) so learners meet
 * familiar shared loanwords before tackling harder pure Cebuano vocabulary.
 */

export type VocabTuple = [
  number,
  string,
  number,
  number,
  string,
  string,
  string?,
  string?,
  string?
];

export interface LoanwordClassification {
  word: string;
  isLoanword: boolean;
  isUsedInTagalog: boolean;
  isSharedLoanword: boolean;
  reason: string;
}

function norm(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function cleanEn(en: string): string {
  return String(en || '')
    .replace(/\[root:[^\]]+\]/gi, '')
    .replace(/^\([a-z/.,\s]+\)\s*/i, '')
    .replace(/\([^)]*\)/g, '')
    .toLowerCase();
}

function cleanTl(tl: string): string {
  return String(tl || '')
    .replace(/\[ugat:[^\]]+\]/gi, '')
    .replace(/\(katumbas sa ingles\)/gi, '')
    .replace(/\([^)]*\)/g, '')
    .toLowerCase();
}

function phon(s: string): string {
  return norm(s)
    .replace(/ph/g, 'p')
    .replace(/ch/g, 'ts')
    .replace(/sh/g, 'sy')
    .replace(/qu/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/ñ/g, 'ny')
    .replace(/ll/g, 'ly')
    .replace(/c(?=[ei])/g, 's')
    .replace(/c/g, 'k')
    .replace(/v/g, 'b')
    .replace(/f/g, 'p')
    .replace(/z/g, 's')
    .replace(/j/g, 'h')
    .replace(/e/g, 'i')
    .replace(/o/g, 'u')
    .replace(/y/g, 'i')
    .replace(/[^a-z]/g, '');
}

function lev(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

/**
 * Words that must NEVER be promoted as Spanish/English loanwords used in Tagalog:
 * - Cebuano-only Spanish/English loanwords NOT used in Tagalog (or false friends)
 * - Pure Cebuano words / homographs that happen to resemble English spellings
 * - Local proper nouns, place names, nicknames, and acronyms
 */
const EXCLUDED_NON_SHARED_LOANS = new Set<string>([
  // Cebuano-only loanwords / false friends (Tagalog uses a different word)
  'ahos',
  'yawi',
  'ariyos',
  'karsones',
  'sayal',
  'pultahan',
  'alkansi',
  'kabo',
  'sira',
  'moskitero',
  'kasilyas',
  'desidir',
  'sista',
  'esmagol',
  'sikwati',
  'sikwate',
  'tableya',
  'abli',
  'abri',
  'permi',
  'perming',
  'pastilan',
  'tsada',
  'kumbira',
  'banyaga',
  'manong',
  'manang',
  'saya',
  'par',
  'komparar',
  'durado',
  'birtud',
  'tatsa',
  'impakto',
  'pronombre',
  'pagsipilyo',
  'kagrupo',
  'ablihi',
  'klarohon',
  'ideklarar',
  'bisitahon',
  'maedukar',
  'ikonsiderar',
  'limpyohan',
  'basehan',
  'basehanan',
  'prisohan',
  'istoryahan',
  'kapobrehon',
  'kapiskalan',
  'iningleson',
  'ininglis',
  'ininsek',
  'tagabaryo',
  'kasegurohan',
  'makaseguro',
  'maparehas',
  'makaintriga',
  'nakatrabaho',
  'nakadesisyon',
  'nakaalegre',
  'pag-eskuyla',
  'pag-eskwela',
  'pag-espeling',
  'pagkaestorya',
  'pagprotehir',
  'pagkolekta',
  'pagrehistro',
  'paglimpyo',
  'pangopisyo',
  'pungway',
  'pungwayon',
  'punglihok',
  'punglihokon',
  'iglalanggikit',
  'paglanggikit',

  // Pure Cebuano / Austronesian homographs of English/Spanish words
  'date',
  'nag-date',
  'hate',
  'doon',
  'look',
  'bat',
  'paki',
  'mobile',
  'napoleon',
  'inside',
  'items',
  'hero',
  'boletin',
  'soleng',
  'karena',
  'tina',
  'oli',
  'lota',
  'book',
  'lake',
  'day',
  'tag',
  'ito',
  'bogo',
  'baki',
  'bili',
  'buhata',
  'pogs',
  'estong',
  'kentoy',
  'meding',
  'islaw',
  'boboy',
  'dodoy',
  'kokoy',
  'peping',
  'lito',
  'timori',
  'dela',
  'del',
  'los',
  'roman',
  'ramon',
  'sergio',
  'mike',
  'jasper',
  'carcar',
  'boracay',
  'india',
  'hongkong',
  'mindanaw',
  'ue',
  'oi',
  'pisey',
  'nea',
  'ela',
  'tan',
  'dao',
  'sen',
  'rep',
  'ala',
  'makaw',
  'insek',
  'kadyot',
  'diyutay',
  'diyutayng',
  'baskog',
  'hiktin',
  'kadlawon',
  'maanyag',
  'kaanyag',
  'sadya',
  'garbo',
  'laktod',
  'linaktud',
  'lugway',
  'subli',
  'sublion',
  'tugoti',
  'tugon',
  'tunok',
  'tunokon',
  'hapin',
  'labut',
  'labot',
  'bukton',
  'tipik',
  'daplin',
  'bitin',
  'ulahi',
  'ulahing',
  'damgo',
  'dagway',
  'kalag',
  'minyo',
  'kaminyoon',
  'pagminyo',
  'naminyo',
  'pagkaminyo',
  'tiguwang',
  'paspas',
  'buwad',
  'bawod',
  'bawon',
  'amping',
  'ampingan',
  'gahom',
  'balita',
  'tula',
  'pito',
  'sanga',
  'inyo',
  'inyong',
  'nakakita',
  'nagkita',
  'isulat',
  'saksi',
  'puting',
  'hinog',
  'hilaw',
  'malayo',
  'pakwan',
  'rambutan',
  'ilokano',
  'barili',
  'pablo',
  'linda',
  'marika',
  'butete',
  'mabawi',
  'tuktok',
  'abakada',
  'haplas',
  'lukso',
  'bunyag',
  'pangulo',
  'lalawigan',
  'bayawan',
  'bagyo',
  'bagyong',
  'purok',
  'tagay',
  'suki',
  'kuya',
  'taho',
  'puto',
  'mana',
  'bahagi',
  'bayaw',
  'pilay',
  'paso',
  'sip-on',
  'pan-os',
  'hilam-os',
  'tindog',
  'pakaon',
  'habal-habal',
  'kalamansi',
  'sinigang',
  'tinola',
  'tinapay',
  'kangkong',
  'patis',
  'toyo',
  'tsa',
  'duyan',
  'luya',
  'talong',
  'bawal',
  'halos',
  'ayos',
  'atay',
  'kilay',
  'pusod',
  'hugas',
  'ligo',
  'tulay',
  'barangay',
  'baranggay',
  'tahong',
  'talaba',
  'sili',
  'suka',
  'gata',
  'kawali',
  'kalan',
  'abohan',
  'sandok',
  'tadtaran',
  'hagdanan',
  'unan',
  'salamin',
  'payong',
  'singsing',
  'gunting',
  'lubid',
  'mananahi',
  'magsasaka',
  'mangingisda',
  'busog',
  'tipid',
  'tulin',
  'sukli',
  'padala',
  'pili',
  'lasing',
  'anyo',
  'taktakon',
  'hiniktan',
  'ismiringhoy',
  'puspus',
  'gipuspusan',
  'mabaw',
  'misanong',
  'niani',
  'bahina',
  'balaudnon',
  'kabaskog',
  'kadaplinan',
  'kaninyong',
  'kaninyo',
  'timan-i',
  'tubaga',
  'najud',
  'matunglo',
  'kapoy',
  'kakapoy',
  'duwaan',
  'padung',
  'padong',
  'ining',
  'unyang',
  'palihug',
  'guihulngan',
  'bikubiko',
  'tuktugaok',
  'kauswagan',
  'mauswagon',
  'pag-uswag',
  'isalikway',
  'pagsalikway',
  'pangadye',
  'hinuktokan',
  'naghinuktok',
  'makahinuklog',
  'makakaplag',
  'nakaplagan',
  'naamgohan',
  'baktin',
  'sayong',
  'hustong',
  'husto',
  'sakto',
  'saktong',
  'insaktong',
  'gidayeg',
  'gabie',
  'tuyoa',
  'omang',
  'apohan',
  'hibaloan',
  'hibaloi',
  'higayona',
  'akoa',
  'akoang',
  'amoa',
  'imoha',
  'puno-an',
  'boni',
  'lingkoranan',
  'tugotan',
  'binol-anon',
  'sagopon',
  'tibook',
  'tudloan',
  'liboan',
  'toa',
  'utokan',
  'binatonan',
  'gumonhap',
  'purohan',
  'too',
  'dugokan',
  'tabogon',
  'himoa',
  'hadlokan',
  'silotan',
  'dakop-dakop',
  'pulongan',
  'sulugoon',
  'tutokan',
  'tolo',
  'bongbong',
  'bulohaton',
  'komo',
  'apoyon',
  'padayonon',
  'ayohon',
  'basahona',
  'tahoron',
  'bokya',
  'honi',
  'humok-humok',
  'koko',
  'palamboon',
  'pangayoon',
  'pasayloon',
  'pinulongana',
  'pinolongan',
  'sayopa',
  'soon',
  'suholan',
  'tarongon',
  'ambongan',
  'hinumdoman',
  'ilonggo',
  'ok-ok',
  'samokan',
  'sona',
  'sugilanona',
  'ampoan',
  'kokak',
  'kunohay',
  'polong',
  'solbad',
  'tinuoray',
  'kinamanghoran',
  'uyoan',
  'pamanhonon',
  'hilomon',
  'nokos',
  'lapokon',
  'batoon',
  'kapuso',
  'sinulog',
  'kanlaon',
  'laguna',
  'agusan',
  'bais',
  'batangas',
  'dinagat',
  'palawan',
  'bukidnon',
  'iligan',
  'albay',
  'sebu',
  'lapulapu',
  'panay',
  'rama',
  'anas',
  'kono',
  'pono',
  'tora-tora',
  'bali',
  'patas',
  'pato', // native/Spanish? Tagalog "pato" (duck) IS Spanish *pato*! Keep in shared list below, remove from here if needed
]);
EXCLUDED_NON_SHARED_LOANS.delete('pato');

/**
 * Curated lexicon of Spanish & English loanwords (including CV-syllable Spanish
 * adaptations that lack foreign letters or consonant clusters) that are actively
 * used in BOTH Cebuano and Tagalog.
 */
const SHARED_SPANISH_ENGLISH_LOANS_IN_TAGALOG = new Set<string>([
  // Days, months, time, numbers
  'enero', 'pebrero', 'marso', 'abril', 'mayo', 'hunyo', 'hulyo', 'agosto',
  'setyembre', 'oktubre', 'nobyembre', 'disyembre',
  'lunes', 'martes', 'miyerkules', 'huwebes', 'biyernes', 'sabado', 'dominggo',
  'alas', 'semana', 'oras', 'minuto', 'segundo', 'dekada', 'siglo',
  'onse', 'dose', 'trese', 'katorse', 'kinse', 'baynte', 'beynte', 'traynta',
  'treynta', 'kuwarenta', 'singkwenta', 'mil', 'milyon', 'milyones',

  // Food, drinks, kitchen, dining
  'kape', 'gatas', 'keso', 'mantika', 'mantekilya', 'harina', 'asukar', 'asukal',
  'meryenda', 'pinya', 'patatas', 'karot', 'repolyo', 'kalabasa', 'kamatis',
  'sibuyas', 'kamote', 'bayabas', 'atis', 'mani', 'mais', 'mangga', 'prutas',
  'hamon', 'karne', 'sardinas', 'tuna', 'serbesa', 'yelo', 'dyus', 'ayskrim',
  'pie', 'honey', 'kutsara', 'kutsarita', 'tinidor', 'plato', 'baso', 'tasa',
  'lababo', 'pridyider', 'garapon', 'lamesa', 'mesa', 'silya', 'kusina', 'kosina',
  'kaserola', 'kaldero', 'botelya', 'botelyang', 'botilya', 'lata', 'sako',

  // Home, clothing, tools, everyday objects
  'kwarto', 'banyo', 'balkonahe', 'garahe', 'kurtina', 'sepilyo', 'planggana',
  'bintana', 'bentana', 'pader', 'bodega', 'kama', 'sabon', 'relo', 'pitaka',
  'sapatos', 'blusa', 'sando', 'dyaket', 'medyas', 'sandalyas', 'kwintas',
  'pulseras', 'butones', 'siper', 'manggas', 'kwelyo', 'plantsa', 'kandado',
  'bombilya', 'baterya', 'martilyo', 'balde', 'trapo', 'labada', 'lampara',
  'lona', 'laso', 'belo', 'lino', 'tabako', 'bag', 'plastik', 'koral', 'poso',
  'imburnal', 'kanal', 'dam', 'tangke', 'bomba', 'armas', 'kutsilyo', 'makina',
  'kampana', 'torotot', 'alahas', 'regalo', 'basura', 'pakete', 'kahon', 'papel',
  'paper', 'lapis', 'bolpen', 'kuwaderno', 'pisara', 'libro', 'librong', 'mapa',
  'litrato', 'karatula', 'selpon', 'signal', 'kuryente', 'elektrisidad',

  // Health, medicine, body
  'ospital', 'botika', 'dentista', 'doktor', 'nars', 'bitamina', 'reseta',
  'bendahe', 'tabletas', 'alkohol', 'termometro', 'presyon', 'pulso', 'bakuna',
  'medisina', 'medikal', 'ambulansya', 'mikrobyo', 'ehersisyo', 'biktima',

  // People, family, professions, society
  'pamilya', 'lolo', 'lola', 'tita', 'tiya', 'tiyo', 'kumpare', 'kompare',
  'kumare', 'ninong', 'ninang', 'barkada', 'amigo', 'paryente', 'tindero',
  'tindera', 'karpintero', 'mekaniko', 'barbero', 'kusinero', 'guwardiya',
  'maestro', 'maestra', 'estudyante', 'estudyanteng', 'klasmeyt', 'gradwado',
  'abogado', 'hepe', 'lider', 'presidente', 'konsehal', 'sekretaryo', 'mahistrado',
  'senate', 'gobyerno', 'polis', 'pulis', 'sundalo', 'pintor', 'motorista',
  'trabahante', 'reporter', 'singer', 'bida', 'suspek', 'sir', 'misis', 'pare',
  'boy', 'santo', 'santos', 'diyos', 'kristo', 'prinsipe', 'multo', 'higanteng',
  'personahe', 'palikero', 'konsumidor', 'membro', 'tribu', 'tribung',

  // Places, travel, commerce, money
  'siyudad', 'syudad', 'baryo', 'eskina', 'kalsada', 'karsada', 'parke', 'piyer',
  'per', 'simbahan', 'merkado', 'tindahan', 'opisina', 'eskwela', 'eskwelahan',
  'eskuylahan', 'eskuwelahan', 'hayskol', 'kolehiyo', 'elementarya', 'librarya',
  'akademiyang', 'restawran', 'karinderya', 'panaderya', 'gasolinahan', 'bangko',
  'ahensiya', 'departamento', 'kompaniya', 'kooperatiba', 'establisemento',
  'komite', 'industriya', 'agrikultura', 'negosyo', 'nigosyo', 'trapik',
  'traysikol', 'taksi', 'dyip', 'motorsiklo', 'barko', 'bapor', 'ayroplano',
  'pasahe', 'tiket', 'bagahe', 'pasaporte', 'lisensya', 'biyahe', 'nagbiyahe',
  'magbiyahe', 'pagbiyahe', 'rota', 'kwarta', 'piso', 'peso', 'sintabos',
  'sinsilyo', 'diskwento', 'resibo', 'pondo', 'suweldo', 'konsumo', 'kantidad',
  'porsento', 'porsiyento', 'ginansya', 'abuno', 'embargo', 'suplay', 'karga',
  'bulsa', 'obra', 'trabaho', 'pagtrabaho', 'labor', 'working', 'poste', 'pool',
  'tablado',

  // Education, language, media, arts, tech
  'klase', 'leksyon', 'leksiyon', 'eksamen', 'eksamin', 'semester', 'iskedyul',
  'kompyuter', 'internet', 'blog', 'blag', 'trending', 'teknolohiya', 'grid',
  'edukasyon', 'bokabularyo', 'bokabularyong', 'diksiyonaryong', 'gramar',
  'ortograpiyang', 'alpabetong', 'lengguwaheng', 'silaba', 'letrang', 'espeling',
  'ispiling', 'apostrope', 'parapo', 'termino', 'terminong', 'terminolohiya',
  'terminolohiyang', 'adberbiyo', 'artikulo', 'publikasyon', 'nobelang',
  'literaturang', 'estorya', 'istorya', 'komedya', 'pelikula', 'sine', 'eskrip',
  'kanta', 'pagkanta', 'tono', 'tema', 'arte', 'drowing', 'pinta', 'simbolong',
  'mensahe', 'kopya', 'sampol', 'eksampol', 'lista', 'datos', 'ideya', 'rason',
  'numero', 'puntos', 'eskor', 'kontes', 'seksiyon', 'trayanggulo',

  // Common adjectives, adverbs, verbs, abstract nouns shared in Tagalog
  'pasensya', 'swerte', 'suwerte', 'respeto', 'sekreto', 'tradisyon', 'kultura',
  'kulturang', 'problema', 'sistema', 'sistemang', 'programa', 'programang',
  'proyekto', 'produkto', 'produktong', 'resulta', 'epekto', 'relasyon',
  'abilidad', 'aktibidad', 'kalamidad', 'krisis', 'krimen', 'imbestigasyon',
  'ebidensiya', 'alegasyon', 'kaso', 'kasong', 'aksidenteng', 'peligro', 'alarma',
  'atake', 'pag-atake', 'depensa', 'kontra', 'trato', 'konsabo', 'duda', 'marka',
  'ranggo', 'merito', 'porma', 'plataporma', 'estratehiya', 'direksiyon',
  'estandard', 'estandardisasyon', 'rekisito', 'opsiyon', 'akto', 'aksiyon',
  'selebrasyon', 'seremonya', 'karnabal', 'party', 'ensayo', 'miting',
  'komperensiya', 'kombensiyon', 'presensya', 'grasya', 'milagro', 'ayuda',
  'pagbisita', 'krus', 'amen', 'klima', 'nature', 'solar', 'kemikal', 'pisikal',
  'edad', 'nag-edad', 'pares', 'pareho', 'parehong', 'pareha', 'parehas',
  'piraso', 'beses', 'uso', 'tsansa', 'abentura', 'adbentyur', 'mahika', 'pride',
  'kolor', 'asul', 'berde', 'rosas', 'rosa', 'red', 'gold', 'oro', 'luna',
  'animal', 'baka', 'agila', 'kabayo', 'tigre', 'kuneho', 'koneho', 'oso',
  'leyon', 'pato', 'insekto', 'pilipino', 'pilipinas', 'ingles', 'katsila',
  'grupo', 'grupong', 'publiko', 'publikong', 'lokal', 'personal', 'natural',
  'normal', 'regular', 'ordinaryo', 'ordinaryong', 'simple', 'simpleng', 'libre',
  'libreng', 'importante', 'importanteng', 'paboritong', 'espesyal', 'popular',
  'sosyal', 'legal', 'pormal', 'aktibo', 'positibo', 'nagpositibo', 'negatibo',
  'perpekto', 'eksakto', 'aktuwal', 'direkta', 'direktang', 'doble', 'dobleng',
  'posible', 'posibleng', 'posibling', 'imposible', 'seguro', 'siguro',
  'segurado', 'seguradong', 'klaro', 'klarong', 'grabe', 'grabeng', 'sobra',
  'sobrang', 'masyadong', 'delikado', 'kalmado', 'kalma', 'komportable', 'bastos',
  'pobre', 'presko', 'bakante', 'modernong', 'orihinal', 'primarya', 'internal',
  'temporaryo', 'temporaryong', 'permanente', 'probinsyal', 'dekalidad',
  'desinyo', 'desidido', 'nagdesisyon', 'nagpraktis', 'nagkantidad', 'narehistro',
  'narekober', 'nadiskobrehan', 'nadiskubrehan', 'nakabase', 'maneho', 'larga',
  'sige', 'segi', 'magsige', 'nagsige', 'pagsige', 'eskapo', 'abunda', 'menor',
  'menos', 'total', 'pending', 'komun', 'pwede', 'pwedeng', 'imbes', 'basta',
  'okey', 'amo', 'kilo', 'monyeka', 'medal', 'guwapa', 'gwapa', 'limpyo',
  'bokal', 'partikular', 'teknikal', 'kombensyon', 'pasahe', 'sinsilyo',
  'ginansya', 'plete', 'plite', 'birtud', 'paryente', 'tindahan',
  'puwede', 'puyde', 'materyales', 'sabdyek', 'berbo', 'selo',
]);

// Cebuano-only inflection prefixes that produce forms NOT used as-is in Tagalog
const CEBUANO_ONLY_PREFIX_RE = /^(?:gi-|gi|mo|mi|mu|ni)(?!n[ao]ng|g[ou]syo|l[ai]gro|l[yo]n|t[ia]ng|s[ia]s|k[ro]byo|n[eo]r)/;

/**
 * Classifies a single vocabulary tuple as a Spanish/English loanword also used
 * in Tagalog vs pure/Cebuano-specific vocabulary.
 */
export function classifySharedLoanword(row: VocabTuple): LoanwordClassification {
  const [, rawWord, , , rawEn = '', rawTl = ''] = row;
  const w = norm(rawWord);

  if (!w || EXCLUDED_NON_SHARED_LOANS.has(w)) {
    return {
      word: rawWord,
      isLoanword: false,
      isUsedInTagalog: false,
      isSharedLoanword: false,
      reason: 'excluded',
    };
  }

  // 1. Curated verified Spanish/English loanword used in Tagalog
  if (SHARED_SPANISH_ENGLISH_LOANS_IN_TAGALOG.has(w)) {
    return {
      word: rawWord,
      isLoanword: true,
      isUsedInTagalog: true,
      isSharedLoanword: true,
      reason: 'curated_shared_loan',
    };
  }

  // Reject Cebuano-only verb inflections (gi-, mo-, mi-, mu-, ni-, -on/-hon)
  if (/^(gi-|gipa|gipang|gi[a-z]|mo[a-z]|mi[a-z]|mu[a-z]|ni[a-z])/.test(w)) {
    // Allow genuine Spanish/English loanwords starting with those letters if curated above
    return {
      word: rawWord,
      isLoanword: false,
      isUsedInTagalog: false,
      isSharedLoanword: false,
      reason: 'cebuano_inflection',
    };
  }

  // Strip linker -ng when testing curated stem (e.g., "programang" -> "programa")
  const stemWithoutNg = w.endsWith('ng') && w.length >= 5 ? w.slice(0, -2) : '';
  if (stemWithoutNg && SHARED_SPANISH_ENGLISH_LOANS_IN_TAGALOG.has(stemWithoutNg)) {
    return {
      word: rawWord,
      isLoanword: true,
      isUsedInTagalog: true,
      isSharedLoanword: true,
      reason: 'curated_shared_loan_ng',
    };
  }

  const pw = phon(w);

  // 2. Check if Tagalog gloss matches the word phonetically
  const tlClean = cleanTl(rawTl);
  const tlParts = tlClean
    .split(/[/,;]+/)
    .map((x) => norm(x))
    .filter(Boolean);
  const isTlMatch = tlParts.some(
    (p) =>
      p === w ||
      (pw.length >= 4 && phon(p) === pw) ||
      (pw.length >= 5 && phon(p).length >= 5 && pw[0] === phon(p)[0] && lev(pw, phon(p)) <= 1)
  );

  // 3. Check strong Spanish/English loanword phonological/cognate evidence
  const wNoTagPref = w.replace(/^(nag|pag|mag|na|ma|ka)-?/, '');
  const hasForeignLetter = /[cfjqvxz]/.test(w);
  const hasLoanCluster =
    /^(?:es|is)[ptklm]|(?:tr|pr|br|kr|gr|dr|pl|bl|kl|gl|fr|fl|ts|sy|sw|kw|pw|bw|dw|gw|kt|pt|ks|sk|sp|st|dy|ly|ny)/.test(
      wNoTagPref
    );
  const hasSpanEnSuffix =
    w.length >= 5 &&
    /(?:syon|syun|asyon|isyon|usyon|mento|minto|dor|dora|ista|ismo|ero|era|oryo|aryo|orya|arya|ado|ada|ante|ente|able|ible|iko|ika|ensya|insya|ansya|idad|edad|ura|ete|eta|alidad|bilidad|ment|tion|sion)$/.test(
      w
    );
  // Pure Cebuano never contains the vowel "e" (outside rare exceptions excluded above)
  const hasSpanishVowelE = /e/.test(wNoTagPref) && w.length >= 4;

  const enWords = cleanEn(rawEn)
    .split(/[^a-z]+/)
    .filter((x) => x.length >= 4);
  let isEnCognate = false;
  for (const ew of enWords) {
    const pew = phon(ew);
    if (w === ew) {
      isEnCognate = true;
      break;
    }
    if (pw.length >= 5 && pew.length >= 5) {
      if (pw === pew) {
        isEnCognate = true;
        break;
      }
      const d = lev(pw, pew);
      const maxL = Math.max(pw.length, pew.length);
      if (d === 1 && maxL >= 5 && pw[0] === pew[0]) {
        isEnCognate = true;
        break;
      }
      if (d <= 2 && maxL >= 7 && pw.slice(0, 3) === pew.slice(0, 3)) {
        isEnCognate = true;
        break;
      }
      const sw = pw.replace(/[aiu]$/, '');
      const se = pew.replace(/[aiu]$/, '');
      if (
        sw.length >= 4 &&
        se.length >= 4 &&
        (sw === se ||
          (lev(sw, se) <= 1 && Math.max(sw.length, se.length) >= 5 && sw[0] === se[0]))
      ) {
        isEnCognate = true;
        break;
      }
    }
  }

  const isLoanword =
    hasForeignLetter || hasLoanCluster || hasSpanEnSuffix || hasSpanishVowelE || isEnCognate;

  const isSharedLoanword = isLoanword && isTlMatch && !CEBUANO_ONLY_PREFIX_RE.test(w);

  return {
    word: rawWord,
    isLoanword,
    isUsedInTagalog: isTlMatch,
    isSharedLoanword,
    reason: isSharedLoanword ? 'detected_shared_loan' : 'pure_or_cebuano_only',
  };
}

/**
 * Reorders the 5,000-word curriculum:
 * - Preserves Units 1 & 2 (Ranks #1–#300) intact so essential grammar and
 *   everyday foundation words always come first.
 * - Across Units 3–6 (Ranks #301–#5,000), promotes all Spanish/English loanwords
 *   that are also used in Tagalog ahead of pure/Cebuano-specific vocabulary,
 *   preserving relative order within each group.
 * - Reassigns sequential 1-based ranks (#1..#5000).
 */
export function reorderVocabLoanwordsEarlier(
  vocab: readonly VocabTuple[],
  preservedPrefixCount = 300
): {
  reordered: VocabTuple[];
  promotedCount: number;
  promotedWords: string[];
  movedFromLaterUnitsCount: number;
} {
  const fixedPrefix = vocab.slice(0, preservedPrefixCount);
  const tail = vocab.slice(preservedPrefixCount);

  const sharedLoans: VocabTuple[] = [];
  const pureCebuano: VocabTuple[] = [];
  let movedFromLaterUnitsCount = 0;

  for (const row of tail) {
    const cls = classifySharedLoanword(row);
    if (cls.isSharedLoanword) {
      sharedLoans.push(row);
      if (row[0] > 1500) movedFromLaterUnitsCount++;
    } else {
      pureCebuano.push(row);
    }
  }

  const combined = [...fixedPrefix, ...sharedLoans, ...pureCebuano];
  const reordered: VocabTuple[] = combined.map((entry, idx) => {
    const copy = [...entry] as VocabTuple;
    copy[0] = idx + 1;
    return copy;
  });

  return {
    reordered,
    promotedCount: sharedLoans.length,
    promotedWords: sharedLoans.map((r) => r[1]),
    movedFromLaterUnitsCount,
  };
}
