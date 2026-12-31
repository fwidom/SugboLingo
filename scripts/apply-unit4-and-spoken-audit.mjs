#!/usr/bin/env node
/**
 * Deep Unit 4 Audit (Lessons 31-40, Ranks #301-#400) + App-Wide Spoken Cebuano & Wolff Diacritic Sweep
 *
 * Standards:
 *  - Bunye & Yap (1971), Cebuano Grammar Notes & Cebuano for Beginners:
 *    * Everyday spoken Cebuano (predicate-first, spoken pronouns ko/ka/ta/mi/mo,
 *      correct intensifier placement [never sentence-initial Kaáyong], proper verb voice
 *      & number agreement [modágan ko, tawgon, nagtrabáho ko], natural spoken ni- over mi-).
 *  - John U. Wolff (1972), A Dictionary of Cebuano Visayan:
 *    * Exact diacritics distinguishing minimal pairs:
 *      - taga ("from / resident of / native of", Wolff taga- w-t-113) vs tagà ("fishhook", w-t-110)!
 *    * Clean glosses free of unparsed Wolff abbreviations (e.g. #386 tigre "/ -in- a striped").
 *  - Clean Tagalog translations free of Cebuano leaks (Nakaagi) and ungrammatical sentence-initial "Pala,".
 *  - Separate similar-meaning / overlapping-domain cards within Unit 4 lessons.
 */

import fs from "node:fs";
import zlib from "node:zlib";

const HTML_PATH = "public/index.html";
const DICT_PATH = "public/wolff-dict.bin";
const GRAMMAR_PATH = "public/grammar-data.js";

const html = fs.readFileSync(HTML_PATH, "utf8");
const m = html.match(/const VOCAB_GZ_B64\s*=\s*"([^"]+)";/);
if (!m) throw new Error("VOCAB_GZ_B64 not found in public/index.html");
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], "base64")).toString("utf8"));

let cardEdits = 0;
let appWideSentenceUpdates = 0;

function setCardFields(expectedHw, rankHint, fields) {
  let idx = vocab.findIndex((v) => v[1] === expectedHw && v[0] === rankHint);
  if (idx === -1) idx = vocab.findIndex((v) => v[1] === expectedHw);
  if (idx === -1) throw new Error(`Card not found: "${expectedHw}" (hint #${rankHint})`);
  const row = vocab[idx];
  if (fields.hw !== undefined) row[1] = fields.hw;
  if (fields.en !== undefined) row[4] = fields.en;
  if (fields.tl !== undefined) row[5] = fields.tl;
  if (fields.s1 !== undefined) row[6] = fields.s1;
  if (fields.s2 !== undefined) row[7] = fields.s2;
  if (fields.s3 !== undefined) row[8] = fields.s3;
  cardEdits++;
}

// ============================================================================
// 1. UNIT 4 CARD-BY-CARD DEEP AUDIT (Lessons 31-40, Ranks #301-#400)
// ============================================================================

// #303 nílang — 5-vowel lingkoránan in S1, fix malformed "Gipistihan" -> "Gisaulog" in S2
setCardFields("nílang", 303, {
  s1: "Gipang-áyo nílang tanan ang mga gubà nga lingkoránan. || They all repaired the broken chairs. || Inayos nilang lahat ang mga sirang upuan.",
  s2: "Gisaulog nílang malipáyon ang adlawng natawhan sa ílang inahan. || They happily celebrated their mother's birthday. || Masaya nilang ipinagdiwang ang kaarawan ng kanilang ina.",
});

// #304 sakit — spoken Náay instead of Adúnay in S2
setCardFields("sakit", 304, {
  s2: "Náay tambal ang matag sakit kon magpatambal ka sa doktor. || Every illness has a cure if you seek treatment from a doctor. || May gamot ang bawat sakit kung magpapagamot ka sa doktor.",
});

// #305 kadaghánan — predicate-first S1, deduplicate S3 from S1
setCardFields("kadaghánan", 305, {
  s1: "Nisugot ang kadaghánan sa mga táwo sa bag-ong lagdà. || The majority of the people agreed to the new rule. || Sumang-ayon ang karamihan sa mga tao sa bagong patakaran.",
  s3: "Gíkan sa probinsya ang kadaghánan sa mga estudyante dinhi. || Most of the students here are from the province. || Galing sa probinsya ang karamihan sa mga estudyante rito.",
});

// #306 pila — fix Tagalog "Ilan kilo" -> "Ilang kilo" in S1
setCardFields("pila", 306, {
  s1: "Pila ka kílo sa bugas ang ímong gipalit sa merkádo? || How many kilos of rice did you buy at the market? || Ilang kilo ng bigas ang binili mo sa palengke?",
});

// #307 publiko — fix TL "Buksan" ("open it") -> "Bukas" ("is open") in S1, deduplicate S3 from S1
setCardFields("publiko", 307, {
  s1: "Abli kini nga parke pára sa publiko matag adlaw. || This park is open to the public every day. || Bukas ang parkeng ito sa publiko araw-araw.",
  s3: "Kinahanglan magmatngon ta sa mga publiko nga lugar. || We need to be careful in public places. || Kailangan nating mag-ingat sa mga pampublikong lugar.",
});

// #309 adláwa — natural spoken "karong adláwa" / "niadtong adláwa" (not bare "ang adláwa"), deduplicate S3 from S1
setCardFields("adláwa", 309, {
  s1: "Busy kaáyo ko karong adláwa tungod sa daghang trabáho. || I am very busy today because of a lot of work. || Abalang-abala ako ngayong araw dahil sa dami ng trabaho.",
  s2: "Dílì gyud nákò malimtan niadtong adláwa nga nagkítà ta. || I will really never forget that day when we met. || Hindi ko talaga malilimutan noong araw na nagkita tayo.",
  s3: "Ínit kaáyo karong adláwa búsà inom og daghang túbig. || It is very hot today so drink plenty of water. || Napakainit ngayong araw kaya uminom ka ng maraming tubig.",
});

// #310 ánà — deduplicate S3 from S1
setCardFields("ánà", 310, {
  s3: "Gusto ko mopalit og sapátos nga paréhas ánà. || I want to buy shoes like that. || Gusto kong bumili ng sapatos na katulad niyan.",
});

// #311 paági — deduplicate S3 from S1
setCardFields("paági", 311, {
  s3: "Nindot kaáyo ang íyang paági sa pagtudlò sa mga bátà. || Her way of teaching the children is really nice. || Napakaganda ng paraan niya sa pagtuturo sa mga bata.",
});

// #312 gisulat — deduplicate S3 from S1
setCardFields("gisulat", 312, {
  s3: "Gisulat níya ang tanang gastóhan sa gamay nga notbuk. || She wrote all the expenses in a small notebook. || Isinulat niya ang lahat ng gastusin sa maliit na kuwaderno.",
});

// #313 taas — natural Cebuano "gisáka" & "ganíha" instead of "gi-hiking" & "ganína" in S3
setCardFields("taas", 313, {
  s3: "Taas kaáyo ang bungtod nga ámong gisáka ganíha. || The hill we climbed earlier was very high. || Napakataas ng burol na inakyat namin kanina.",
});

// #316 maestra — spoken nímo instead of kanímo in S3
setCardFields("maestra", 316, {
  s3: "Kinsa ang maestra nga nagtudlò nímo sa pagbása kaniadto? || Who was the teacher who taught you how to read back then? || Sino ang titser na nagturo sa iyo magbasa noon?",
});

// #317 kaniadto — spoken Nagpuyò mi in S2, spoken magdúlà pa tag in S3
setCardFields("kaniadto", 317, {
  s2: "Nagpuyò mi kaniadto sa lungsod sa Carcar. || We used to live in the town of Carcar in the past. || Nanirahan kami noon sa bayan ng Carcar.",
  s3: "Kaniadto, magdúlà pa tag patintéro sa dálan matag hápon. || In the past, we used to play patintero on the street every afternoon. || Noong dati, naglalaro pa tayo ng patintero sa kalsada tuwing hapon.",
});

// #318 láin — fix "palámi" ("seasoning") -> "lamì" ("taste") in S2, spoken Náay in S3
setCardFields("láin", 318, {
  s2: "Láin ang lamì sa lútò sa ákong nánay, lamían gyud kaáyo. || My mother's cooking has a distinct taste; it's really delicious. || Iba ang lasa ng luto ng aking nanay, napakasarap talaga.",
  s3: "Náay láin nga dálan pára mas madalì ang pag-ulì. || There is another road so that going home is faster. || May ibang daan para mas mabilis ang pag-uwi.",
});

// #319 mata — replace unnatural/duplicate S1 & S3 ("fast eyes at reading/looking at clock") with natural spoken Cebuano
setCardFields("mata", 319, {
  s1: "Nagsakit ang ákong mata kay dugay ko nagtan-aw sa selpon. || My eyes hurt because I looked at my phone for too long. || Sumasakit ang mata ko dahil matagal akong tumingin sa selpon.",
  s3: "Nindot kaáyo og mata ang gamay nga bátà. || The little child has very pretty eyes. || Napakaganda ng mga mata ng maliit na bata.",
});

// #320 nangutána — fix wrong Tagalog verb "Nagturo" ("taught") -> "Nagtanong" ("asked") in S1
setCardFields("nangutána", 320, {
  s1: "Nangutána ang maestra kon kinsa ang walà makabúhat sa proyekto. || The teacher asked who didn't finish the project. || Nagtanong ang guro kung sino ang hindi nakagawa ng proyekto.",
});

// #321 abril — fix redundant/calqued S3 ("Moadto mo ba sa bakasyon karong bulána sa Abril")
setCardFields("abril", 321, {
  s3: "Magbakasyon mo ba karong búlan sa Abril? || Are you going on vacation this month of April? || Magbabakasyon ba kayo ngayong buwan ng Abril?",
});

// #323 espéling — fix wrong verb "Gihulagway" ("described") -> "Gipasabot" ("explained") in S2, spoken Susíha in S3
setCardFields("espéling", 323, {
  s2: "Gipasabot sa maestro ang husto nga espéling sa púlong. || The teacher explained the correct spelling of the word. || Ipinaliwanag ng guro ang tamang espeling ng salita.",
  s3: "Susíha pag-áyo ang espéling sa ímong ngálan. || Check the spelling of your name carefully. || Suriing mabuti ang espeling ng iyong pangalan.",
});

// #324 buntag — spoken Nagsúgod mi in S2
setCardFields("buntag", 324, {
  s2: "Nagsúgod mi og trabáho sayo sa buntag aron mahuman dáyon. || We started working early in the morning to finish quickly. || Nagsimula kaming magtrabaho nang maaga sa umaga para agad matapos.",
});

// #325 pebrero — spoken Náay pista in S1, spoken Mag-anibersaryo mi in S3
setCardFields("pebrero", 325, {
  s1: "Náay pista sa ámong baryo karong Pebrero. || There is a fiesta in our village this February. || May pista sa aming baryo ngayong Pebrero.",
  s3: "Mag-anibersaryo mi sa Pebrero sunod nga túig. || We will have our anniversary next February. || Mag-aanibersaryo kami sa Pebrero sa susunod na taon.",
});

// #326 mosunod — predicate-first S2, deduplicate S3 from S1
setCardFields("mosunod", 326, {
  s2: "Kanúnay mosunod ang bátà sa mga lagdà sa balay. || The child always follows the rules of the house. || Laging sumusunod ang bata sa mga alituntunin sa bahay.",
  s3: "Mosunod ang ámong grúpo sa ílang desisyon. || Our group will follow their decision. || Susunod ang aming grupo sa kanilang desisyon.",
});

// #327 pamaagi — spoken Nangítà mi in S1, deduplicate S3 from S2 (both about cooking)
setCardFields("pamaagi", 327, {
  s1: "Nangítà mi og bag-ong pamaagi pára mopaspas ang trabáho. || We are looking for a new method to make the work faster. || Naghahanap kami ng bagong paraan para bumilis ang trabaho.",
  s3: "Unsa may ímong pamaagi sa pagtipig og kwarta matag búlan? || What is your method for saving money every month? || Ano ang paraan mo sa pag-iipon ng pera bawat buwan?",
});

// #328 tagà -> taga — CRITICAL WOLFF FIX: tagà = "fishhook", taga- = "from / resident of / native of"!!
const tagaKey = vocab.some((v) => v[1] === "tagà" && v[0] === 328) ? "tagà" : "taga";
setCardFields(tagaKey, 328, {
  hw: "taga",
  en: "(pref/adv) from / resident of / native of (denoting origin; note: 'tagà' with glottal stop means 'fishhook')",
  tl: "taga- / mula sa (paalala: 'tagà' na may impit ay kawil ng pamingwit)",
  s1: "Taga diin ka man nga dapit? || Where are you from? || Taga-saan ka ba na lugar?",
  s2: "Taga Cebu ang ákong mga ginikánan. || My parents are from Cebu. || Taga-Cebu ang aking mga magulang.",
  s3: "Taga diin man kining mga bisíta nga nangabot karon? || Where are these visitors who arrived today from? || Taga-saan ba itong mga bisita na dumating ngayon?",
});

// #333 sugboánon — natural everyday spoken S3 (replace textbook "Ísip usa ka")
setCardFields("sugboánon", 333, {
  s3: "Sugboánon ko ug ganáhan kaáyo ko sa átong mga pista. || I am Cebuano and I really enjoy our fiestas. || Sebwano ako at gustong-gusto ko ang ating mga pista.",
});

// #334 hangtud — fix missing verb affix in S2 ("Trabáho ko" -> "Nagtrabáho ko")
setCardFields("hangtud", 334, {
  s2: "Nagtrabáho ko hangtud alas singko sa hápon. || I work until five o'clock in the afternoon. || Nagtatrabaho ako hanggang alas singko ng hapon.",
});

// #335 tindáhan — fix plural verb "Manágan ko" -> singular "Modágan ko" in S2, spoken Náa bay in S3
setCardFields("tindáhan", 335, {
  s2: "Modágan ko sa tindáhan pára mopalit og súkà. || I will run to the store to buy vinegar. || Tatakbo ako sa tindahan para bumili ng suka.",
  s3: "Náa bay tindáhan dinhi nga namaligyà og bugnaw nga túbig? || Is there a store here that sells cold water? || May tindahan ba rito na nagbebenta ng malamig na tubig?",
});

// #336 ubos — broaden gloss, 5-vowel yáwe in S3
setCardFields("ubos", 336, {
  en: "(n/adj) beneath / under / below / low",
  s3: "Tan-áwa kon náa ba ang yáwe ubos sa alpombra. || Check if the key is beneath the rug. || Tingnan mo kung nandoon ang susi sa ilalim ng alpombra.",
});

// #337 línog — fix Cebuano verb "Nakaagi" leaked into Tagalog in S3
setCardFields("línog", 337, {
  s3: "Nakaagi ka na ba og línog samtang nagtrabáho? || Have you ever experienced an earthquake while working? || Nakaranas ka na ba ng lindol habang nagtatrabaho?",
});

// #339 milyon — natural Cebuano "usa ka milyon" in S1 & S2
setCardFields("milyon", 339, {
  s1: "Usa ka milyon na ka táwo ang nabakunáhan sa probinsya. || One million people have already been vaccinated in the province. || Isang milyon nang tao ang nabakunahan sa probinsya.",
  s2: "Nagkinahanglan sila og usa ka milyon ka pésos pára sa proyekto. || They need one million pesos for the project. || Kailangan nila ng isang milyong piso para sa proyekto.",
});

// #341 túod — fix ungrammatical Tagalog sentence-initial "Pala," in S1 & S3, natural spoken Cebuano
setCardFields("túod", 341, {
  s1: "Ay túod, gimingaw na kaáyo ko sa ákong pamilya. || By the way, I miss my family so much. || Oo nga pala, namimiss ko na talaga ang pamilya ko.",
  s3: "Túod diay, nakalimot ko nga náay míting karong alas dos. || By the way, I forgot that there is a meeting at two o'clock. || Oo nga pala, nakalimutan ko na may miting ngayong alas dos.",
});

// #342 iring — 5-vowel consistency lamésa in S3
setCardFields("iring", 342, {
  s3: "Gikáwat sa iring ang sud-an nga náa sa lamésa. || The cat stole the food that was on the table. || Ninakaw ng pusa ang ulam na nasa mesa.",
});

// #345 kadtong — natural Cebuano syntax for kadtong in S1 (was missing sa before kadtong)
setCardFields("kadtong", 345, {
  s1: "Nindot pa gyud hinumduman kadtong mga adlaw nga nag-eskwela pa ta. || Those days when we were still in school are still so nice to remember. || Masarap pa ring alalahanin iyong mga araw na nag-aaral pa tayo.",
});

// #347 kahulógan — deduplicate S3 from S1
setCardFields("kahulógan", 347, {
  s3: "Lawom kaáyo ang kahulógan sa kanta nga ámong gipaminaw. || The song we listened to has a very deep meaning. || Napakalalim ng kahulugan ng kantang pinakinggan namin.",
});

// #348 nagpuyò — deduplicate S3 from S1
setCardFields("nagpuyò", 348, {
  s3: "Dugay na kaáyo mi nagpuyò duol sa eskwelahan. || We have been living near the school for a very long time. || Matagal na kaming nakatira malapit sa paaralan.",
});

// #349 plastik — deduplicate S3 from S1
setCardFields("plastik", 349, {
  s3: "Palíhog ilábay ang mga plastik nga botelya sa sakto nga basurahan. || Please throw the plastic bottles in the proper trash bin. || Pakitapon ang mga plastik na bote sa tamang basurahan.",
});

// #350 áni — fix nonsensical S2 ("Why did the harvest happen this way this year?") to clean harvest usage
setCardFields("áni", 350, {
  s2: "Daghan kaáyo og áni nga humay ang mga mag-uuma karong tuíga. || The farmers have a huge rice harvest this year. || Napakaraming ani ng palay ng mga magsasaka ngayong taon.",
});

// #351 punóan — deduplicate S3 from S1
setCardFields("punóan", 351, {
  s3: "Nitanom mi og bag-ong punóan sa mangga sa luyo sa balay. || We planted a new mango tree behind the house. || Nagtanim kami ng bagong puno ng mangga sa likod ng bahay.",
});

// #352 pag-áyo — fix awkward "Palíhog pag-áyo" (means "please repair") -> "Tarónga pag-áyo" ("do carefully/well") in S3
setCardFields("pag-áyo", 352, {
  s3: "Tarónga pag-áyo ang ímong sinulat pára mabása nákò. || Write carefully so that I can read it. || Ayusin mong mabuti ang iyong sulat para mabasa ko.",
});

// #355 bátang — deduplicate S3 from S1
setCardFields("bátang", 355, {
  s3: "Buótan ug matinahúron kaáyo ang bátang babáye sa ílang silíngan. || Their neighbor's young girl is very kind and respectful. || Napakabait at magalang ng batang babae ng kanilang kapitbahay.",
});

// #356 lima — spoken Náay / Náa koy in S2 & S3
setCardFields("lima", 356, {
  s2: "Náay lima ka sakop ang ílang grúpo sa proyekto. || Their project group has five members. || May limang miyembro ang kanilang grupo sa proyekto.",
  s3: "Náa koy lima ka mansánas sa sulod sa bág. || I have five apples inside the bag. || Mayroon akong limang mansanas sa loob ng bag.",
});

// #358 kabáyò — replace bizarre S3 ("Why did you bring a horse on the road?")
setCardFields("kabáyò", 358, {
  s3: "Gigámit sa mga mag-uuma ang kabáyò pára magdala og bug-at nga karga. || Farmers use the horse to carry heavy loads. || Ginagamit ng mga magsasaka ang kabayo para magdala ng mabigat na karga.",
});

// #360 kuno — deduplicate S3 from S2
setCardFields("kuno", 360, {
  s3: "Walay kláse kuno ugmà kay kusog ang ulan. || They say there are no classes tomorrow because of the heavy rain. || Wala raw pasok bukas dahil malakas ang ulan.",
});

// #361 hángin — deduplicate S3 from S1
setCardFields("hángin", 361, {
  s3: "Nagpalupad og tabanog ang mga bátà kay maáyo ang hángin. || The children are flying kites because the wind is good. || Nagpapalipad ng saranggola ang mga bata dahil maganda ang hangin.",
});

// #362 lúmad — fix garbled Tagalog "nagtayong ito" in S2, predicate-first S3
setCardFields("lúmad", 362, {
  s2: "Lúmad nga Sugboánon ang nagtúkod niíning karáang balay. || A native Cebuano built this old house. || Katutubong Cebuano ang nagtayo ng lumang bahay na ito.",
  s3: "Nagpuyò ang mga lúmad sa kinahiladman sa lasang. || The indigenous people live deep in the forest. || Nakatira ang mga katutubo sa kailaliman ng gubat.",
});

// #364 pagtudlò — deduplicate S3 from S1
setCardFields("pagtudlò", 364, {
  s3: "Napulo na ka túig ang íyang kasinatían sa pagtudlò. || She already has ten years of experience in teaching. || Sampung taon na ang kanyang karanasan sa pagtuturo.",
});

// #365 sinulatan — deduplicate S3 from S2 (near-identical!)
setCardFields("sinulatan", 365, {
  s3: "Limpyo ug hapsay kaáyo ang sinulatan sa ámong maestra sa pisára. || Our teacher's handwriting on the board is very clean and neat. || Napakalinis at maayos ng sulat-kamay ng aming guro sa pisara.",
});

// #367 estorya — expand gloss to include (n) story/conversation, deduplicate S3 from S1
setCardFields("estorya", 367, {
  en: "(n/v) story / conversation / tell a story / chat",
  tl: "kuwento / usapan / magkuwento",
  s3: "Nindot kaáyo ang estorya sa salída nga ámong gitan-aw kagabíi. || The story of the movie we watched last night was really good. || Napakaganda ng kuwento ng pelikulang pinanood namin kagabi.",
});

// #368 sapà — spoken Nalígò mi in S1, predicate-first S3
setCardFields("sapà", 368, {
  s1: "Nalígò mi sa sapà kagahápon uban sa ákong mga ig-agaw. || We swam in the stream yesterday with my cousins. || Naligo kami sa sapa kahapon kasama ang mga pinsan ko.",
  s3: "Nalingaw ang mga bátà og langoy sa sapà. || The children enjoyed swimming in the stream. || Nag-enjoy ang mga bata sa paglangoy sa sapa.",
});

// #369 giila — deduplicate S3 from S2
setCardFields("giila", 369, {
  s3: "Giila sa tanan ang maong dapit tungod sa limpyo nga baybáyon. || That place is known by everyone for its clean beach. || Kilala ng lahat ang lugar na iyon dahil sa malinis na dalampasigan.",
});

// #370 sunod — spoken Magbakasyon mi in S1, CRITICAL voice fix "motawag" (active) -> "tawgon" (passive "be called") in S2
setCardFields("sunod", 370, {
  s1: "Magbakasyon mi sa Manila sunod semána. || We will spend a vacation in Manila next week. || Magbabakasyon kami sa Maynila sa susunod na linggo.",
  s2: "Kinsa ang sunod nga tawgon sa opisína? || Who is next to be called into the office? || Sino ang sunod na tatawagin sa opisina?",
});

// #371 jud — deduplicate S3 from S1
setCardFields("jud", 371, {
  s3: "Tinúod jud diay nga nindot kaáyo ang isla sa Bohol. || It is really true that the island of Bohol is very beautiful. || Totoo nga talaga na napakaganda ng isla ng Bohol.",
});

// #372 kuryente — deduplicate S3 from S1
setCardFields("kuryente", 372, {
  s3: "Palonga ang mga sugà pára makadaginot ta sa kuryente. || Turn off the lights so we can save on electricity. || Patayin ang mga ilaw para makatipid tayo sa kuryente.",
});

// #373 kalípay — deduplicate S3 from S1
setCardFields("kalípay", 373, {
  s3: "Nagdala og dakong kalípay sa balay ang pagkatawo sa bátà. || The birth of the baby brought great joy to the home. || Nagdala ng malaking kasiyahan sa bahay ang pagsilang ng sanggol.",
});

// #374 katawhan — deduplicate S3 from S1
setCardFields("katawhan", 374, {
  s3: "Nangítà ang katawhan og mas baráto nga palalíton sa merkádo. || The public is looking for cheaper goods at the market. || Naghahanap ang taumbayan ng mas murang bilihin sa palengke.",
});

// #375 irò — 5-vowel manghod in S1, natural spoken Síge og paghot in S2
setCardFields("irò", 375, {
  s1: "Nakaangkon og itom nga irò ang ákong manghod. || My younger sibling got a black dog. || Nagkaroon ng itim na aso ang aking nakababatang kapatid.",
  s2: "Síge og paghot ang irò sa silíngan gabíi. || The neighbor's dog kept barking last night. || Patuloy na tahol ng tahol ang aso ng kapitbahay kagabi.",
});

// #376 tambal — spoken Náa bay in S2
setCardFields("tambal", 376, {
  s2: "Náa bay tambal sa sakit sa úlo dinhi? || Is there any medicine for a headache here? || Mayroon bang gamot sa sakit ng ulo rito?",
});

// #378 kalit — spoken niulan instead of literary miulan in S3
setCardFields("kalit", 378, {
  s3: "Kalit lang niulan samtang naglakaw mi sa gawas. || It suddenly rained while we were walking outside. || Biglang umulan habang naglalakad kami sa labas.",
});

// #381 lokal — natural Cebuano modifier order "lokal nga eleksyon" in S2
setCardFields("lokal", 381, {
  s2: "Nagpláno ang ámong barangay pára sa umaábot nga lokal nga eleksyon. || Our barangay is planning for the upcoming local elections. || Nagpaplano ang aming barangay para sa darating na lokal na eleksyon.",
});

// #382 íla — CRITICAL grammar fix: ungrammatical "íya sa íla" -> "íla ni" in S2, natural spoken S3
setCardFields("íla", 382, {
  s2: "Kining sakyanana dílì ámò, íla ni. || This car is not ours, it is theirs. || Itong kotse ay hindi amin, kanila ito.",
  s3: "Dílì nátò ni hikapon kay íla man ni nga gámit. || Let's not touch this because these belongings are theirs. || Huwag natin itong hawakan dahil kanila ang gamit na ito.",
});

// #385 kaáyong — CRITICAL Bunye & Yap fix: kaáyong CANNOT start a sentence; it follows an adjective/adverb!
setCardFields("kaáyong", 385, {
  s1: "Lamì kaáyong pagkalútò sa isdà nga giandam ni Nánay. || The fish prepared by Mother is cooked very deliciously. || Napakasarap ng pagkakaluto ng isdang inihanda ni Nanay.",
  s2: "Maáyo kaáyong mosáyaw ang anak sa ámong silíngan. || Our neighbor's child dances very well. || Napakagaling sumayaw ng anak ng aming kapitbahay.",
  s3: "Ganáhan kaáyong motan-aw og sine ang ákong mga higála. || My friends really love watching movies. || Mahilig na mahilig manood ng sine ang mga kaibigan ko.",
});

// #386 tigre — strip unparsed Wolff raw abbreviation "/ -in- a striped" from EN gloss
setCardFields("tigre", 386, {
  en: "(n) tiger",
});

// #388 niánà — fix ungrammatical Tagalog "sa niyan na problema" in S1
setCardFields("niánà", 388, {
  s1: "Walà ko kasabot niánà nga probléma sa trabahóan. || I do not understand that problem at the workplace. || Hindi ko naiintindihan ang problemang iyan sa trabaho.",
});

// #389 ngáno — deduplicate S3 from S2
setCardFields("ngáno", 389, {
  s3: "Ngáno man nga nagdali-dalì ka og lakaw ganíha? || Why were you in such a hurry to leave earlier? || Bakit ka ba nagmamadaling umalis kanina?",
});

// #390 kanátò — more natural spoken S3
setCardFields("kanátò", 390, {
  s3: "Kini nga balay dakò ra kaáyo pára kanátò. || This house is too big for us. || Ang bahay na ito ay masyadong malaki para sa atin.",
});

// #391 paréhas — deduplicate S3 from S1 (both about sapátos)
setCardFields("paréhas", 391, {
  s3: "Paréhas ra ba ang presyo sa isdà dinhi ug sa merkádo? || Is the price of fish the same here as at the market? || Pareho lang ba ang presyo ng isda rito at sa palengke?",
});

// #392 tagsúlat — spoken pára mopirma in S2
setCardFields("tagsúlat", 392, {
  s2: "Nitambong ang tagsúlat sa seminar pára mopirma sa mga libro. || The author attended the seminar to sign books. || Dumalo ang manunulat sa seminar para pumirma ng mga libro.",
});

// #395 amígo — spoken pára námò in S2
setCardFields("amígo", 395, {
  s2: "Nipalit og panihápon ang ákong amígo pára námò. || My close friend bought dinner for us. || Bumili ng hapunan ang aking kaibigan para sa amin.",
});

// #396 manok — capitalize Nánay & Lóla
setCardFields("manok", 396, {
  s1: "Nipalit si Nánay og tulo ka manok sa merkádo. || Mother bought three chickens at the market. || Bumili si Nanay ng tatlong manok sa palengke.",
  s2: "Gisabawan ni Lóla ang manok pára sa panihápon. || Grandmother cooked chicken soup for dinner. || Sinabawan ni Lola ang manok para sa hapunan.",
});

// #397 antígo — everyday spoken Cebuano motokar (instead of Tagalog-influenced motugtog) in S3
setCardFields("antígo", 397, {
  s3: "Antígo siya motokar og gitára sukad pa sa bátà pa siya. || He has known how to play the guitar since he was a child. || Marunong siyang tumugtog ng gitara mula pa noong bata siya.",
});

// #398 inyong — deduplicate S3 from S2
setCardFields("inyong", 398, {
  s3: "Nindot kaáyo ang inyong bag-ong balay duol sa baybáyon. || Your new house near the beach is very beautiful. || Napakaganda ng bago ninyong bahay malapit sa dalampasigan.",
});

// #400 katsílà — capitalize proper noun Katsílà, deduplicate S3 from S2
setCardFields("katsílà", 400, {
  s1: "Gisaysay sa maestra ang kasaysáyan sa pag-abot sa mga Katsílà. || The teacher explained the history of the Spaniards' arrival. || Ipinaliwanag ng guro ang kasaysayan ng pagdating ng mga Kastila.",
  s2: "Dúnay karáan nga simbahan nga gihímò sa panahon sa mga Katsílà. || There is an old church built during the Spanish era. || May lumang simbahan na itinayo noong panahon ng mga Kastila.",
  s3: "Daghan og púlong sa Binisayà nga gíkan sa pinulóngang Katsílà. || Many Visayan words come from the Spanish language. || Maraming salita sa Bisaya ang galing sa wikang Kastila.",
});

// ============================================================================
// 2. APP-WIDE SURGICAL + SYSTEMATIC SWEEP (patterns uncovered in Unit 4)
// ============================================================================

const WB = "(?<![\\p{L}\\p{M}])";
const WE = "(?![\\p{L}\\p{M}])";
const stripD = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function preserveCase(orig, repl) {
  if (!orig) return repl;
  if (orig[0] === orig[0].toUpperCase() && orig[0] !== orig[0].toLowerCase()) {
    return repl[0].toUpperCase() + repl.slice(1);
  }
  return repl;
}

const POST_VERBAL_KAMI_SPOKEN = [
  [/\bMobakasyon kami\b/g, "Magbakasyon mi"],
  [/\bNagpuyò kami\b/g, "Nagpuyò mi"],
  [/\bNagsúgod kami\b/g, "Nagsúgod mi"],
  [/\bNalígò kami\b/g, "Nalígò mi"],
  [/\bNagpangità kami\b/g, "Nagpangità mi"],
];

for (const row of vocab) {
  const hwBare = stripD(row[1]);
  for (let si = 6; si <= 8; si++) {
    if (typeof row[si] !== "string" || !row[si].includes("||")) continue;
    const parts = row[si].split(" || ");
    let ceb = parts[0];
    const orig = ceb;

    if (!hwBare.startsWith("mi")) {
      ceb = ceb.replace(new RegExp(WB + "miulan" + WE, "giu"), (f) => preserveCase(f, "niulan"));
    }

    if (!["kami", "kaming"].includes(hwBare)) {
      for (const [re, repl] of POST_VERBAL_KAMI_SPOKEN) {
        ceb = ceb.replace(re, repl);
      }
    }

    if (ceb !== orig) {
      parts[0] = ceb;
      row[si] = parts.join(" || ");
      appWideSentenceUpdates++;
    }
  }
}

// Fix all 8 origin-prefix "tagà" -> Wolff "taga" in public/grammar-data.js
let grammarSrc = fs.readFileSync(GRAMMAR_PATH, "utf8");
const grammarTagas = (grammarSrc.match(/tagà/giu) || []).length;
if (grammarTagas > 0) {
  grammarSrc = grammarSrc
    .replace(/Tagà/gu, "Taga")
    .replace(/tagà/gu, "taga");
  fs.writeFileSync(GRAMMAR_PATH, grammarSrc, "utf8");
}

// ============================================================================
// 3. SEPARATE SIMILAR-MEANING / OVERLAPPING-DOMAIN CARDS IN UNIT 4 LESSONS
// ============================================================================

const wb = JSON.parse(zlib.gunzipSync(fs.readFileSync(DICT_PATH)).toString("utf8"));

// Immediately remap #328 taga to Wolff w-t-113 (taga- "from / native of") instead of w-t-110 (tagà₁ "fishhook")
const tagaCardIdx = vocab.findIndex((v) => v[1] === "taga");
const tagaWolffIdx = wb.entries.findIndex((e) => e.id === "w-t-113");
let remappedTaga = false;
if (tagaCardIdx !== -1 && tagaWolffIdx !== -1 && wb.cardMap[tagaCardIdx] !== tagaWolffIdx) {
  wb.cardMap[tagaCardIdx] = tagaWolffIdx;
  remappedTaga = true;
}

const UNIT4_SWAPS = [
  ["pebrero", "porma", 33],      // L33 (#325) <-> L38 (#377): separates February from April & July
  ["hulyo", "plastik", 33],      // L33 (#330) <-> L35 (#349): separates July from April
  ["kabáyò", "publiko", 36],     // L36 (#358) <-> L31 (#307): separates horse from #357 háyop (domestic animal)
  ["kanátò", "túnaw", 39],       // L39 (#390) <-> L37 (#366): separates kanátò from #382 íla & #388 niánà
  ["sayop", "ubos", 31],         // L31 (#308) <-> L34 (#336): separates sayop (wrong) from #301 husto (right)
];

let swapsApplied = 0;
for (const [hwA, hwB, origLessonA] of UNIT4_SWAPS) {
  const idxA = vocab.findIndex((v) => v[1] === hwA);
  const idxB = vocab.findIndex((v) => v[1] === hwB);
  if (idxA === -1 || idxB === -1) throw new Error(`Swap target missing: ${hwA} <-> ${hwB}`);
  if (Math.floor(idxA / 10) + 1 !== origLessonA) continue;

  const tmp = vocab[idxA];
  vocab[idxA] = vocab[idxB];
  vocab[idxB] = tmp;
  vocab[idxA][0] = idxA + 1;
  vocab[idxB][0] = idxB + 1;

  const tmpMap = wb.cardMap[idxA];
  wb.cardMap[idxA] = wb.cardMap[idxB];
  wb.cardMap[idxB] = tmpMap;

  for (const idx of [idxA, idxB]) {
    const entry = wb.entries[wb.cardMap[idx]];
    if (entry && entry.sup && entry.id.startsWith("w-sup-")) {
      entry.id = `w-sup-${idx + 1}`;
    }
  }
  swapsApplied++;
}

if (swapsApplied > 0 || remappedTaga) {
  fs.writeFileSync(DICT_PATH, zlib.gzipSync(Buffer.from(JSON.stringify(wb), "utf8"), { level: 9 }));
}

const newB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 }).toString("base64");
let newHtml = html.replace(/const VOCAB_GZ_B64\s*=\s*"[^"]+";/, `const VOCAB_GZ_B64 = "${newB64}";`);
newHtml = newHtml
  .replace(/grammar-data\.js\?v=\d+/g, "grammar-data.js?v=18")
  .replace(/archipelago-data\.js\?v=\d+/g, "archipelago-data.js?v=18")
  .replace(/sentence-gloss\.js\?v=\d+/g, "sentence-gloss.js?v=18")
  .replace(/wolff-dictionary\.js\?v=\d+/g, "wolff-dictionary.js?v=18");
fs.writeFileSync(HTML_PATH, newHtml, "utf8");

console.log(`✅ Unit 4 + App-Wide Spoken Cebuano Audit Complete:`);
console.log(`   - Explicit card edits applied: ${cardEdits}`);
console.log(`   - App-wide sweep sentence updates: ${appWideSentenceUpdates}`);
console.log(`   - grammar-data.js origin tagà->taga fixes: ${grammarTagas}`);
console.log(`   - Remapped #328 taga to Wolff w-t-113: ${remappedTaga}`);
console.log(`   - Unit 4 same-lesson swaps applied: ${swapsApplied}`);
