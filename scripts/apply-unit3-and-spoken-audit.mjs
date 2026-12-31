#!/usr/bin/env node
/**
 * Deep Unit 3 Audit (Lessons 21-30, Ranks #201-#300) + App-Wide Spoken Cebuano & Wolff Diacritic Sweep
 *
 * Standards:
 *  - Bunye & Yap (1971), Cebuano Grammar Notes & Cebuano for Beginners:
 *    * Everyday spoken Cebuano (predicate-first, natural spoken pronouns ko/ka/ta/mi/mo,
 *      correct postposed genitive pronouns nátong/nákong/nímong/níyang/nílang,
 *      proper actor/object focus & case markers, spoken ni- over literary mi-).
 *  - John U. Wolff (1972), A Dictionary of Cebuano Visayan:
 *    * Exact diacritics distinguishing minimal pairs:
 *      - áyo ("repair/get better") vs ayò ("asking for trouble"!)
 *      - úna ("first in position / earlier / long ago") vs únà (= úsà, "first / for a while")
 *    * Authentic Cebuano roots & spelling (lumolupyò, dáog, etc.).
 *  - Clean EN/TL translations free of leaked Cebuano diacritics.
 *  - Separate similar-meaning / overlapping-domain cards within the same Unit 3 lesson.
 */

import fs from "node:fs";
import zlib from "node:zlib";

const HTML_PATH = "public/index.html";
const DICT_PATH = "public/wolff-dict.bin";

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
  if (fields.en !== undefined) row[4] = fields.en;
  if (fields.tl !== undefined) row[5] = fields.tl;
  if (fields.s1 !== undefined) row[6] = fields.s1;
  if (fields.s2 !== undefined) row[7] = fields.s2;
  if (fields.s3 !== undefined) row[8] = fields.s3;
  cardEdits++;
}

// ============================================================================
// 1. UNIT 3 CARD-BY-CARD DEEP AUDIT (Lessons 21-30, Ranks #201-#300)
// ============================================================================

// #201 tinúod — 5-vowel nidáog/nadaog + spoken mi níya
setCardFields("tinúod", 201, {
  s1: "Tinúod ba ang balità nga nidáog ka sa premyo? || Is the news true that you won the prize? || Totoo ba ang balita na nanalo ka sa premyo?",
  s2: "Gisultíhan mi níya sa tinúod nga nahitabò. || He told us the truth about what happened. || Sinabi niya sa amin ang totoong nangyari.",
});

// #202 laláki — predicate-first S1, natural Cebuano ganíha in S3
setCardFields("laláki", 202, {
  s1: "Nagdala ang laláki og bug-at nga kahon sa sílong. || The man carried a heavy box downstairs. || Nagdala ang lalaki ng mabigat na kahon sa ibaba.",
  s3: "Kinsa kadtong laláki nga nakig-estorya nímo ganíha? || Who was that man talking to you earlier? || Sino iyong lalaki na nakikipag-usap sa iyo kanina?",
});

// #203 úna — distinguish Wolff úna ("first in position / earlier / long ago") from únà ("for a while")
setCardFields("úna", 203, {
  en: "(adj/adv) first (in order) / ahead / earlier / long ago (note: 'únà' with glottal stop means 'first / for now', variant of 'úsà')",
  tl: "una / noon (paalala: 'únà' na may impit ay 'muna')",
  s1: "Siya ang úna nga nakahuman sa eksam sa klase. || She was the first to finish the exam in class. || Siya ang unang nakatapos ng pagsusulit sa klase.",
  s3: "Daghan na kaáyo og nausab dinhi ikompara sa úna. || So much has changed here compared to before. || Napakarami nang nagbago rito kumpara noon.",
});

// #205 níyang — spoken ko níya instead of formal níya ako
setCardFields("níyang", 205, {
  s2: "Gisultíhan ko níya báhin sa pláno níyang pagbiyáhe sa Europe. || She told me about her plan to travel to Europe. || Sinabi niya sa akin ang tungkol sa plano niyang pagbiyahe sa Europe.",
});

// #206 malipáyon — deduplicate S3 from S1
setCardFields("malipáyon", 206, {
  s3: "Malipáyon kaáyo ang ámong pamilya nga nagkapundok og usab. || Our family is very happy to be gathered together again. || Masayang-masaya ang aming pamilya na nagkasama-sama muli.",
});

// #208 binisayang — deduplicate S1 & S3, replace poetic áwit / stiff librarya with everyday spoken Cebuano
setCardFields("binisayang", 208, {
  s1: "Ganahan kaáyo ko mamínaw og mga binisayang kanta sa radyo. || I really like listening to Visayan songs on the radio. || Gustong-gusto kong makinig ng mga Bisayang kanta sa radyo.",
  s2: "Nagbása siya og mga binisayang libro sa eskwelahan. || She is reading Visayan books at school. || Nagbabasa siya ng mga Bisayang libro sa paaralan.",
  s3: "Nindot kaáyo pamináwon ang binisayang estorya ni Lólo. || Grandfather's Visayan stories are really nice to listen to. || Napakagandang pakinggan ng mga Bisayang kuwento ni Lolo.",
});

// #209 pilipíno — natural everyday spoken Cebuano (replace stiff textbook phrasing)
setCardFields("pilipíno", 209, {
  s1: "Nailhan ang mga Pilipíno sa tibuok kalibútan nga maabiabíhon kaáyo. || Filipinos are known around the world for being very hospitable. || Kilala ang mga Pilipino sa buong mundo sa pagiging napakamagiliw sa bisita.",
  s2: "Mapasigarbuhon ko nga Pilipíno ko bísan ása ko moadto. || I am proud to be Filipino wherever I go. || Ipinagmamalaki kong Pilipino ako kahit saan ako magpunta.",
  s3: "Daghan og lamì nga pagkáon ang mga Pilipíno sa pista. || Filipinos have many delicious dishes during fiestas. || Maraming masasarap na pagkain ang mga Pilipino tuwing pista.",
});

// #210 dúgang — natural spoken lingkoránan (5-vowel consistency)
setCardFields("dúgang", 210, {
  s3: "Kinahanglan ba nátò ang dúgang nga mga lingkoránan? || Do we need additional chairs? || Kailangan ba natin ng dagdag na mga upuan?",
});

// #211 lagdà — update gloss to include rule/guideline, spoken Náa bay in S2, deduplicate S3 from S1
setCardFields("lagdà", 211, {
  en: "(n) rule / guideline / pattern (to which something is to conform)",
  tl: "tuntunin / patakaran / huwaran",
  s2: "Náa bay bag-ong lagdà ang kompanya pára sa átong óras sa trabáho? || Does the company have a new rule for our working hours? || Mayroon bang bagong patakaran ang kumpanya para sa ating oras ng trabaho?",
  s3: "Importante nga mosunod ta sa lagdà sa eskwelahan. || It is important that we follow the school rules. || Mahalagang sumunod tayo sa patakaran ng paaralan.",
});

// #213 gámit — fix ungrammatical bare gámit in S1 and Tagalog-calqued "Gámit kaáyo" in S2
setCardFields("gámit", 213, {
  s1: "Walà nay gámit kining dáan nga bág kay buslot na. || This old bag is no longer of any use because it already has holes. || Wala nang gamit itong lumang bag dahil butas na.",
  s2: "Importante kaáyo nga gámit ang kutsilyo sa kusína. || A knife is a very important tool in the kitchen. || Napakahalagang gamit ang kutsilyo sa kusina.",
});

// #216 kanà — fix missing case marker/voice in S2 ("Palíhog og kúhà kanà") and spoken nákò in S1
setCardFields("kanà", 216, {
  s1: "Kanà nga libro ang dugay na nákò gipangítà. || That book is the one I have been looking for a long time. || Ang librong iyan ang matagal ko nang hinahanap.",
  s2: "Palíhog kuháa kanà nga báso dihà sa lamésa. || Please get that glass there on the table. || Pakikuha naman ang basong iyan diyan sa mesa.",
});

// #217 ngálan — spoken nátò instead of formal kanátò in S2
setCardFields("ngálan", 217, {
  s2: "Dílì maáyo nga kalimtan nátò ang ngálan sa átong bisíta. || It is not good for us to forget our guest's name. || Hindi magandang kalimutan natin ang pangalan ng ating bisita.",
});

// #221 kinabúhì — predicate-first S3
setCardFields("kinabúhì", 221, {
  s3: "Malináwon kaáyo ang kinabúhì sa probinsya. || Life in the province is very peaceful. || Napakatahimik ng buhay sa probinsya.",
});

// #222 maáyong — deduplicate S3 from S1, replace formal nanghináut/adúna with everyday spoken Cebuano
setCardFields("maáyong", 222, {
  s1: "Hináot nga maáyong adlaw ang ímong masinátì karon. || Hopefully you have a good day today. || Sana ay magandang araw ang maranasan mo ngayon.",
  s3: "Maáyong buntag ninyong tanan, kumusta mo? || Good morning everyone, how are you? || Magandang umaga sa inyong lahat, kumusta kayo?",
});

// #224 pagsulat — natural everyday spoken S1
setCardFields("pagsulat", 224, {
  s1: "Nagkinahanglan og praktis ang pagsulat og tin-aw nga sulat. || Writing a clear letter requires practice. || Nangangailangan ng praktis ang pagsulat ng malinaw na liham.",
});

// #225 gisuwat — fix S3 awkward "Kinsa ang gisuwat" ("Who was written in your diary" -> "What did you write")
setCardFields("gisuwat", 225, {
  s3: "Unsa may ímong gisuwat sa ímong diary kagabíi? || What did you write in your diary last night? || Ano ang isinulat mo sa iyong diary kagabi?",
});

// #227 miingon — note formal/standard register, capitalize Máma in S1, deduplicate S3 from S2
setCardFields("miingon", 227, {
  en: "(v) said / told (formal/standard past actor focus; everyday spoken: 'niingon')",
  tl: "nagsabi / sinabi (pormal/pamantayan; sa araw-araw: 'niingon')",
  s1: "Miingon si Máma nga mouli siya og sayo karon. || Mom said that she will come home early today. || Sinabi ni Nanay na uuwi siya nang maaga ngayon.",
  s3: "Miingon ang doktor nga kinahanglan siya mopahúway og duha ka adlaw. || The doctor said that he needs to rest for two days. || Sinabi ng doktor na kailangan niyang magpahinga nang dalawang araw.",
});

// #229 basáhon — spoken maestra in S1, spoken Náa kay / pwéde in S3
setCardFields("basáhon", 229, {
  s1: "Giingnan mi sa maestra nga daghan pa mig basáhon pára sa eksam. || The teacher told us we still have a lot to read for the exam. || Sinabihan kami ng guro na marami pa kaming babasahin para sa pagsusulit.",
  s3: "Náa kay bag-ong basáhon nga pwéde nákò hulamon? || Do you have a new book that I can borrow? || May bago ka bang babasahin na puwede kong hiramin?",
});

// #230 dakbayan — note formal register, spoken Moadto mi in S2
setCardFields("dakbayan", 230, {
  en: "(n) city (formal/standard; everyday spoken: 'siyudad')",
  tl: "lungsod (pormal; sa araw-araw: 'siyudad')",
  s2: "Moadto mi sa dakbayan ugmà pára mamalit og mga sinínà. || We will go to the city tomorrow to buy clothes. || Pupunta kami sa lungsod bukas para bumili ng mga damit.",
});

// #231 daw — spoken Nihílak instead of literary Mihílak in S2
setCardFields("daw", 231, {
  s2: "Nihílak ang bátà daw nasakitan gyud siya pag-áyo. || The child cried as if he was really hurt badly. || Umiyak ang bata na parang nasaktan talaga siya nang husto.",
});

// #232 hunyo — spoken Moadto mi in S3
setCardFields("hunyo", 232, {
  s3: "Moadto mi sa Manila karong búlan sa Hunyo. || We will go to Manila this month of June. || Pupunta kami sa Manila ngayong buwan ng Hunyo.",
});

// #233 kanákò — fix garbled "ánà sa kahon kanákò" in S1
setCardFields("kanákò", 233, {
  s1: "Palíhog ihátag kanákò kanà nga kahon dihà. || Please hand that box over there to me. || Pakiabot naman sa akin ang kahong iyan diyan.",
});

// #234 pangutána — spoken Náa pa ka bay in S3
setCardFields("pangutána", 234, {
  s3: "Náa pa ka bay laing pangutána báhin sa leksyon? || Do you still have another question about the lesson? || Mayroon ka pa bang ibang tanong tungkol sa aralin?",
});

// #236 bay — spoken manglákaw na ta (Bunye & Yap enclitic order: no ba before 1-syllable ta)
setCardFields("bay", 236, {
  s3: "Bay, manglákaw na ta padúlong sa merkádo? || Buddy, are we leaving now for the market? || Pare, aalis na ba tayo papuntang palengke?",
});

// #239 magtutudlò — predicate-first + spoken námò in S3
setCardFields("magtutudlò", 239, {
  s3: "Nagtudlò námò ang magtutudlò og bag-ong leksyon karon. || The teacher is teaching us a new lesson today. || Nagtuturo sa amin ang guro ng bagong aralin ngayon.",
});

// #241 kanhi — fix missing linker -ng in S2 ("kanhi námong balay")
setCardFields("kanhi", 241, {
  s2: "Gibisíta námò ang kanhi námong balay sa probinsya. || We visited our former house in the province. || Binisita namin ang aming dating bahay sa probinsya.",
});

// #242 bág — remove leaked accented "bág" from ALL EN & TL translations, deduplicate S3 from S1
setCardFields("bág", 242, {
  s1: "Gibílin nákò ang ákong bág sa sulod sa sakyanan. || I left my bag inside the car. || Iniwan ko ang aking bag sa loob ng sasakyan.",
  s2: "Bug-at kaáyo ang bág nga gidala sa bátà padúlong sa eskuylahan. || The bag that the child carried to school was very heavy. || Mabigat ang bag na dinala ng bata papuntang paaralan.",
  s3: "Nipalit si Ana og bag-ong bág sa mall kagahápon. || Ana bought a new bag at the mall yesterday. || Bumili si Ana ng bagong bag sa mall kahapon.",
});

// #243 amahan — spoken pára makaeskwela mi in S1, predicate-first S3
setCardFields("amahan", 243, {
  s1: "Nagtrabáho ang ákong amahan sa konstruksyon pára makaeskwela mi. || My father works in construction so that we can go to school. || Nagtatrabaho ang aking ama sa konstruksyon para makapag-aral kami.",
  s3: "Mopalit ang ákong amahan og prútas sa merkádo unyà. || My father will buy fruits at the market later. || Bibili ang aking ama ng prutas sa palengke mamaya.",
});

// #244 kamot — deduplicate S1 from S3 (was exact duplicate "Wash your hands before eating" + wrong úna!)
setCardFields("kamot", 244, {
  s1: "Bugnaw kaáyo ang íyang kamot tungod sa kabugnaw sa hangin. || Her hands are very cold because of the chilly wind. || Napakalamig ng kanyang mga kamay dahil sa lamig ng hangin.",
});

// #245 hinungdan — spoken nalángan mi in S2
setCardFields("hinungdan", 245, {
  s2: "Kini ang hinungdan ngánong nalángan mi sa pag-abot. || This is the reason why we were delayed in arriving. || Ito ang dahilan kung bakit kami naantala sa pagdating.",
});

// #246 suspek — spoken Niikyas instead of literary Miikyas in S2
setCardFields("suspek", 246, {
  s2: "Niikyas ang suspek sakay sa usa ka motorsiklo. || The suspect escaped riding a motorcycle. || Tumakas ang suspek sakay ng isang motorsiklo.",
});

// #247 tibuok — fix garbled verb "Giurog" -> "Gihurot" in S1
setCardFields("tibuok", 247, {
  s1: "Gihurot námò ang tibuok adlaw sa pagpanglimpyo sa balay. || We spent the whole day cleaning the house. || Ginugol namin ang buong araw sa paglilinis ng bahay.",
});

// #250 siyang — fix ungrammatical S3 ("siyang ákong bag-ong higála")
setCardFields("siyang", 250, {
  s3: "Buótan siyang higála ug dali ra kaáyo sabton. || She is a kind friend and very easy to get along with. || Mabait siyang kaibigan at napakadaling pakisamahan.",
});

// #251 silaba — spoken Náay / maestra / náa sa, fix EN 'school' -> 'eskwelahan'
setCardFields("silaba", 251, {
  s1: "Náay tulo ka silaba ang púlong nga 'salámat'. || The word 'salamat' has three syllables. || May tatlong pantig ang salitang 'salamat'.",
  s2: "Gitudlóan sa maestra ang mga bátà kon unsáon pagbáhin sa mga silaba. || The teacher taught the children how to divide syllables. || Tinuruan ng guro ang mga bata kung paano paghati-hatiin ang mga pantig.",
  s3: "Pila ka silaba ang náa sa púlong nga 'eskwelahan'? || How many syllables are in the word 'eskwelahan'? || Ilang pantig ang mayroon sa salitang 'eskwelahan'?",
});

// #252 dà — fix backwards meaning in S2 ("nga dílì mamínaw nákò" meant "told you NOT to listen to me"!)
setCardFields("dà", 252, {
  s2: "Dà, giingnan na tika, dílì man ka mamínaw nákò! || See? I already told you, you wouldn't listen to me! || Ayan, sinabihan na kita, hindi ka kasi nakikinig sa akin!",
});

// #253 way — deduplicate S3 from S2 (both said "Way táwo sa balay...")
setCardFields("way", 253, {
  s3: "Way klase ugmà kay kusog kaáyo ang bagyo. || There are no classes tomorrow because the typhoon is very strong. || Walang pasok bukas dahil napakalakas ng bagyo.",
});

// #257 buot — fix garbled typo "koigsuon" in S2, note formal register, natural spoken S3
setCardFields("buot", 257, {
  en: "(v/n) want / wish / will / mind (formal/standard for 'gusto'; also means 'will/inner self')",
  tl: "nais / gusto / kalooban (pormal na katumbas ng 'gusto')",
  s2: "Walà ko kasabot sa ímong tinuod nga buot ipasabot. || I did not understand what you really meant. || Hindi ko naintindihan ang talagang ibig mong sabihin.",
  s3: "Buot ba nímo nga mouban mi nímo sa siyudad ugmà? || Do you wish for us to come with you to the city tomorrow? || Nais mo bang sumama kami sa iyo sa lungsod bukas?",
});

// #259 unsáon — fix case marker after pag-abli ("niíning" instead of nominative "kining")
setCardFields("unsáon", 259, {
  s1: "Unsáon nákò pag-abli niíning gáhì nga botelya? || How do I open this tight bottle? || Paano ko bubuksan itong matigas na bote?",
});

// #260 presidente — fix wrong verb "Nisuwat" ("wrote") -> "Nipirma" ("signed") in S1, spoken Nibisíta in S2
setCardFields("presidente", 260, {
  s1: "Nipirma ang presidente sa bag-ong baláod kagahápon. || The president signed the new law yesterday. || Nilagdaan ng presidente ang bagong batas kahapon.",
  s2: "Nibisíta ang presidente sa ámong lungsod kagahápon. || The president visited our town yesterday. || Bumisita ang presidente sa aming bayan kahapon.",
});

// #261 yútà — capitalize "He" in S2 EN
setCardFields("yútà", 261, {
  s2: "Gipalit níya kining dakò nga yútà sa búkid. || He bought this large piece of land in the mountain. || Bumili siya ng malaking lupa sa bundok.",
});

// #262 nátong — CRITICAL Bunye & Yap fix: nátong is strictly POSTPOSED (never "ang/sa nátong"!)
setCardFields("nátong", 262, {
  en: "(pron) by us / our (inclusive postposed linked form of 'nato + ng')",
  tl: "nating (kasama ang kausap; inilalagay pagkatapos ng salita)",
  s1: "Kini ang paboríto nátong kan-anan sa lungsod. || This is our favorite eatery in town. || Ito ang paborito nating kainan sa bayan.",
  s2: "Kini ang katungod nátong tanan ísip mga lumolupyò. || This is the right of all of us as residents. || Ito ang karapatan nating lahat bilang mga mamamayan.",
  s3: "Ampíngan nátong tanan ang kalikupan pára sa mga bátà. || Let us all take care of the environment for the children. || Ingatan nating lahat ang kapaligiran para sa mga bata.",
});

// #263 nánay — predicate-first S1, capitalize Nánay & fix nonsensical "labáha" (razor for sewing -> gunting) in S3
setCardFields("nánay", 263, {
  s1: "Naglútò ang ákong nánay og paniudto sa kusína. || My mother is cooking lunch in the kitchen. || Nagluluto ang aking nanay ng tanghalian sa kusina.",
  s3: "Nangítà si Nánay og gunting pára sa íyang pagpanahì. || Mother is looking for scissors for her sewing. || Naghahanap si Nanay ng gunting para sa kanyang pananahi.",
});

// #264 tátay — predicate-first S1, CRITICAL Wolff diacritic fix nag-ayò ("asked for trouble") -> nag-áyo ("repaired") in S3
setCardFields("tátay", 264, {
  s1: "Nagtrabáho ang ákong tátay sa uma sayo sa buntag. || My father works on the farm early in the morning. || Nagtatrabaho ang aking tatay sa bukid nang maaga sa umaga.",
  s3: "Si Tátay ang nag-áyo sa atop nga nagtulò kagahápon. || Father is the one who fixed the roof that was leaking yesterday. || Si Tatay ang nag-ayos ng bubong na tumutulo kahapon.",
});

// #265 lóla — capitalize Lóla, predicate-first + spoken nátò in S1
setCardFields("lóla", 265, {
  s1: "Naghulat si Lóla nátò sa balay. || Grandmother is waiting for us at home. || Naghihintay si Lola sa atin sa bahay.",
  s2: "Ganáhan si Lóla og ínit nga kape sa buntag. || Grandmother likes hot coffee in the morning. || Gusto ni Lola ng mainit na kape sa umaga.",
  s3: "Ganáhan si Lóla mamínaw og mga karáan nga kanta. || Grandmother likes listening to old songs. || Gusto ni Lola na makinig ng mga lumang kanta.",
});

// #266 lawod — spoken Nilawig instead of literary Milawig in S1
setCardFields("lawod", 266, {
  s1: "Nilawig ang mga mananagat paingon sa lawod sayo sa buntag. || The fishermen sailed out to the open sea early in the morning. || Naglayag ang mga mangingisda papunta sa laot nang maaga sa umaga.",
});

// #267 náay — deduplicate S3 from S2, spoken nímo
setCardFields("náay", 267, {
  s2: "Náay bisíta nga naghulat nímo sa sala. || There is a visitor waiting for you in the living room. || May bisitang naghihintay sa iyo sa sala.",
  s3: "Náay bag-ong tindáhan og prútas sa eskina. || There is a new fruit store at the corner. || May bagong tindahan ng prutas sa kanto.",
});

// #270 semána — spoken Magbakasyon mi in S3
setCardFields("semána", 270, {
  s3: "Magbakasyon mi sa probinsya sulod sa usa ka semána. || We will vacation in the province for one week. || Magbabakasyon kami sa probinsya sa loob ng isang linggo.",
});

// #272 inahan — predicate-first S1 & S3
setCardFields("inahan", 272, {
  s1: "Naglútò ang ákong inahan og lamì nga tinóla sa kusína. || My mother is cooking delicious tinola in the kitchen. || Nagluluto ang aking ina ng masarap na tinola sa kusina.",
  s3: "Nag-atiman ang inahan sa íyang masakitong anak. || The mother is taking care of her sick child. || Nag-aalaga ang ina sa kanyang anak na may sakit.",
});

// #275 dalì — remove redundant "ni" before "ang ímong relo" in S3
setCardFields("dalì", 275, {
  s3: "Dalì ra man diay ayúhon ang ímong relo. || Turns out your watch is actually easy to fix. || Madali lang naman palang ayusin ang relo mo.",
});

// #276 dúnay — deduplicate S3 from S1
setCardFields("dúnay", 276, {
  s3: "Dúnay lamì nga pan sa lamésa kon gigútom ka. || There is delicious bread on the table if you are hungry. || May masarap na tinapay sa mesa kung nagugutom ka.",
});

// #278 usáhay — spoken moadto mi in S1, deduplicate S3 from S2
setCardFields("usáhay", 278, {
  s1: "Usáhay moadto mi sa dágat kon walay trabáho. || Sometimes we go to the beach when there is no work. || Minsan pumupunta kami sa dagat kapag walang trabaho.",
  s3: "Usáhay mag-ulan og kalit dinhi bisan init kaáyo ganíha. || Sometimes it rains suddenly here even though it was very hot earlier. || Minsan umuulan nang biglaan dito kahit napakainit kanina.",
});

// #279 sanglit — spoken Naglakaw na lang mi in S2, deduplicate S3 from S1
setCardFields("sanglit", 279, {
  s2: "Naglakaw na lang mi sanglit nagubà ang ámong sakyanan. || We just walked since our vehicle broke down. || Naglakad na lang kami yamang nasira ang aming sasakyan.",
  s3: "Nipaulì siya og sayo sanglit naglain ang íyang paminaw. || She went home early since she was not feeling well. || Umuwi siya nang maaga dahil masama ang kanyang pakiramdam.",
});

// #280 nalípay — spoken nímo instead of kanímo in S1
setCardFields("nalípay", 280, {
  s1: "Nalípay ko nga nakakità nímo og usab. || I was happy to see you again. || Natuwa ako na makita kang muli.",
});

// #281 patay — fix ungrammatical "Ayaw patay sa..." in S1 & S3, expand gloss to match everyday spoken usage
setCardFields("patay", 281, {
  en: "(adj/v) dead / die / kill / turn off (power or light)",
  tl: "patay / mamatay / pumatay",
  s1: "Patay na ang mga tanom sa kaang kay walà mabubùi. || The plants in the pot are dead because they were not watered. || Patay na ang mga halaman sa paso dahil hindi nadiligan.",
  s3: "Patay na ang sugà sa gawas, tingali napunder na. || The light outside is dead; maybe it burned out. || Patay na ang ilaw sa labas, baka napundi na.",
});

// #282 nahímò — deduplicate S3 from S1, showcase natural Cebuano "became / was able to do"
setCardFields("nahímò", 282, {
  s1: "Nahímò nang dakò ang gamay nga tindáhan sa eskina. || The small store at the corner has already become big. || Naging malaki na ang maliit na tindahan sa kanto.",
  s3: "Dakò kaáyo ang nahímò níyang tábang sa ámong pamilya. || The help he was able to give our family was huge. || Napakalaki ng nagawa niyang tulong sa aming pamilya.",
});

// #283 animal — clarify gloss for everyday spoken Cebuano (both expletive & borrowed word for animal)
setCardFields("animal", 283, {
  en: "(n) animal / beast (also a strong expletive for a vile person; native Cebuano for animal: 'mananap')",
  tl: "hayop / salbaheng tao (katutubong Cebuano para sa hayop: 'mananap')",
});

// #284 ginikánan — deduplicate S3 from S2
setCardFields("ginikánan", 284, {
  s3: "Dílì gyud nátò kalimtan ang sakripisyo sa átong ginikánan. || We should never forget the sacrifices of our parents. || Hindi natin dapat kalimutan ang sakripisyo ng ating mga magulang.",
});

// #285 lahì — deduplicate S3 from S1
setCardFields("lahì", 285, {
  s3: "Lahì ang íyang tubag sa ákong gipaábot. || His answer was different from what I expected. || Iba ang sagot niya sa inaasahan ko.",
});

// #286 búlan — predicate-first + spoken mi in S3
setCardFields("búlan", 286, {
  s3: "Moadto mi sa simbahan káda búlan pára mag-ampò. || We go to church every month to pray. || Pumupunta kami sa simbahan bawat buwan para magdasal.",
});

// #287 upat — spoken Náa koy in S1
setCardFields("upat", 287, {
  s1: "Náa koy upat ka igsóon nga puro babáye. || I have four siblings who are all girls. || Mayroon akong apat na kapatid na puro babae.",
});

// #288 sabado — deduplicate S3 from S1
setCardFields("sabado", 288, {
  s3: "Walay klase ang mga bátà kon Sabado ug Dominggo. || The children have no classes on Saturday and Sunday. || Walang pasok ang mga bata kapag Sabado at Linggo.",
});

// #290 prográma — deduplicate S3 from S2
setCardFields("prográma", 290, {
  s3: "Nindot kaáyo ang prográma sa eskwelahan pára sa pista. || The school program for the fiesta is very nice. || Napakaganda ng programa sa paaralan para sa pista.",
});

// #291 gihímò — spoken nilabay instead of literary milabay in S2
setCardFields("gihímò", 291, {
  s2: "Gihímò kini nga balay niadtong nilabay nga túig. || This house was built last year. || Ginawa ang bahay na ito noong nakaraang taon.",
});

// #293 personal — add missing "sa" before "personal" in S1
setCardFields("personal", 293, {
  s1: "Mas maáyo nga magkítà ta sa personal aron magkaestorya og tarong. || It is better that we meet in person so we can talk properly. || Mas mabuting magkita tayo nang personal para makapag-usap nang maayos.",
});

// #294 tinagálog — spoken ko níya instead of formal níya ako in S2
setCardFields("tinagálog", 294, {
  s2: "Gisultíhan ko níya sa estorya sa Tinagálog. || She told me the story in Tagalog. || Ikinuwento niya sa akin ang kuwento sa Tagalog.",
});

// #295 násud — fix typo "lumupyò" -> Wolff "lumolupyò" in S2
setCardFields("násud", 295, {
  s2: "Ang matag lumolupyò adúnay katungod sa pagpanalípod sa násud. || Every citizen has the right to defend the nation. || Ang bawat mamamayan ay may karapatang ipagtanggol ang bansa.",
});

// #296 gayud — spoken ko instead of formal post-verbal ako in S2, deduplicate S3 from S1
setCardFields("gayud", 296, {
  s2: "Gikulbaan gayud ko sa dílì pa ko mosáka sa entabládo. || I was really nervous before going up on stage. || Kinabahan talaga ako bago umakyat sa entablado.",
  s3: "Tinuod gayud ang giingon sa ámong maestra ganíha. || What our teacher said earlier is really true. || Totoo talaga ang sinabi ng aming guro kanina.",
});

// #297 kolor — deduplicate S3 from S1
setCardFields("kolor", 297, {
  s3: "Nindot kaáyo ang kolor sa langit inig salop sa adlaw. || The color of the sky at sunset is very beautiful. || Napakaganda ng kulay ng langit kapag lumulubog ang araw.",
});

// #298 bána — spoken pára in S2, predicate-first S3
setCardFields("bána", 298, {
  s2: "Nagtrabáho ang íyang bána sa gawas sa násud pára sa ílang pamilya. || Her husband works abroad for their family. || Nagtatrabaho ang kanyang asawang lalaki sa ibang bansa para sa kanilang pamilya.",
  s3: "Nagtrabáho ang ákong bána sa opisína sa siyudad. || My husband works at an office in the city. || Nagtatrabaho ang asawa kong lalaki sa opisina sa lungsod.",
});

// #299 langgam — replace archaic/plural poetic "Nanag-áwit" (on singular bird!) with spoken "Nagkanta"
setCardFields("langgam", 299, {
  s1: "Nagkanta ang gamay nga langgam ibabaw sa sanga sa mangga. || The small bird is singing on top of the mango branch. || Kumakanta ang maliit na ibon sa ibabaw ng sanga ng mangga.",
});

// #300 higayon — spoken ko + "báhin" (not "kiliran"=rib/flank!) in S1, correct verb "usíki" (not "masayop"=mistaken!) in S2
setCardFields("higayon", 300, {
  s1: "Gihatágan ko og higayon sa pagpasabot sa ákong báhin. || I was given the opportunity to explain my side. || Binigyan ako ng pagkakataon na ipaliwanag ang aking panig.",
  s2: "Walà na nákò usíki ang ikaduhang higayon nga gihatag nákò. || I did not waste the second chance that was given to me. || Hindi ko na sinayang ang pangalawang pagkakataong ibinigay sa akin.",
});

// ============================================================================
// 2. APP-WIDE SURGICAL CARD FIXES DISCOVERED VIA UNIT 3 PATTERNS
// ============================================================================

// Preposed post-verbal genitives on #481 nákong & #902 nímong (Bunye & Yap Ch. 4)
setCardFields("nákong", 481, {
  en: "(pron) by me / my (postposed linked form of 'nako + ng')",
  tl: "kong / aking (inilalagay pagkatapos ng salita)",
  s1: "Kini ang paboríto nákong sud-an sa pamáhaw. || This is my favorite viand for breakfast. || Ito ang paborito kong ulam sa almusal.",
  s2: "Gipamináwan nákò ang paboríto nákong kanta sa radyo. || I listened to my favorite song on the radio. || Pinakinggan ko ang paborito kong kanta sa radyo.",
  s3: "Salamat kaáyo sa regálo nákong nadáwat gíkan nímo. || Thank you very much for the gift I received from you. || Maraming salamat sa regalong natanggap ko mula sa iyo.",
});

setCardFields("nímong", 902, {
  en: "(pron) by you / your (singular postposed linked form of 'nimo + ng')",
  tl: "mong / iyong (inilalagay pagkatapos ng salita)",
  s1: "Ása na kahà ang bag-o nímong sapátos? || Where could your new shoes be? || Nasaan na kaya ang bago mong sapatos?",
  s2: "Nakítà nákò ang libro nímong gisulti ganíha. || I saw the book you were talking about earlier. || Nakita ko ang librong tinutukoy mo kanina.",
  s3: "Nindot kaáyo ang bag-o nímong sinínà nga kolor asul. || Your new blue dress is very beautiful. || Napakaganda ng bago mong damit na kulay asul.",
});

// Garbled "koigsuon" + Tagalog-like "tálì" on #1503 politika
setCardFields("politika", 1503, {
  s1: "Dílì kaáyo ko interesado sa politika kay gusto nákò ang malináwong kinabúhì. || I am not really into politics because I prefer a peaceful life. || Hindi ako masyadong interesado sa politika dahil gusto ko ang mapayapang buhay.",
  s2: "Mainíton ang panaghisgot sa politika sa mga silíngan. || The discussion on politics among neighbors is heated. || Mainit ang talakayan sa politika sa mga magkakapitbahay.",
});

// Tagalog "bagò" + wrong úna on #3466 laba S3
setCardFields("laba", 3466, {
  s3: "Humanon únà nákò ang ákong laba sa dílì pa ko molakaw. || I will finish my laundry first before I go out. || Tatapusin ko muna ang aking labada bago ako umalis.",
});

// Lowercase "tagbilaran" on #826 S1 + spoken Moadto mi
setCardFields("tagbilaran", 826, {
  s1: "Moadto mi sa Tagbilaran sunod semána aron magbakasyon. || We will go to Tagbilaran next week to take a vacation. || Pupunta kami sa Tagbilaran sa susunod na linggo para magbakasyon.",
});

// Clean all remaining accented Cebuano/Spanish leaks in EN & TL translations
setCardFields("bantáyan", 876, {
  s2: "Bantáyan nímo ang bátà sa parke. || Watch over the child at the park. || Bantayan mo ang bata sa palaruan.",
});
setCardFields("kiláton", 1122, {
  s3: "Gitágò námò ang mga radyo kay básin kiláton unyà. || We hid the radios because they might get struck by lightning later. || Itinago namin ang mga radyo dahil baka kidlatan mamaya.",
});
setCardFields("kíng", 1843, {
  s1: "Nakúhà nákò ang kíng sa baráha. || I got the king in the cards. || Nakuha ko ang king sa mga baraha.",
  s2: "Gihímò siyang kíng sa ílang dúlà sa eskwelahan. || He was made a king in their school play. || Ginawa siyang king sa kanilang dula sa paaralan.",
  s3: "Siya ang kíng sa ílang dúlà nga chess. || He is the king in their chess game. || Siya ang king sa kanilang larong chess.",
});
setCardFields("migámit", 1892, {
  s1: "Migámit siya og bag-ong lápis sa íyang eksam ganíha. || He used a new pencil in his exam earlier. || Gumamit siya ng bagong lapis sa kanyang pagsusulit kanina.",
});
setCardFields("márang", 2667, {
  s1: "Humot ug tam-is kaáyo ang hinog nga márang nga ámong gipalit sa Davao. || The ripe marang we bought in Davao is very fragrant and sweet. || Napakabango at napakatamis ng hinog na marang na binili namin sa Davao.",
  s2: "Puti ug humok ang unod sa márang nga sayon ra kaáyo hukaron. || The flesh of the marang is white and soft and easy to scoop out. || Puti at malambot ang laman ng marang na madaling kunin.",
  s3: "Daghan ang namalit og márang sa daplin sa dálan panahon sa ting-áni. || Many people buy marang along the road during harvest season. || Maraming bumibili ng marang sa tabi ng daan tuwing panahon ng ani.",
});
setCardFields("sálad", 2998, {
  s1: "Lamì kaáyo ang sálad nga gihímò ni Nánay. || The salad that Mother made is delicious. || Masarap ang salad na ginawa ni Nanay.",
  s2: "Gusto ko mokáon og sálad karong paniudto. || I want to eat salad this lunch. || Gusto kong kumain ng salad ngayong tanghalian.",
  s3: "Gusto ka ba og sálad nga walay daghang mayonnaise? || Do you want salad without much mayonnaise? || Gusto mo ba ng salad na walang masyadong mayonnaise?",
});
setCardFields("segurádong", 3738, {
  s2: "Segurádong náay kasakyan padúlong sa siyudad sayo sa buntag. || There is surely a ride going to the city early in the morning. || Siguradong may masasakyan papunta sa lungsod nang maaga sa umaga.",
});
setCardFields("nínong", 4082, {
  s2: "Nagdala og regálo si Nínong pára sa adlawng natawhan sa bátà. || Godfather brought a gift for the child's birthday. || Nagdala ng regalo si Ninong para sa kaarawan ng bata.",
});
setCardFields("nakaáni", 4139, {
  s1: "Nakaáni ang mag-uuma og daghang mais karong túiga. || The farmer was able to harvest plenty of corn this year. || Nakaani ang magsasaka ng maraming mais ngayong taon.",
});

// ============================================================================
// 3. SYSTEMATIC APP-WIDE SWEEP (Wolff áyo vs ayò, Wolff únà, spoken ni-, spoken pronouns)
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

// Wolff áyo ("repair/get better") vs ayò ("asking for trouble")!
const AYO_GRAVE_FIXES = [
  ["nag-ayò", "nag-áyo"],
  ["gi-ayò", "gi-áyo"],
  ["gipang-áyò", "gipang-áyo"],
  ["gipang-ayò", "gipang-áyo"],
  ["pag-ayò", "pag-áyo"],
  ["mag-ayò", "mag-áyo"],
];

// Literary mi- verbs -> everyday spoken ni- (when card headword doesn't start with mi-)
const UNIT3_MI_TO_NI = [
  ["milabay", "nilabay"],
  ["mihílak", "nihílak"],
  ["miikyas", "niikyas"],
  ["milawig", "nilawig"],
  ["mibisíta", "nibisíta"],
  ["misulod", "nisulod"],
  ["mibalibad", "nibalibad"],
  ["mikatawa", "nikatawa"],
  ["misugot", "nisugot"],
  ["midúgang", "nidúgang"],
];

// Ranks whose úna is adverbial "first / for a while / before" (Wolff únà = úsà)
const UNA_GLOTTAL_RANKS = new Set([
  829, 1398, 1500, 1566, 2128, 2535, 2691, 2902, 3704, 3749,
  3854, 3872, 4341, 4434, 4446, 4448, 4454, 4468, 4476, 4492, 4928,
]);

// Post-verbal formal ako/kami/kita -> spoken ko/mi/ta (when card headword is not ako/kami/kita)
const POST_VERBAL_SPOKEN = [
  [/\bGisultíhan níya ako\b/g, "Gisultíhan ko níya"],
  [/\bGihatágan níya ako\b/g, "Gihatágan ko níya"],
  [/\bGisultíhan níya kami\b/g, "Gisultíhan mi níya"],
  [/\bGihatágan níya kami\b/g, "Gihatágan mi níya"],
  [/\bGihatágan ako\b/g, "Gihatágan ko"],
  [/\bGihatágan kami\b/g, "Gihatágan mi"],
  [/\bGikulbaan ako\b/g, "Gikulbaan ko"],
  [/\bMoadto kami\b/g, "Moadto mi"],
  [/\bMagbakasyon kami\b/g, "Magbakasyon mi"],
  [/\bsa dílì pa kita\b/g, "sa dílì pa ta"],
];

for (const row of vocab) {
  const rank = row[0];
  const hwBare = stripD(row[1]);
  for (let si = 6; si <= 8; si++) {
    if (typeof row[si] !== "string" || !row[si].includes("||")) continue;
    const parts = row[si].split(" || ");
    let ceb = parts[0];
    const orig = ceb;

    for (const [bad, good] of AYO_GRAVE_FIXES) {
      ceb = ceb.replace(new RegExp(WB + bad + WE, "giu"), (f) => preserveCase(f, good));
    }

    if (!hwBare.startsWith("mi")) {
      for (const [miF, niF] of UNIT3_MI_TO_NI) {
        ceb = ceb.replace(new RegExp(WB + miF + WE, "giu"), (f) => preserveCase(f, niF));
      }
    }

    if (UNA_GLOTTAL_RANKS.has(rank)) {
      ceb = ceb.replace(new RegExp(WB + "úna" + WE, "giu"), (f) => preserveCase(f, "únà"));
    }

    if (!["ako", "kami", "kita", "kaming", "kitang", "akong"].includes(hwBare)) {
      for (const [re, repl] of POST_VERBAL_SPOKEN) {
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

// ============================================================================
// 4. SEPARATE SIMILAR-MEANING / OVERLAPPING-DOMAIN CARDS IN UNIT 3 LESSONS
// ============================================================================

const wb = JSON.parse(zlib.gunzipSync(fs.readFileSync(DICT_PATH)).toString("utf8"));

const UNIT3_SWAPS = [
  ["gisuwat", "resulta", 23],     // L23 (#225) <-> L26 (#256): separates gisuwat ("written") from #224 pagsulat ("writing")
  ["tátay", "hinúon", 27],        // L27 (#264) <-> L22 (#215): separates tátay ("father") from #263 nánay ("mother")
  ["lóla", "probléma", 27],       // L27 (#265) <-> L21 (#204): separates lóla ("grandmother") from #263 nánay ("mother")
  ["kaníla", "kolor", 28],        // L28 (#273) <-> L30 (#297): separates kaníla ("to them") from #271 kanímo ("to you")
  ["ma", "presidente", 25],       // L25 (#249) <-> L26 (#260): separates ma ("Mom") from #243 amahan ("father")
  ["edukasyon", "upat", 22],      // L22 (#218) <-> L29 (#287): separates edukasyon ("education") from #214 eskuylahan ("school")
];

let swapsApplied = 0;
for (const [hwA, hwB, origLessonA] of UNIT3_SWAPS) {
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

if (swapsApplied > 0) {
  fs.writeFileSync(DICT_PATH, zlib.gzipSync(Buffer.from(JSON.stringify(wb), "utf8"), { level: 9 }));
}

const newB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 }).toString("base64");
let newHtml = html.replace(/const VOCAB_GZ_B64\s*=\s*"[^"]+";/, `const VOCAB_GZ_B64 = "${newB64}";`);
newHtml = newHtml
  .replace(/grammar-data\.js\?v=\d+/g, "grammar-data.js?v=17")
  .replace(/archipelago-data\.js\?v=\d+/g, "archipelago-data.js?v=17")
  .replace(/sentence-gloss\.js\?v=\d+/g, "sentence-gloss.js?v=17")
  .replace(/wolff-dictionary\.js\?v=\d+/g, "wolff-dictionary.js?v=17");
fs.writeFileSync(HTML_PATH, newHtml, "utf8");

console.log(`✅ Unit 3 + App-Wide Spoken Cebuano Audit Complete:`);
console.log(`   - Explicit card edits applied: ${cardEdits}`);
console.log(`   - App-wide sweep sentence updates: ${appWideSentenceUpdates}`);
console.log(`   - Unit 3 same-lesson swaps applied: ${swapsApplied}`);
