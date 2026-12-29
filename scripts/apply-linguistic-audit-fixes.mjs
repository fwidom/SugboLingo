#!/usr/bin/env node
/**
 * Master Linguistic Remediation Script for SugboLingo
 *
 * Applies every recommendation from the Professional Cebuano Linguist Audit Report
 * PLUS all deeper 5,000-card audit discoveries:
 *   1. Replaces 132 contaminated cards 1-for-1 in-place (preserving exact 1..5000 ranks & SRS keys),
 *      including splitting the 5 conflated minimal-pair homographs (wála, bása, púno, tuó, píso).
 *   2. Disambiguates the 5 kept minimal-pair base cards (walà, basâ, punô, túo, pisô) to Sense 1 only.
 *   3. Repairs all critical semantic hallucinations, wrong Wolff-sense matches, broken auto-morph EN glosses,
 *      raw Wolff "/ v" POS leaks, offensive archival glosses, and wrong TL translations.
 *   4. Fixes all Tagalog lexical intrusions and morphosyntactic errors across all 15,000 sample sentences:
 *      - Tagalog words inside Cebuano sentences (manghíram, mabilis, palengke, aming, adlaw ng, bulaklak,
 *        marunong, bukas, mabait, kahapon, malamig, kanin, magsasaka, nakilala, aling, gulay, dingding, etc.)
 *      - Kinahanglan + genitive + og -> ang (or linked verbal complement)
 *      - *walà + ni-/mi- -> walà + mo- (or positive past on ni-/mi- headword cards)
 *      - Split verb prefixes (mag/nag + space -> joined)
 *      - Standardizes all 164 ba + 1-syllable pronoun sentences to pronoun + ba (aligning with Unit 5)
 *   5. Re-compresses VOCAB_GZ_B64 into public/index.html.
 *
 * Run next:
 *   node scripts/apply-wolff-accents.mjs
 *   node scripts/sync-wolff-dict-bin.mjs
 *   node scripts/validate-linguistic-qa.mjs
 */

import fs from 'fs';
import zlib from 'zlib';
import { REPLACEMENTS_PART1 } from './data/linguistic-remediation-part1.mjs';
import { REPLACEMENTS_PART2 } from './data/linguistic-remediation-part2.mjs';

const INDEX_HTML_PATH = 'public/index.html';
const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
const match = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!match) {
  throw new Error('Could not find VOCAB_GZ_B64 in public/index.html');
}

const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(match[1], 'base64')).toString('utf8'));
if (vocab.length !== 5000) {
  throw new Error(`Expected 5000 VOCAB cards, got ${vocab.length}`);
}

const stats = {
  replacedCards: 0,
  patchedCards: 0,
  rawPosCleaned: 0,
  kinahanglanFixed: 0,
  walaNiMiFixed: 0,
  splitPrefixesJoined: 0,
  baOrderFixed: 0,
  globalSentencePatches: 0,
};

// ---------------------------------------------------------------------------
// 1. Apply all 132 1-for-1 Replacement Cards
// ---------------------------------------------------------------------------
const ALL_REPLACEMENTS = [...REPLACEMENTS_PART1, ...REPLACEMENTS_PART2];
const replacedRankSet = new Set();

for (const card of ALL_REPLACEMENTS) {
  const rank = card[0];
  if (!Number.isInteger(rank) || rank < 1 || rank > 5000) {
    throw new Error(`Invalid replacement rank: ${rank}`);
  }
  if (replacedRankSet.has(rank)) {
    throw new Error(`Duplicate replacement rank: ${rank}`);
  }
  if (card.length !== 9) {
    throw new Error(`Replacement rank ${rank} has length ${card.length}, expected 9`);
  }
  replacedRankSet.add(rank);
  vocab[rank - 1] = [...card];
  stats.replacedCards++;
}

// ---------------------------------------------------------------------------
// 2. Targeted In-Place Repairs (Minimal Pairs, Hallucinations, Definitions, Sentences)
// ---------------------------------------------------------------------------
// Each entry overrides any subset of: hw (index 1), en (index 4), tl (index 5), s1 (6), s2 (7), s3 (8)
const CARD_PATCHES = {
  // --- Report §6B: 5 Conflated Minimal Pairs (Keep Sense 1 Only) ---
  21: {
    hw: 'walà',
    en: '(v/adv) none / no / did not / without (negates existence or past actions)',
    tl: 'wala / hindi / walang (nagpapahayag ng kawalan o negatibong nakaraang kilos)',
  },
  660: {
    hw: 'basâ',
    en: '(adj/v) wet / damp / soaked / to wet',
    tl: 'basa (ng tubig) / basain',
    s1: 'Basâ ang yútà sa gawas tungod sa kusog nga ulan kagabíi. || The ground outside is wet because of the heavy rain last night. || Basa ang lupa sa labas dahil sa malakas na ulan kagabi.',
  },
  664: {
    hw: 'punô',
    en: '(adj/n) full / filled / tree trunk',
    tl: 'puno / punungkahoy',
  },
  1104: {
    hw: 'túo',
    en: '(v) believe / heed / trust / obey',
    tl: 'paniwala / maniwala / sumunod',
    s2: 'Motúo ko sa ímong gisaad kanákò. || I believe in what you promised me. || Naniniwala ako sa ipinangako mo sa akin.',
    s3: 'Dílì siya motúo sa mga hungihong nga walay pruyba. || She does not believe in rumors without proof. || Hindi siya naniniwala sa mga tsismis na walang patunay.',
  },
  1426: {
    hw: 'pisô',
    en: '(n) chick / young chicken',
    tl: 'sisiw',
    s2: 'Nagtapok ang mga gamay nga pisô tupad sa ílang inahán nga manok. || The little chicks gathered beside their mother hen. || Nagtipon ang maliliit na sisiw sa tabi ng kanilang inahing manok.',
  },

  // --- Report §3: Critical Hallucinations ---
  2422: {
    en: '(v) spoke / delivered a speech / addressed an audience (actor focus, past, root: púlong)',
    tl: 'nagsalita / nagtalumpati',
    s1: 'Namúlong ang mayor sa atubángan sa mga táwo atol sa pista. || The mayor delivered a speech in front of the people during the fiesta. || Nagtalumpati ang alkalde sa harap ng mga tao noong pista.',
    s2: 'Malinawon nga namúlong ang prinsipal báhin sa bag-ong lagdà sa eskweláhan. || The principal spoke calmly about the new school rules. || Mahinahong nagsalita ang punong-guro tungkol sa bagong patakaran ng paaralan.',
    s3: 'Namúlong ang bisitang mamumulong báhin sa pag-amping sa kalikúpan. || The guest speaker delivered a talk about caring for the environment. || Nagtalumpati ang panauhing tagapagsalita tungkol sa pangangalaga sa kalikasan.',
  },
  719: {
    s1: 'Gútom na kaáyo ko, mangadto na ta ug mangáon — káon na ta! || I am so hungry, let us go and eat — let us eat now! || Gutom na gutom na ako, pumunta na tayo at kumain — kain na tayo!',
    s2: 'Gusto ko mokáon og ínit nga sabaw karong ulanon nga adlaw. || I want to eat hot soup on this rainy day. || Gusto kong kumain ng mainit na sabaw ngayong maulang araw.',
    s3: 'Kanus-a man ta mangadto pára magkáon? || When are we going to eat? || Kailan ba tayo pupunta para kumain?',
  },
  5000: {
    s2: 'Gitúnaw níya ang tabléya sa ínit nga túbig aron malútò. || She dissolved the pressed cacao in hot water to cook it. || Tinunaw niya ang tablea sa mainit na tubig para maluto.',
  },
  210: {
    s1: 'Pwéde ko ba mopalit og dúgang nga ságing sa merkádo? || Can I buy more bananas at the market? || Pwede ba akong bumili ng dagdag na saging sa palengke?',
    s3: 'Kinahanglan ba nátò ang dúgang nga mga lingkuránan? || Do we need additional chairs? || Kailangan ba natin ng dagdag na mga upuan?',
  },

  // --- Report §5: Specific Tagalog Interference & Morphosyntax Fixes ---
  101: {
    s3: 'Nahuman na nákò og limpyo ang lamésa. || I have already finished cleaning the table. || Tapos ko nang linisin ang mesa.',
  },
  236: {
    s1: 'Bay, pwéde ko ba manghulam sa ímong gunting kadiyot? || Buddy, can I borrow your scissors for a moment? || Pare, pwede ba akong manghiram ng gunting mo sandali?',
    s3: 'Bay, manglakaw na ba kita padúlong sa merkádo? || Buddy, shall we go to the market now? || Pare, aalis na ba tayo papunta sa palengke?',
  },
  303: {
    s2: 'Gipistihan nílang malipáyon ang adlawng natawhan sa ílang inahan. || They happily celebrated their mother\'s birthday. || Masaya nilang ipinagdiwang ang kaarawan ng kanilang ina.',
  },
  307: {
    s3: 'Ang maong dapit abli na karon sa publiko. || That place is now open to the public. || Ang lugar na iyon ay bukas na ngayon sa publiko.',
  },
  327: {
    s1: 'Nagpangità kami og bag-ong pamaagi aron mopaspas ang trabáho. || We are looking for a new method to make the work faster. || Naghahanap kami ng bagong paraan para bumilis ang trabaho.',
  },
  822: {
    s1: 'Palíhug ihan-ay ang ímong mga libro. || Please arrange your books. || Paki-ayos ang iyong mga libro.',
    s2: 'Kinahanglan nátong han-ayon ang mga lingkuránan. || We need to arrange the chairs. || Kailangan nating ayusin ang mga upuan.',
    s3: 'Palíhog han-áya ang mga pláto sa lamésa. || Please arrange the plates on the table. || Paki-ayos ang mga plato sa lamesa.',
  },
  930: {
    s3: 'Daghang lángaw sa merkádo tungod sa mga isdà. || There are many houseflies at the market because of the fish. || Maraming langaw sa palengke dahil sa mga isda.',
  },
  1001: {
    s1: 'Palíhug itáas ang ímong kamot kon náa kay pangutána. || Please raise your hand if you have a question. || Pakitaas ang kamay mo kung may tanong ka.',
  },
  1066: {
    s3: 'Adúna bay abli nga opisína sa munisipyo karon? || Is there an open office at the municipal building today? || May bukas bang opisina sa munisipyo ngayon?',
  },
  1341: {
    s3: 'Gitahod námò ang tambag sa mga katigulángan sa ámong baryo. || We respect the advice of the elders in our village. || Iginagalang namin ang payo ng mga nakatatanda sa aming nayon.',
  },
  1901: {
    s1: 'Nakahímò ko og lamían nga cake pára sa adlawng natawhan. || I was able to make a delicious cake for the birthday. || Nakagawa ako ng masarap na cake para sa kaarawan.',
  },
  1908: {
    s2: 'Nangandam kami pára sa selebrasyon sa adlawng natawhan ni Lóla. || We are preparing for grandma\'s birthday celebration. || Naghahanda kami para sa pagdiriwang ng kaarawan ni lola.',
  },
  2737: {
    s2: 'Nibisíta ang íyang igsóon ug nidiretso sa prisohan aron paghátag og pagkáon. || His sibling visited and went straight to the prison to bring food. || Bumisita ang kanyang kapatid at dumiretso sa kulungan upang magdala ng pagkain.',
  },
  3276: {
    s2: 'Nagsaúlog ang tibuok pamilya sa adlawng natawhan ni Lóla. || The whole family celebrated Grandma\'s birthday. || Nagdiwang ang buong pamilya sa kaarawan ni Lola.',
  },
  3913: {
    s1: 'Ang íyang kaisípan abli sa bag-ong idéya. || His mind is open to new ideas. || Ang kanyang kaisipan ay bukas sa mga bagong ideya.',
  },
  4037: {
    s2: 'Maláyà ang mga búlak kung dílì nímo tubígan. || The flowers will wilt if you do not water them. || Malalanta ang mga bulaklak kung hindi mo didiligan.',
  },
  4418: {
    s3: 'Nibisíta ang ákong pamilya sa ámong lóla sa probinsya. || My family visited our grandmother in the province. || Bumisita ang aking pamilya sa aming lola sa probinsiya.',
  },
  4750: {
    s1: 'Nagkusmod ang bátà kay walà siya paliti og duláan. || The child is pouting and frowning because he wasn\'t bought a toy. || Nakasimangot ang bata dahil hindi siya ibinili ng laruan.',
  },
  4983: {
    s2: 'Antígo siya manahì og kaugalíngon níyang sinínà. || She knows how to sew her own clothes. || Marunong siyang manahi ng sarili niyang damit.',
    s3: 'Mahímò ba nímong tahíon kining gisì sa ákong paborítong bag? || Can you sew this tear in my favorite bag? || Maaari mo bang tahiin ang punit sa paborito kong bag?',
  },

  // --- Deep-Audit Severe Hallucinations & Wolff-Sense Mismatches ---
  598: {
    s1: 'Milíto si Tátay og duha ka sáko nga mais sa merkádo pára sa pamilya. || Father bought two sacks of corn at the market for the family. || Bumili si Tatay ng dalawang sakong mais sa palengke para sa pamilya.',
    s2: 'Maglíto kita og bugas sa lungsod sa dílì pa moabot ang bagyo. || Let us buy rice in town before the typhoon arrives. || Bumili tayo ng bigas sa bayan bago dumating ang bagyo.',
    s3: 'Kinahanglan nákong molíto og mais pára sa ákong mga manok. || I need to buy corn for my chickens. || Kailangan kong bumili ng mais para sa aking mga manok.',
  },
  675: {
    s1: 'Nabuak ang tumoy sa ákong lápis samtang nagdibuho ko sa kláse. || The tip of my pencil broke while I was drawing in class. || Naputol ang dulo ng aking lapis habang gumuguhit ako sa klase.',
    s2: 'Gipahulam níya ang íyang bag-ong lápis sa íyang klasmeyt. || She lent her new pencil to her classmate. || Ipinahiram niya ang kanyang bagong lapis sa kanyang kaklase.',
  },
  704: {
    s1: 'Idápat ang limpyo nga panapton sa ímong agtang kon init ang ímong láwas. || Press a clean cloth onto your forehead if your body feels hot. || Ilapat ang malinis na tela sa iyong noo kung mainit ang iyong katawan.',
    s2: 'Gidápat ni Nánay ang dahon sa tambal sa samad sa bátà. || Mother applied the medicinal leaf onto the child\'s wound. || Inilapat ni Nanay ang dahong gamot sa sugat ng bata.',
    s3: 'Nagdápat ang mananambal og lana sa sakit nga abága ni Lólo. || The healer applied oil directly onto Grandfather\'s aching shoulder. || Naglapat ang manggagamot ng langis sa masakit na balikat ni Lolo.',
  },
  761: {
    en: '(n) cow / cattle / beef',
    tl: 'baka (hayop / karne)',
    s2: 'Nag-inom og preskong gátas sa báka ang mga bátà matag buntag. || The children drink fresh cow\'s milk every morning. || Umiinom ng sariwang gatas ng baka ang mga bata tuwing umaga.',
    s3: 'Naglútò si Nánay og lamì nga nilat-ang báka pára sa paniudto. || Mother cooked delicious boiled beef soup for lunch. || Nagluto si Nanay ng masarap na nilagang baka para sa tanghalian.',
  },
  904: {
    en: '(n/v) office / workplace / bureau / to make or do for',
    tl: 'opisina / tanggapan / gagawan',
  },
  1090: {
    hw: 'mabasâ',
    en: '(v) can get wet / will get wet (potential, object focus, root: basâ)',
    tl: 'mababasa / mabasa (ng tubig)',
  },
  1284: {
    s1: 'Giduaw sa mga turista ang karáang palasyo sa sentro sa syudad. || Tourists visited the historic palace in the center of the city. || Binisita ng mga turista ang lumang palasyo sa gitna ng lungsod.',
    s2: 'Dakò ug matahom kaáyo ang palasyo nga gihulagway sa sugilánon. || The palace described in the story is very grand and beautiful. || Malaki at napakaganda ng palasyong inilarawan sa kuwento.',
  },
  1641: {
    en: '(adj) important / essential / significant (derived adjective, root: hinungdan)',
  },
  1667: {
    en: '(n) boyfriend / girlfriend / sweetheart / romantic partner',
    tl: 'kasintahan / nobyo / nobya',
    s1: 'Gihatágan níya og búlak ang íyang úyab sa Adlaw sa mga Kasingkasing. || He gave flowers to his sweetheart on Valentine\'s Day. || Binigyan niya ng bulaklak ang kanyang kasintahan noong Araw ng mga Puso.',
    s2: 'Walà pa kahibalo ang íyang ginikánan nga náa na siyay úyab. || His parents don\'t know yet that he already has a girlfriend. || Hindi pa alam ng kanyang mga magulang na may kasintahan na siya.',
  },
  1786: {
    en: '(n) war / battle / armed conflict',
    tl: 'digmaan / giyera',
  },
  1909: {
    en: '(n) money / currency / wealth',
    tl: 'pera / salapi',
    s2: 'Kúlang ang ákong sápì pára ipalit og sapátos. || My money is not enough to buy shoes. || Kulang ang aking pera para ipambili ng sapatos.',
  },
  1912: {
    en: '(n/v) suggestion / proposal / to suggest',
  },
  1921: {
    en: '(adj) free / independent / liberated (derived adjective, root: gawas)',
  },
  2014: {
    en: '(n) age / years of age (derived noun, root: túig)',
  },
  2065: {
    en: '(n/adj) middle / center / half (linked form of \'tungà + -ng\', e.g., \'tungang gabíi\' = midnight)',
  },
  2134: {
    en: '(n) violation / transgression / offense / wrongdoing (abstract noun, root: lapas)',
  },
  2326: {
    en: '(adj/n) calm / peaceful / tranquil / clear (of water)',
  },
  2368: {
    en: '(n) this thing / that thing / that matter (definite form of \'butang\')',
    tl: 'bagay na ito / bagay na iyon',
    s1: 'Dílì nátò kalimtan kanang butánga kay importante kini sa pamilya. || Let us not forget that matter because it is important to the family. || Huwag nating kalimutan ang bagay na iyon dahil mahalaga ito sa pamilya.',
    s2: 'Unsa man diay kanang butánga nga gikuptan nímo? || What is that thing you are holding? || Ano ba ang bagay na iyon na hawak mo?',
    s3: 'Nakahinumdom ka pa ba niánang butánga nga átong gihisgutan? || Do you still remember that matter we discussed? || Naaalala mo pa ba ang bagay na iyon na pinag-usapan natin?',
  },
  2413: {
    en: '(v) is angry / is annoyed / got irritated (progressive / completed, actor focus)',
  },
  2432: {
    en: '(n) progress / advancement / growth / prosperity (verbal noun)',
  },
  2483: {
    en: '(adj) strong / sturdy / durable / solid (linked form of \'lig-on + -ng\')',
    s3: 'Kinahanglan nátò ang lig-ong písì pára sa dúyan. || We need a strong rope for the hammock. || Kailangan natin ng matibay na lubid para sa duyan.',
  },
  2516: {
    en: '(v) is holding / holds / possesses (progressive / completed, actor focus)',
  },
  2723: {
    en: '(v) will translate into English / to speak in English (future / infinitive, object focus)',
    tl: 'isalin sa Ingles / sabihin sa Ingles',
    s1: 'Iningleson námò ang sulat aron masabtan sa bisitang gíkan sa gawas. || We will translate the letter into English so the visitor from abroad can understand it. || Isasalin namin sa Ingles ang sulat upang maintindihan ng bisitang mula sa ibang bansa.',
    s2: 'Lisod iningleson ang uban nga mga karáang panultihon sa Binisayà. || Some old Visayan proverbs are hard to translate into English. || Mahirap isalin sa Ingles ang ilang lumang salawikain sa Bisaya.',
    s3: 'Ayaw lang iningleson ang átong istorya aron makasabot si Lóla. || Please do not speak our conversation in English so Grandmother can understand. || Huwag mo na lang sabihin sa Ingles ang usapan natin para maintindihan ni Lola.',
  },
  2864: {
    en: '(n) connection / relevance / involvement (abstract noun, root: lábot)',
  },
  2887: {
    en: '(v) can manage / can handle / can afford / can endure (potential, object focus)',
  },
  3013: {
    s1: 'Nagpabugnaw si Lóla og túbig sa lapad nga panay sa kusína. || Grandmother cooled water in a shallow earthenware bowl in the kitchen. || Nagpalamig si Lola ng tubig sa mababaw na banga sa kusina.',
    s2: 'Hinímò sa yútà nga kulonon ang karáang panay nga gigámit sa baryo. || The traditional shallow vessel used in the village is made of clay. || Gawa sa luwad ang lumang mababaw na palayok na ginagamit sa baryo.',
    s3: 'Ibutang ang túbig sa sulod sa panay. || Put the water inside the clay vessel. || Ilagay ang tubig sa loob ng banga.',
  },
  3092: {
    s1: 'Gikahadlokan sa mga lumolupyò ang banyágà nga kawatan sa lungsod. || The residents feared the wicked thief in town. || Kinatakutan ng mga residente ang tampalasang magnanakaw sa bayan.',
    s2: 'Nasakpan sa mga pulis ang banyágà nga nagpangilad sa mga tigúlang. || The police caught the scoundrel who was scamming the elderly. || Nahuli ng mga pulis ang salbaheng nanloloko sa mga matatanda.',
  },
  3111: {
    en: '(v) was included / included (past / completed, object focus)',
  },
  3388: {
    en: '(v/n) envy / jealousy / be envious',
    tl: 'inggit / panibugho',
    s1: 'Ayaw pagtanom og áwà sa ímong kasingkásing kon molampos ang uban. || Do not harbor envy in your heart when others succeed. || Huwag kang magtanim ng inggit sa iyong puso kapag nagtagumpay ang iba.',
    s2: 'Ang áwà makagubà sa maáyong panaghigálaay sa mga silíngan. || Jealousy can destroy good friendships among neighbors. || Ang inggit ay nakasisira ng mabuting pagkakaibigan ng magkakapitbahay.',
    s3: 'Walà siyay gibáting áwà; nalípay hinúon siya sa kalampúsan sa íyang igsóon. || She felt no envy; instead she was happy for her sibling\'s success. || Wala siyang naramdamang inggit; natuwa pa nga siya sa tagumpay ng kanyang kapatid.',
  },
  3448: {
    en: '(n) importance / significance (abstract noun, root: hinungdan)',
  },
  3529: {
    en: '(n) act of reminiscing / remembering fondly / longing for (verbal noun)',
  },
  3540: {
    en: '(n) eradication / removal / abolition / elimination (verbal noun)',
  },
  3709: {
    en: '(v) shrank / shriveled / curled up (past / completed, actor focus, root: kuyos)',
  },
  3781: {
    hw: 'butó',
    en: '(v/n) explode / burst / pop / bang / blast',
    tl: 'putok / pumutok / pagsabog',
    s1: 'Kalit lang nibutó ang ligid sa bisikléta samtang nagdágan kami. || The bicycle tire suddenly burst while we were riding. || Biglang pumutok ang gulong ng bisikleta habang tumatakbo kami.',
    s2: 'Kusog ang butó sa pabuto sa gabíi sa Bag-ong Túig. || The bang of the firecrackers is loud on New Year\'s Eve. || Malakas ang putok ng paputok sa gabi ng Bagong Taon.',
    s3: 'Nakurat ang mga bátà dihang nibutó ang dakong lobo. || The children were startled when the big balloon popped. || Nagulat ang mga bata nang pumutok ang malaking lobo.',
  },
  4020: {
    en: '(v/adj) deadly / fatal / can kill (potential causative, root: patay)',
  },
  4025: {
    en: '(n/adj) sinner / sinful / capable of committing a sin (root: salà)',
  },
  4295: {
    tl: 'sebo / taba ng baka',
    s1: 'Gikúhà níya ang sibo sa báka pára sa sabaw. || He took the beef fat for the soup. || Kinuha niya ang taba ng baka para sa sabaw.',
    s2: 'Lamì ang sabaw nga náay sibo sa báka. || The soup with beef fat is delicious. || Masarap ang sabaw na may taba ng baka.',
    s3: 'Gisagol sa ákong lóla ang sibo sa báka sa nilat-an. || My grandmother mixed the beef fat into the boiled beef soup. || Hinalo ng lola ko ang taba ng baka sa nilaga.',
  },
  4331: {
    en: '(v) will be allowed / will be permitted / to permit (future / infinitive, location / recipient focus)',
  },
  4348: {
    en: '(v) will be discussed / to talk about / to converse with (future / infinitive, location / recipient focus)',
  },
  4372: {
    s1: 'Lúya kaáyo ang ákong láwas karon kay walà ko makatúlog og tárong kagabíi. || My body feels very weak today because I was not able to sleep properly last night. || Nanghihina ang aking katawan ngayon dahil hindi ako nakatulog nang maayos kagabi.',
    s2: 'Naglúya ang mga tanom sa tugkaran tungod sa taas nga hulaw. || The plants in the yard grew weak because of the long dry spell. || Nanghina ang mga halaman sa bakuran dahil sa mahabang tagtuyot.',
    s3: 'Kaon og maáyo ug inom og túbig aron dílì ka lúya sa trabáho. || Eat well and drink water so you will not feel weak at work. || Kumain nang mabuti at uminom ng tubig upang hindi ka manghina sa trabaho.',
  },
  4455: {
    en: '(n) shooting / gunfire / act of shooting (verbal noun)',
  },
  4570: {
    hw: 'tahong',
    en: '(n) green mussel / edible marine mussel',
    tl: 'tahong',
    s1: 'Naglútò si Máma og sabaw sa tahong nga may luy-a. || Mom cooked mussel soup with ginger. || Nagluto si Mama ng sabaw ng tahong na may luya.',
    s2: 'Gihugasan og maáyo ang mga kabhang sa tahong. || The mussel shells were washed thoroughly. || Hinugasan nang mabuti ang mga kabibe ng tahong.',
    s3: 'Baráto ug lamì kaáyo ang tahong sa merkádo. || Mussels at the market are affordable and very tasty. || Mura at napakasarap ng tahong sa palengke.',
  },
  4860: {
    en: '(n) treatment / manner of treating someone (verbal noun, root: tráto)',
    s1: 'Nindot kaáyo ang ílang pagtráto sa usag-usa human sa dúgay nga katuígan. || Their treatment of each other is wonderful after all these years. || Napakaganda ng kanilang pagtrato sa isa\'t isa pagkatapos ng mahabang taon.',
    s2: 'Gipakítà níya ang íyang maáyong pagtráto sa mga bisíta pinaági sa pag-abiabi kaníla. || He showed his kind treatment of the guests by welcoming them warmly. || Ipinakita niya ang kanyang mabuting pagtrato sa mga bisita sa pamamagitan ng mainit na pagtanggap.',
  },
  4866: {
    s1: 'Paghímò og tul-id nga bágis sa papel gámit ang ruler ug lápis. || Draw a straight line on the paper using a ruler and pencil. || Gumuhit ng tuwid na guhit sa papel gamit ang ruler at lapis.',
    s2: 'Ayaw pag-bágis sa bungbong kay bag-o pa kining gipintálan. || Do not make marks on the wall because it was just painted. || Huwag kang gumuhit sa dingding dahil bagong pintura pa ito.',
    s3: 'Bágis kaáyo siya manulti kon masukò na siya. || He speaks very recklessly without decorum when he gets angry. || Walang pakundangan siyang magsalita kapag nagagalit na siya.',
  },
  4928: {
    en: '(v) will urinate / to pee (future / infinitive, actor focus, root: íhì)',
  },

  // --- Wrong TL Definitions, Awkward Auto-Morph EN, Offensive Terms, & Semi-Contaminated Cards ---
  469: {
    en: '(v/adj) can / able to / capable',
  },
  541: {
    s2: 'Nawad-an og kuryente mao nang gipasiga námò ang sugà nga de-baterya. || We lost power so we turned on the battery-powered lamp. || Nawalan ng kuryente kaya binuksan namin ang ilaw na de-baterya.',
  },
  859: {
    s1: 'Gibílang nákò siya nga sáma sa ákong igsóon. || I consider him like my own brother. || Itinuturing ko siyang parang kapatid ko.',
    s2: 'Ayaw ibílang og binúang ang ákong seryóso nga istorya. || Don\'t treat my serious story as a joke. || Huwag mong ituring na biro ang seryoso kong kuwento.',
    s3: 'Gibílang nákò ikaw nga suod nga higála sa tanang panahon. || I consider you a close friend at all times. || Itinuturing kitang matalik na kaibigan sa lahat ng pagkakataon.',
  },
  892: {
    en: '(n) palm branch / coconut frond',
    tl: 'sanga ng palma / palapa ng niyog',
    s1: 'Gigámit níla ang ráma sa lubi pára himóong silhig. || They used the coconut palm branch to make a broom. || Ginamit nila ang palapa ng niyog para gawing walis.',
  },
  895: {
    en: '(v/n) prepare a meal / cook',
  },
  934: {
    en: '(n) nito vine (climbing fern used in weaving baskets and crafts)',
    tl: 'nito (baging na panghabi)',
  },
  1011: {
    en: '(n) river / stream',
  },
  1111: {
    tl: 'lalaki',
  },
  1138: {
    tl: 'lahi / angkan / kamag-anak',
  },
  1140: {
    en: '(n) novel',
    s1: 'Nahuman nákò og bása ang nobéla kagabíi. || I finished reading the novel last night. || Natapos ko nang basahin ang nobela kagabi.',
  },
  1162: {
    en: '(adj) deep / profound',
    s2: 'Naggámit siya og mga lawom nga púlong sa íyang sinulat. || He uses profound words in his writing. || Gumagamit siya ng malalalim na salita sa kanyang isinulat.',
  },
  1166: {
    s1: 'Pil-a og tárong ang ímong mga sinínà. || Fold your clothes properly. || Itupi nang maayos ang iyong mga damit.',
    s3: 'Pil-a og maáyo ang mga hábol human nímo gamíta. || Fold the blankets neatly after you use them. || Itupi nang mabuti ang mga kumot pagkatapos mong gamitin.',
  },
  1285: {
    en: '(v) is aware of / knows / learned about (stative / past)',
  },
  1442: {
    en: '(n/v) match / pair / opponent / to pair off or match up',
    tl: 'pares / katapat / pagpapares',
    s1: 'Maáyo kaáyo ang párang sa duha ka magdudulà sa final sa basketbol. || The matchup between the two players in the basketball final was great. || Napakaganda ng pagtatapat ng dalawang manlalaro sa finals ng basketbol.',
    s3: 'Gipárang sa maestro ang mga estudyante pára sa debate sa kláse. || The teacher paired off the students for the class debate. || Pinagpares ng guro ang mga estudyante para sa debate sa klase.',
  },
  1445: {
    tl: 'guya / batang kambing / batang hayop',
    s1: 'Ang nating kanding nagdúlà sa kaumahan. || The young goat is playing in the fields. || Ang batang kambing ay naglalaro sa bukirin.',
    s2: 'Gipakáon níya ang nating báka sa sibsibánan. || He fed the calf in the pasture. || Pinakain niya ang guya sa pastulan.',
    s3: 'Ngánong nagdagan man ang nating kanding? || Why is the young goat running? || Bakit tumatakbo ang batang kambing?',
  },
  1535: {
    tl: 'kulay / tina',
  },
  1547: {
    en: '(n) shovel / spade',
    tl: 'pala (kasangkapan sa paghuhukay)',
    s2: 'Nagpalit si Tátay og bag-ong pála pára sa pagkalot og kanal. || Father bought a new shovel for digging a drainage ditch. || Bumili si Tatay ng bagong pala para sa paghuhukay ng kanal.',
  },
  1560: {
    en: '(n) Cantonese / Chinese person (historically from Macau)',
    tl: 'Tsino / Intsik',
  },
  1566: {
    en: '(n) years / decades (collective noun, root: túig)',
  },
  1569: {
    en: '(v) can be included / will be included (potential, object focus)',
  },
  1628: {
    en: '(n/adj) size / bigness / how big! (abstract / exclamatory form)',
  },
  1635: {
    en: '(n) sequence / order / succession (abstract verbal noun)',
  },
  1680: {
    en: '(v) was approved / was endorsed (past / completed, recipient focus)',
  },
  1681: {
    en: '(n) captain (colloquial short form of \'kapitan\')',
    tl: 'kapitan',
    s3: 'Si Tan ang nangulo sa míting sa barangay karong adláwa. || Captain led the barangay meeting today. || Si Kapitan ang nanguna sa pulong ng barangay ngayong araw.',
  },
  1867: {
    en: '(v) fill a hole or hollow up to the top / plug up',
    tl: 'punuan / tabunan / takpan ang butas',
    s1: 'Boníhi ang mga buslot sa bungbong aron dílì masudlan og túbig. || Fill up the holes in the wall so water will not get in. || Tabunan mo ang mga butas sa pader upang hindi mapasukan ng tubig.',
    s2: 'Giboníhan sa panday og semento ang dakong buslot sa dalan. || The carpenter filled the big hole in the road with cement. || Tinabunan ng karpintero ng semento ang malaking butas sa daan.',
    s3: 'Boníhi ang buslot sa semento aron dílì kini motúlò. || Fill the hole in the cement so it will not leak. || Punuan mo ang butas sa semento para hindi ito tumulo.',
  },
  1870: {
    s1: 'Ayaw ikák ang pusil kon walay rason. || Do not cock the gun without reason. || Huwag mong ikasa ang baril kung walang dahilan.',
    s3: 'Ayaw pag-kák sa pusil kon náay táwo sa duol. || Do not cock the gun if there are people nearby. || Huwag mong ikasa ang baril kung may tao sa malapit.',
  },
  1927: {
    en: '(adj) correct / right / exact (linked form of \'sakto + -ng\')',
    tl: 'tamang / eksaktong',
    s2: 'Siguróha nga makahátag ka og saktong tubag sa eksaminasyon. || Make sure you can give the correct answer on the exam. || Siguraduhin mong makapagbibigay ka ng tamang sagot sa pagsusulit.',
    s3: 'Nangítà mi og saktong impormasyon sa librarya. || We are looking for accurate information at the library. || Naghahanap kami ng tamang impormasyon sa aklatan.',
  },
  2005: {
    en: '(v) is aware of / knows / learned about (stative / past)',
  },
  2018: {
    en: '(n) smoke / fumes',
  },
  2083: {
    en: '(pron) theirs / their (colloquial variant of \'ila\')',
  },
  2086: {
    en: '(n) nipa or palm-thatch shelter / shed',
    tl: 'kubol / silungan',
    s2: 'Nagtúkod sila og gamay nga káyang duol sa basakan. || They built a small nipa shed near the rice field. || Nagtayo sila ng maliit na kubol malapit sa palayan.',
  },
  2148: {
    en: '(adv) already done / finished (colloquial contraction of \'human na\')',
    tl: 'tapos na (pinaikling \'human na\')',
    s1: 'Mána ko og lútò sa panihápon búsà makakáon na kita. || I am already done cooking dinner so we can eat now. || Tapos na akong magluto ng hapunan kaya makakakain na tayo.',
    s2: 'Mána ba ang ímong trabáho aron makapahúway ka na? || Is your work already done so you can rest now? || Tapos na ba ang iyong trabaho para makapagpahinga ka na?',
    s3: 'Mána ba ang ímong mga buluhaton pára sa eskweláhan? || Are your tasks for school already finished? || Tapos na ba ang iyong mga gawain para sa paaralan?',
  },
  2375: {
    en: '(v) was gladdened by / rejoiced over / was happy about (past, object focus)',
  },
  2382: {
    en: '(n/adj) Chinese language / Chinese-style',
    tl: 'wikang Tsino / parang Tsino',
  },
  2527: {
    tl: 'trending / patok / sikat',
    s2: 'Nahitabò nga trending ang ílang video sa social media. || It happened that their video became trending on social media. || Nangyari na nag-trending ang kanilang video sa social media.',
  },
  2563: {
    en: '(n) health / robustness / vitality (abstract noun)',
  },
  2596: {
    s1: 'Gusto siya nga moánib sa átong grúpo. || He wants to join our group. || Gusto niyang umanib sa grupo natin.',
    s2: 'Dílì siya ganáhan nga moánib sa ílang partído. || He does not want to align with their party. || Hindi niya gustong sumapi sa partido nila.',
    s3: 'Gusto siya nga moánib sa átong organisasyon. || He wants to join our organization. || Gusto niyang umanib sa ating organisasyon.',
  },
  2610: {
    en: '(n) Chinese person / Chinese',
    tl: 'Tsino / Intsik',
  },
  2613: {
    en: '(n) humility / lowness / lowliness (abstract noun)',
  },
  2721: {
    en: '(n) Chinese person / Chinese',
    tl: 'Tsino / Intsik',
  },
  2858: {
    tl: 'dalawampu',
  },
  2865: {
    en: '(n) width / vastness / expanse (abstract noun)',
  },
  2914: {
    tl: 'magpatuloy / tuloy-tuloy / palagi',
  },
  2943: {
    tl: 'tama ng baril / sugat sa baril',
  },
  2983: {
    tl: 'niyugan',
  },
  3007: {
    tl: 'tsansa / pagkakataon / posibilidad',
    s3: 'Adúna pa bay tsansa nga makapasar ko sa exam? || Is there still a chance that I will pass the exam? || May pagkakataon pa ba na makapasa ako sa pagsusulit?',
  },
  3021: {
    en: '(v) was issued / issued (past / completed, object focus)',
    tl: 'inilabas / inisyu',
    s2: 'Gi-isyu sa opisína ang bag-ong ID sa mga empleyado. || The office issued the new IDs to the employees. || Inisyu ng opisina ang bagong ID ng mga empleyado.',
    s3: 'Unsa man ang bag-ong pahibalo nga gi-isyu sa opisína? || What is the new announcement that was issued by the office? || Ano ang bagong anunsyong inilabas ng opisina?',
  },
  3060: {
    en: '(v) pour out / empty liquid',
    s1: 'Ibóboy ang túbig sa balde ngadto sa kanal. || Pour the water from the bucket into the canal. || Ibuhos mo ang tubig mula sa timba sa kanal.',
    s2: 'Ayaw ibóboy ang ínit nga sabaw sa ímong kamot. || Don\'t pour the hot soup on your hand. || Huwag mong ibuhos ang mainit na sabaw sa iyong kamay.',
    s3: 'Ayaw pagbóboy og túbig sa salog. || Do not pour water on the floor. || Huwag kang magbuhos ng tubig sa sahig.',
  },
  3065: {
    tl: 'ina-inahan / madrasta',
    s3: 'Buótan kaáyo ang ákong ina-ína kanákò. || My stepmother is very kind to me. || Napakabait ng aking ina-inahan sa akin.',
  },
  3074: {
    en: '(n) view / viewpoint / perspective / outlook',
  },
  3110: {
    en: '(v) was urged / was encouraged / was invited (past / completed, object focus)',
  },
  3129: {
    en: '(v) was cherished / was loved dearly (past / completed, object focus)',
  },
  3139: {
    en: '(v) was offered / offered (past / completed, object focus)',
  },
  3173: {
    en: '(n/adj) height / length / how tall! (abstract / exclamatory form)',
  },
  3207: {
    hw: 'áda',
    en: '(n) fairy / enchanted forest maiden',
    tl: 'diwata / engkantada',
    s2: 'Sa karáang sugilánon, ang áda nagbantay sa mga káhoy ug tubod. || In the old tale, the fairy watches over the trees and springs. || Sa lumang kuwento, binabantayan ng diwata ang mga puno at bukal.',
    s3: 'Matahom ug malumo ang áda nga bida sa istorya nga ákong gibása. || The fairy protagonist in the story I read is lovely and gentle. || Maganda at malumanay ang diwatang bida sa kuwentong binasa ko.',
  },
  3294: {
    en: '(v) felt sorry for / pitied / took pity on (past / stative)',
  },
  3328: {
    tl: 'seremonya',
  },
  3425: {
    en: '(v) was revealed / was confessed / was disclosed (past / completed, object focus)',
  },
  3446: {
    en: '(n) orderliness / neatness / smoothness (abstract noun)',
  },
  3476: {
    s1: 'Ayaw mo mag-áway kay dílì na maáyo. || Don\'t fight because that is not good. || Huwag kayong mag-away dahil hindi iyan mabuti.',
  },
  3568: {
    en: '(adj/n) humble / modest / one who humbles oneself (root: ubos)',
  },
  3598: {
    en: '(n/prep) enemy / opponent / against',
  },
  3610: {
    s2: 'Kini ang kinúha níyang bag gíkan sa lamésa. || This is the bag he took from the table. || Ito ang bag na kinuha niya mula sa mesa.',
  },
  3655: {
    s3: 'Ayaw pag-úa sa kláse kay mairita ang ímong mga klasmeyt. || Don\'t be over the top in class or your classmates will get annoyed. || Huwag kang mag-OA sa klase dahil maiirita ang mga kaklase mo.',
  },
  3679: {
    s1: 'Nangahúlog ang mga mangga kay gipang-ukayan sa mga kabog kagabíi. || The mangoes fell because fruit bats foraged on them last night. || Nalaglag ang mga mangga dahil kinagat-kagat ng mga kabog kagabi.',
  },
  3690: {
    tl: 'mandayuhan / lumipat ng tirahan',
    s1: 'Desisyon sa ílang pamilya ang paglálin padúlong sa láing probinsya. || Their family\'s decision is to relocate to another province. || Desisyon ng kanilang pamilya ang lumipat sa ibang probinsya.',
    s2: 'Daghan ang milálin sa syudad tungod sa kahigayónan sa trabáho. || Many people relocated to the city due to job opportunities. || Marami ang lumipat ng tirahan sa lungsod dahil sa oportunidad sa trabaho.',
    s3: 'Nagpláno sila nga molálin sa láing násod. || They are planning to emigrate to another country. || Nagpaplano silang lumipat sa ibang bansa.',
  },
  3716: {
    en: '(n) full moon / phase of becoming a full moon (verbal noun, root: takdol)',
    s1: 'Gihulat námò ang pagtakdol sa búwan aron mangisdà. || We waited for the full moon so we could go fishing. || Hinintay namin ang pagkabilog ng buwan upang mangisda.',
  },
  3721: {
    en: '(n) smoking pipe / cigarette holder',
    tl: 'pipa / kuwako',
    s2: 'Gihinlóan ni Lólo ang íyang karáang pípay human sa panihápon. || Grandpa cleaned his old smoking pipe after dinner. || Nilinis ni Lolo ang kanyang lumang pipa pagkatapos ng hapunan.',
    s3: 'Gipangítà ni Lólo ang íyang pípay sa iláwom sa sofa. || Grandpa is looking for his pipe under the sofa. || Hinahanap ni Lolo ang kanyang pipa sa ilalim ng sofa.',
  },
  3724: {
    en: '(n) rule / regulation / menstruation',
  },
  3728: {
    tl: 'oras / pahinga / time-out',
  },
  3731: {
    tl: 'itutok / tutukan',
    s2: 'Ayaw itíon ang armas sa táwo. || Don\'t point the weapon at people. || Huwag mong itutok ang armas sa tao.',
    s3: 'Ayaw itíon ang ímong tudlò sa mga tigúlang. || Do not point your finger at the elders. || Huwag mong itutok ang iyong daliri sa mga matatanda.',
  },
  3794: {
    en: '(n) female vendor / shopkeeper',
  },
  3829: {
    en: '(v/adj) felt nervous / anxious / startled (experiencer focus, past)',
  },
  3846: {
    en: '(v) was woken up / woke up (past / completed, object focus)',
  },
  3852: {
    en: '(v) was obeyed / was respected / was followed (past / completed, object focus)',
    s1: 'Gitamod sa mga trabahante ang bag-ong lagdà sa opisína. || The new office rule was obeyed by the workers. || Sinunod ng mga manggagawa ang bagong patakaran sa opisina.',
    s2: 'Gitamod pag-áyo sa mga bátà ang tambag sa ílang apohan. || The advice of their grandparent was deeply respected by the children. || Sinunod nang mabuti ng mga bata ang payo ng kanilang lolo at lola.',
  },
  3914: {
    en: '(n) strength / might / intensity (abstract noun, root: kusog)',
  },
  3958: {
    tl: 'lamang-ugat / bungang-ugat',
    s2: 'Nagdala si Nánay og lain-láing kláse sa lagutmon gíkan sa búkid. || Mother brought different kinds of root crops from the mountain. || Nagdala si Nanay ng iba\'t ibang uri ng lamang-ugat mula sa bukid.',
    s3: 'Nagdala si Nánay og lagutmon gíkan sa merkádo. || Mother brought root crops from the market. || Nagdala si Nanay ng lamang-ugat mula sa palengke.',
  },
  4007: {
    en: '(adj) soft / gentle / slow / quiet (stative adjective)',
  },
  4010: {
    en: '(v) will remember / recalls (potential, actor / experiencer focus)',
  },
  4051: {
    en: '(adj) loving / affectionate / caring (characterizing adjective)',
    s2: 'Gihatágan siya og búlak sa íyang mapinanggaon nga bána. || She was given flowers by her loving husband. || Binigyan siya ng bulaklak ng kanyang mapagmahal na asawa.',
  },
  4136: {
    en: '(v) remembered / recalled (past potential, actor / experiencer focus)',
  },
  4254: {
    en: '(n) mutual assistance / cooperation / helping one another (verbal noun)',
  },
  4360: {
    en: '(adv) occasionally / rarely / once in a while',
  },
  4638: {
    en: '(v) to be included / will be included (future / infinitive, conveyance / object focus)',
  },
  4664: {
    en: '(n) singing / act of singing (verbal noun)',
    s3: 'Nindot ang pagkanta sa koro atol sa mísa sa buntag. || The choir\'s singing during morning mass was beautiful. || Maganda ang pag-awit ng koro noong misa sa umaga.',
  },
  4756: {
    en: '(v) was poisoned / suffered poisoning (past potential / completed)',
  },
  4804: {
    en: '(adj) abnormal / unusual / irregular',
  },
  4846: {
    en: '(n) client / customer',
  },
  4849: {
    s2: 'Nabukog ko sa gamay nga tul-an sa isdà sa ákong tutunlan. || A small fish bone got stuck in my throat. || Natinik ako ng maliit na tinik ng isda sa aking lalamunan.',
  },
  4858: {
    en: '(n/v) block / barrier / obstructing (linked form of Cebuano \'ali\')',
    tl: 'harang / nakaharang',
    s3: 'Gikuha níla ang dakong bato nga áling sa agiánan sa mga sakyanan. || They removed the big boulder blocking the vehicles\' path. || Inalis nila ang malaking batong nakaharang sa daanan ng mga sasakyan.',
  },
  4872: {
    en: '(v/adj) shatter / smash / broken into pieces',
    tl: 'basag / mabasag / durugin',
    s3: 'Nagbuong ang pláto nga nahúlog gíkan sa lamésa. || The plate that fell from the table shattered. || Nabasag ang platong nahulog mula sa mesa.',
  },
  4875: {
    s3: 'Ngáno man nga síge man ka og dik-a sa mga báboy? || Why do you keep calling the pigs? || Bakit ka laging tumatawag sa mga baboy?',
  },
  4878: {
    tl: 'permanente',
  },
  4885: {
    en: '(v) was forced / was coerced / was assaulted (past / completed, object focus)',
  },
  4888: {
    en: '(adj) provincial / at the provincial level',
    tl: 'panlalawigan / probinsyal',
  },
  4930: {
    en: '(n) abundance / plenty (abstract noun)',
    tl: 'kasaganaan',
  },
  4932: {
    en: '(v) sat down / squatted (past / completed, actor focus)',
  },
  4934: {
    en: '(n) groupmate / fellow member of a group',
    tl: 'kagrupo / kasamahan sa grupo',
  },
  4944: {
    en: '(adj) intriguing / fascinating',
    tl: 'nakakaintriga / kapana-panabik',
  },
  4985: {
    en: '(n) connector / joiner / link',
  },
  4994: {
    s1: 'Úu, moadto gyud ko sa ímong birthday karong Sabado. || Yes, I will really go to your birthday this Saturday. || Oo, pupunta talaga ako sa birthday mo ngayong Sabado.',
  },

  // --- Positive-past rewrites for ni-/mi- headword cards that had ungrammatical *walà + ni-/mi- ---
  1151: {
    s2: 'Nitubag dáyon siya sa ákong mensáhe kagabíi. || She replied promptly to my message last night. || Sumagot agad siya sa mensahe ko kagabi.',
  },
  1218: {
    s3: 'Mihúnong na gyud ang kusog nga ulan human sa usa ka óras. || The heavy rain finally stopped after one hour. || Tumigil na rin ang malakas na ulan pagkatapos ng isang oras.',
  },
  3224: {
    s2: 'Midáwat siya sa pasalámat ug regálo gíkan sa íyang mga estudyante. || He received gratitude and gifts from his students. || Tumanggap siya ng pasasalamat at regalo mula sa kanyang mga estudyante.',
  },
  3523: {
    s1: 'Nitíngog dáyon ang bátà sa dihang gipangutána siya sa magtutudlò. || The child spoke up right away when the teacher asked him. || Nagsalita agad ang bata nang tanungin siya ng guro.',
    s3: 'Nitíngog ang telepono samtang naglútò ko sa kusína. || The phone rang while I was cooking in the kitchen. || Tumunog ang telepono habang nagluluto ako sa kusina.',
  },
  4422: {
    s2: 'Niresponde dáyon siya sa ákong mensáhe báhin sa trabáho. || He responded immediately to my message about work. || Tumugon agad siya sa mensahe ko tungkol sa trabaho.',
  },

  // --- Deep-audit Tagalog sentence intrusions on kept cards ---
  134: { s2: 'Unsa ang gamíton nátò nga kolor sa bungbong? || What color will we use for the wall? || Ano ang gagamitin nating kulay sa dingding?' },
  168: { s2: 'Kini nga sakyanan gigámit sa paghatod sa mga utanon. || This vehicle is used for delivering vegetables. || Ang sasakyang ito ay ginagamit sa paghahatid ng mga gulay.' },
  239: { s1: 'Buótan kaáyo ang ámong magtutudlò sa matematika. || Our mathematics teacher is very kind. || Napakabait ng aming guro sa matematika.' },
  284: { s1: 'Ángay respetúhon nátò ang átong ginikánan. || We must respect our parents. || Dapat nating igalang ang ating mga magulang.' },
  582: { s3: 'Naghunàhúnà pa ko kon mopalit ba ako. || I am still thinking about whether I will buy. || Nag-iisip pa ako kung bibili ako.' },
  589: { s2: 'Ángay andam ka kanúnay sa bísan unsang mahitabò. || You should always be prepared for anything that happens. || Dapat lagi kang handa sa anumang mangyari.' },
  735: { s1: 'Taas kaáyo ang presyo sa utanon karon sa merkádo. || The price of vegetables at the market is very high right now. || Napakataas ng presyo ng gulay ngayon sa palengke.' },
  901: { s2: 'Nailhan nákò ang babáyeng tag-íya sa balay. || I recognized the woman who owns the house. || Nakilala ko ang babaeng may-ari ng bahay.' },
  1303: { s1: 'Giatúbang níla ang kásong kriminal sa hukmánan gahápon. || They faced the criminal case in court yesterday. || Hinarap nila ang kasong kriminal sa hukuman kahapon.' },
  1309: { s1: 'Muadto ko sa merkádo unyà sa hápon aron mamalit og utanon. || I will go to the market later this afternoon to buy vegetables. || Pupunta ako sa palengke mamayang hapon upang bumili ng gulay.' },
  1366: { s1: 'Nakakáon mo na ba sa inyong panihápon? || Have you already eaten your dinner? || Nakakain na ba kayo ng inyong hapunan?' },
  1639: {
    s1: 'Gipríto níya ang báhaw nga kan-on pára sa pamáhaw námong tanan. || She fried the leftover rice for breakfast for all of us. || Pinirito niya ang bahaw na kanin para sa almusal naming lahat.',
    s3: 'Nag-init pa ba ang báhaw nga kan-on sa kusína? || Is the leftover rice still warming up in the kitchen? || Umiinit pa ba ang bahaw na kanin sa kusina?',
  },
  1915: { s2: 'Namátì ko sa tambag sa ákong mga ginikánan. || I listened to the advice of my parents. || Nakinig ako sa payo ng aking mga magulang.' },
  2136: { s2: 'Gidáyeg sa mga silíngan ang gwápo nga anak ni Nang Maria. || The neighbors praised Aunt Maria\'s handsome son. || Pinuri ng mga kapitbahay ang guwapong anak ni Aling Maria.' },
  2175: { s2: 'Nakakáon ka na ba sa ímong pamáhaw sa dílì pa moabot? || Have you eaten your breakfast before arriving? || Nakakain ka na ba ng almusal bago dumating?' },
  2788: { s2: 'Ayaw síge og rampa kung daghan pa kaáyo og trabáho. || Don\'t keep strolling around if you still have lots of work. || Huwag kang maglamyerda kung marami pang trabaho.' },
  2830: {
    s2: 'Nagkinahanglan og bag-ong brush ang pagpintal sa bungbong. || Painting the wall needs a new brush. || Nangangailangan ng bagong brotsa ang pagpipintura sa dingding.',
    s3: 'Ang pagpintal sa mga bungbong kay lisod kon walay gámit. || Painting the walls is hard without tools. || Ang pagpipintura sa mga dingding ay mahirap kung walang gamit.',
  },
  2842: { s3: 'Bugnaw ang hángin sa gabíe diri sa amóa. || The evening breeze is cool here at our place. || Malamig ang hangin sa gabi rito sa amin.' },
  2872: { s1: 'Magkítà ta unyà sa eskína duol sa tindáhan ni Nang Nena. || Let us meet later at the corner near Aunt Nena\'s store. || Magkita tayo mamaya sa kanto malapit sa tindahan ni Aling Nena.' },
  2979: { s1: 'Mas praktikal ang pagpalit og utanon sa merkádo kaysa sa supermarket. || Buying vegetables at the market is more practical than at the supermarket. || Mas praktikal ang pagbili ng gulay sa palengke kaysa sa supermarket.' },
  3228: { s3: 'Gisagol sa kusinero ang karne ug utanon sa ínit nga míke. || The cook mixed meat and vegetables into the hot noodles. || Hinalo ng kusinero ang karne at gulay sa mainit na miki.' },
  3286: { s2: 'Gibutang sa inahan ang kalendaryo sa bungbong. || The mother put the calendar on the wall. || Inilagay ng ina ang kalendaryo sa dingding.' },
  3295: { s2: 'Namalit og utanon si Nánay sa merkádo karon. || Mother bought vegetables at the market today. || Namili ng gulay si Nanay sa palengke ngayon.' },
  3361: { s2: 'Gisulayan níya pagkúhà ang tatsa sa pintal sa bungbong. || She tried to remove the blemish on the wall paint. || Sinubukan niyang alisin ang mantsa sa pintura ng dingding.' },
  3593: { s1: 'Handag ang pagkakabit sa estante sa bungbong. || The shelf was mounted slanting on the wall. || Nakahilig ang pagkakabit ng istante sa dingding.' },
  3886: { s2: 'Adúna ka bay ikabaligyà nga mga utanon gíkan sa uma? || Do you have vegetables from the farm to sell? || May maibebenta ka bang mga gulay mula sa bukid?' },
  3953: { s2: 'Gusto nákò og lab-as nga utanon pára sa ámong panihápon. || I want fresh vegetables for our dinner. || Gusto ko ng sariwang gulay para sa aming hapunan.' },
  4022: { s2: 'Nagsul-ob siya og relo sa íyang wála nga pulso. || She wore a watch on her left wrist. || Nagsuot siya ng relo sa kanyang kaliwang pulso.' },
  4198: { s3: 'Ói, kumusta na man ka? Dúgay na ta walà magkítà! || Hey, how are you? We haven\'t seen each other in a long time! || Uy, kumusta ka na? Ang tagal na nating hindi nagkita!' },
  4371: { s3: 'Ángay limpiyo ang tanang gámit sa kusína. || All kitchen utensils must be clean. || Dapat malinis ang lahat ng gamit sa kusina.' },
  4381: { s3: 'Humot kaáyo ang tinóla tungod sa luy-a ug dáhon sa síli. || The tinola smells wonderful because of the ginger and chili leaves. || Napakabango ng tinola dahil sa luya at dahon ng sili.' },
  4578: { s3: 'Nagsul-ob og bótas ang mag-uúma sa lapókon nga umahan. || The farmer wore boots in the muddy field. || Nagsuot ng bota ang magsasaka sa maputik na bukid.' },
  4703: { s2: 'Ángay mala ang yútà sa dílì pa kini tamnan. || The soil must be dry before planting it. || Dapat tuyo ang lupa bago ito taniman.' },
  4755: { s2: 'Nagtubag siya og maáyo sa interview. || He answered well in the interview. || Sumagot siya nang maayos sa interview.' },

  539: {
    s2: 'Walà koy láing túyò kondílì ang paghátag niíning dokumento. || I have no other purpose except to deliver this document. || Wala akong ibang layunin kundi ang pagbibigay ng dokumentong ito.',
  },
  3174: {
    s2: 'Dílì lang katahum ang importante, kondílì ang maáyong batásan. || Beauty is not the only important thing, but rather good character. || Hindi lang kagandahan ang mahalaga, kundi ang mabuting ugali.',
  },
  4977: {
    s2: 'Gidilì ang pagpangúhà og salíot kay protektado kini sa baláod. || Harvesting giant clams is prohibited because they are protected by law. || Bawal ang pagkuha ng taklobo dahil protektado ito ng batas.',
  },

  // --- Clean all raw Wolff " / v " POS leaks in EN definitions ---
  125: { en: '(n/v) group / to form a group' },
  270: { en: '(n) week' },
  321: { en: '(n) April' },
  344: { en: '(n) fruit' },
  432: { en: '(n) idea' },
  508: { en: '(n) leaf' },
  819: { en: '(n/v) song / to sing' },
  999: { en: '(n/v) flood / to flood over' },
  1060: { en: '(n) snake' },
  1075: { en: '(n) stage / platform' },
  1187: { en: '(n) judge / magistrate' },
  1417: { en: '(n) worm' },
  1629: { en: '(n) ruler (measuring tool)' },
  1740: { en: '(n) hero' },
  1847: { en: '(n) sand' },
  2001: { en: '(n) nurse' },
  2160: { en: '(n) mask' },
  2295: { en: '(n) alias / assumed name' },
  2583: { en: '(n) group (linked form with -ng)' },
  2640: { en: '(n) cave / cavern' },
  3184: { en: '(n/v) rebel / to rebel' },
  3469: { en: '(n) cave / cavern' },
  3549: { en: '(n) cliff / steep bank' },
  3561: { en: '(n) candy / sweet' },
  3604: { en: '(n) spinning top' },
  3652: { en: '(n) knee' },
  4641: { en: '(n) map' },
  4842: { en: '(adj) sweet' },
  4961: { en: '(n) cliff / steep bank' },
};

for (const [rankStr, patch] of Object.entries(CARD_PATCHES)) {
  const rank = Number(rankStr);
  if (replacedRankSet.has(rank)) {
    throw new Error(`Card #${rank} is in BOTH replacements and CARD_PATCHES!`);
  }
  const c = vocab[rank - 1];
  if (patch.hw !== undefined) c[1] = patch.hw;
  if (patch.en !== undefined) c[4] = patch.en;
  if (patch.tl !== undefined) c[5] = patch.tl;
  if (patch.s1 !== undefined) c[6] = patch.s1;
  if (patch.s2 !== undefined) c[7] = patch.s2;
  if (patch.s3 !== undefined) c[8] = patch.s3;
  // Add root breakdown for repaired #2422 namúlong
  if (rank === 2422 && c.length === 9) {
    c.push('', ['púlong', 'naN-', '', '']);
  }
  stats.patchedCards++;
}

// ---------------------------------------------------------------------------
// 3. Global Morphosyntax Repairs across ALL 5,000 Cards (15,000 Sentences)
// ---------------------------------------------------------------------------
function stripD(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

const WB_START = '(?<=^|[\\s"\'(\\[—–-])';
const WB_END = '(?=$|[\\s.,!?;:"\')\\]—–-])';

const SPLIT_PREFIX_FIXES = [
  [new RegExp(`${WB_START}([Mm]ag)\\s+(tanom|sáyaw|sayaw|tíaw|tiaw|bakúna|bakuna|tígum|tigum|lútò|luto|matúmat|matumat|rampa|káon|kaon|bása|basa)${WB_END}`, 'g'), '$1$2'],
  [new RegExp(`${WB_START}([Nn]ag)\\s+(degámo|degamo|mugnà|mugna|lungag|bakúna|bakuna|tinda)${WB_END}`, 'g'), '$1$2'],
];

// Verbal complements after Kinahanglan + genitive -> link genitive with -ng
const KINAHANGLAN_VERBAL_RE = new RegExp(`${WB_START}([Kk]inahanglan)\\s+(nátò|nato|námò|namo|nímo|nimo|nákò|nako)\\s+(mokáon|mokaon|matúlog|matulog|pangitaáan|pangitaan|magtuon|mokúhà|mokuha)${WB_END}`, 'g');
const GEN_LINK_MAP = {
  'nátò': 'nátong', 'nato': 'natong',
  'námò': 'námong', 'namo': 'namong',
  'nímo': 'nímong', 'nimo': 'nimong',
  'nákò': 'nákong', 'nako': 'nakong',
};

// Nominal object after Kinahanglan + genitive + og -> ang
const KINAHANGLAN_NOMINAL_RE = new RegExp(`${WB_START}([Kk]inahanglan(?:\\s+ba)?\\s+(?:ni\\s+[A-Z][a-z]+|nátò|nato|námò|namo|nímo|nimo|nákò|nako|níya|niya|níla|nila))\\s+og${WB_END}`, 'g');

// *walà + ni-/mi- -> walà + mo- (afactual mood under negation)
const WALA_NIMI_RE = new RegExp(`${WB_START}([Ww]alà|[Ww]ala)((?:\\s+(?:pa|na|man|gyud|jud|gihápon|gihapon|ka|ko|siya|sila|kami|kita|kamo|ta|mi|mo|bay|ra|lang|diay|daw|kahà|kaha)){0,4})\\s+(ni|mi)([a-zA-Z\\u00C0-\\u024F]{3,})${WB_END}`, 'g');

// Enclitic [ba] word order: standardize ba + 1-syllable pronoun (ko, ka, ta, mi, mo) -> pronoun + ba
// Use Unicode-safe boundaries so words ending in accented vowel + na (e.g. Nakapangutána ba ka) NEVER split!
const NAPA_BA_1SYL_RE = new RegExp(`${WB_START}(na|pa)\\s+ba\\s+(ko|ka|ta|mi|mo)${WB_END}`, 'gi');
const BA_1SYL_RE = new RegExp(`${WB_START}ba\\s+(ko|ka|ta|mi|mo)${WB_END}`, 'gi');

// Also clean any lingering raw Wolff "/ v " POS leaks in EN definitions (never touch English article " / a ")
for (const c of vocab) {
  if (/ \/ v /.test(c[4])) {
    c[4] = c[4].replace(/ \/ v \/ /g, ' / to ').replace(/ \/ v /g, ' / to ');
    stats.rawPosCleaned++;
  }

  for (let i = 6; i <= 8; i++) {
    const parts = c[i].split(' || ');
    if (parts.length !== 3) {
      throw new Error(`Card #${c[0]} (${c[1]}) S${i - 5} has bad pipe structure: ${c[i]}`);
    }
    let ceb = parts[0];
    const origCeb = ceb;

    // 3a. Fix split verb prefixes
    for (const [re, rep] of SPLIT_PREFIX_FIXES) {
      const next = ceb.replace(re, rep);
      if (next !== ceb) {
        stats.splitPrefixesJoined++;
        ceb = next;
      }
    }

    // 3b. Fix Kinahanglan + genitive + verbal complement (add linker -ng, fix pangitaáan typo)
    ceb = ceb.replace(KINAHANGLAN_VERBAL_RE, (_m, kin, gen, verb) => {
      stats.kinahanglanFixed++;
      const fixedVerb = verb === 'pangitaáan' ? 'pangitaan' : verb;
      return `${kin} ${GEN_LINK_MAP[gen] || gen + 'ng'} ${fixedVerb}`;
    });

    // 3c. Fix Kinahanglan + genitive + og -> ang
    ceb = ceb.replace(KINAHANGLAN_NOMINAL_RE, (_m, head) => {
      stats.kinahanglanFixed++;
      return `${head} ang`;
    });

    // 3d. Fix *walà + ni-/mi- -> walà + mo- (afactual mood under negation)
    ceb = ceb.replace(WALA_NIMI_RE, (full, neg, mid, pref, stem) => {
      const lowWord = stripD(pref + stem).toLowerCase();
      // Skip non-verb words starting with ni-/mi- (like nindot, nipis, nimo, nila, niya, niana, niini, niadtong, miting, milyon, minuto, misa, mister, etc.)
      if (/^(nindot|nipis|nimo|nila|niya|niana|niini|niadtong|niining|niadto|nito|ninong|ninang|nigo|miting|milyon|minuto|misa|mister|mismo|mikrobyo|militar|minahan|mina|miyembro|midya|misa)$/.test(lowWord)) {
        return full;
      }
      stats.walaNiMiFixed++;
      // Special spelling fix: niiskwéla -> moeskwéla
      const fixedStem = /^iskw/i.test(stem) ? 'eskw' + stem.slice(4) : stem;
      return `${neg}${mid || ''} mo${fixedStem}`;
    });

    // 3e. Standardize enclitic [ba] word order (1-syllable pronouns ko/ka/ta/mi/mo BEFORE ba)
    ceb = ceb.replace(NAPA_BA_1SYL_RE, (_m, asp, pron) => {
      stats.baOrderFixed++;
      return `${pron} ${asp} ba`;
    });
    ceb = ceb.replace(BA_1SYL_RE, (_m, pron) => {
      stats.baOrderFixed++;
      return `${pron} ba`;
    });

    // 3f. Fix double hinóon/hinúon typo on #1276 S2 if encountered
    if (ceb.includes('hinóon gipaningot hinúon')) {
      ceb = ceb.replace('hinóon gipaningot hinúon', 'hinóon gipaningot');
      stats.globalSentencePatches++;
    }

    if (ceb !== origCeb) {
      parts[0] = ceb;
      c[i] = parts.join(' || ');
    }
  }
}

// ---------------------------------------------------------------------------
// 4. Re-compress VOCAB_GZ_B64 into public/index.html
// ---------------------------------------------------------------------------
const newB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), 'utf8')).toString('base64');
const newHtml = html.replace(
  /const VOCAB_GZ_B64 = "[^"]+";/,
  `const VOCAB_GZ_B64 = "${newB64}";`
);
if (newHtml === html) {
  throw new Error('Failed to replace VOCAB_GZ_B64 in public/index.html');
}
fs.writeFileSync(INDEX_HTML_PATH, newHtml, 'utf8');

console.log('Linguistic remediation complete:');
console.log(JSON.stringify(stats, null, 2));
console.log(`VOCAB length: ${vocab.length}, VOCAB_GZ_B64 length: ${newB64.length}`);
