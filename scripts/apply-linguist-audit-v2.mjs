#!/usr/bin/env node
/**
 * Comprehensive Second-Pass Linguistic Audit Remediation (December 2026)
 *
 * Applies all VOCAB, sentence, orthography, POS, etymology, Lessons 1-10 curation,
 * and strict John U. Wolff (1972) Cebuano diacritic fixes across:
 *   - public/index.html (VOCAB_GZ_B64: all 5,000 cards & 15,000 sentences)
 *   - public/archipelago-data.js (Wolff diacritic cleanup)
 *   - public/sentence-gloss.js (Wolff diacritic cleanup)
 *   - scripts/apply-wolff-accents.mjs (fix wála -> wala homograph rule)
 */

import fs from "fs";
import zlib from "zlib";

const INDEX_HTML_PATH = "public/index.html";
const ARCHIPELAGO_PATH = "public/archipelago-data.js";
const GLOSS_PATH = "public/sentence-gloss.js";
const ACCENTS_SCRIPT_PATH = "scripts/apply-wolff-accents.mjs";

const stripD = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const html = fs.readFileSync(INDEX_HTML_PATH, "utf8");
const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!m) throw new Error("VOCAB_GZ_B64 not found in public/index.html");
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], "base64")).toString("utf8"));
if (vocab.length !== 5000) throw new Error(`Expected 5000 cards, got ${vocab.length}`);

// Helper to find card by current rank (BEFORE swaps)
const byRank = (r) => vocab[r - 1];

// ---------------------------------------------------------------------------
// 1. Direct Card Patches (Minimal Pairs under Wolff Diacritics, False Friends,
//    POS/Focus Fixes, Corrupted Cards, & Deep-Audit Fixes)
// ---------------------------------------------------------------------------

// #18 bása (read) — update contrast note to Wolff 'basà'
byRank(18)[4] = "(v) read / study (penultimate stress, no glottal stop; distinct from 'basà' = wet)";

// #21 walà (none / no / did not) — Wolff final stress + glottal stop (NO circumflex!)
byRank(21)[1] = "walà";
byRank(21)[4] = "(v/adv) none / no / did not / without (final stress + final glottal stop; distinct from 'wala' = left)";

// #35 kon — add variant note consolidating kung / kun
byRank(35)[4] = "(conj) if / when / whether (variants: kung, kun; introduces a condition or indirect question)";
byRank(35)[5] = "kung / kapag (mga anyo: kung, kun; nagpapakilala ng kondisyon o pag-aalinlangan)";

// #50 wala (left) — Wolff unmarked open penult -> final stress, NO acute, NO glottal!
byRank(50)[1] = "wala";
byRank(50)[4] = "(n/adj) left / left side / left direction (final stress, no glottal stop; distinct from 'walà' = none / did not)";
byRank(50)[6] = "Likò paingon sa wala inig-abot sa eskina. || Turn to the left when you reach the corner. || Lumiko pakaliwa pagdating sa kanto.";
byRank(50)[7] = "Ang íyang kamot nga wala gigámit sa pagsulat. || He uses his left hand for writing. || Ang kanyang kaliwang kamay ang ginagamit sa pagsusulat.";
byRank(50)[8] = "Sa wala nga bahin sa dálan nahimutang ang tindáhan. || The store is located on the left side of the road. || Sa kaliwang bahagi ng daan matatagpuan ang tindahan.";

// #412 tuo (right) — Wolff unmarked open penult -> final stress, NO final acute!
byRank(412)[1] = "tuo";
byRank(412)[4] = "(n/adj) right / right side / right direction (final stress; distinct from 'túo' = believe)";
byRank(412)[6] = "Likò sa tuo inig-abot sa dakong simbahan. || Turn right when you reach the big church. || Lumiko sa kanan pagdating sa malaking simbahan.";
byRank(412)[7] = "Kusgan ang tuo nákong kamot kay sa wala. || My right hand is stronger than my left. || Mas malakas ang kanang kamay ko kaysa kaliwa.";
byRank(412)[8] = "Naa sa tuo nga bahin sa karsáda ang eskweláhan. || The school is on the right side of the street. || Nasa kanang bahagi ng kalsada ang paaralan.";

// #500 púnò (tree trunk / chief) — Wolff penultimate stress + final glottal stop! Separated cleanly from #664 punò ("full / fill / add")
byRank(500)[1] = "púnò";
byRank(500)[4] = "(n) tree trunk / main stem / chief / leader (penultimate stress + final glottal stop; distinct from 'punò' = full / add to)";
byRank(500)[5] = "puno ng kahoy / punò / pinuno";
byRank(500)[6] = "Dakò kaáyo ang púnò sa mangga sa ámong tugkaran. || The mango tree trunk in our yard is very big. || Napakalaki ng puno ng mangga sa aming bakuran.";
byRank(500)[7] = "Milingkod kami iláwom sa landong sa púnò sa lubi. || We sat under the shade of the coconut tree trunk. || Umupo kami sa ilalim ng lilim ng puno ng niyog.";
byRank(500)[8] = "Ang tigúlang nga púnò sa baryo nagtáwag og tígum. || The elderly chief of the village called a meeting. || Ang matandang pinuno ng baryo ay nagpatawag ng pulong.";
byRank(500)[9] = "";
byRank(500)[10] = null;

// #603 píso — update contrast note to Wolff 'pisò' + add Spanish loan tag 'es'
byRank(603)[4] = "(n) peso (Philippine currency; penultimate stress, no glottal stop; distinct from 'pisò' = chick)";
byRank(603)[9] = "es";

// #660 basà (wet) — Wolff final stress + final glottal stop (NO circumflex!)
byRank(660)[1] = "basà";
byRank(660)[4] = "(adj/v) wet / damp / soaked / to wet (final stress + final glottal stop; distinct from 'bása' = read)";
byRank(660)[6] = "Basà ang yútà sa gawas tungod sa kusog nga ulan kagabíi. || The ground outside is wet because of the heavy rain last night. || Basa ang lupa sa labas dahil sa malakas na ulan kagabi.";
byRank(660)[7] = "Basà ang ákong sinínà tungod sa ulan. || My clothes are wet because of the rain. || Basa ang aking damit dahil sa ulan.";
byRank(660)[8] = "Basà pa ang ákong buhok kay bag-o lang ko nalígò. || My hair is still wet because I just took a bath. || Basa pa ang buhok ko dahil bagong ligo lang ako.";

// #664 punò (full / filled / to fill up / add to) — Wolff final stress + final glottal stop (NO circumflex!)
byRank(664)[1] = "punò";
byRank(664)[4] = "(adj/v) full / filled / to fill up / to add more (final stress + final glottal stop; distinct from 'púnò' = tree trunk / chief)";
byRank(664)[5] = "puno / magdagdag / punan";
byRank(664)[6] = "Punò na ang sakyanan búsà walà na mi kasákay. || The vehicle is already full so we couldn't ride. || Puno na ang sasakyan kaya hindi na kami nakasakay.";
byRank(664)[7] = "Palíhog pun-i og gamay nga asin ang sabaw kay tab-ang pa. || Please add a little salt to the soup because it is still bland. || Pakidagdagan ng kaunting asin ang sabaw dahil matabang pa.";
byRank(664)[8] = "Punò na ang ákong tiyan kay daghan ko og gikaon. || My stomach is already full because I ate a lot. || Busog na ang tiyan ko dahil marami akong nakain.";

// #1090 mabasà (can get wet) — Wolff diacritic (NO circumflex!)
byRank(1090)[1] = "mabasà";
byRank(1090)[4] = "(v) can get wet / will get wet (potential, object focus; root: basà)";
byRank(1090)[6] = "Mabasà ang ímong libro kon ibutang nímo sa ulan. || Your book can get wet if you put it in the rain. || Mababasa ang iyong libro kapag inilagay mo sa ulan.";
byRank(1090)[7] = "Dalì ra mabasà kining papel kay nipis kaáyo. || This paper can easily get wet because it's very thin. || Madaling mabasa ang papel na ito dahil napakanipis.";
byRank(1090)[8] = "Mabasà ang ímong sinínà kon maglakaw ka sa ulan. || Your clothes will get wet if you walk in the rain. || Mababasa ang iyong damit kung maglalakad ka sa ulan.";
byRank(1090)[10] = ["basà", "ma", "", ""];

// #1104 túo (believe) — clarify contrast with Wolff 'tuo'
byRank(1104)[4] = "(v) believe / heed / trust / obey (penultimate stress; distinct from 'tuo' = right)";

// #1426 pisò (chick) — Wolff final stress + final glottal stop (NO circumflex!)
byRank(1426)[1] = "pisò";
byRank(1426)[4] = "(n) chick / young chicken (final stress + final glottal stop; distinct from 'píso' = peso)";
byRank(1426)[6] = "Ang pisò sa manok nagdagan-dágan sa nataran. || The chick is running around in the yard. || Ang sisiw ng manok ay nagtatakbuhan sa bakuran.";
byRank(1426)[7] = "Nagtápok ang mga gamay nga pisò tupad sa ílang inahan nga manok. || The little chicks gathered beside their mother hen. || Nagtipon ang maliliit na sisiw sa tabi ng kanilang inahing manok.";
byRank(1426)[8] = "Pila man ang palit nímo sa usa ka pisò? || How much did you buy one chick for? || Magkano ang bili mo sa isang sisiw?";

// #1516 moabut — fix "ug aplaya" ("beach") -> "karong gabíi" ("tonight")
byRank(1516)[6] = "Moabut ang ákong igsóon gíkan sa Manila karong gabíi. || My sibling will arrive from Manila tonight. || Darating ang kapatid ko mula sa Maynila ngayong gabi.";

// #1761 nabása (was read) — remove conflation with nabasà (got wet)
byRank(1761)[1] = "nabása";
byRank(1761)[4] = "(v) was read / happened to read (past potential / completed, object focus; root: bása)";
byRank(1761)[5] = "nabasa (ng aklat o liham)";
byRank(1761)[6] = "Nabása na nákò ang tibuok nobéla gahápon sa gabíi. || I already read the entire novel last night. || Nabasa ko na ang buong nobela kagabi.";
byRank(1761)[10] = ["bása", "na", "", ""];

// #1782 gibása (was read) — remove conflation with gibasà (was wetted)
byRank(1782)[4] = "(v) was read / read (past / completed, object focus; root: bása)";
byRank(1782)[5] = "binasa (ng aklat o sulat)";
byRank(1782)[7] = "Gibása sa magtutudlò ang istorya atubángan sa kláse. || The teacher read the story in front of the class. || Binasa ng guro ang kwento sa harap ng klase.";

// #1914 talagsaon — fix automated affix-gloss bug ("to be seldomed / to be rarelied") -> adjective!
byRank(1914)[4] = "(adj) rare / extraordinary / uncommon / unique";
byRank(1914)[5] = "bihira / pambihira / katangi-tangi";
byRank(1914)[10] = ["talagsa", "", "", "on"];

// #2165 natúlog — fix TL present tense "natutulog / natulog" -> "natulog"
byRank(2165)[5] = "natulog";

// #2390 madalì — Wolff final glottal stop (NOT Tagalog madáli)
byRank(2390)[1] = "madalì";
byRank(2390)[4] = "(adj/v) quick / fast / easy to do / can be rushed (root: dalì)";
byRank(2390)[5] = "madali / mabilis / kayang madaliin";
byRank(2390)[6] = "Madalì ra kaáyo kining trabahóa kon maningkámot ta. || This job is very easy to finish quickly if we work hard. || Madali lang ang trabahong ito kung magsisikap tayo.";
byRank(2390)[7] = "Dílì madalì ang pagkab-ot sa átong mga pangandoy. || Reaching our dreams cannot be rushed. || Hindi madaling maabot ang ating mga pangarap.";
byRank(2390)[8] = "Madalì ra nátò mahúman ang proyekto kon magtinabangay ta. || We can finish the project quickly if we help each other. || Madali nating matatapos ang proyekto kung magtutulungan tayo.";

// #1413 pagkawálà — fix severe homograph error (was "left hand"!) -> "loss / disappearance / absence"
byRank(1413)[4] = "(n) loss / disappearance / absence (abstract state noun; root: walà)";
byRank(1413)[5] = "pagkawala / pagkawalay";
byRank(1413)[6] = "Dákò kaáyo ang kasubò sa pamilya tungod sa pagkawálà sa ílang apóhan. || The family felt deep sorrow over the loss of their grandparent. || Napakalaki ng kalungkutan ng pamilya dahil sa pagkawala ng kanilang lolo o lola.";
byRank(1413)[7] = "Gireport dayon níya sa pulis ang pagkawálà sa íyang pitáka. || He immediately reported the loss of his wallet to the police. || Iniulat niya agad sa pulis ang pagkawala ng kanyang pitaka.";
byRank(1413)[8] = "Walà pa mahibaw-i ang hinungdan sa kalit nga pagkawálà sa bátà. || The cause of the child's sudden disappearance is not yet known. || Hindi pa nalalaman ang dahilan ng biglang pagkawala ng bata.";

// #2785 nagsúkad — fix S1 misuse of "nagsúhid ug nagpunò" and unnatural S3
byRank(2785)[6] = "Si Lóla hinay-hínay ug nag-amping samtang nagsúkad sa ínit nga sabaw. || Grandma carefully scooped the hot soup into bowls. || Si Lola ay maingat na nagsandok ng mainit na sabaw sa mga mangkok.";
byRank(2785)[8] = "Nagsúkad ang ílang panaghigálaay sa gamay pa sila sa eskwelahan. || Their friendship originated back when they were small in school. || Nagmula ang kanilang pagkakaibigan noong maliliit pa sila sa paaralan.";

// #2991 mahalon — fix Tagalog false friend ("to be loved / cherished") -> Cebuano adjective "expensive / costly / luxurious"
byRank(2991)[4] = "(adj) expensive / costly / luxurious / high-priced (note: Tagalog 'mamahalin' means 'to love', while Cebuano uses 'higugmáon' or 'panggáon' for 'to love')";
byRank(2991)[5] = "mahal / mamahalin (mataas ang presyo)";
byRank(2991)[6] = "Mahalon kaáyo ang bag-ong relo nga gipalit sa ákong uyoan. || The new watch that my uncle bought is very expensive. || Napakamahal ng bagong relo na binili ng aking tiyuhin.";
byRank(2991)[7] = "Dílì ko mopalit og mahalon nga sapátos kon may lig-on ug baráto. || I won't buy expensive shoes if there are sturdy and affordable ones. || Hindi ako bibili ng mamahaling sapatos kung may matibay at mura.";
byRank(2991)[8] = "Nindot apan mahalon ang mga pagkáon sa maong restawran. || The food at that restaurant is nice but costly. || Masarap ngunit mahal ang mga pagkain sa restawrang iyon.";
byRank(2991)[10] = ["mahal", "", "", "on"];

// #3259 nag-ísip — fix Tagalog calque "thinking" -> authentic Cebuano "counting / regarding as"
byRank(3259)[4] = "(v) is counting / is regarding as / considered (progressive / completed, actor focus; note: 'to think' in Cebuano is 'hunàhúnà')";
byRank(3259)[5] = "nagbibilang / nagtuturing / itinuring";
byRank(3259)[6] = "Nag-ísip ang tindéro sa íyang halin sa tindáhan karong gabíi. || The vendor is counting his sales at the store tonight. || Nagbibilang ang tindero ng kanyang benta sa tindahan ngayong gabi.";
byRank(3259)[7] = "Nag-ísip kami kanímo nga tinúod nga higála sa ámong pamilya. || We regard you as a true friend of our family. || Itinuturing ka naming tunay na kaibigan ng aming pamilya.";
byRank(3259)[8] = "Dugay na siyang nag-ísip sa mga bisíta nga miabot sa piyesta. || He has been counting the guests who arrived at the fiesta. || Matagal na siyang nagbibilang ng mga bisitang dumating sa piyesta.";

// #3334 pagkabása — remove conflation with pagkabasà (getting wet)
byRank(3334)[4] = "(n) reading / manner of reading (derived noun; root: bása)";
byRank(3334)[5] = "pagbabasa / paraan ng pagbasa";
byRank(3334)[7] = "Kláro kaáyo ang íyang pagkabása sa balak atubángan sa kláse. || Her reading of the poem in front of the class was very clear. || Napakalinaw ng kanyang pagbasa ng tula sa harap ng klase.";

// #3360 pinggan — fix TL "ulam" -> "pinggan / plato"
byRank(3360)[5] = "pinggan / plato";

// #3517 naminyò — fix focus label (actor / stative, NOT object focus) & natural S2 English
byRank(3517)[4] = "(v) got married / married (past / completed, actor / stative)";
byRank(3517)[7] = "Naminyò si kúya sa íyang uyab gahápon. || My older brother got married to his girlfriend yesterday. || Nag-asawa ang kuya ko sa kanyang kasintahan kahapon.";

// #3937 kasalígan — fix POS from (n/v) to (adj)
byRank(3937)[4] = "(adj) trustworthy / reliable / dependable";
byRank(3937)[5] = "mapagkakatiwalaan / maaasahan";

// #4053 masakit — align to authentic Cebuano stative "will get sick / fall ill" (vs masakítan = get hurt)
byRank(4053)[4] = "(v) will get sick / can fall ill / will ache (potential / stative; note: 'to get hurt' is 'masakítan')";
byRank(4053)[5] = "magkakasakit / sasakit";
byRank(4053)[6] = "Mag-amping ka sa ulan aron dílì ka masakit. || Be careful in the rain so you won't get sick. || Mag-ingat ka sa ulan para hindi ka magkasakit.";
byRank(4053)[7] = "Kon dílì ka mokáon sa saktong óras, básin masakit ang ímong tiyan. || If you don't eat on time, your stomach might ache. || Kung hindi ka kakain sa tamang oras, baka sumakit ang tiyan mo.";
byRank(4053)[8] = "Pahuway úsà kay básin masakit ka tungod sa kakápoy. || Rest first because you might fall ill from exhaustion. || Magpahinga ka muna dahil baka magkasakit ka sa pagod.";

// #4535 matinahúron — remove Tagalog honorific "po" in S1, replace with natural Cebuano kinship vocatives
byRank(4535)[6] = "Matinahúron kaáyo ang mga bátà nga motáwag og Manong ug Manang sa mga tigúlang. || Children who address elders as Manong and Manang are very respectful. || Napakagalang ng mga batang tumatawag ng Manong at Manang sa mga nakatatanda.";

// #4570 tahong — keep clean tahong (green mussel; distinct from Wolff verb tàhung = put over/around)

// #4624 gipuspúsan — fix missing passive past in English gloss
byRank(4624)[4] = "(v) was struck hard / was beaten with something stiff and long (past / completed, object / locative focus)";

// #4905 kaponóngan — clean capitalization
byRank(4905)[4] = "(n) organization / association (variant of kapunóngan)";

// ---------------------------------------------------------------------------
// 2. Replace 4 Corrupted/Tagalog/Duplicate Cards + 2 Duplicate Conjunctions
//    with 6 Authentic Everyday Cebuano Words (all verified in Wolff 1972!)
// ---------------------------------------------------------------------------
const REPLACEMENTS = [
  // #1729 (was corrupted "ponô" with TL "tina"/"pluma") -> kúlon (clay cooking pot, Wolff kúlun₁)
  [
    1729,
    "kúlon",
    18,
    12,
    "(n) clay cooking pot / earthen pot",
    "palayok",
    "Naglútò si Lóla og tinuwang isdà sa karáang kúlon. || Grandma cooked fish soup in the old clay cooking pot. || Nagluto si Lola ng sinabawang isda sa lumang palayok.",
    "Mas humot ang kan-on kon lutóon sa kúlon ibábaw sa káhoy. || Rice smells more fragrant when cooked in an earthen pot over firewood. || Mas mabango ang kanin kapag niluto sa palayok sa ibabaw ng kahoy.",
    "Ampíngi ang kúlon kay dalì ra kini mabuak kon mahúlog. || Take care of the clay pot because it breaks easily if dropped. || Ingatan mo ang palayok dahil madali itong mabasag kapag nahulog.",
    "",
    null,
  ],
  // #2164 (was hallucinated "papér = pier / TL: paper") -> alingása (annoyingly noisy, Wolff alingása₁)
  [
    2164,
    "alingása",
    14,
    10,
    "(adj) annoyingly noisy / loud / boisterous",
    "maingay / nakakarindi",
    "Alingása kaáyo ang mga sakyanan sa gawas samtang nagtúon ko. || The vehicles outside are annoyingly noisy while I am studying. || Napakaingay ng mga sasakyan sa labas habang nag-aaral ako.",
    "Dílì ko katúlog kon alingása ang palíbot sa gabíi. || I cannot sleep when the surroundings are loud at night. || Hindi ako makatulog kapag maingay ang paligid sa gabi.",
    "Palíhog hináyi ang radyo kay alingása na kaáyo sa silíngan. || Please turn down the radio because it is already too noisy for the neighbors. || Pakihinaan ang radyo dahil nakakarindi na sa mga kapitbahay.",
    "",
    null,
  ],
  // #3723 (was obscure neologism "sikpat = diphthong" mapped to siplat) -> alimpúlos (whirlwind / hair whorl, Wolff alimpúlus)
  [
    3723,
    "alimpúlos",
    7,
    5,
    "(n) whirlwind / tornado / hair whorl (cowlick)",
    "ipu-ipo / puyo sa buhok",
    "Kalit nga mitúngà ang gamay nga alimpúlos sa abog sa uma. || A small whirlwind of dust suddenly appeared in the field. || Biglang lumitaw ang maliit na ipu-ipo ng alikabok sa bukid.",
    "Duha ang alimpúlos sa úlo sa gamay nga bátà. || The little child has two hair whorls on his head. || Dalawa ang puyo sa ulo ng maliit na bata.",
    "Nagdalì kami og súlod sa balay pagkakítà námò sa kusog nga alimpúlos. || We hurried inside the house when we saw the strong whirlwind. || Nagmadali kaming pumasok sa bahay nang makita namin ang malakas na ipu-ipo.",
    "",
    null,
  ],
  // #4689 (was pure Tagalog "mahiyá") -> gábon (fog / mist / medicinal Blumea herb, Wolff gábun)
  [
    4689,
    "gábon",
    5,
    4,
    "(n) fog / mist / haze (also a medicinal herb, Blumea balsamifera)",
    "hamog / ulap sa lupa / sambong",
    "Bagà kaáyo ang gábon sa búkid sa kabuntagon. || The fog on the mountain is very thick in the morning. || Napakakapal ng hamog sa bundok tuwing umaga.",
    "Hinay-hínay lang og maného kay walà makítà ang dálan tungod sa gábon. || Drive slowly because the road cannot be seen due to the mist. || Magmaneho nang dahan-dahan dahil hindi makita ang daan dahil sa hamog.",
    "Nagpabukal si Nánay og dáhon sa gábon pára tambal sa ubo. || Mother boiled Blumea leaves as a remedy for cough. || Nagpakulo si Nanay ng dahon ng sambong bilang gamot sa ubo.",
    "",
    null,
  ],
];

for (const rep of REPLACEMENTS) {
  vocab[rep[0] - 1] = rep;
}

// Fresh everyday Cebuano words to fill the 2 slots freed by deduplicating #66 kung & #100 kun
const FRESH_FOR_DEDUP_SLOTS = {
  // Replaces vacated #719 (after káon moves up to #66)
  719: [
    719,
    "núkos",
    32,
    18,
    "(n) squid",
    "pusit",
    "Mopalit ko og presko nga núkos sa merkado pára sinugba. || I will buy fresh squid at the market for grilling. || Bibili ako ng sariwang pusit sa palengke para ihawin.",
    "Lamì kaáyo ang adóbong núkos nga gilútò ni Tátay. || The squid adobo that Father cooked is very delicious. || Napakasarap ng adobong pusit na niluto ni Tatay.",
    "Daghan ang nakuha nga núkos sa mga mananagat kagabíi. || The fishermen caught a lot of squid last night. || Maraming nahuling pusit ang mga mangingisda kagabi.",
    "",
    null,
  ],
  // Replaces vacated #1457 (after kumusta moves up to #100)
  1457: [
    1457,
    "baróto",
    20,
    14,
    "(n) small outrigger boat / dugout canoe",
    "bangka",
    "Misákay kami og baróto padúng sa gamay nga isla sa atbang. || We rode an outrigger boat heading to the small island across. || Sumakay kami ng bangka papunta sa maliit na isla sa tapat.",
    "Gihigot sa mananagat ang íyang baróto sa baybáyon human mangisdà. || The fisherman tied his canoe on the shore after fishing. || Itinali ng mangingisda ang kanyang bangka sa dalampasigan pagkatapos mangisda.",
    "Gipintálan níya og asul ug putì ang íyang bag-ong baróto. || He painted his new outrigger boat blue and white. || Pininturahan niya ng asul at puti ang kanyang bagong bangka.",
    "",
    null,
  ],
};

// ---------------------------------------------------------------------------
// 3. Curate Lessons 1-10 (Ranks 1..100):
//    - Swap 6 Wikipedia/news corpus artifacts out of Lessons 1-10 with core survival words
//    - Deduplicate #66 kung & #100 kun by promoting #719 káon & #1457 kumusta
// ---------------------------------------------------------------------------
const SURVIVAL_SWAPS = [
  [9, 118],   // iningles <-> maáyo
  [46, 129],  // biktima <-> túbig
  [65, 323],  // espéling <-> salámat
  [79, 937],  // kapulisan <-> lakaw
  [83, 122],  // kinatsilà <-> ikaw
  [97, 583],  // editor <-> óo
];

for (const [rLow, rHigh] of SURVIVAL_SWAPS) {
  const tmp = vocab[rLow - 1];
  vocab[rLow - 1] = vocab[rHigh - 1];
  vocab[rHigh - 1] = tmp;
}

// Promote #719 káon into #66 (replacing duplicate kung) & #1457 kumusta into #100 (replacing duplicate kun)
vocab[66 - 1] = vocab[719 - 1];
vocab[719 - 1] = FRESH_FOR_DEDUP_SLOTS[719];

vocab[100 - 1] = vocab[1457 - 1];
vocab[1457 - 1] = FRESH_FOR_DEDUP_SLOTS[1457];

// Reassign canonical ranks 1..5000
for (let i = 0; i < vocab.length; i++) {
  vocab[i][0] = i + 1;
}

// ---------------------------------------------------------------------------
// 4. Wolff Diacritic Alignment Across ALL 5,000 Headwords & 15,000 Sentences
//    (Override Tagalog circumflexes & false final acutes -> authentic Wolff!)
// ---------------------------------------------------------------------------
const HEADWORD_WOLFF_FIXES = new Map([
  ["kapahayág", "kapahayag"],
  ["pungwáy", "pungway"],
  ["indibidwál", "indibidwal"],
  ["konsumidór", "konsumidor"],
  ["bisdák", "bisdak"],
  ["carcár", "Carcar"],
  ["pasilidád", "pasilidad"],
  ["nilupád", "nilupad"],
  ["guihulngán", "Guihulngan"],
  ["abakadhán", "abakadhan"],
  ["intán", "intan"],
  ["nagtinabangáy", "nagtinabangay"],
  ["nakab-ót", "nakab-ot"],
  ["aktibidád", "aktibidad"],
  ["kemikál", "kemikal"],
  ["pungwayón", "pungwayon"],
  ["adbentyúr", "adbentyur"],
  ["gilatíd", "gilatid"],
  ["basahoná", "basahona"],
  ["butó", "buto"],
  ["kakusgán", "kakusgan"],
  ["pagsidlák", "pagsidlak"],
  ["hinumdomán", "hinumdóman"],
  ["islám", "Islam"],
  ["kokák", "kokak"],
  ["mokiáy", "mokiay"],
  ["nakaugát", "nakaugat"],
]);

// Helper to build Unicode-aware whole-word regex (handles trailing accented vowels properly!)
const uWord = (pat) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${pat})(?![\\p{L}\\p{M}])`, "gu");

// Token-level Wolff diacritic fixes for Cebuano sentences (preserving capitalization)
const SENTENCE_WOLFF_TOKEN_FIXES = [
  // Tagalog-style circumflex -> authentic Wolff grave (final stress + final glottal)
  [uWord("(B|b)asâ"), "$1asà"],
  [uWord("(M|m)abasâ"), "$1abasà"],
  [uWord("(N|n)abasâ"), "$1abasà"],
  [uWord("(G|g)ibasâ"), "$1ibasà"],
  [uWord("(P|p)agbasâ"), "$1agbasà"],
  [uWord("(P|p)agkabasâ"), "$1agkabasà"],
  [uWord("(P|p)unô"), "$1unò"],
  [uWord("(G|g)ipunô"), "$1ipunò"],
  [uWord("(M|m)apunô"), "$1apunò"],
  [uWord("(P|p)isô"), "$1isò"],
  [uWord("(K|k)anâ"), "$1anà"],
  [uWord("(W|w)alâ"), "$1alà"],
  // False final-acute / wrong-stress tokens -> authentic Wolff
  [uWord("(W|w)ála"), "$1ala"],
  [uWord("(T|t)uó"), "$1uo"],
  [uWord("(T|t)oó"), "$1oo"],
  [uWord("(B|b)utó"), "$1uto"],
  [uWord("(P|p)abutó"), "$1abuto"],
  [uWord("(N|n)ibutó"), "$1ibuto"],
  [uWord("(N|n)agtinabangáy"), "$1agtinabangay"],
  [uWord("(K|k)apahayág"), "$1apahayag"],
  [uWord("(P|p)ungwáy"), "$1ungway"],
  [uWord("(I|i)ndibidwál"), "$1ndibidwal"],
  [uWord("(K|k)onsumidór"), "$1onsumidor"],
  [uWord("(B|b)isdák"), "$1isdak"],
  [uWord("(C|c)arcár"), "Carcar"],
  [uWord("(P|p)asilidád"), "$1asilidad"],
  [uWord("(N|n)ilupád"), "$1ilupad"],
  [uWord("(G|g)uihulngán"), "Guihulngan"],
  [uWord("(A|a)bakadhán"), "$1bakadhan"],
  [uWord("(I|i)ntán"), "$1ntan"],
  [uWord("(N|n)akab-ót"), "$1akab-ot"],
  [uWord("(N|n)akabót"), "$1akabot"],
  [uWord("(A|a)ktibidád"), "$1ktibidad"],
  [uWord("(K|k)emikál"), "$1emikal"],
  [uWord("(P|p)ungwayón"), "$1ungwayon"],
  [uWord("(A|a)dbentyúr"), "$1dbentyur"],
  [uWord("(G|g)ilatíd"), "$1ilatid"],
  [uWord("(B|b)asahoná"), "$1asahona"],
  [uWord("(K|k)akusgán"), "$1akusgan"],
  [uWord("(P|p)agsidlák"), "$1agsidlak"],
  [uWord("(H|h)inumdomán"), "$1inumdóman"],
  [uWord("(H|h)inumdumán"), "$1inumdúman"],
  [uWord("(P|p)ahinumdomán"), "$1ahinumdóman"],
  [uWord("(I|i)slám"), "Islam"],
  [uWord("(K|k)okák"), "$1okak"],
  [uWord("(M|m)okiáy"), "$1okiay"],
  [uWord("(N|n)akaugát"), "$1akaugat"],
  [uWord("(D|d)iós"), "Diyos"],
  [uWord("(A|a)má"), "$1ma"],
  [uWord("(D|d)olyár"), "$1olyar"],
  [uWord("(M|m)akapangós"), "$1akapangos"],
  [uWord("(I|i)kák"), "$1kak"],
  [uWord("(P|p)ag-kák"), "$1ag-kak"],
];

// Orthography fixes across Cebuano sentences (ug->og marker slips, kag->ka’g, kung->kon)
const SENTENCE_ORTHO_FIXES = [
  // Apostrophe-less kag -> ka’g (ka + og)
  [uWord("(K|k)ag"), "$1a’g"],
  // Unify kung -> kon in Cebuano example sentences
  [uWord("Kung"), "Kon"],
  [uWord("kung"), "kon"],
  // Explicit ug -> og marker slips identified in audit
  [/(?<![\p{L}\p{M}])(Palíhog|Palihog)\s+ug\s+(amping|lista)(?![\p{L}\p{M}])/gu, "$1 og $2"],
  [/(?<![\p{L}\p{M}])(kalimti)\s+ug\s+(timáan)(?![\p{L}\p{M}])/giu, "$1 og $2"],
  [/(?<![\p{L}\p{M}])ug\s+ahat(?![\p{L}\p{M}])/giu, "og ahat"],
  [/(?<![\p{L}\p{M}])(mokúhà|mokuha)\s+ug\s+(embargo)(?![\p{L}\p{M}])/giu, "$1 og $2"],
  [/(?<![\p{L}\p{M}])(maghátag|maghatag)\s+ug\s+(lektyur)(?![\p{L}\p{M}])/giu, "$1 og $2"],
  [/(?<![\p{L}\p{M}])(Gipalitan\s+siya\s+sa\s+íyang\s+amahan)\s+ug\s+(bag-ong\s+gitára)(?![\p{L}\p{M}])/gu, "$1 og $2"],
  [/(?<![\p{L}\p{M}])(moinom)\s+ug\s+(tambal)(?![\p{L}\p{M}])/giu, "$1 og $2"],
  [/(?<![\p{L}\p{M}])(Síge\s+siya)\s+ug\s+(ubo)(?![\p{L}\p{M}])/gu, "$1 og $2"],
  [/(?<![\p{L}\p{M}])(moági)\s+ug\s+(lábay)(?![\p{L}\p{M}])/giu, "$1 og $2"],
  [/(?<![\p{L}\p{M}])mudúol\s+ug\s+lábut(?![\p{L}\p{M}])/giu, "modúol og lábut"],
  [/(?<![\p{L}\p{M}])ug\s+damlag(?![\p{L}\p{M}])/giu, "og damlag"],
];

// Normalize POS tags in EN definitions to canonical schema: n, v, adj, adv, pron, prep, conj, part, num, intj, art, det, linker, prefix, contraction
function normalizePosPrefix(enDef) {
  return String(enDef || "").replace(/^\(([^)]+)\)/, (full, inner) => {
    const mapped = inner
      .split("/")
      .map((part) => {
        const p = part.trim().toLowerCase();
        if (p === "noun") return "n";
        if (p === "verb") return "v";
        if (p === "a" || p === "adjective") return "adj";
        if (p === "interj" || p === "interjection") return "intj";
        if (p === "adverb") return "adv";
        if (p === "preposition") return "prep";
        if (p === "conjunction") return "conj";
        if (p === "pronoun") return "pron";
        if (p === "particle") return "part";
        return p;
      })
      .join("/");
    return `(${mapped})`;
  });
}

// Genuine Spanish loanwords missing 'es' tag
const MISSING_ES_LOANS = new Set([
  "piso", "tuwalya", "pantalan", "lechon", "pala", "pochero",
  "rosaryo", "nobena", "sastre", "leche", "gitara", "kuwaderno",
  "litson", "putsero", "adobo", "menudo", "empanada", "ensaymada",
  "tsokolate", "tsinelas", "karsones", "sombrero", "relo",
  "maestra", "maestro", "estudyante", "lapis", "opisina",
  "trabaho", "sweldo", "suweldo", "negosyo", "presyo", "merkado",
  "tindero", "tindera", "kustomer", "doktor", "ospital", "botika",
  "misa", "pasko", "pista", "fiesta", "oras", "minuto", "segundo",
  "semana", "lunes", "martes", "miyerkules", "huwebes", "biyernes",
  "sabado", "dominggo", "enero", "pebrero", "marso", "abril", "mayo",
  "hunyo", "hulyo", "agosto", "septiyembre", "oktubre", "nobiyembre",
  "disyembre", "pamilya", "mama", "papa", "lola", "lolo", "tiya",
  "tiyo", "primo", "prima", "amigo", "amiga", "kumpare", "kumare",
  "ninong", "ninang", "problema", "solusyon", "ideya", "plano",
  "proyekto", "sistema", "programa", "kultura", "tradisyon",
  "relihiyon", "politika", "gobyerno", "presidente", "senador",
  "pulis", "biktima", "krimen", "korte", "huwes", "abogado", "kaso",
  "karsada", "kalsada", "kotse", "awto", "barko", "eroplano",
  "bisikleta", "biyahe", "pasahero", "bapor", "siyudad", "probinsya",
  "munisipyo", "baryo", "plasa", "parke", "kwarta", "kuwarta",
  "sentabo", "musika", "kanta", "radyo", "telebisyon", "pelikula",
  "sine", "teatro", "bola", "puwede", "pwede", "siguro", "kumusta",
  "para", "pero", "basta", "libre", "barato", "importante", "posible",
  "imposible", "sigurado", "komportable", "delikado", "seryoso",
  "guwapo", "guwapa", "gwapo", "gwapa", "loko", "bastos", "limpyo",
  "limpiyo", "presko", "asul", "berde", "lila", "gris", "kolor",
  "porma", "klase", "parte", "punto", "lista", "numero", "letra",
  "alpabeto", "diksyonaryo", "gramatika", "diptonggo", "kamatis",
  "sibuyas", "ahos", "patatas", "repolyo", "karne", "keso", "mantika",
  "asukar", "paminta", "tasa", "baso", "kutsara", "tinidor",
  "kutsilyo", "plato", "serbesa", "bino", "sigarilyo", "posporo",
  "kandila", "sabon", "sepilyo", "medyas", "sinturon", "bulsa",
  "pitaka", "maleta", "bagahe", "regalo", "sorpresa", "sekreto",
  "istorya", "estorya", "dyaryo", "peryodiko", "sobre", "selyo",
  "telepono", "makina", "baterya", "kuryente", "bombilya", "martilyo",
  "piko", "balde", "palanggana", "espada", "pistola", "bomba",
  "gera", "giyera", "sundalo", "kapitan", "heneral", "reyna",
  "prinsipe", "prinsesa", "anghel", "diyos", "santo", "santa", "krus",
  "bibliya", "prusisyon", "sementeryo", "espesyal", "normal",
  "natural", "opisyal", "lokal", "nasyonal", "internasyonal",
  "publiko", "pribado", "personal", "sosyal", "ekonomiya",
  "edukasyon", "komunikasyon", "transportasyon", "impormasyon",
  "organisasyon", "asosasyon", "komunidad", "pasilidad", "aktibidad",
  "kalidad", "seguridad", "oportunidad", "responsibilidad",
  "kapasidad", "abilidad", "realidad", "katoliko", "kristiyano",
  "protestante", "embargo", "alkalde", "gobernador", "konsehal",
  "kongresista", "embahada", "guwardiya", "tsuper", "mekaniko",
  "karpintero", "pintor", "kusinero", "panadero", "barbero",
  "labandera", "hardinero", "musikero", "artista", "inhinyero",
  "arkitekto", "dentista", "parmasyutiko", "beterinaryo", "piloto",
  "marinero", "kontador", "sekretarya", "direktor", "trabahante",
  "empleyado", "hepe", "miyembro", "kandidato", "botante", "eleksyon",
  "boto", "kampanya", "partido", "kongreso", "konstitusyon",
  "deklarasyon", "resolusyon", "petisyon", "protesta", "welga",
  "rebolusyon", "independensya", "republika", "demokrasya",
  "diktadura", "kolonya", "imperyo",
]);

let posNormalized = 0;
let esTagged = 0;
let hwFixed = 0;
let sentFixed = 0;

for (const c of vocab) {
  // 1. Headword Wolff diacritic fix
  if (HEADWORD_WOLFF_FIXES.has(c[1])) {
    c[1] = HEADWORD_WOLFF_FIXES.get(c[1]);
    hwFixed++;
  }

  // 2. POS normalization
  const normEn = normalizePosPrefix(c[4]);
  if (normEn !== c[4]) {
    c[4] = normEn;
    posNormalized++;
  }

  // 3. Etymology 'es' tagging (never overwrite existing 'es' or 'en', and skip homographs like pisò = chick)
  const plainHw = stripD(c[1]);
  if (!c[9] && MISSING_ES_LOANS.has(plainHw)) {
    // Disambiguate píso (peso, es) vs pisò (chick, native) and ámo (boss, es) vs ámò (ours, native)
    if (plainHw === "piso" && c[1] === "pisò") {
      // Native Cebuano "chick" — do NOT tag 'es'
    } else if (plainHw === "pala" && !/shovel|spade/i.test(c[4])) {
      // Only Spanish shovel
    } else {
      c[9] = "es";
      esTagged++;
    }
  }

  // 4. Sentence diacritic & orthography cleanup (only on Cebuano part before first " || ")
  for (let si = 6; si <= 8; si++) {
    const parts = String(c[si] || "").split(" || ");
    if (parts.length !== 3) continue;
    let ceb = parts[0];
    const origCeb = ceb;

    for (const [re, rep] of SENTENCE_WOLFF_TOKEN_FIXES) {
      ceb = ceb.replace(re, rep);
    }
    for (const [re, rep] of SENTENCE_ORTHO_FIXES) {
      ceb = ceb.replace(re, rep);
    }
    // Note: on tree-trunk contexts, "punò sa mangga/kahoy/lubi" -> "púnò sa ..."
    ceb = ceb.replace(/(?<![\p{L}\p{M}])(P|p)unò\s+sa\s+(mangga|kahoy|lubi|saging|balete|narra|acacia)(?![\p{L}\p{M}])/giu, "$1únò sa $2");

    if (ceb !== origCeb) {
      parts[0] = ceb;
      c[si] = parts.join(" || ");
      sentFixed++;
    }
  }
}

// Re-encode VOCAB_GZ_B64 into public/index.html
const gzB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 }).toString("base64");
const newHtml = html.replace(/const VOCAB_GZ_B64 = "[^"]+";/, `const VOCAB_GZ_B64 = "${gzB64}";`);
fs.writeFileSync(INDEX_HTML_PATH, newHtml);

// ---------------------------------------------------------------------------
// 5. Clean Non-Wolff Diacritics in archipelago-data.js, sentence-gloss.js,
//    and scripts/apply-wolff-accents.mjs
// ---------------------------------------------------------------------------
let arch = fs.readFileSync(ARCHIPELAGO_PATH, "utf8");
const archFixed = arch.replace(uWord("(P|p)unô"), "$1unò");
if (archFixed !== arch) fs.writeFileSync(ARCHIPELAGO_PATH, archFixed);

let gloss = fs.readFileSync(GLOSS_PATH, "utf8");
const glossFixed = gloss
  .replace(uWord("(K|k)anâ"), "$1anà")
  .replace(uWord("(W|w)ála"), "$1ala")
  .replace(uWord("(B|b)asâ"), "$1asà")
  .replace(uWord("(P|p)unô"), "$1unò")
  .replace(uWord("(P|p)isô"), "$1isò");
if (glossFixed !== gloss) fs.writeFileSync(GLOSS_PATH, glossFixed);

let accScript = fs.readFileSync(ACCENTS_SCRIPT_PATH, "utf8");
const accFixed = accScript
  .replace(/\/\/ walà \(none \/ not \/ lost\) vs wála \(left side\/direction — penultimate stress, no glottal\)/g, "// walà (none / not / lost) vs wala (left side/direction — final stress, no glottal per Wolff)")
  .replace(/'wála'/g, "'wala'");
if (accFixed !== accScript) fs.writeFileSync(ACCENTS_SCRIPT_PATH, accFixed);

console.log("Applied Linguistic Audit v2 VOCAB & Wolff Diacritics remediation:", {
  totalCards: vocab.length,
  hwFixed,
  posNormalized,
  esTagged,
  sentFixed,
  gzBytes: gzB64.length,
});
