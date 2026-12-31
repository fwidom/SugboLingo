#!/usr/bin/env node
/**
 * apply-diacritic-semantic-audit.mjs
 *
 * Deep semantic-aware Wolff (1972) diacritic remediation across ALL SugboLingo corpora:
 *   1. public/index.html (VOCAB_GZ_B64: 5,000 cards + 15,000 trilingual sample sentences)
 *   2. public/grammar-data.js (all 50 units: dialogues, patterns, questions, choices, notes, explanations)
 *   3. public/archipelago-data.js (all 128 cultural marker phrases)
 *   4. public/sentence-gloss.js (contextual word-popover engine)
 *
 * Every fix is directly verified against John U. Wolff (1972) A Dictionary of Cebuano Visayan
 * (scripts/data/wolff-parsed.json & public/wolff-dict.bin).
 *
 * Safe and idempotent to re-run.
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const INDEX_PATH = path.join(ROOT, 'public/index.html');
const GRAMMAR_PATH = path.join(ROOT, 'public/grammar-data.js');
const ARCH_PATH = path.join(ROOT, 'public/archipelago-data.js');
const GLOSS_PATH = path.join(ROOT, 'public/sentence-gloss.js');

function matchCase(orig, target) {
  if (!orig) return target;
  if (orig === orig.toUpperCase() && orig.length > 1) return target.toUpperCase();
  if (orig[0] === orig[0].toUpperCase() && orig[0] !== orig[0].toLowerCase()) {
    return target[0].toUpperCase() + target.slice(1);
  }
  return target;
}

function replaceWord(str, from, to) {
  const re = new RegExp(`(?<![\\p{L}\\p{M}])${from}(?![\\p{L}\\p{M}])`, 'giu');
  return str.replace(re, (m) => matchCase(m, to));
}

// ---------------------------------------------------------------------------
// 1. VOCAB_GZ_B64 in public/index.html (5,000 cards + 15,000 sentences)
// ---------------------------------------------------------------------------
console.log('1. Auditing & fixing VOCAB_GZ_B64 in public/index.html...');
let indexHtml = fs.readFileSync(INDEX_PATH, 'utf8');
const b64M = indexHtml.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!b64M) throw new Error('VOCAB_GZ_B64 not found');
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(b64M[1], 'base64')).toString('utf8'));
if (vocab.length !== 5000) throw new Error(`Expected 5000 cards, got ${vocab.length}`);

let cardUpdates = 0;
let sentUpdates = 0;

function setCard(rank, patch) {
  const row = vocab[rank - 1];
  if (!row || row[0] !== rank) throw new Error(`Card rank mismatch for #${rank}`);
  let changed = false;
  if (patch.hw !== undefined && row[1] !== patch.hw) { row[1] = patch.hw; changed = true; }
  if (patch.en !== undefined && row[4] !== patch.en) { row[4] = patch.en; changed = true; }
  if (patch.tl !== undefined && row[5] !== patch.tl) { row[5] = patch.tl; changed = true; }
  if (patch.s1 !== undefined && row[6] !== patch.s1) { row[6] = patch.s1; changed = true; }
  if (patch.s2 !== undefined && row[7] !== patch.s2) { row[7] = patch.s2; changed = true; }
  if (patch.s3 !== undefined && row[8] !== patch.s3) { row[8] = patch.s3; changed = true; }
  if (changed) cardUpdates++;
}

// 1A. Card-level Wolff headword, conflated-homograph gloss, and sentence fixes
setCard(178, {
  // Wolff: dapit (unmarked) = place/area/side; dápit = invite/attract
  en: '(n/prep) place / area / side / near',
  tl: 'lugar / dako / banda / malapit sa',
});

setCard(220, {
  // Wolff: labi (unmarked, 'more/most') + -ng = labing; lábing = 'sweetheart/darling'
  hw: 'labing',
});

setCard(427, {
  // Wolff: hápit = almost/nearly; hapit (unmarked) = drop by/stop by
  en: '(adv) almost / nearly / about to',
  tl: 'halos / malapit nang',
  s2: 'Hápit na mahuman ang ulan búsà pwéde na kita molakaw. || The rain is almost over so we can leave now. || Malapit nang tumigil ang ulan kaya puwede na tayong umalis.',
});

setCard(638, {
  // Wolff: ligid (unmarked noun) = wheel/tire; lígid (verb) = roll
  en: '(n) wheel / tire',
  tl: 'gulong',
  s1: 'Kinahanglan hangínan ang ligid sa bisikléta sa dílì pa ta molakaw. || The bicycle tire needs to be pumped with air before we leave. || Kailangang hanginan ang gulong ng bisikleta bago tayo umalis.',
});

setCard(771, {
  // Wolff: ámù = ours (excl.); ámu = boss/master; amù = monkey
  en: "(pron) ours (exclusive possessive pronoun 'ours', excluding listener)",
  tl: 'amin (pagmamay-ari na hindi kasama ang kausap)',
  s2: 'Limpyo ug hapsay ang gamay nga hardin sa ámò. || The small garden at our place is clean and neat. || Malinis at maayos ang maliit na hardin sa amin.',
});

setCard(827, {
  // Wolff: ísa = raise/lift (vs isa = dialectal 'one')
  hw: 'ísa',
  s1: 'Palíhog og ísa sa bug-at nga kahon didto sa sála. || Please lift the heavy box over there in the living room. || Pakiangat naman ng mabigat na kahon doon sa sala.',
  s3: 'Palíhog ísa sa ímong kamot kon kahibalo ka. || Please raise your hand if you know. || Pakitaas ng iyong kamay kung alam mo.',
});

setCard(959, {
  // Wolff: bangku (unmarked) = bank; bangkù = bench
  en: '(n) bank (financial institution)',
  tl: 'bangko (institusyong pinansyal)',
  s2: 'Nagdeposito si Nánay og kwarta sa bangko karong buntága. || Mother deposited money at the bank this morning. || Nagdeposito si Nanay ng pera sa bangko ngayong umaga.',
  s3: 'Naghulat ko sa linya sulod sa bangko aron mokuha og kwarta. || I am waiting in line inside the bank to withdraw money. || Naghihintay ako sa pila sa loob ng bangko para kumuha ng pera.',
});

setCard(969, {
  // Wolff rule: grave drops before enclitic -y
  hw: 'minay',
  s1: 'Minay daghang táwo sa merkádo. || There are many people at the market. || Maraming tao sa palengke.',
  s2: 'Minay pagkáon sa lamésa. || There is food on the table. || May pagkain sa mesa.',
  s3: 'Minay daghang pagkáon sa lamésa pára sa tanan. || There is plenty of food on the table for everyone. || Maraming pagkain sa mesa para sa lahat.',
});

setCard(1128, {
  // Wolff: gangis (unmarked) = cicada; gángis = toughest/political boss
  hw: 'gangis',
  s1: 'Madungog nákò ang sábà sa gangis sa mga káhoy. || I can hear the noise of the cicadas in the trees. || Naririnig ko ang ingay ng mga kuliglig sa mga puno.',
  s2: 'Nagsúgod na og kanta ang mga gangis sa hápon. || The cicadas have started singing in the afternoon. || Nagsimula nang kumanta ang mga kuliglig sa hapon.',
  s3: 'Nanganta ang mga gangis sa káhoy samtang nagsalop ang adlaw. || The cicadas were singing in the trees while the sun was setting. || Kumakanta ang mga kuliglig sa puno habang lumulubog ang araw.',
});

setCard(1164, {
  // Wolff: pula (unmarked) + -ng = pulang ('red'); púlang = baby bouncing / die of cold
  hw: 'pulang',
  s1: 'Gisul-ob níya ang íyang paboríto nga pulang sinínà. || She wore her favorite red dress. || Sinuot niya ang paborito niyang pulang damit.',
  s2: 'Nagpalit siya og pulang rósas pára sa íyang uyab. || He bought red roses for his girlfriend. || Bumili siya ng pulang rosas para sa kanyang kasintahan.',
  s3: 'Nindot tan-áwon ang íyang pulang bestída sa party. || Her red dress looks beautiful at the party. || Magandang tingnan ang pulang bestida niya sa party.',
});

setCard(1544, {
  // Wolff: lísu = seed; lísù = turn around
  en: '(n) seed / pit / bean',
  tl: 'buto (ng halaman o prutas)',
  s2: 'Gipauga ni Tátay ang mga líso sa kalabásà sa adlaw. || Father dried the squash seeds in the sun. || Pinatuyo ni Tatay ang mga buto ng kalabasa sa araw.',
});

setCard(1672, {
  // Wolff: habul₁ (←)₁ = hábul ('blanket/sheet'); habul (unmarked) = weave
  hw: 'hábol',
  s1: 'Bugnaw ang panahon búsà gikinahanglan nákò ang bagà nga hábol. || The weather is cold so I need a thick blanket. || Malamig ang panahon kaya kailangan ko ng makapal na kumot.',
  s2: 'Gihatágan níya og limpyo nga hábol ang íyang igsóon nga natúlog. || He gave a clean blanket to his sibling who was sleeping. || Binigyan niya ng malinis na kumot ang kanyang kapatid na natutulog.',
  s3: 'Bugnaw ang panahon búsà gamíta ang bagà nga hábol. || The weather is cold so use the thick blanket. || Malamig ang panahon kaya gamitin ang makapal na kumot.',
});

setCard(1739, {
  // Wolff: bagà = thick/dense; bága = glowing embers; bágà = lung
  en: '(adj) thick / dense',
  tl: 'makapal',
  s1: 'Gisultíhan nákò siya nga dílì kaáyo bagà ang hábol. || I told him that the blanket is not very thick. || Sinabi ko sa kanya na hindi masyadong makapal ang kumot.',
  s2: 'Bagà kaáyo ang panganod sa langit karong buntága. || The clouds in the sky are very thick this morning. || Napakakapal ng mga ulap sa langit ngayong umaga.',
  s3: 'Bagà kaáyo ang hábol nga ákong gigámit kagabíi. || The blanket I used last night was very thick. || Napakakapal ng kumot na ginamit ko kagabi.',
});

setCard(1841, {
  // Non-Wolff final acute -> unmarked final stress
  hw: 'padung',
  s1: 'Padung na mi sa merkádo karon. || We are heading to the market now. || Papunta na kami sa palengke ngayon.',
  s2: 'Ása ka padung karong hápon? || Where are you heading this afternoon? || Saan ka pupunta ngayong hapon?',
  s3: 'Padung na mi mokáon sa restaurant. || We are heading to the restaurant to eat. || Papunta na kami sa restaurant para kumain.',
});

setCard(1870, {
  // Non-Wolff final acute on polysyllabic affixed forms ikák / pag-kák
  s1: 'Ayaw ikak ang pusil kon walay rason. || Do not cock the gun without reason. || Huwag mong ikasa ang baril kung walang dahilan.',
  s3: 'Ayaw pag-kak sa pusil kon náay táwo sa duol. || Do not cock the gun if there are people nearby. || Huwag mong ikasa ang baril kung may tao sa malapit.',
});

setCard(1937, {
  // Wolff: kútà = fort/fortress; kúta = quota
  en: '(n) fortress / fort / stone wall',
  tl: 'kuta / moog',
  s1: 'Lig-on gihápon ang karáang kótà daplin sa dágat sa Sugbo. || The ancient fortress beside the sea in Cebu still stands strong. || Matibay pa rin ang lumang kuta sa tabi ng dagat sa Cebu.',
  s3: 'Giduaw sa mga estudyante ang makasaysáyon nga kótà sa siyudad. || The students visited the historic fortress in the city. || Binisita ng mga estudyante ang makasaysayang kuta sa lungsod.',
});

setCard(2328, {
  // Wolff: bátung (= balátung) = string beans; batung (unmarked) = trap animals with net
  hw: 'bátong',
  s1: 'Naglútò si Nánay og ginisang bátong ug kalabásà pára sa paniudto. || Mother cooked sautéed string beans and squash for lunch. || Nagluto si Nanay ng ginisang sitaw at kalabasa para sa tanghalian.',
  s2: 'Presko ug lunhaw kaáyo ang mga bátong nga ámong napalit. || The string beans we bought are very fresh and green. || Sariwa at berdeng-berde ang mga sitaw na binili namin.',
  s3: 'Gitadtad níya ang bátong aron iságol sa utanon nga sabaw. || She chopped the string beans to mix into the vegetable soup. || Tinadtad niya ang sitaw upang isama sa sabaw na gulay.',
});

setCard(2558, {
  // Wolff: hálin = sales/sell; halin (unmarked) = move away permanently / pass away
  hw: 'hálin',
  en: '(n/v) sales / revenue / sell',
  tl: 'benta / pinagbilhan',
  s1: 'Dakò kaáyo ang hálin sa ílang negosyo karong semanáha. || The sales of their business this week are very large. || Malaki ang benta ng kanilang negosyo ngayong linggo.',
  s2: 'Gisúsi sa tag-íya ang kinatibuk-ang hálin sa tindáhan. || The owner checked the total sales of the store. || Sinuri ng may-ari ang kabuuang benta ng tindahan.',
  s3: 'Gamay ra ang hálin námò karong adláwa. || Our sales for today are very small. || Maliit lang ang benta namin ngayong araw.',
});

setCard(2670, {
  // Wolff: batì = ugly/bad/inferior; bátì = feel/sense
  hw: 'batì',
  en: '(adj) ugly / bad / inferior / unpleasant',
  tl: 'pangit / masama',
  s1: 'Nakaangkon og batì nga kinaíya ang bátà tungod sa kasukò. || The child developed a bad attitude because of anger. || Nagkaroon ng masamang ugali ang bata dahil sa galit.',
  s2: 'Ayaw paghímò og batì nga estorya báhin sa ímong silíngan. || Do not make up bad stories about your neighbor. || Huwag kang gumawa ng pangit na kwento tungkol sa iyong kapitbahay.',
  s3: 'Batì kaáyo ang íyang gibátì karon. || He is feeling very bad right now. || Pangit ang pakiramdam niya ngayon.',
});

setCard(3006, {
  // Non-Wolff final acute -> unmarked final stress
  hw: 'padong',
  s1: 'Padong na ko sa merkádo pára mopalit og isdà. || I am heading to the market to buy fish. || Papunta na ako sa palengke para bumili ng isda.',
  s2: 'Padong na ang ulan, pangítà na og kapasilongan. || Rain is heading our way, find some shelter. || Papunta na ang ulan, humanap ka na ng masisilungan.',
  s3: 'Padong mo na ba sa simbahan pára sa mísa? || Are you heading to the church for the mass? || Papunta na ba kayo sa simbahan para sa misa?',
});

setCard(3759, {
  // Wolff: bangkà = boat/outrigger canoe; bangka = treat someone to food
  en: '(n) boat / outrigger canoe',
  tl: 'bangka',
  s2: 'Gipintálan ni Tátay og putì ug asul ang íyang gamay nga bangkà. || Father painted his small outrigger boat white and blue. || Pininturahan ni Tatay ng puti at asul ang kanyang maliit na bangka.',
});

setCard(4501, {
  // Wolff: kuput (= kubut, unmarked) = hold on/grip; kúput = intense activity
  hw: 'kupot',
  s1: 'Kupot og maáyo sa gunitánan sulod sa dyíp. || Hold firmly onto the handrail inside the jeepney. || Humawak nang mabuti sa hawakan sa loob ng dyip.',
  s2: 'Hugot ang kupot sa bátà sa kamot sa íyang amahan. || The child\'s grip on his father\'s hand is tight. || Mahigpit ang kapit ng bata sa kamay ng kanyang ama.',
  s3: 'Kupot sa ímong páyong kay kusog ang hángin. || Hold onto your umbrella because the wind is strong. || Hawakan mo ang payong mo dahil malakas ang hangin.',
});

setCard(4629, {
  // Wolff: tukù (= tikì) = tokay gecko; tuku (unmarked) = prop stick/post
  hw: 'tukò',
  s1: 'Nadungog námò ang kusog nga tíngog sa tukò sa kisame kagabíi. || We heard the loud call of the tokay gecko in the ceiling last night. || Narinig namin ang malakas na huni ng tuko sa kisame kagabi.',
  s2: 'Mokáon og mga lamok ug insekto ang tukò sa sulod sa balay. || The gecko eats mosquitoes and insects inside the house. || Kumakain ng mga lamok at insekto ang tuko sa loob ng bahay.',
  s3: 'Nakit-an sa bátà ang dakong tukò nga nagpílit sa bungbong. || The child spotted a large gecko clinging to the wall. || Nakita ng bata ang malaking tuko na nakakapit sa dingding.',
});

setCard(4827, {
  // Non-Wolff final acute -> unmarked final stress
  hw: 'eskor',
  s1: 'Taas kaáyo ang eskor sa ílang grúpo sa dúwà. || Their group\'s score in the game was very high. || Mataas na mataas ang marka ng kanilang grupo sa laro.',
  s2: 'Gisulat sa magtutudlò ang eskor sa pisára. || The teacher wrote the score on the blackboard. || Isinulat ng guro ang marka sa pisara.',
  s3: 'Unsa man ang ímong eskor sa pasúlit ganína? || What was your score in the exam earlier? || Ano ang marka mo sa pagsusulit kanina?',
});

setCard(4871, {
  // Wolff: batì + ug -> bati'g (grave drops before 'g; NOT báti'g which is 'feel')
  en: "(adj+marker) bad / ugly + 'g (contraction of 'batì + ug', e.g., 'bati'g památì' = feeling bad, 'bati'g nawong' = ugly face)",
  tl: "masama / pangit + na (pinaikling 'batì + ug')",
  s1: "Bati'g památì si Pedro karong adláwa tungod sa sip-on. || Pedro is feeling bad today because of a cold. || Masama ang pakiramdam ni Pedro ngayong araw dahil sa sipon.",
  s2: "Ayaw pagsulti og bati'g púlong ngadto sa ímong ginikánan. || Don't speak ugly or bad words toward your parents. || Huwag kang magsalita ng pangit na salita sa iyong mga magulang.",
  s3: "Ayaw pag-istorya kon ikaw bati'g památì karon. || Do not talk if you are feeling bad right now. || Huwag kang magsalita kung masama ang pakiramdam mo ngayon.",
});

// 1B. Targeted sentence-level semantic homograph fixes across ALL 15,000 sentences
const targetedVocabSentFixes = new Map([
  // All 17 "boss / owner / management" sentences: ámò ('ours') -> ámo ('boss/master')
  ['413.2', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['1011.3', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['1234.3', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['1428.2', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['1881.1', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['1911.3', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['2149.2', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['2265.1', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['2656.2', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['2688.3', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['3112.2', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['3313.3', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['3403.1', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['3425.2', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['4661.2', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['4713.2', (c) => replaceWord(c, 'ámò', 'ámo')],
  ['4718.3', (c) => replaceWord(c, 'ámò', 'ámo')],
  // All 6 "bench" sentences: bangko ('bank') -> bangkò ('bench')
  ['482.2', (c) => replaceWord(c, 'bangko', 'bangkò')],
  ['2503.3', (c) => replaceWord(c, 'bangko', 'bangkò')],
  ['2685.2', (c) => replaceWord(c, 'bangko', 'bangkò')],
  ['4134.3', (c) => replaceWord(c, 'bangko', 'bangkò')],
  ['4461.3', (c) => replaceWord(c, 'bangko', 'bangkò')],
  ['4932.3', (c) => replaceWord(c, 'bangko', 'bangkò')],
  // Other specific homograph / typo fixes verified directly against Wolff
  ['315.3', (c) => replaceWord(c, 'bátì', 'batì')],          // feeling unwell/bad
  ['1247.3', (c) => replaceWord(c, 'bálon', 'balon')],       // giant balloon (not packed lunch)
  ['1273.1', (c) => replaceWord(replaceWord(c, 'pakò', 'pa ko'), 'nakakaon', 'makakáon')], // "haven't yet I" (not 'wing') + Afactual maka- after walà
  ['1342.2', (c) => replaceWord(c, 'úsà', 'usa')],           // "he is a/one employee" (not 'first')
  ['1358.2', (c) => replaceWord(c, 'pila', 'píla')],         // "followed in line/queue" (not 'how many')
  ['1457.1', (c) => replaceWord(c, 'padúng', 'padung')],     // non-Wolff final acute
  ['1457.2', (c) => replaceWord(c, 'padúng', 'padung')],
  ['1457.3', (c) => replaceWord(c, 'padúng', 'padung')],
  ['1486.2', (c) => replaceWord(c, 'pasa', 'pása')],         // "pass this letter"
  ['1603.3', (c) => replaceWord(c, 'bagà', 'bágà')],         // "harmful to our lungs" (not 'thick')
  ['1964.3', (c) => replaceWord(c, 'púlang', 'pulang')],     // "red dress" (not 'baby bouncing')
  ['2139.1', (c) => replaceWord(replaceWord(c, 'dolyár', 'dolyar'), 'pisò', 'píso')], // "dollar ... pesos" (not 'chicks'!)
  ['2139.3', (c) => replaceWord(c, 'dolyár', 'dolyar')],
  ['2673.2', (c) => replaceWord(c, 'habol', 'hábol')],       // "thick blanket"
  ['2731.3', (c) => replaceWord(c, 'bagà', 'bág')],          // "Whose bag" (not 'thick'!)
  ['3259.1', (c) => replaceWord(c, 'halin', 'hálin')],       // "counting his sales" (not 'pass away')
  ['3470.2', (c) => replaceWord(c, 'úsà', 'usa')],           // "he is just a passerby"
  ['3496.3', (c) => replaceWord(c, 'úsà', 'usa')],           // "he is a devotee"
  ['4395.2', (c) => replaceWord(c, 'láya', 'láyà')],         // "dry leaves" (not 'cast net')
  ['4474.1', (c) => replaceWord(c, 'túo', 'tuo')],           // "left and right" (not 'believe')
  ['4752.2', (c) => replaceWord(c, 'habol', 'hábol')],       // "soft blanket"
]);

// Global sweep over ALL 15,000 VOCAB sentences
for (const row of vocab) {
  const rank = row[0];
  for (let i = 6; i < row.length; i++) {
    if (typeof row[i] !== 'string' || !row[i].includes('||')) continue;
    const parts = row[i].split('||');
    let ceb = parts[0].trim();
    const origCeb = ceb;

    // Universal Wolff fixes in VOCAB sentences:
    // 1. lábing ('sweetheart') -> labing ('most' = labi + -ng): 100% of VOCAB occurrences mean 'most'
    ceb = replaceWord(ceb, 'lábing', 'labing');
    // 2. Any stray non-Wolff final acutes
    ceb = replaceWord(ceb, 'padúng', 'padung');
    ceb = replaceWord(ceb, 'padóng', 'padong');
    ceb = replaceWord(ceb, 'eskór', 'eskor');
    ceb = replaceWord(ceb, 'dolyár', 'dolyar');
    // 3. Targeted semantic fixes
    const key = `${rank}.${i - 5}`;
    if (targetedVocabSentFixes.has(key)) {
      ceb = targetedVocabSentFixes.get(key)(ceb);
    }

    if (ceb !== origCeb) {
      parts[0] = ceb;
      row[i] = `${parts[0].trim()} || ${(parts[1] || '').trim()} || ${(parts[2] || '').trim()}`;
      sentUpdates++;
    }
  }
}

const newB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), 'utf8'), { level: 9 }).toString('base64');
indexHtml = indexHtml.replace(/const VOCAB_GZ_B64 = "[^"]+";/, `const VOCAB_GZ_B64 = "${newB64}";`);
// Bump script asset cache busters in public/index.html
indexHtml = indexHtml
  .replace(/\/grammar-data\.js\?v=\d+/, '/grammar-data.js?v=10')
  .replace(/\/archipelago-data\.js\?v=\d+/, '/archipelago-data.js?v=39')
  .replace(/\/sentence-gloss\.js\?v=\d+/, '/sentence-gloss.js?v=8')
  .replace(/\/wolff-dictionary\.js\?v=\d+/, '/wolff-dictionary.js?v=20');
fs.writeFileSync(INDEX_PATH, indexHtml, 'utf8');
console.log(`   Updated ${cardUpdates} card records and ${sentUpdates} sample sentences in public/index.html.`);

// ---------------------------------------------------------------------------
// 2. public/grammar-data.js (ALL 50 Units)
// ---------------------------------------------------------------------------
console.log('2. Auditing & fixing all 50 grammar units in public/grammar-data.js...');
const gLines = fs.readFileSync(GRAMMAR_PATH, 'utf8').split('\n');
const uLineIdx = gLines.findIndex((l) => l.trim().startsWith('const UNITS = ['));
if (uLineIdx < 0) throw new Error('Could not locate const UNITS line in grammar-data.js');
const uLine = gLines[uLineIdx];
const prefixIdx = uLine.indexOf('[');
const suffixIdx = uLine.lastIndexOf(']');
const units = JSON.parse(uLine.slice(prefixIdx, suffixIdx + 1));

// Global unambiguous Wolff fixes safe across ALL grammar fields (dialogues, patterns, prompts, choices, explanations, notes)
const GRAMMAR_GLOBAL_FIXES = [
  // Linker collision: lábing ('sweetheart') -> labing ('most')
  ['lábing', 'labing'],
  // Erroneous diacritics contradicting Wolff (1972)
  ['niádto', 'niadto'],
  ['lagì', 'lagi'],
  ['nínyo', 'ninyo'],
  ['kanínyo', 'kaninyo'],
  ['ínyong', 'inyong'],
  ['ínyo', 'inyo'],
  ['niána', 'niánà'],
  // Blanket (100% of grammar occurrences of habol mean 'blanket', never 'weave')
  ['habol', 'hábol'],
  // Non-Wolff final acutes
  ['tagdyés', 'tagdyes'],
  ['tagtrés', 'tagtres'],
  // All 12 English diacritic leaks in grammar prose/choices
  ['fíne', 'fine'],
  ['lésson', 'lesson'],
  ['fár', 'far'],
  ['hópe', 'hope'],
  ['ópen', 'open'],
  ['fúss', 'fuss'],
  ['léss', 'less'],
  ['itéms', 'items'],
  ['makés', 'makes'],
  ['román', 'roman'],
  ['agó', 'ago'],
  ['móve', 'move'],
  // Grammar terminology fix: áko-class -> ákò-class (Wolff ákù = mine)
  ['áko-class', 'ákò-class'],
  // Unambiguous Cebuano core nouns/words with zero English homographs, safe across all grammar text
  ['isda', 'isdà'],
  ['lapis', 'lápis'],
  ['lamesa', 'lamésa'],
  ['saging', 'ságing'],
  ['bulan', 'búlan'],
  ['baso', 'báso'],
  ['tuig', 'túig'],
  ['sapatos', 'sapátos'],
  ['sinina', 'sinínà'],
  ['bintana', 'bintánà'],
  ['sako', 'sáko'],
  ['higala', 'higála'],
  ['kutsara', 'kutsára'],
  ['ganina', 'ganína'],
  ['silingan', 'silíngan'],
];

function fixGrammarText(str, isPureCeb = false) {
  if (!str || typeof str !== 'string') return str;
  let out = str;
  for (const [from, to] of GRAMMAR_GLOBAL_FIXES) {
    out = replaceWord(out, from, to);
  }
  // Contextual homograph fixes inside grammar sentences/questions/explanations
  // 1. salà ('sin') -> sála ('living room') in the two living-room drills
  out = out.replace(/(Pasudla\s+ang\s+(?:mga\s+)?bisíta\s+sa\s+)salà/giu, '$1sála');
  out = out.replace(/(Pahuwata\s+lang\s+úsà\s+si\s+Ben\s+sa\s+)salà/giu, '$1sála');
  // 2. Tabì úsà, Manong ('Excuse me') -> Tábì úsà, Manong
  out = out.replace(/(?<![\p{L}\p{M}])Tabì(\s+úsà,\s*Manong)/gu, 'Tábì$1');
  // 3. Hápon ('afternoon') -> Hapon ('Japanese') in "cannot understand Japanese"
  out = out.replace(/(makasabot\s+ug\s+)Hápon/giu, '$1Hapon');
  // 4. Ako ('I') -> Ákò ('mine') in possessive predicate patterns & drills
  out = out.replace(/(?<![\p{L}\p{M}])Ako(\s+kini\.)/gu, 'Ákò$1');
  out = out.replace(/(dílì\s+)ako(\s+kanà\.)/giu, '$1ákò$2');
  out = out.replace(/(Óo,\s+)ako(\s+kanà\.)/gu, '$1ákò$2');
  // 5. (root: labay, i- subclass) for "throw away" -> lábay
  out = out.replace(/\(root:\s*labay,\s*i-\s*subclass\)/g, '(root: lábay, i- subclass)');
  // 6. (bali = 'break') -> bálì
  out = out.replace(/\(bali\s*=\s*['"]?break/gi, "(bálì = 'break");
  // 7. Dialogue "Way sapayan. Inom úsà 'ta." -> Ínom
  if (isPureCeb) {
    out = replaceWord(out, 'inom', 'ínom');
  } else {
    out = out.replace(/(Way\s+sapayan\.\s+)Inom(\s+úsà)/gu, '$1Ínom$2');
  }
  return out;
}

let gFieldUpdates = 0;
function upd(obj, key, isPureCeb = false) {
  if (typeof obj[key] === 'string') {
    const nxt = fixGrammarText(obj[key], isPureCeb);
    if (nxt !== obj[key]) { obj[key] = nxt; gFieldUpdates++; }
  }
}

for (const u of units) {
  upd(u, 'overview', false);
  for (const d of (u.dialogue || [])) upd(d, 'ceb', true);
  for (const l of (u.lessons || [])) {
    upd(l, 'summary', false);
    if (Array.isArray(l.notes)) {
      for (let i = 0; i < l.notes.length; i++) {
        const nxt = fixGrammarText(l.notes[i], false);
        if (nxt !== l.notes[i]) { l.notes[i] = nxt; gFieldUpdates++; }
      }
    }
    for (const p of (l.patterns || [])) upd(p, 'ceb', false);
    for (const q of (l.questions || [])) {
      upd(q, 'prompt', false);
      upd(q, 'explanation', false);
      if (Array.isArray(q.choices)) {
        const nextChoices = q.choices.map((c) => (typeof c === 'string' ? fixGrammarText(c, false) : c));
        // Never collapse distinct choices into duplicates
        if (new Set(nextChoices).size === q.choices.length) {
          for (let ci = 0; ci < nextChoices.length; ci++) {
            if (nextChoices[ci] !== q.choices[ci]) { q.choices[ci] = nextChoices[ci]; gFieldUpdates++; }
          }
        }
      }
    }
  }
}

gLines[uLineIdx] = uLine.slice(0, prefixIdx) + JSON.stringify(units) + uLine.slice(suffixIdx + 1);
fs.writeFileSync(GRAMMAR_PATH, gLines.join('\n'), 'utf8');
console.log(`   Updated ${gFieldUpdates} fields across ${units.length} grammar units.`);

// ---------------------------------------------------------------------------
// 3. public/archipelago-data.js (Cultural Marker Sample Sentences)
// ---------------------------------------------------------------------------
console.log('3. Auditing & fixing cultural marker phrases in public/archipelago-data.js...');
let archJs = fs.readFileSync(ARCH_PATH, 'utf8');
const archOrig = archJs;
// #54: gasang ('salt residue on body') -> gásang ('coral', Wolff gásang)
archJs = archJs.replace(
  'Átong ampíngan ang mga gasang ug isdà sa dágat.',
  'Átong ampíngan ang mga gásang ug isdà sa dágat.'
);
// #27: tukì ('investigate/examine' in Wolff) -> tuki (whale shark in Sogod Bay)
archJs = archJs.replace(
  'Malumo ug dakò kaáyo ang tukì sa Sogod Bay.',
  'Malumo ug dakò kaáyo ang tuki sa Sogod Bay.'
);
if (archJs !== archOrig) {
  fs.writeFileSync(ARCH_PATH, archJs, 'utf8');
  console.log('   Updated cultural marker phrases in public/archipelago-data.js (gásang, tuki).');
} else {
  console.log('   No changes needed in public/archipelago-data.js.');
}

// ---------------------------------------------------------------------------
// 4. public/sentence-gloss.js (Contextual Word-Popover Engine)
// ---------------------------------------------------------------------------
console.log('4. Auditing & fixing public/sentence-gloss.js...');
let glossJs = fs.readFileSync(GLOSS_PATH, 'utf8');
const glossOrig = glossJs;
// Fix grave-before-enclitic on panghitabòng -> panghitabong (Wolff drops final glottal stop before -ng)
glossJs = glossJs.replace(/panghitabòng/g, 'panghitabong');
// Also ensure zero lábing leaks if any
glossJs = glossJs.replace(/lábing/g, 'labing');
if (glossJs !== glossOrig) {
  fs.writeFileSync(GLOSS_PATH, glossJs, 'utf8');
  console.log('   Updated public/sentence-gloss.js (panghitabong).');
} else {
  console.log('   No changes needed in public/sentence-gloss.js.');
}

console.log('\nDone! Next: sync wolff-dict.bin and run validate-linguistic-qa.mjs.');
