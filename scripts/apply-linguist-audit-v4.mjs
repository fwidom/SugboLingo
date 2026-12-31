#!/usr/bin/env node
/**
 * Linguistic Audit v4 Remediation Script (Standards: Wolff 1972 & Bunye & Yap 1971)
 *
 * Applies deterministic, idempotent fixes to VOCAB_GZ_B64 in public/index.html:
 *   1. Fixes all 11 headword-vs-own-sentence diacritic contradictions (10 cards)
 *      plus Wolff homograph mismatches (latò, áda, bág, kíng, márang, sálad, píang, túbo, molito).
 *   2. Fixes all Bunye & Yap (1971) grammar defects across sample sentences:
 *      - walà + factual nag-/naka-/gi- -> non-factual mag-/maka-
 *      - ba + linked short pronoun (ba kang / Náa ba kay / Adúna ba kay / Dúna ba kay / Náa ba tay)
 *        -> strict Bunye & Yap enclitic order (ka bang / Náa ka bay / Adúna ka bay / Dúna ka bay / Náa ta bay)
 *      - numeral + ka + mga -> numeral + ka (12 sentences)
 *      - Kinsa used for inanimate objects (#379 S3, #3136 S3) -> Unsa
 *      - Broken double-recipient (#390 S1), garbled "madíhog nga bolpen" (#424 S1),
 *        bare verbs (#4980 solbad, #3600 kabit, #1910 sublì), kagapon typos, unyà hápon linker
 *      - Non-Cebuano intrusions (mangingisdà -> mananagat, maínit -> ínit, malalim -> lawom,
 *        malínis -> limpyo, maalat -> parat, mamahalong -> mahalong, ginataan -> binignit,
 *        búlong -> tambal, dílì ginagámit -> walà gamíta).
 *   3. Replaces 17 orthographic/linker doublets, ghost entries, and Tagalog false friends
 *      with 17 authentic high-value Wolff (1972) Cebuano root words (preserving exact 5,000 cards).
 *   4. Deterministically separates ALL intra-lesson synonym collisions across all 500 lessons
 *      (except L1-1 core top-10 particles) so 0 lessons contain shared primary EN/TL glosses
 *      or root+-ng / o-u / e-i doublets, and re-numbers ranks 1..5000 cleanly.
 */

import fs from "node:fs";
import zlib from "node:zlib";

const INDEX_HTML_PATH = "public/index.html";

const strip = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const fold = (s) =>
  strip(s)
    .replace(/o/g, "u")
    .replace(/e/g, "i")
    .replace(/[₀₁₂₃₄₅₆₇₈₉†*’'`]/g, "")
    .trim();

const html = fs.readFileSync(INDEX_HTML_PATH, "utf8");
const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!m) throw new Error("VOCAB_GZ_B64 not found in public/index.html");
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], "base64")).toString("utf8"));
if (vocab.length !== 5000) throw new Error(`Expected 5000 VOCAB cards, got ${vocab.length}`);

function findByHw(targetHw) {
  const exact = vocab.find((c) => c[1] === targetHw);
  if (exact) return exact;
  return vocab.find((c) => c[1].toLowerCase() === targetHw.toLowerCase());
}

function findByHwAndEn(plainHw, enRegex) {
  return vocab.find(
    (c) => strip(c[1]) === plainHw && enRegex.test(String(c[4] || "").replace(/\([^)]*\)/g, " "))
  );
}

function replaceCardSlot(oldHwMatchFn, newData) {
  const idx = vocab.findIndex(oldHwMatchFn);
  if (idx < 0) return false;
  const old = vocab[idx];
  // Build clean 9-element root tuple preserving rank, freq, docs
  vocab[idx] = [
    old[0],
    newData.hw,
    old[2],
    old[3],
    newData.en,
    newData.tl,
    newData.s1,
    newData.s2,
    newData.s3,
  ];
  return true;
}

// ---------------------------------------------------------------------------
// 1. Replace 17 duplicate / ghost / Tagalog false-friend slots with authentic
//    Wolff (1972) Cebuano vocabulary words not yet in the 5,000-word deck
// ---------------------------------------------------------------------------
const SLOT_REPLACEMENTS = [
  {
    match: (c) => c[1] === "adúna'y" || strip(c[1]) === "aduna'y",
    data: {
      hw: "lawod",
      en: "(n) open sea / deep sea (far from shore)",
      tl: "laot / malalim na dagat",
      s1: "Milawig ang mga mananagat paingon sa lawod sayo sa buntag. || The fishermen sailed out to the open sea early in the morning. || Naglayag ang mga mangingisda patungo sa laot nang maaga sa umaga.",
      s2: "Dagkò ang mga balod didto sa lawod panahon sa habágat. || The waves are huge out in the open sea during the southwest monsoon. || Malalaki ang mga alon doon sa laot tuwing panahon ng habagat.",
      s3: "Nakítà námò ang mga lumod nga nanglukso sa túngà sa lawod. || We saw dolphins leaping in the middle of the open sea. || Nakita namin ang mga lumba-lumba na tumatalon sa gitna ng laot.",
    },
  },
  {
    match: (c) => strip(c[1]) === "ikatulong",
    data: {
      hw: "kural",
      en: "(n) fence / enclosure (around a yard or pen)",
      tl: "bakod / kulungan",
      s1: "Gipintálan ni Tátay og putì ang kural sa atubángan sa balay. || Father painted the fence in front of the house white. || Pininturahan ni Tatay ng puti ang bakod sa harap ng bahay.",
      s2: "Gitukod níla ang bag-ong kural nga kawáyan libot sa tugkáran. || They built a new bamboo fence around the yard. || Itinayo nila ang bagong bakod na kawayan sa paligid ng bakuran.",
      s3: "Ayaw pagkatkat sa kural kay básin matumba ka. || Do not climb the fence or you might fall. || Huwag kang umakyat sa bakod dahil baka mahulog ka.",
    },
  },
  {
    match: (c) => strip(c[1]) === "red" && /raid/i.test(c[4]),
    data: {
      hw: "katre",
      en: "(n) bed / bedstead",
      tl: "kama / katre",
      s1: "Mihigdà siya sa katre human sa tás-on nga trabáho. || He lay down on the bed after a long day of work. || Humiga siya sa kama matapos ang mahabang trabaho.",
      s2: "Gihinlóan ni Nánay ang hapin sa katre matag Domingo. || Mother cleans the bedsheet on the bed every Sunday. || Nililinis ni Nanay ang sapin ng kama tuwing Linggo.",
      s3: "Lig-on kaáyo ang katre nga hinímò sa nára. || The bed made of narra wood is very sturdy. || Napakatibay ng kamang gawa sa kahoy na narra.",
    },
  },
  {
    match: (c) => strip(c[1]) === "mila" && /thousand/i.test(c[4]),
    data: {
      hw: "milya",
      en: "(n) mile (unit of distance)",
      tl: "milya",
      s1: "Mga tulo ka milya ang gilay-on sa baryo gíkan sa lungsod. || The village is about three miles away from the town. || Mga tatlong milya ang layo ng baryo mula sa bayan.",
      s2: "Midágan siya og usa ka milya matag buntag aron magpabaskog. || He runs one mile every morning to stay healthy. || Tumatakbo siya ng isang milya tuwing umaga upang maging malusog.",
      s3: "Haláyò pa og duha ka milya ang sunod nga estasyon. || The next station is still two miles away. || Dalawang milya pa ang layo ng susunod na istasyon.",
    },
  },
  {
    match: (c) => strip(c[1]) === "inilang",
    data: {
      hw: "hulaw",
      en: "(n) drought / prolonged dry spell",
      tl: "tagtuyot",
      s1: "Nangaláya ang mga tanom tungod sa taas nga hulaw karong tuíga. || The plants withered because of the long drought this year. || Nalanta ang mga pananim dahil sa mahabang tagtuyot ngayong taon.",
      s2: "Nihubas ang sapà sa búkid dihang miabot ang hulaw. || The mountain stream dried up when the drought arrived. || Natuyo ang sapa sa bundok nang dumating ang tagtuyot.",
      s3: "Nag-ampo ang mga mag-uuma nga mahuman na ang hulaw ug moulan na. || The farmers prayed that the drought would end and rain would come. || Nagdasal ang mga magsasaka na matapos na ang tagtuyot at umulan na.",
    },
  },
  {
    match: (c) => strip(c[1]) === "lingkuranan",
    data: {
      hw: "binignit",
      en: "(n) sweet coconut-milk stew (Visayan dessert with root crops, banana, and tapioca pearls)",
      tl: "ginataang bilo-bilo / binignit",
      s1: "Naglútò si Lóla og lamì kaáyong binignit karong Biyernes Santo. || Grandmother cooked delicious binignit this Good Friday. || Nagluto si Lola ng napakasarap na ginataang bilo-bilo ngayong Biyernes Santo.",
      s2: "Gibutangan níya og kamóte, gábi, ug ságing ang binignit. || She added sweet potato, taro, and banana to the binignit. || Nilagyan niya ng kamote, gabi, at saging ang binignit.",
      s3: "Nangaon ang tibuok pamilya og ínit nga binignit sa hápon. || The whole family ate warm binignit in the afternoon. || Kumain ang buong pamilya ng mainit na binignit sa hapon.",
    },
  },
  {
    match: (c) => strip(c[1]) === "tibook",
    data: {
      hw: "bagol",
      en: "(n) coconut shell",
      tl: "bao ng niyog",
      s1: "Gigámit sa mga karaan ang bagol sa lubi íngon nga panaksan. || People in the old days used coconut shells as bowls. || Ginagamit noon ang bao ng niyog bilang mangkok.",
      s2: "Gisunog níla ang uga nga bagol aron mahímong uling sa paglútò. || They burned dry coconut shells to make charcoal for cooking. || Sinunog nila ang tuyong bao upang maging uling sa pagluluto.",
      s3: "Gipasinaw sa panday ang bagol aron hímòong alkansiya. || The craftsman polished the coconut shell to turn it into a piggy bank. || Pinakintab ng panday ang bao upang gawing alkansiya.",
    },
  },
  {
    match: (c) => strip(c[1]) === "date" && /calendar/i.test(c[4]),
    data: {
      hw: "lúok",
      en: "(n) bay / cove / coastal inlet",
      tl: "look",
      s1: "Linaw kaáyo ang túbig sulod sa lúok bisan kusog ang hángin sa gawas. || The water inside the bay is very calm even when the wind is strong outside. || Napakatahimik ng tubig sa loob ng look kahit malakas ang hangin sa labas.",
      s2: "Midunggo ang mga sakayan sa lúok aron magpasilong sa bagyo. || The boats anchored in the cove to shelter from the storm. || Dumaong ang mga bangka sa look upang sumilong sa bagyo.",
      s3: "Matahom ang pagsálop sa adlaw kon tan-áwon gíkan sa lúok. || The sunset is lovely when viewed from the bay. || Maganda ang paglubog ng araw kapag tiningnan mula sa look.",
    },
  },
  {
    match: (c) => strip(c[1]) === "per" && /pier|each/i.test(c[4]),
    data: {
      hw: "banyera",
      en: "(n) large tub / washbasin (for bathing or laundry)",
      tl: "banyera / malaking palanggana",
      s1: "Gipúnò ni Nánay og túbig ang banyera aron manglaba sa tugkáran. || Mother filled the washbasin with water to do laundry in the yard. || Pinuno ni Nanay ng tubig ang banyera upang maglaba sa bakuran.",
      s2: "Gibutang sa mananagat ang mga preskong isdà sulod sa banyera. || The fisherman placed the fresh fish inside the tub. || Inilagay ng mangingisda ang mga sariwang isda sa loob ng banyera.",
      s3: "Nalígò ang gamayng bátà sa banyera nga may maligamgam nga túbig. || The small child bathed in the tub with lukewarm water. || Naligo ang maliit na bata sa banyerang may maligamgam na tubig.",
    },
  },
  {
    match: (c) => strip(c[1]) === "tibuuk",
    data: {
      hw: "kilomkílom",
      en: "(n) dusk / twilight (just after sunset)",
      tl: "takipsilim / dapithapon",
      s1: "Namaúlì na ang mga bátà sa balay dihang miabot ang kilomkílom. || The children went home when dusk arrived. || Umuwi na ang mga bata sa bahay nang dumating ang takipsilim.",
      s2: "Nindot tan-áwon ang kahayag sa lángit panahon sa kilomkílom. || The glow of the sky is beautiful to watch at twilight. || Magandang tingnan ang liwanag ng langit tuwing takipsilim.",
      s3: "Nagsugod na og siga ang mga suga sa dálan sa kilomkílom. || The street lights began turning on at dusk. || Nagsimula nang umilaw ang mga ilaw sa daan sa takipsilim.",
    },
  },
  {
    match: (c) => strip(c[1]) === "bungbong",
    data: {
      hw: "kagubkob",
      en: "(adj) crunchy / crisp (of fried food or crackers)",
      tl: "malutong",
      s1: "Kagubkob kaáyo ang pánit sa litson nga gidalit sa pista. || The skin of the roasted pig served at the fiesta is very crispy. || Napakalutong ng balat ng lechon na inihain sa pista.",
      s2: "Ganáhan ang mga bátà sa kagubkob nga tsitsaron gíkan sa Carcar. || The children love the crunchy pork cracklings from Carcar. || Gusto ng mga bata ang malutong na chicharon mula sa Carcar.",
      s3: "Ibútang sa selyádong garapon ang biskwit aron magpabíling kagubkob. || Keep the biscuits in a sealed jar so they stay crisp. || Ilagay sa saradong garapon ang biskwit upang manatiling malutong.",
    },
  },
  {
    match: (c) => strip(c[1]) === "botilya",
    data: {
      hw: "alingugngog",
      en: "(adj) deafeningly noisy / clamorous (constant loud racket)",
      tl: "nakabibingi / napakaingay",
      s1: "Alingugngog kaáyo ang kasábà sa mga sakyanan duol sa dakong dálan. || The roar of vehicles near the main road is deafeningly noisy. || Napakaingay ng ugong ng mga sasakyan malapit sa malaking kalsada.",
      s2: "Dílì ko makatuon og maáyo kon alingugngog ang palíbot. || I cannot study well when the surroundings are noisy. || Hindi ako makapag-aral nang maayos kapag napakaingay ng paligid.",
      s3: "Palíhog pahinayi ang radyo kay alingugngog na kaáyo sa sulod. || Please lower the radio because it is too loud inside. || Pakiusap pahinaan ang radyo dahil nakabibingi na sa loob.",
    },
  },
  {
    match: (c) => strip(c[1]) === "nadiskubrehan",
    data: {
      hw: "báling",
      en: "(n) large fishing net (operated by several fishers)",
      tl: "lambat / malaking lambat",
      s1: "Nagtinabangay ang mga mananagat sa pagbira sa dakong báling sa baybáyon. || The fishermen helped one another pull in the large fishing net on the shore. || Nagtulungan ang mga mangingisda sa paghila ng malaking lambat sa dalampasigan.",
      s2: "Gitapákan níla ang gísì sa báling sa dílì pa molawig. || They mended the tear in the fishing net before setting sail. || Tinagpian nila ang punit sa lambat bago pumalaot.",
      s3: "Punò og gagmayng isdà ang báling pagkahuman sa ílang panagat. || The fishing net was full of small fish after their catch. || Puno ng maliliit na isda ang lambat pagkatapos ng kanilang pangingisda.",
    },
  },
  {
    match: (c) => strip(c[1]) === "temporaryong",
    data: {
      hw: "lampin",
      en: "(n) cloth diaper / swaddling cloth",
      tl: "lampin",
      s1: "Gihayhay ni Nánay ang mga hinlo nga lampin sa ilálom sa adlaw. || Mother hung the clean cloth diapers under the sun. || Isinampay ni Nanay ang mga malinis na lampin sa ilalim ng araw.",
      s2: "Nagpalit sila og humok nga lampin pára sa bag-ong natawong masúso. || They bought soft cloth diapers for the newborn baby. || Bumili sila ng malambot na lampin para sa bagong silang na sanggol.",
      s3: "Gipilò níya ang mga uga nga lampin ug gibutang sa aparador. || She folded the dry diapers and placed them in the cabinet. || Tinupi niya ang mga tuyong lampin at inilagay sa aparador.",
    },
  },
  {
    match: (c) => strip(c[1]) === "pilay",
    data: {
      hw: "píang",
      en: "(n/v) sprain / dislocation / fracture (of a bone or joint)",
      tl: "pilay / baling buto",
      s1: "Náay gamay nga píang ang íyang tikod human siya matumba sa hagdanan. || His ankle had a slight sprain after he fell on the stairs. || Nagkaroon ng kaunting pilay ang kanyang bukung-bukong matapos mahulog sa hagdan.",
      s2: "Gipahúway níya ang íyang tiil aron madalì maáyo ang píang. || He rested his foot so the sprain would heal quickly. || Ipinahinga niya ang kanyang paa upang mabilis gumaling ang pilay.",
      s3: "Gidala siya sa doktor aron tan-áwon kon walà bay píang ang íyang bukton. || He was taken to the doctor to check if his arm was fractured. || Dinala siya sa doktor upang tingnan kung walang pilay o bali ang kanyang braso.",
    },
  },
  {
    match: (c) => strip(c[1]) === "nagool",
    data: {
      hw: "kúna",
      en: "(n) crib / baby cradle",
      tl: "kuna / duyan ng sanggol",
      s1: "Nahinánok og katúlog ang masúso sulod sa íyang kúna. || The baby fell fast asleep inside his crib. || Mahimbing na nakatulog ang sanggol sa loob ng kanyang kuna.",
      s2: "Gihapinan ni Nánay og humok nga hábol ang kúna sa bátà. || Mother lined the baby's crib with a soft blanket. || Nilatagan ni Nanay ng malambot na kumot ang kuna ng bata.",
      s3: "Gipalit níla ang lig-on nga kúna sa dílì pa matawo ang ílang anak. || They bought a sturdy crib before their child was born. || Bumili sila ng matibay na kuna bago ipanganak ang kanilang anak.",
    },
  },
  {
    match: (c) => c[1] === "bà-bà" || strip(c[1]) === "ba-ba",
    data: {
      hw: "pungkò",
      en: "(v) squat / crouch down (resting on one's heels)",
      tl: "tumalungko / umupo nang nakatalungko",
      s1: "Nagpungkò ang tigúlang sa daplin samtang naghulat sa sakyanan. || The elder squatted by the roadside while waiting for a ride. || Nakatalungko ang matanda sa tabi habang naghihintay ng sasakyan.",
      s2: "Mopungkò ang mga bátà sa yútà kon magdúlà og jólen. || The children squat on the ground when playing marbles. || Tumatalungko ang mga bata sa lupa kapag naglalaro ng holen.",
      s3: "Ayaw pagpungkò og dúgay kay básin mamanhod ang ímong mga tiil. || Do not squat for too long or your feet might go numb. || Huwag kang tumalungko nang matagal dahil baka mamanhid ang iyong mga paa.",
    },
  },
  {
    match: (c) => strip(c[1]) === "malalim",
    data: {
      hw: "kamálig",
      en: "(n) granary / storehouse / barn (for farm produce or work animals)",
      tl: "kamalig / bodega ng ani",
      s1: "Gitigom sa mga mag-úuma ang ílang naáning mais sulod sa kamálig. || The farmers gathered their harvested corn inside the granary. || Tinipon ng mga magsasaka ang kanilang inaning mais sa loob ng kamalig.",
      s2: "Limpyo ug uga ang kamálig aron dílì madaot ang mga sáko sa bugas. || The storehouse is clean and dry so the sacks of rice will not spoil. || Malinis at tuyo ang kamalig upang hindi masira ang mga sako ng bigas.",
      s3: "Gipasilong níla ang mga kábaw duol sa kamálig sa dihang mibundak ang ulan. || They sheltered the carabaos near the barn when the rain poured down. || Isinilong nila ang mga kalabaw malapit sa kamalig nang bumuhos ang ulan.",
    },
  },
];

let replacedSlots = 0;
for (const rep of SLOT_REPLACEMENTS) {
  if (replaceCardSlot(rep.match, rep.data)) replacedSlots++;
}
console.log(`1. Replaced ${replacedSlots} / ${SLOT_REPLACEMENTS.length} duplicate/ghost/false-friend slots.`);

// ---------------------------------------------------------------------------
// 2. Targeted Card Fixes (11 HW-vs-Sentence Contradictions + Wolff Homographs
//    + Bunye & Yap Grammar Fixes)
// ---------------------------------------------------------------------------
let cardFixes = 0;
function editCard(card, fn) {
  if (!card) return;
  fn(card);
  cardFixes++;
}

// #50 wala (left) — fix S2 walà -> wala
editCard(findByHwAndEn("wala", /\bleft\b/i), (c) => {
  c[7] =
    "Ang íyang kamot nga wala maoy gigámit níya sa pagsulat. || His left hand is the one he uses for writing. || Ang kanyang kaliwang kamay ang ginagamit niya sa pagsulat.";
});

// #3090 báli (worth / equivalent / never mind) — align EN/TL & S2 (distinct from bálì = broken)
editCard(findByHwAndEn("bali", /never mind|broken|worth/i), (c) => {
  c[1] = "báli";
  c[4] = "(adv/adj) worth / equivalent / never mind (in 'dì báli'; distinct from 'bálì' = broken)";
  c[5] = "hindi bale / katumbas / halagang";
  c[7] =
    "Báli og usa ka gatos ka péso ang tanan nga ámong napalit. || Everything we bought came to an equivalent of one hundred pesos. || Katumbas ng isang daang piso ang lahat ng aming nabili.";
});

// #490 duol (adj/prep: near / close) — fix S2 verb dúol -> adj/prep duol
editCard(findByHwAndEn("duol", /near|close/i), (c) => {
  c[1] = "duol";
  c[7] =
    "Duol lang ang baybáyon sa ámong gipuy-an dinhi sa probinsya. || The beach is just near where we live here in the province. || Malapit lang ang dalampasigan sa aming tinitirhan dito sa probinsya.";
});

// #1306 usay — fix S3 úsay -> usay
editCard(findByHw("usay"), (c) => {
  c[8] = c[8].replace(/\búsay\b/g, "usay");
});

// #1728 paglabay — align consistently to passing of time / passing by (distinct from paglábay = throwing)
editCard(findByHw("paglabay"), (c) => {
  c[1] = "paglabay";
  c[4] = "(n) passing of time / passing by (verbal noun; distinct from 'paglábay' = throwing)";
  c[5] = "paglipas / pagdaan";
  c[7] =
    "Sa paglabay sa mga tuig, nidaghan na ang mga balay dinhi sa baryo. || With the passing of the years, the houses here in the village grew in number. || Sa paglipas ng mga taon, dumami na ang mga bahay dito sa baryo.";
  c[8] =
    "Namínaw mi sa hángin atol sa paglabay sa kusog nga bagyo kagabíi. || We listened to the wind during the passing of the strong storm last night. || Nakinig kami sa hangin habang dumadaan ang malakas na bagyo kagabi.";
});

// #4570 tahong — fix S3 tàhong -> tahong
editCard(findByHw("tahong"), (c) => {
  c[8] = c[8].replace(/\btàhong\b/g, "tahong");
});

// #2056 ilígan -> Iligan (proper city name)
editCard(findByHwAndEn("iligan", /iligan/i), (c) => {
  c[1] = "Iligan";
  c[6] = c[6].replace(/\bIlígan\b/g, "Iligan").replace(/\bilígan\b/g, "Iligan");
  c[7] = c[7].replace(/\bIlígan\b/g, "Iligan").replace(/\bilígan\b/g, "Iligan");
  c[8] = c[8].replace(/\bIlígan\b/g, "Iligan").replace(/\bilígan\b/g, "Iligan");
});

// #2344 mánoy — fix S2 Manoy -> Mánoy
editCard(findByHw("mánoy"), (c) => {
  c[7] = c[7].replace(/\bManoy\b/g, "Mánoy");
});

// #4082 nínong — fix S2 Ninong -> Nínong
editCard(findByHw("nínong"), (c) => {
  c[7] = c[7].replace(/\bNinong\b/g, "Nínong");
});

// #4833 sóna — align to zone / area / sector, replace S2 SONA & fix S3 Sóna -> sóna
editCard(findByHw("sóna"), (c) => {
  c[4] = "(n) zone / area / sector";
  c[5] = "sona / purok";
  c[7] =
    "Gidilì ang pagpárada sa sakyanan niíning sóna sa dakbáyan. || Parking vehicles is prohibited in this zone of the city. || Ipinagbabawal ang pagparada ng sasakyan sa sonang ito ng lungsod.";
  c[8] = c[8].replace(/\bSóna\b/g, "sóna");
});

// #242 bag -> bág & #1843 king -> kíng (harmonize with Wolff bág & kíng)
editCard(findByHwAndEn("bag", /bag|pocketbook/i), (c) => {
  c[1] = "bág";
  for (let i = 6; i <= 8; i++) c[i] = c[i].replace(/\bbag\b/g, "bág").replace(/\bBag\b/g, "Bág");
});
editCard(findByHwAndEn("king", /king/i), (c) => {
  c[1] = "kíng";
  for (let i = 6; i <= 8; i++) c[i] = c[i].replace(/\bking\b/g, "kíng").replace(/\bKing\b/g, "Kíng");
});

// #2592 láto -> latò (Wolff latù = sea grapes seaweed; látu = lose pleasure!)
editCard(findByHwAndEn("lato", /sea grapes|seaweed/i), (c) => {
  c[1] = "latò";
  for (let i = 6; i <= 8; i++) c[i] = c[i].replace(/\bláto\b/g, "latò").replace(/\bLáto\b/g, "Latò");
});

// #3207 ada -> áda (Wolff áda = fairy / enchanted forest maiden; ada = particle!)
editCard(findByHwAndEn("ada", /fairy|enchanted/i), (c) => {
  c[1] = "áda";
  for (let i = 6; i <= 8; i++) c[i] = c[i].replace(/\bada\b/g, "áda").replace(/\bAda\b/g, "Áda");
});

// #2667 marang -> márang, #2998 salad -> sálad (matching Wolff márang & sálad₂)
editCard(findByHwAndEn("marang", /marang/i), (c) => {
  c[1] = "márang";
  for (let i = 6; i <= 8; i++) c[i] = c[i].replace(/\bmarang\b/g, "márang").replace(/\bMarang\b/g, "Márang");
});
editCard(findByHwAndEn("salad", /salad/i), (c) => {
  c[1] = "sálad";
  for (let i = 6; i <= 8; i++) c[i] = c[i].replace(/\bsalad\b/g, "sálad").replace(/\bSalad\b/g, "Sálad");
});

// #4985 tigdugtong S1: túbò -> túbo (pipes)
editCard(findByHw("tigdugtong"), (c) => {
  c[6] = c[6].replace(/\btúbò\b/g, "túbo");
});

// #598 lito S3: molitò -> molito (buy/sell grain, not crack knuckles!)
editCard(findByHwAndEn("lito", /rice|corn|grain/i), (c) => {
  c[8] = c[8].replace(/\bmolitò\b/g, "molito");
});

// #4980 solbad — fix bare uninflected root verbs to natural Cebuano inflected forms
editCard(findByHw("solbad"), (c) => {
  c[6] =
    "Káya nátòng masolbad kining probléma sa balay kon magtinabangay ta. || We can solve this problem at home if we help each other. || Kaya nating malutas ang problemang ito sa bahay kung magtutulungan tayo.";
  c[7] =
    "Walà pa námò masolbad ang ílang áway kagahápon. || We haven't resolved their argument from yesterday yet. || Hindi pa namin nalulutas ang kanilang pagtatalo kahapon.";
  c[8] =
    "Unsa may pláno nímo aron mosolbad sa probléma sa trabáho? || What is your plan to solve the problem at work? || Ano ang plano mo upang lutasin ang problema sa trabaho?";
});

// #3600 kabit — fix bare verbs (Kabit og maáyo -> Pagkabit og maáyo, Ayaw kabit -> Ayaw pagkabit)
editCard(findByHw("kabit"), (c) => {
  c[6] = c[6].replace(/^Kabit\b/, "Pagkabit");
  c[7] = c[7].replace(/\bAyaw kabit\b/g, "Ayaw pagkabit");
  c[8] = c[8].replace(/\bAyaw kabit\b/g, "Ayaw pagkabit");
});

// #1910 sublì — fix sabta->basáha, bare verb sublì->sublía, typo kagapon->kagahápon
editCard(findByHw("sublì"), (c) => {
  c[6] =
    "Palíhog basáha ug sublía ang ímong leksyon aron masabtan nímo og maáyo. || Please read and review your lesson again so you understand it well. || Pakiusap, basahin at ulitin mo ang iyong aralin upang maintindihan mong mabuti.";
  c[7] =
    "Ayaw na sublía ang sayop nga ímong gibúhat kagahápon. || Do not repeat the mistake you made yesterday. || Huwag mo nang ulitin ang pagkakamaling ginawa mo kahapon.";
  c[8] =
    "Palíhog sublía ang ímong giingon kay walà ko makadungog. || Please repeat what you said because I didn't hear it. || Pakiusap ulitin mo ang sinabi mo dahil hindi ko narinig.";
});

// #379 gidala S3 & #3136 gitambóngan S3 — Kinsa -> Unsa for inanimate nouns
editCard(findByHw("gidala"), (c) => {
  c[8] =
    "Unsa ang gidala nímo nga pagkáon sa salosálo? || What food did you bring to the gathering? || Ano ang dinala mong pagkain sa salu-salo?";
});
editCard(findByHw("gitambóngan"), (c) => {
  c[8] =
    "Unsa nga seminar ang ímong gitambóngan ganína? || Which seminar did you attend earlier? || Anong seminar ang dinaluhan mo kanina?";
});

// #390 kanátò S1 — fix broken double recipient
editCard(findByHw("kanátò"), (c) => {
  c[6] =
    "Gihátag sa mayor ang bag-ong parke kanátò aron masuroy sa mga bátà. || The mayor gave the new park to us so the children can stroll there. || Ibinigay ng alkalde ang bagong parke sa atin upang mapasyalan ng mga bata.";
});

// #424 dúna S1 — fix garbled "madíhog nga bolpen"
editCard(findByHw("dúna"), (c) => {
  c[6] =
    "Dúna ka bay sobra nga bolpen nga mahulam pára sa pasúlit? || Do you have an extra pen to borrow for the exam? || Mayroon ka bang sobrang bolpen na mahihiram para sa pagsusulit?";
});

// #227 miingon S1 — fix missing linker unyà hápon -> karong hápon
editCard(findByHw("miingon"), (c) => {
  c[6] = c[6].replace(/\bunyà hápon\b/g, "karong hápon");
});

// #2784 nagmahal S2 — avoid walà + nag- while keeping target nagmahal
editCard(findByHw("nagmahal"), (c) => {
  c[7] =
    "Ang ímong pamilya nagmahal gyud kanímo bisan sa lisod nga panahon. || Your family truly loves you even during difficult times. || Nagmamahal talaga sa iyo ang iyong pamilya kahit sa mahirap na panahon.";
});

// #4300 sugang S2 — fix Hiligaynon dílì ginagámit -> Cebuano walà gamíta
editCard(findByHw("sugang"), (c) => {
  c[7] =
    "Palonga ang sugang walà gamíta aron makadaginot sa kuryente. || Turn off the light that is not being used to save electricity. || Patayin ang ilaw na hindi ginagamit upang makatipid sa kuryente.";
});

// #2065 tungang — fix trailing hyphen "hating-"
editCard(findByHw("tungang"), (c) => {
  c[5] = "gitnang / kalahating";
});

// #12 usa, #22 mao, #28 man, #2991 mahalon — tighten verbose notes & eliminate Unit 1 spurious overlaps
editCard(findByHwAndEn("usa", /\bone\b/i), (c) => {
  c[4] = "(num) one (takes 'ka' before nouns, e.g., 'usa ka libro')";
  c[5] = "isa / isang";
});
editCard(findByHw("mao"), (c) => {
  c[4] = "(pron/part) is the one / that is / the very one (identifies or emphasizes the topic)";
  c[5] = "siyang / iyon ang / ito ang";
});
editCard(findByHw("man"), (c) => {
  c[4] = "(part) because / really / you see (conversational softener adding emphasis or explanation)";
  c[5] = "naman / nga / talaga (pampagaan ng tanong o paliwanag)";
});
editCard(findByHw("mahalon"), (c) => {
  c[4] = "(adj) expensive / costly / high-priced (distinct from 'higugmáon' = to love)";
  c[5] = "mahal / mamahalin (mataas ang presyo)";
});

// ---------------------------------------------------------------------------
// 3. Global Bunye & Yap + Wolff Sample Sentence Sweep (all 15,000 sentences)
// ---------------------------------------------------------------------------
let sentSweepFixes = 0;
for (const c of vocab) {
  for (let si = 6; si <= 8; si++) {
    if (typeof c[si] !== "string" || !c[si].includes(" || ")) continue;
    const parts = c[si].split(" || ");
    let ceb = parts[0];
    const orig = ceb;

    // 3a. Strict Bunye & Yap enclitic order:
    //     Ganáhan ba kang -> Ganáhan ka bang
    ceb = ceb.replace(/\bba kang\b/g, "ka bang");
    //     Existential questions: Náa/Adúna/Dúna (pa/na)? ba kay/tay -> ka/ta bay
    //     (Only after existential predicates — never touches "ka ba kay" = "because"!)
    ceb = ceb.replace(/\b(Náa|Adúna|Dúna|naa|adúna|dúna)(\s+(?:pa|na))?\s+ba\s+kay\b/g, "$1$2 ka bay");
    ceb = ceb.replace(/\b(Náa|Adúna|Dúna|naa|adúna|dúna)(\s+(?:pa|na))?\s+ba\s+tay\b/g, "$1$2 ta bay");

    // 3b. Strict Bunye & Yap negation: walà + non-factual mag-/maka- (NOT factual nag-/naka-)
    ceb = ceb.replace(/(?<![\p{L}\p{M}])(walà|Walà)(\s+(?:mi|ko|ka|ta|siya|sila|kami|kita|kamo|lang|na|pa|gyud|jud|man|ra)){0,2}\s+nagkítà(?![\p{L}\p{M}])/gu, "$1$2 magkítà");
    ceb = ceb.replace(/(?<![\p{L}\p{M}])(walà|Walà)(\s+(?:mi|ko|ka|ta|siya|sila|kami|kita|kamo|lang|na|pa|gyud|jud|man|ra)){0,2}\s+nagtrabáho(?![\p{L}\p{M}])/gu, "$1$2 magtrabáho");
    ceb = ceb.replace(/(?<![\p{L}\p{M}])(walà|Walà)(\s+(?:mi|ko|ka|ta|siya|sila|kami|kita|kamo|lang|na|pa|gyud|jud|man|ra)){0,2}\s+nakadungog(?![\p{L}\p{M}])/gu, "$1$2 makadungog");

    // 3c. Strict Bunye & Yap numeral rule: NEVER "numeral + ka + mga"
    ceb = ceb.replace(/(?<![\p{L}\p{M}])(walo|onse|katloan|mil|Mil|libóan|Libóan|líbo|Líbo|usa|duha|tulo|upat|lima|unom|pito|siyam|napulò|gatos)\s+ka\s+mga(?![\p{L}\p{M}])/gu, "$1 ka");

    // 3d. Fix kagapon typos -> kagahápon
    ceb = ceb.replace(/\bkagapon\b/g, "kagahápon");

    // 3e. Fix Tagalog/Hiligaynon lexical intrusions inside Cebuano sentences
    if (strip(c[1]) !== "mangingisda") {
      ceb = ceb.replace(/(?<![\p{L}\p{M}])mangingisdà(?![\p{L}\p{M}])/gu, "mananagat");
      ceb = ceb.replace(/(?<![\p{L}\p{M}])Mangingisdà(?![\p{L}\p{M}])/gu, "Mananagat");
    }
    ceb = ceb.replace(/\bmaínit\b/g, "ínit");
    ceb = ceb.replace(/\bMaínit\b/g, "Ínit");
    ceb = ceb.replace(/\bmalalim\b/g, "lawom");
    ceb = ceb.replace(/\bmalínis\b/g, "limpyo");
    ceb = ceb.replace(/\bmaalat\b/g, "parat");
    ceb = ceb.replace(/\bmamahalong\b/g, "mahalong");
    ceb = ceb.replace(/\bginataan\b/g, "binignit");
    ceb = ceb.replace(/\bbúlong\b/g, "tambal");

    // 3f. Fix Líbo ka táwo without "Usa ka" at sentence start where EN says "A thousand"
    if (c[1] === "líbo") {
      ceb = ceb.replace(/^Líbo ka táwo\b/, "Usa ka líbo ka táwo");
      ceb = ceb.replace(/\bAdúnay líbo ka libro\b/, "Adúnay usa ka líbo ka libro");
      ceb = ceb.replace(/\bAdúna bay líbo ka libro\b/, "Adúna bay usa ka líbo ka libro");
    }

    if (ceb !== orig) {
      parts[0] = ceb;
      c[si] = parts.join(" || ");
      sentSweepFixes++;
    }
  }
}
console.log(`2. Applied ${cardFixes} targeted card fixes + ${sentSweepFixes} global Bunye & Yap / Wolff sentence fixes.`);

// ---------------------------------------------------------------------------
// 4. Deterministic Intra-Lesson Synonym Separation (All 500 Lessons, L1-2..L50-10)
//    Guarantees ZERO shared primary EN glosses, ZERO shared primary TL glosses,
//    ZERO root+-ng linker doublets, and ZERO o/u or e/i folded doublets in any
//    10-word lesson slice (leaving L1-1 core top-10 particles untouched).
// ---------------------------------------------------------------------------
function primaryGlossSet(str) {
  const cleaned = String(str || "")
    .replace(/^\([^)]*\)\s*/g, "")
    .replace(/\([^)]*\)/g, " ")
    .toLowerCase();
  return new Set(
    cleaned
      .split(/[\/,;]+/)
      .map((s) =>
        s
          .replace(/^(a|an|the|to|be|was|were|will|will be|to be|act of|state of|ang|ng|sa|mga|na)\s+/g, "")
          .trim()
      )
      .filter((s) => s.length >= 2)
  );
}

function cardsCollide(a, b) {
  const pA = strip(a[1]);
  const pB = strip(b[1]);
  if (pA === pB) return true;
  if (pA + "ng" === pB || pB + "ng" === pA) return true;
  if (pA.endsWith("ng") && pA.slice(0, -2) === pB) return true;
  if (pB.endsWith("ng") && pB.slice(0, -2) === pA) return true;
  if (fold(a[1]).replace(/-/g, "") === fold(b[1]).replace(/-/g, "")) return true;

  const enA = primaryGlossSet(a[4]);
  const enB = primaryGlossSet(b[4]);
  for (const g of enA) if (enB.has(g)) return true;

  const tlA = primaryGlossSet(a[5]);
  const tlB = primaryGlossSet(b[5]);
  for (const g of tlA) if (tlB.has(g)) return true;

  return false;
}

function cardCollidesWithLesson(card, lessonIdx, excludeIdx = -1) {
  const start = lessonIdx * 10;
  for (let i = start; i < start + 10; i++) {
    if (i === excludeIdx) continue;
    if (cardsCollide(card, vocab[i])) return true;
  }
  return false;
}

function lessonHasCollision(lessonIdx) {
  const start = lessonIdx * 10;
  for (let i = start; i < start + 10; i++) {
    for (let j = i + 1; j < start + 10; j++) {
      if (cardsCollide(vocab[i], vocab[j])) return [i, j];
    }
  }
  return null;
}

let swapsMade = 0;
const protectedPrefix = 10; // Keep L1-1 (#1..#10) untouched

for (let pass = 0; pass < 6; pass++) {
  let passSwaps = 0;
  for (let les = 1; les < 500; les++) {
    let guard = 0;
    while (guard++ < 15) {
      const pair = lessonHasCollision(les);
      if (!pair) break;
      const moveIdx = pair[1]; // Move the higher-index (later) word in the colliding pair
      const moveCard = vocab[moveIdx];

      // Search candidate target lessons 3..15 lessons away (forward first, then backward)
      const offsets = [];
      for (let d = 3; d <= 15; d++) {
        offsets.push(d);
        offsets.push(-d);
      }
      let swapped = false;
      for (const d of offsets) {
        const targetLes = les + d;
        if (targetLes < 1 || targetLes >= 500) continue;
        // Try each slot in targetLes (never touching protected top-10)
        for (let k = targetLes * 10; k < targetLes * 10 + 10; k++) {
          if (k < protectedPrefix) continue;
          const candCard = vocab[k];
          // Ensure neither swapped card creates a collision in its destination lesson
          if (
            !cardCollidesWithLesson(candCard, les, moveIdx) &&
            !cardCollidesWithLesson(moveCard, targetLes, k)
          ) {
            vocab[moveIdx] = candCard;
            vocab[k] = moveCard;
            swapsMade++;
            passSwaps++;
            swapped = true;
            break;
          }
        }
        if (swapped) break;
      }
      if (!swapped) {
        console.warn(`WARNING: Could not find swap for lesson ${les + 1} (${vocab[pair[0]][1]} <-> ${vocab[pair[1]][1]})`);
        break;
      }
    }
  }
  if (passSwaps === 0) break;
}

// Re-number ranks strictly 1..5000
for (let i = 0; i < vocab.length; i++) {
  vocab[i][0] = i + 1;
}

// Verify 0 remaining collisions in L1-2..L50-10
let remaining = 0;
for (let les = 1; les < 500; les++) {
  const pair = lessonHasCollision(les);
  if (pair) {
    remaining++;
    console.error(`REMAINING COLLISION in L${les + 1}: #${vocab[pair[0]][0]} ${vocab[pair[0]][1]} <-> #${vocab[pair[1]][0]} ${vocab[pair[1]][1]}`);
  }
}
console.log(`3. Intra-lesson synonym separation complete: ${swapsMade} deterministic swaps, ${remaining} remaining collisions across L1-2..L50-10.`);
if (remaining > 0) throw new Error(`${remaining} intra-lesson collisions remain!`);

// Write updated VOCAB_GZ_B64 back to public/index.html
const newB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 }).toString("base64");
const updatedHtml = html.replace(/const VOCAB_GZ_B64 = "[^"]+";/, `const VOCAB_GZ_B64 = "${newB64}";`);
fs.writeFileSync(INDEX_HTML_PATH, updatedHtml, "utf8");
console.log("Saved updated VOCAB_GZ_B64 to public/index.html successfully.");
