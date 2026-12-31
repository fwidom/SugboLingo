#!/usr/bin/env node
/**
 * Deep Unit 5 Audit (Lessons 41-50, Ranks #401-#500) + App-Wide Spoken Cebuano & Wolff Dictionary Audit
 *
 * Standards:
 *  - Bunye & Yap (1971), Cebuano Grammar Notes & Cebuano for Beginners:
 *    * Everyday spoken Cebuano (predicate-first, spoken pronouns ko/ka/ta/mi/mo,
 *      correct enclitic ordering [bátà ka pa bayà, never ka bayà pa; never sentence-initial Ming],
 *      proper actor/object focus & case markers [moingon, kanang, apil], spoken ni- over mi-).
 *  - John U. Wolff (1972), A Dictionary of Cebuano Visayan:
 *    * Fix broken Wolff dictionary mappings (kanang -> w-kanaq instead of landslide ánas,
 *      niánang -> w-niaxnaq instead of subject marker ang, bayà -> w-b-1081 particle instead of bayà₂,
 *      morag & #817 murag -> w-m-774 mura instead of w-m-775 múra "Muslim woman"!).
 *    * Authentic Wolff spelling & diacritics (lumolupyò, hunàhúnà, hápon, ngálan).
 *  - Clean EN/TL translations (fixing nukuha, hiningiram, maolsan, dalang kong, Gisundan/Sinundo laundry).
 *  - Separate overlapping-domain cards within Unit 5 lessons.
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
  if (fields.hw !== undefined) row[1] = fields.hw;
  if (fields.en !== undefined) row[4] = fields.en;
  if (fields.tl !== undefined) row[5] = fields.tl;
  if (fields.s1 !== undefined) row[6] = fields.s1;
  if (fields.s2 !== undefined) row[7] = fields.s2;
  if (fields.s3 !== undefined) row[8] = fields.s3;
  cardEdits++;
}

// ============================================================================
// 1. UNIT 5 CARD-BY-CARD DEEP AUDIT (Lessons 41-50, Ranks #401-#500)
// ============================================================================

// #403 gisublì — deduplicate S3 from S1 (both about re-reading a letter/message)
setCardFields("gisublì", 403, {
  s3: "Gisublì námò pagtan-aw ang salída kay nindot kaáyo. || We watched the movie a second time because it was really good. || Inulit naming panoorin ang pelikula dahil napakaganda.",
});

// #404 mag-uúma — spoken pára in S2, predicate-first S3
setCardFields("mag-uúma", 404, {
  s2: "Nipalit og abóno ang mag-uúma pára sa íyang humayan. || The farmer bought fertilizer for his rice field. || Bumili ng pataba ang magsasaka para sa kanyang palayan.",
  s3: "Nagtanom ang mag-uúma og mais sa íyang uma. || The farmer is planting corn on his farm. || Nagtatanim ang magsasaka ng mais sa kanyang bukid.",
});

// #405 marso — capitalize Marso in S1, spoken Náa miy / Náa ba tay in S2 & S3
setCardFields("marso", 405, {
  s1: "Magsúgod ang kláse karong búlan sa Marso. || Classes will start this month of March. || Magsisimula ang klase ngayong buwan ng Marso.",
  s2: "Náa miy selebrasyon sa ámong anibersaryo karong Marso. || We have a celebration for our anniversary this March. || May pagdiriwang kami para sa aming anibersaryo ngayong Marso.",
  s3: "Náa ba tay bakasyon karong búlan sa Marso? || Do we have a vacation this month of March? || May bakasyon ba tayo ngayong buwan ng Marso?",
});

// #406 hápon — fix nonsensical S3 ("inig kahuman sa hápon" = evening, not "later in the afternoon")
setCardFields("hápon", 406, {
  s3: "Magdúlà ta og basketball unyà sa hápon. || Let's play basketball later in the afternoon. || Maglaro tayo ng basketball mamayang hapon.",
});

// #407 moingon — CRITICAL voice/syntax fix in S1 & S3 ("Unsa man ang moingon ang..." was double-ang & wrong focus!)
setCardFields("moingon", 407, {
  s1: "Moingon gyud si Máma nga mag-amping ka sa ímong biyáhe. || Mom will surely say that you should be careful on your trip. || Tiyak na magsasabi si Nanay na mag-ingat ka sa biyahe mo.",
  s3: "Dílì gyud siya moingon og bakak sa íyang mga higála. || He will never tell a lie to his friends. || Hindi talaga siya magsasabi ng kasinungalingan sa kanyang mga kaibigan.",
});

// #408 wala'y — spoken ganíha in S3
setCardFields("wala'y", 408, {
  s3: "Wala'y táwo sa balay pag-abot nákò ganíha. || There was no one at home when I arrived earlier. || Walang tao sa bahay pagdating ko kanina.",
});

// #410 ságad — capitalize Pápa in S1
setCardFields("ságad", 410, {
  s1: "Ságad moinom og kape si Pápa matag buntag. || Father usually drinks coffee every morning. || Karaniwang umiinom ng kape si Tatay tuwing umaga.",
});

// #411 dágat — fix Tagalog typo "nukuha" -> "nakukuha" in S2
setCardFields("dágat", 411, {
  s2: "Daghang isdà ang makúhà sa mga mananagat sa dágat. || Fishermen catch a lot of fish in the sea. || Maraming isda ang nakukuha ng mga mangingisda sa dagat.",
});

// #413 naásoy — predicate-first + spoken nákò in S1
setCardFields("naásoy", 413, {
  s1: "Nakapahílak nákò ang naásoy nga estorya. || The story that was related made me cry. || Nakapagpaiyak sa akin ang naisaysay na kuwento.",
});

// #414 merkádo — deduplicate S3 from S2 (both buying fruit at market)
setCardFields("merkádo", 414, {
  s3: "Bibò kaáyo ang merkádo káda Domingo sa buntag. || The market is very lively every Sunday morning. || Napakasigla ng palengke tuwing Linggo ng umaga.",
});

// #415 kanang — CRITICAL case fixes ("sa kanang", "ko kanang") + deduplicate S2 & S3
setCardFields("kanang", 415, {
  s1: "Kanang bolpen sa ímong lamésa, pwéde ko manghulam? || That pen on your table, may I borrow it? || Iyang bolpen sa mesa mo, puwede ko bang hiramin?",
  s2: "Nindot kaáyo kanang sapátos nga ímong gisul-ob. || That pair of shoes you are wearing is very nice. || Napakaganda niyang sapatos na suot mo.",
  s3: "Kanang báso dihà sa lamésa, ímo ba na? || That glass there on the table, is that yours? || Iyang baso diyan sa mesa, sa iyo ba iyan?",
});

// #418 kwarta — deduplicate S3 from S1 (both "Walà na koy kwarta pára...")
setCardFields("kwarta", 418, {
  s3: "Nagtipig siya og kwarta sa bangko pára sa íyang kaugmáon. || She is saving money in the bank for her future. || Nag-iipon siya ng pera sa bangko para sa kanyang kinabukasan.",
});

// #419 paghímò — deduplicate S3 from S1 (both "Lisod ang paghímò og...")
setCardFields("paghímò", 419, {
  s3: "Nagtábang mi sa paghímò og dekorasyon pára sa pista. || We helped with making decorations for the fiesta. || Tumulong kami sa paggawa ng dekorasyon para sa pista.",
});

// #420 kapin — fix Tagalog "mahigit" -> "sobra" for leftover food in S1, deduplicate S3 from S1
setCardFields("kapin", 420, {
  s1: "Náa bay kapin sa linat-ang báka sa kusína? || Is there any leftover beef stew in the kitchen? || May sobra pa bang nilagang baka sa kusina?",
  s3: "Kapin sa duha ka óras na mi naghulat sa terminal. || We have been waiting at the terminal for more than two hours. || Mahigit dalawang oras na kaming naghihintay sa terminal.",
});

// #421 niánang — fix Tagalog "niyan lalaking" in S1, deduplicate S3 from S1
setCardFields("niánang", 421, {
  s1: "Nasukò ka ba niánang laláki nga nagsaba-saba sa gawas? || Are you angry at that man making noise outside? || Galit ka ba sa lalaking iyan na maingay sa labas?",
  s3: "Ayaw na paghisgot niánang daang probléma. || Stop talking about that old problem anymore. || Huwag mo nang pag-usapan ang lumang problemang iyan.",
});

// #422 giingon — fix Tagalog "Gawa ko" -> "Ginawa ko" in S2, deduplicate S3 from S1
setCardFields("giingon", 422, {
  s2: "Gibúhat nákò ang tanan nga giingon sa maestra. || I did everything that was told by the teacher. || Ginawa ko ang lahat ng sinabi ng guro.",
  s3: "Tinúod gyud ang giingon ni Lóla nga moulan karon. || What Grandmother said about it raining today is really true. || Totoo talaga ang sinabi ni Lola na uulan ngayon.",
});

// #424 dúna — deduplicate S3 from S1 (exact duplicate about borrowing extra pen!)
setCardFields("dúna", 424, {
  s3: "Dúna ba moy tubig nga bugnaw dinhi? || Do you have cold water here? || Mayroon ba kayong malamig na tubig dito?",
});

// #425 taliwálà — deduplicate S3 from S2 (exact duplicate about sitting between two friends!)
setCardFields("taliwálà", 425, {
  s3: "Náa sa taliwálà sa plaza ang dakong estatwa. || The big statue is right in the middle of the plaza. || Nasa gitna ng plaza ang malaking estatwa.",
});

// #426 paghátag — deduplicate S3 from S2 (exact duplicate about giving help making others happy!)
setCardFields("paghátag", 426, {
  s3: "Salamat kaáyo sa ímong paghátag og óras pára námò. || Thank you very much for giving your time for us. || Maraming salamat sa pagbibigay mo ng oras para sa amin.",
});

// #427 hápit — spoken pwéde na ta in S2
setCardFields("hápit", 427, {
  s2: "Hápit na mahuman ang ulan búsà pwéde na ta molakaw. || The rain is almost over so we can leave now. || Malapit nang tumigil ang ulan kaya puwede na tayong umalis.",
});

// #428 doktor — predicate-first S3
setCardFields("doktor", 428, {
  s3: "Nagtambag nákò ang doktor nga mokáon og daghang utanon. || The doctor advised me to eat plenty of vegetables. || Nagpayo sa akin ang doktor na kumain ng maraming gulay.",
});

// #430 igsóon — predicate-first S1, natural spoken Nasukò (instead of Gidumtan="held a deep grudge") in S2
setCardFields("igsóon", 430, {
  s1: "Nagtrabáho ang ákong igsóon sa Manila ísip enhinyéro. || My sibling works in Manila as an engineer. || Nagtatrabaho ang aking kapatid sa Maynila bilang inhinyero.",
  s2: "Nasukò siya sa íyang igsóon tungod sa gamay nga bikil. || He got angry at his sibling because of a small argument. || Nagalit siya sa kanyang kapatid dahil sa maliit na alitan.",
});

// #432 idéya — deduplicate S3 from S1 (both "idéya pára sa proyekto")
setCardFields("idéya", 432, {
  s3: "Daghang maáyong idéya ang nigawas sa ámong míting ganíha. || Many good ideas came up in our meeting earlier. || Maraming magagandang ideya ang lumabas sa aming miting kanina.",
});

// #433 anía — fix Tagalog typo "hiningiram" -> "hiniram" in S1, deduplicate S3 from S2 (both documents!)
setCardFields("anía", 433, {
  s1: "Anía ang kwarta nga gihulam nákò nímo kagahápon. || Here is the money that I borrowed from you yesterday. || Narito ang perang hiniram ko sa iyo kahapon.",
  s3: "Anía ra ko sa balay kon nagkinahanglan ka og kaestorya. || I am right here at home if you need someone to talk to. || Narito lang ako sa bahay kung kailangan mo ng makakausap.",
});

// #434 makatábang — fix Tagalog garbled typo "maolsan" -> "maibsan" in S1
setCardFields("makatábang", 434, {
  s1: "Kining tambála makatábang sa pagpagaan sa ímong hilánat. || This medicine can help relieve your fever. || Makatutulong ang gamot na ito upang maibsan ang iyong lagnat.",
});

// #436 háin — deduplicate S3 from S1, showcase "which one" sense cleanly
setCardFields("háin", 436, {
  s3: "Háin man niíning duha ka sinínà ang ímong pilíon? || Which of these two shirts will you choose? || Alin sa dalawang damit na ito ang pipiliin mo?",
});

// #441 ígò — fix Tagalog typo "dalang kong" -> "dala kong" in S1
setCardFields("ígò", 441, {
  s1: "Ígò ra ang ákong dálang kwarta pára sa plíte ug pagkáon. || The money I brought is just enough for fare and food. || Sapat lamang ang dala kong pera para sa pasahe at pagkain.",
});

// #442 prinsipe — predicate-first S1 & S3
setCardFields("prinsipe", 442, {
  s1: "Niabot ang prinsipe sa palasyo sakay sa puting kabáyò. || The prince arrived at the palace riding a white horse. || Dumating ang prinsipe sa palasyo sakay ng puting kabayo.",
  s3: "Nangítà ang prinsipe og asáwa sa tibuok gingharían. || The prince is looking for a wife throughout the whole kingdom. || Naghahanap ang prinsipe ng asawa sa buong kaharian.",
});

// #443 nawálà — spoken ganíha in S3
setCardFields("nawálà", 443, {
  s3: "Nawálà ang ákong bolpen sa kláse ganíha. || My pen got lost in class earlier. || Nawala ang aking bolpen sa klase kanina.",
});

// #445 ulan — spoken nibundak in S1, CRITICAL verb fix Gisundan/Sinundo ("fetched a person"!) -> Gisílong/Isinilong in S2
setCardFields("ulan", 445, {
  s1: "Kalit lang nibundak ang ulan samtang naglakaw ko paúlì. || The rain suddenly poured while I was walking home. || Biglang bumuhos ang ulan habang naglalakad ako pauwi.",
  s2: "Gisílong námò ang ámong mga sinínà kay naabtan sa ulan. || We brought in our clothes because they were caught in the rain. || Isinilong namin ang aming mga damit dahil inabot ng ulan.",
});

// #448 apil — fix stiff/ungrammatical S1 ("Gusto ba ikaw nga apil")
setCardFields("apil", 448, {
  s1: "Apil ka ba sa dúlà sa basketball karong hápon? || Are you joining the basketball game this afternoon? || Kasali ka ba sa laro ng basketball ngayong hapon?",
});

// #449 paingon — spoken Paingon na ko in S1
setCardFields("paingon", 449, {
  s1: "Paingon na ko sa balay karon. || I am heading home now. || Papunta na ako sa bahay ngayon.",
});

// #451 sigúro — 5-vowel hápon (was 3-vowel hápun) in S3
setCardFields("sigúro", 451, {
  s3: "Sigúro moulan unyà sa hápon. || It will probably rain later this afternoon. || Siguro uulan mamayang hapon.",
});

// #452 ginóo — spoken nátò in S2
setCardFields("ginóo", 452, {
  s2: "Ang Ginóo ang naggíya nátò kanúnay. || The Lord always guides us. || Ang Panginoon ang laging gumagabay sa atin.",
});

// #453 mitubag — note formal/standard register, deduplicate S3 from S2 (both answering a phone call)
setCardFields("mitubag", 453, {
  en: "(v) answered / replied (formal/standard past actor focus; everyday spoken: 'nitubag')",
  tl: "sumagot / tumugon (pormal/pamantayan; sa araw-araw: 'nitubag')",
  s3: "Mitubag ang mga estudyante og dungan sa pangutána sa maestra. || The students answered the teacher's question together. || Sabay-sabay na sumagot ang mga estudyante sa tanong ng guro.",
});

// #454 sulat — fix "ímong adlaw" ("your day") -> "ímong adlawng natawhan" ("your birthday") in S3
setCardFields("sulat", 454, {
  s3: "Nag-andam ko og sulat pára sa ímong adlawng natawhan. || I prepared a letter for your birthday. || Naghanda ako ng sulat para sa iyong kaarawan.",
});

// #456 limpyo — deduplicate S3 from S1 (both "Gusto nákò nga limpyo...")
setCardFields("limpyo", 456, {
  s3: "Limpyo kaáyo ang túbig sa sapà didto sa búkid. || The water in the stream up in the mountains is very clean. || Napakalinis ng tubig sa sapa roon sa bundok.",
});

// #458 búlak — capitalize Máma in S2
setCardFields("búlak", 458, {
  s2: "Mopalit ko og búlak pára kang Máma. || I will buy a flower for Mom. || Bibili ako ng bulaklak para kay Mama.",
});

// #459 langyaw — fix missing verb affix in S2 ("Nagpláno siyang langyaw"), deduplicate S3 from S1
setCardFields("langyaw", 459, {
  s2: "Maabiabíhon kaáyo ang mga Cebuano sa matag langyaw nga mobisíta. || Cebuanos are very hospitable to every foreigner who visits. || Napakamagiliw ng mga Cebuano sa bawat dayuhang bumibisita.",
  s3: "Nakig-estorya siya sa usa ka langyaw nga nangítà sa pantalan. || She talked to a foreigner who was looking for the pier. || Nakipag-usap siya sa isang dayuhang naghahanap ng pantalan.",
});

// #460 rason — deduplicate S3 from S1 (both "Unsa man ang rason...")
setCardFields("rason", 460, {
  s3: "Gipasabot níya ang tinuod nga rason sa íyang pagbalhin. || He explained the real reason for his transfer. || Ipinaliwanag niya ang tunay na dahilan ng kanyang paglipat.",
});

// #462 pungan — clarify EN gloss of quoted Cebuano 'táwo' in S3
setCardFields("pungan", 462, {
  s3: "Ang 'táwo' kay usa ka mátang sa pungan. || The word 'táwo' (person) is a type of noun. || Ang 'táwo' (tao) ay isang uri ng pangngalan.",
});

// #463 ninyo — deduplicate S3 from S2 (both "Nakítà ba ninyo...")
setCardFields("ninyo", 463, {
  s3: "Lamì kaáyo ang lútò ninyo nga humba kagabíi. || The humba you all cooked last night was very delicious. || Napakasarap ng niluto ninyong humba kagabi.",
});

// #464 sugilánon — deduplicate S3 from S1 (both "Nindot ... ang sugilánon...")
setCardFields("sugilánon", 464, {
  s3: "Nagsulat siya og mubò nga sugilánon pára sa mga bátà. || She wrote a short story for the children. || Sumulat siya ng maikling kuwento para sa mga bata.",
});

// #465 papel — Cebuano ngálan (instead of Tagalog-influenced pangálan) in S1
setCardFields("papel", 465, {
  s1: "Pagsulat og ngálan sa ibabaw sa papel. || Write your name at the top of the paper. || Sumulat ka ng pangalan sa itaas ng papel.",
});

// #466 sakyanan — clarify awkward S2 ("My back hurts because of the vehicle")
setCardFields("sakyanan", 466, {
  s2: "Gisakitan ko sa ákong likod kay dúgay ko naglingkod sa sakyanan. || My back hurts because I sat in the vehicle for a long time. || Sumakit ang likod ko dahil matagal akong nakaupo sa sasakyan.",
});

// #467 uy — deduplicate S3 from S2 (both "Uy, unsa man...")
setCardFields("uy", 467, {
  s3: "Uy, pag-amping sa dálan kay dangog pa kaáyo! || Hey, be careful on the road because it is still very slippery! || Oy, mag-ingat ka sa daan dahil madulas pa!",
});

// #469 káya — deduplicate S3 from S1 (both "Káya nákò humanon...")
setCardFields("káya", 469, {
  s3: "Káya ba nímo alsáhon kining bug-at nga sako sa bugas? || Can you lift this heavy sack of rice? || Kaya mo bang buhatin itong mabigat na sako ng bigas?",
});

// #470 numero — deduplicate S3 from S2 (both about house number)
setCardFields("numero", 470, {
  s3: "Unsa ang numero sa ímong paboríto nga player sa basketball? || What is the number of your favorite basketball player? || Ano ang numero ng paborito mong manlalaro ng basketball?",
});

// #471 punglihok — predicate-first S1, clarify quoted 'dágan' in S3
setCardFields("punglihok", 471, {
  s1: "Nagpakítà og aksyon o búhat sa paháyag ang punglihok. || A verb shows an action or deed in a sentence. || Nagpapakita ng kilos o gawa sa pangungusap ang pandiwa.",
  s3: "Ang 'dágan' usa ka pananglitan sa punglihok. || The word 'dágan' (run) is an example of a verb. || Ang 'dágan' (takbo) ay isang halimbawa ng pandiwa.",
});

// #472 gihátag — deduplicate S3 from S1 (both "Gihátag níya ang X sa íyang Y")
setCardFields("gihátag", 472, {
  s3: "Daghan og gihátag nga prútas si Tíya gíkan sa ílang uma. || Aunt gave plenty of fruits from their farm. || Maraming ibinigay na prutas si Tiya mula sa kanilang bukid.",
});

// #473 gibátì — fix "itom nga kwarto" ("black room") -> "ngitngit nga kwarto" ("dark room") in S2
setCardFields("gibátì", 473, {
  s2: "Gibátì og kahadlok ang bátà sa ngitngit nga kwarto. || The child felt fear in the dark room. || Naramdaman ng bata ang takot sa madilim na silid.",
});

// #474 tríbu — fix ungrammatical "íya sa lúmad nga tríbu" -> "Sakop ... sa lúmad nga tríbu" in S1
setCardFields("tríbu", 474, {
  s1: "Sakop ang tigúlang nga táwo sa lúmad nga tríbu. || The old man belongs to the indigenous tribe. || Kabilang ang matandang lalaki sa katutubong tribu.",
});

// #477 pagbása — Wolff hunàhúnà (unhyphenated) in S3
setCardFields("pagbása", 477, {
  s3: "Ang pagbása og libro makapaháit sa hunàhúnà. || Reading books can sharpen the mind. || Ang pagbabasa ng libro ay nakakapagpatalas ng isipan.",
});

// #480 panítik — definite pulónga after niíning in S3
setCardFields("panítik", 480, {
  s3: "Sayop ang ímong panítik niíning pulónga. || Your spelling of this word is wrong. || Mali ang baybay mo sa salitang ito.",
});

// #483 pud — deduplicate S3 from S1 (both "moadto pud ko...")
setCardFields("pud", 483, {
  s3: "Maáyo pud diay siya molútò og adóbo. || Turns out he is good at cooking adobo too. || Magaling din pala siyang magluto ng adobo.",
});

// #484 istorya — deduplicate S3 from S2 (both "síge og istorya")
setCardFields("istorya", 484, {
  s3: "Tinúod ba tong istorya nga mobalhin na sila sa Davao? || Is that story true that they are moving to Davao? || Totoo ba iyong kuwento na lilipat na sila sa Davao?",
});

// #485 ming — CRITICAL Bunye & Yap fix: enclitic ming CANNOT start a sentence ("Ming lakaw na")!
setCardFields("ming", 485, {
  s3: "Nilakaw ming tanan og sayo pára sa eskwelahan. || We all left early for school. || Umalis kaming lahat nang maaga para sa paaralan.",
});

// #486 tanáman — capitalize Máma in S2, deduplicate S3 from S2 (both roses in garden)
setCardFields("tanáman", 486, {
  s2: "Nagtanom og mga rósas si Máma sa ílang tanáman. || Mama planted roses in their flower garden. || Nagtanim si Mama ng mga rosas sa kanilang hardin.",
  s3: "Gisibúgan ni Lóla ang tanáman sayo sa buntag. || Grandmother watered the flower garden early in the morning. || Diniligan ni Lola ang hardin nang maaga sa umaga.",
});

// #487 niadto — natural "kay sa karon" in S2, deduplicate S3 from S2 (both "kinabúhì niadto")
setCardFields("niadto", 487, {
  s2: "Lahì ra gyud ang kinabúhì niadto kay sa karon. || Life back then was really different compared to today. || Magkaibang-magkaiba talaga ang buhay noon kaysa ngayon.",
  s3: "Daghan pa kaáyo og káhoy sa bukid niadto. || There used to be so many trees on the mountain back then. || Napakarami pang puno sa bundok noon.",
});

// #488 barko — spoken Nitindog mi & pára motan-aw in S1
setCardFields("barko", 488, {
  s1: "Nitindog mi sa pantalan pára motan-aw sa barko. || We stood at the pier to watch the large ship. || Tumayo kami sa pantalan para panoorin ang barko.",
});

// #492 nahadlok — deduplicate S3 from S2 (both scared of a dog)
setCardFields("nahadlok", 492, {
  s3: "Nahadlok siya mosakay og eropláno sa únang higayon. || She was scared to ride an airplane for the first time. || Natakot siyang sumakay ng eroplano sa unang pagkakataon.",
});

// #493 bokal — predicate-first + pára in S1, Wolff lumolupyò in S2
setCardFields("bokal", 493, {
  s1: "Niabot ang bokal sa lungsod pára sa míting. || The provincial board member arrived in town for the meeting. || Dumating ang bokal sa bayan para sa pagpupulong.",
  s2: "Gisultíhan sa bokal ang mga lumolupyò báhin sa proyekto. || The board member told the residents about the project. || Sinabi ng bokal sa mga residente tungkol sa proyekto.",
});

// #494 sulti — deduplicate S3 from S1 (both "Unsa may ímong sulti báhin...")
setCardFields("sulti", 494, {
  s3: "Kailangan tin-aw ang ímong sulti pára makasabot ang tanan. || Your speech needs to be clear so everyone can understand. || Kailangang malinaw ang pagsasalita mo para maintindihan ng lahat.",
});

// #495 bayà — CRITICAL Bunye & Yap enclitic order fix ("bátà ka bayà pa" -> "bátà ka pa bayà") + drop og before passive -a in S1
setCardFields("bayà", 495, {
  s1: "Ayaw lang biaybiáya kay sakit bayà na. || Don't make fun of him, mind you, because that really hurts. || Huwag mo namang pagtawanan dahil masakit kaya iyon.",
  s3: "Ayaw na lang pag-apil-apil, bátà ka pa bayà. || Don't get involved, you are still a child, mind you. || Huwag ka na lang sumali, bata ka pa naman.",
});

// #496 morag — spoken níya instead of kaníya in S2
setCardFields("morag", 496, {
  s2: "Morag nasukò siya sa ímong gibúhat níya. || It looks like she got angry at what you did to her. || Parang nagalit siya sa ginawa mo sa kanya.",
});

// #497 taknà — deduplicate S3 from S1 (both asking what time it is on clock/watch)
setCardFields("taknà", 497, {
  s3: "Niabot sila sa saktong taknà sa pagsúgod sa prográma. || They arrived at the exact time the program started. || Dumating sila sa tamang oras ng pagsisimula ng programa.",
});

// #498 martes — spoken Mobíyà mi in S1, spoken Kanúnay ming in S2
setCardFields("martes", 498, {
  s1: "Mobíyà mi paingon sa Bohol karong Martes. || We are leaving for Bohol this coming Tuesday. || Aalis kami patungong Bohol ngayong Martes.",
  s2: "Kanúnay ming magdúlà og basketball matag Martes. || We always play basketball every Tuesday. || Palagi kaming naglalaro ng basketball tuwing Martes.",
});

// #499 hárì — predicate-first + natural adverbial "nga malináwon" in S1
setCardFields("hárì", 499, {
  s1: "Namúnò ang maalámon nga hárì sa íyang násod nga malináwon. || The wise king ruled his country peacefully. || Pinamunuan ng matalinong hari ang kanyang bansa nang mapayapa.",
});

// #500 púnò — spoken Nilingkod mi in S2, predicate-first S3
setCardFields("púnò", 500, {
  s2: "Nilingkod mi iláwom sa landong sa púnò sa lubi. || We sat under the shade of the coconut tree trunk. || Umupo kami sa ilalim ng lilim ng puno ng niyog.",
  s3: "Nagtawag og tígum ang tigúlang nga púnò sa baryo. || The elderly chief of the village called a meeting. || Nagpatawag ng pulong ang matandang pinuno ng baryo.",
});

// ============================================================================
// 2. APP-WIDE SURGICAL + SYSTEMATIC SWEEP (patterns uncovered in Unit 5)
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

const UNIT5_SPOKEN_SWEEP = [
  [/\bAdúna kamiy\b/g, "Náa miy"],
  [/\bAdúna ba kitay\b/g, "Náa ba tay"],
  [/\bPaingon na ako\b/g, "Paingon na ko"],
  [/\bNitindog kami\b/g, "Nitindog mi"],
  [/\bMobíyà kami\b/g, "Mobíyà mi"],
  [/\bNilingkod kami\b/g, "Nilingkod mi"],
  [/\bpwéde na kita\b/g, "pwéde na ta"],
];

for (const row of vocab) {
  const hwBare = stripD(row[1]);
  for (let si = 6; si <= 8; si++) {
    if (typeof row[si] !== "string" || !row[si].includes("||")) continue;
    const parts = row[si].split(" || ");
    let ceb = parts[0];
    const orig = ceb;

    if (!hwBare.startsWith("mi")) {
      ceb = ceb.replace(new RegExp(WB + "mibundak" + WE, "giu"), (f) => preserveCase(f, "nibundak"));
    }

    if (!["ako", "kami", "kita", "kaming", "kitang", "aduna"].includes(hwBare)) {
      for (const [re, repl] of UNIT5_SPOKEN_SWEEP) {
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
// 3. FIX BROKEN WOLFF DICTIONARY MAPPINGS & SEPARATE OVERLAPPING UNIT 5 LESSONS
// ============================================================================

const wb = JSON.parse(zlib.gunzipSync(fs.readFileSync(DICT_PATH)).toString("utf8"));

const WOLFF_REMAPS = [
  ["kanang", "w-kanaq"],     // was w-a-848 (ánas "landslide")!
  ["niánang", "w-niaxnaq"],  // was w-ang (subject marker)!
  ["bayà", "w-b-1081"],      // was w-b-1082 (bayà₂ "leave exposed")!
  ["morag", "w-m-774"],      // was w-m-775 (múra "muslim woman")!
  ["murag", "w-m-774"],      // #817 was ALSO w-m-775 (múra "muslim woman")!
];

let remapsApplied = 0;
for (const [hw, targetId] of WOLFF_REMAPS) {
  const cardIdx = vocab.findIndex((v) => v[1] === hw);
  const entryIdx = wb.entries.findIndex((e) => e.id === targetId);
  if (cardIdx !== -1 && entryIdx !== -1 && wb.cardMap[cardIdx] !== entryIdx) {
    wb.cardMap[cardIdx] = entryIdx;
    remapsApplied++;
  }
}

const UNIT5_SWAPS = [
  ["pagbása", "ulan", 48],     // L48 (#477) <-> L45 (#445): separates reading from #475 pagtuon (studying)
  ["panítik", "palíbot", 48],  // L48 (#480) <-> L44 (#440): separates spelling from #471 punglihok & #475 pagtuon
  ["ming", "limpyo", 49],      // L49 (#485) <-> L46 (#456): separates ming from #481 nákong
  ["hárì", "merkádo", 50],     // L50 (#499) <-> L42 (#414): separates king from #500 púnò (chief/leader)
];

let swapsApplied = 0;
for (const [hwA, hwB, origLessonA] of UNIT5_SWAPS) {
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

if (swapsApplied > 0 || remapsApplied > 0) {
  fs.writeFileSync(DICT_PATH, zlib.gzipSync(Buffer.from(JSON.stringify(wb), "utf8"), { level: 9 }));
}

const newB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 }).toString("base64");
let newHtml = html.replace(/const VOCAB_GZ_B64\s*=\s*"[^"]+";/, `const VOCAB_GZ_B64 = "${newB64}";`);
newHtml = newHtml
  .replace(/grammar-data\.js\?v=\d+/g, "grammar-data.js?v=19")
  .replace(/archipelago-data\.js\?v=\d+/g, "archipelago-data.js?v=19")
  .replace(/sentence-gloss\.js\?v=\d+/g, "sentence-gloss.js?v=19")
  .replace(/wolff-dictionary\.js\?v=\d+/g, "wolff-dictionary.js?v=19");
fs.writeFileSync(HTML_PATH, newHtml, "utf8");

console.log(`✅ Unit 5 + App-Wide Spoken Cebuano Audit Complete:`);
console.log(`   - Explicit card edits applied: ${cardEdits}`);
console.log(`   - App-wide sweep sentence updates: ${appWideSentenceUpdates}`);
console.log(`   - Broken Wolff cardMap remaps fixed: ${remapsApplied}`);
console.log(`   - Unit 5 same-lesson swaps applied: ${swapsApplied}`);
