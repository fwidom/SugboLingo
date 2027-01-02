#!/usr/bin/env node
/**
 * Deep Linguistic Audit Script — Lessons 1-1 to 1-5 (#1–#50) & App-Wide Pattern Sweep
 *
 * Standards:
 *   - Bunye & Yap (1971): natural everyday spoken Cebuano grammar & focus agreement
 *   - John U. Wolff (1972): exact diacritics (lamian, uhaw/giuhaw, singkámut/paningkámot,
 *     ulì = go home vs úlì = return s.t., sayo, usa'g) and uncontracted Wolff dictionary links.
 */

import fs from "fs";
import zlib from "zlib";

const INDEX_HTML_PATH = "public/index.html";
const GRAMMAR_JS_PATH = "public/grammar-data.js";

const html = fs.readFileSync(INDEX_HTML_PATH, "utf8");
const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!m) throw new Error("VOCAB_GZ_B64 not found in public/index.html");
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], "base64")).toString("utf8"));
if (vocab.length !== 5000) throw new Error(`Expected 5000 cards, got ${vocab.length}`);

const byRank = (r) => {
  const c = vocab[r - 1];
  if (!c || c[0] !== r) throw new Error(`Rank mismatch at #${r}`);
  return c;
};

let edits = 0;
const setS = (rank, sIdx, val) => {
  const c = byRank(rank);
  const col = 5 + sIdx; // S1=6, S2=7, S3=8
  if (c[col] !== val) {
    c[col] = val;
    edits++;
  }
};

// ---------------------------------------------------------------------------
// 1. Lessons 1-1 to 1-5 (#1–#50) Targeted Bunye & Yap + Wolff Refinements
// ---------------------------------------------------------------------------
// #9 maáyo S3: add spoken subject pronoun 'ko' after 'human'
setS(9, 3, "Maáyo na ang ákong pamínaw human ko makapahúway. || I feel well now after resting. || Maayos na ang pakiramdam ko pagkatapos kong magpahinga.");

// #13 pára S1 & S3: natural spoken indefinite object & contracted 'Kining'
setS(13, 1, "Nagkinahanglan si Tomas og óras pára maghunàhúnà. || Tomas needs time to think. || Kailangan ni Tomas ng oras para mag-isip.");
setS(13, 3, "Kining regálo pára sa ímong adlawng natawhan. || This gift is for your birthday. || Ang regalong ito ay para sa iyong kaarawan.");

// #14 og S3: differentiate from #13 S2 ('sabaw') using authentic Cebuano 'tinóla'
setS(14, 3, "Naglútò mi og tinóla pára sa panihápon. || We cooked tinola for dinner. || Nagluto kami ng tinola para sa hapunan.");

// #15 túbig S1 (Wolff uhaw -> Giuhaw, unmarked) & S3 (Tagalog typo Linagyan -> Nilagyan)
setS(15, 1, "Giuhaw na kaáyo ko, gusto ko moinom og bugnaw nga túbig. || I am very thirsty now, I want to drink cold water. || Uhaw na uhaw na ako, gusto kong uminom ng malamig na tubig.");
setS(15, 3, "Gisudlan nákò og bugnaw nga túbig ang botelya. || I filled the bottle with cold water. || Nilagyan ko ng malamig na tubig ang bote.");

// #17 kini S2 (everyday spoken 'trabáho') & S3 (molakaw = leave, not destination-requiring moadto)
setS(17, 2, "Lisod kaáyo kini nga probléma sa trabáho. || This problem at work is very hard. || Napakahirap ng problemang ito sa trabaho.");
setS(17, 3, "Palíhog basáha kini sa dílì pa ka molakaw. || Please read this before you leave. || Pakibasa ito bago ka umalis.");

// #18 bása S1: add spoken subject 'ko' before matúlog
setS(18, 1, "Ganáhan ko mobása og libro sa dílì pa ko matúlog. || I like to read a book before sleeping. || Gusto kong magbasa ng libro bago ako matulog.");

// #20 siya S3: natural spoken 'Sayo siya niabot...' instead of calqued 'sa sayong buntag'
setS(20, 3, "Sayo siya niabot sa balay karong buntága. || She arrived home early this morning. || Maaga siyang dumating sa bahay ngayong umaga.");

// #23 gusto S2 (spoken 'kining') & S3 (Bunye & Yap proper verbal complement 'sa paglútò')
setS(23, 2, "Gusto pod nákò kining kolor. || I also like this color. || Gusto ko rin ang kulay na ito.");
setS(23, 3, "Gusto siya makakat-on sa paglútò og adóbo. || He wants to learn how to cook adobo. || Gusto niyang matutong magluto ng adobo.");

// #24 ko S1: replace exact duplicate of #14 og S1 with fresh everyday spoken sentence
setS(24, 1, "Mopalit ko og kape ug pán sa tindáhan. || I will buy coffee and bread at the store. || Bibili ako ng kape at tinapay sa tindahan.");

// #25 kay S3: idiomatic spoken 'gikápoy kaáyo ko' ('feeling tired')
setS(25, 3, "Sayo ko natúlog kay gikápoy kaáyo ko. || I slept early because I was very tired. || Maaga akong natulog dahil pagod na pagod ako.");

// #27 máma S2: replace Tagalog 'sinigang' with authentic Cebuano 'humbà' (Wolff w-h-1075)
setS(27, 2, "Lamì kaáyo molútò og humbà ang ákong máma. || My mom cooks humba very well. || Napakasarap magluto ng humba ng aking nanay.");

// #32 mas S3: everyday spoken 'sa una' instead of formal 'kaniadto'
setS(32, 3, "Mas malipáyon siya karon kaysa sa una. || She is happier now than before. || Mas masaya siya ngayon kaysa noon.");

// #33 lang: explicitly document contraction of Wolff 'lámang'
const c33 = byRank(33);
c33[4] = "(adv) only / just (contraction of 'lámang'; limits something or softens a request, e.g., 'gamay lang' = just a little)";
c33[5] = "lang / lamang (pinaikling 'lámang'; naglilimita ng dami o nagpapalambot ng pakiusap)";
edits++;

// #37 Pilipínas: proper-noun capitalization matching Wolff w-p-1030 [Pilipínas]
const c37 = byRank(37);
if (c37[1] !== "Pilipínas") {
  c37[1] = "Pilipínas";
  edits++;
}

// #38 niíni S1: replace ungrammatical AF mohulam + definite object with natural oblique genitive niíni
setS(38, 1, "Kinsa man ang tag-íya niíni nga páyong? || Who is the owner of this umbrella? || Sino ang may-ari ng payong na ito?");

// #39 púlong S2: natural spoken 'Daghang ... ang' instead of awkward 'Daghay'
setS(39, 2, "Daghang bag-ong púlong ang ákong nakat-ónan karon. || I learned many new words today. || Maraming bagong salita ang natutuhan ko ngayon.");

// #41 lugar S1 (pure Cebuano 'magpahúway') & S2 (spoken 'kining')
setS(41, 1, "Nangítà mi og hilit nga lugar pára magpahúway. || We are looking for a secluded place to rest. || Naghahanap kami ng liblib na lugar para magpahinga.");
setS(41, 2, "Paboríto nákò kining lugar kay bugnaw kaáyo. || This place is my favorite because it is very cool. || Paborito ko itong lugar na ito kasi napakalamig.");

// #42 usab S3: replace Tagalog 'sinigang' with authentic Cebuano 'paksiw' (Wolff w-p-171)
setS(42, 3, "Maáyo usab siya molútò og paksiw. || He is also good at cooking paksiw. || Magaling din siyang magluto ng paksiw.");

// #48 níla S1: Bunye & Yap intentional 'Gipílì' + everyday spoken 'nga mahímong' instead of formal 'ísip'
setS(48, 1, "Gipílì níla siya nga mahímong líder sa grúpo. || They chose her to be the leader of the group. || Pinili nila siya na maging lider ng grupo.");

// #49 ba S1 (idiomatic 'Namáhaw ka na ba?') & S2 (Bunye & Yap goal/locative focus 'hulaman' for definite object)
setS(49, 1, "Namáhaw ka na ba? || Have you had breakfast already? || Nag-almusal ka na ba?");
setS(49, 2, "Pwéde ba nákò hulaman ang ímong bisikléta? || May I borrow your bicycle? || Puwede ko bang hiramin ang bisikleta mo?");

// ---------------------------------------------------------------------------
// 2. App-Wide Similar Mistake Fixes Across All 5,000 Cards
// ---------------------------------------------------------------------------
// 2a. Remaining 'nikáon/mikáon ... og pamáhaw/paniudto/panihápon' calques
setS(76, 2, "Nanihápon ko uban sa ákong pamilya. || I had dinner with my family. || Naghapunan ako kasama ang aking pamilya.");
setS(1506, 1, "Nikáon na ko og kan-on ug isdà ganína. || I already ate rice and fish earlier. || Kumain na ako ng kanin at isda kanina.");
setS(3047, 1, "Mikáon na kami og pansit sa canteen. || We already ate pancit at the canteen. || Kumain na kami ng pansit sa canteen.");
setS(4353, 2, "Namáhaw na ko kaganína sa buntag. || I already had breakfast earlier this morning. || Nag-almusal na ako kaninang umaga.");

// 2b. Eliminate all remaining exact duplicate sentences across the 15,000-sentence corpus
setS(101, 1, "Moulì na ta human sa míting. || We will go home after the meeting. || Uuwi na tayo pagkatapos ng pulong.");
setS(112, 1, "Modúaw siya sa Cebu sa sunod nga túig. || She will visit Cebu next year. || Bibisita siya sa Cebu sa susunod na taon.");
setS(192, 3, "Náa koy tulo ka igsóon nga laláki. || I have three brothers. || Mayroon akong tatlong kapatid na lalaki.");
setS(114, 1, "Buótan kaáyo ang ílang anak nga babáye. || Their daughter is very kind. || Napakabait ng kanilang anak na babae.");
setS(109, 1, "Kinahanglan nákò ang ímong tábang karon. || I need your help right now. || Kailangan ko ang iyong tulong ngayon.");
setS(2779, 1, "Giitsa níya ang yáwe ngadto sa íyang igsóon. || He tossed the key to his sibling. || Inihagis niya ang susi sa kanyang kapatid.");
setS(1194, 1, "Nindot kaáyo ang íyang bag-ong sinínà. || Her new dress is very pretty. || Napakaganda ng kanyang bagong damit.");
setS(2515, 1, "Nagbílin si Nánay og pagkáon sa lamésa pára nátò. || Mom left food on the table for us. || Nag-iwan si Nanay ng pagkain sa mesa para sa atin.");

// 2c. Headword & sentence diacritic fixes proven directly against Wolff (1972)
// #3181 lamiang (Wolff w-l-355: unmarked 'lamian' + fix S3 illegal 'Lamiang kaáyo')
const c3181 = byRank(3181);
c3181[1] = "lamiang";
setS(3181, 3, "Lamiang adóbo ang gilútò ni Nánay. || Mom cooked delicious adobo. || Masarap na adobo ang niluto ni Nanay.");
// #3611 lamian (Wolff w-l-355: unmarked 'lamian')
byRank(3611)[1] = "lamian";
// #2424 naningkámot (Wolff w-singkaxmut: 'paningkámut' / 'maningkámut')
byRank(2424)[1] = "naningkámot";
// #3381 usa'g (Wolff w-usa: unmarked 'usa₁', NOT 'úsà')
const c3381 = byRank(3381);
c3381[1] = "usa'g";
c3381[4] = c3381[4].replace(/úsa'g/g, "usa'g");
// #2185 úlì ("give back / return something", distinct from 'ulì' = go home)
const c2185 = byRank(2185);
c2185[4] = "(v) give back / return something (penultimate stress; distinct from 'ulì' = go home)";
setS(2185, 1, "Iúlì na nákò ang ímong libro ugmà. || I will return your book tomorrow. || Ibabalik ko na ang iyong libro bukas.");
// #3203 makaulì (Wolff w-uxliq subhead 'ulì': "can go home", unmarked 'u' + final glottal stop!)
byRank(3203)[1] = "makaulì";
// #1772 pagsálig S2: "restore/return trust" -> 'pag-úlì' (with acute on ú!)
setS(1772, 2, "Gisulayan níya pag-úlì ang pagsálig sa íyang pamilya. || He tried to restore the trust of his family. || Sinubukan niyang ibalik ang tiwala ng kanyang pamilya.");
// #2605 tingála S1: 'sayò' -> 'sayo' AND 'nangúli' -> 'nangulì'
setS(2605, 1, "Natingála ko ngánong sayo kaáyo sila nangulì. || I wondered why they went home so early. || Nagtaka ako kung bakit ang aga nilang umuwi.");

// 2d. Global Wolff diacritic & Bunye & Yap linker sweeps across all 5,000 cards (15,000 sentences)
let globalSweepCount = 0;
const applyCebFixes = (ceb, rank) => {
  let out = ceb;
  // Wolff w-l-355: lamian / lamiang (unmarked)
  out = out.replace(/(?<![\p{L}\p{M}])Lamían(g?)(?![\p{L}\p{M}])/gu, "Lamian$1");
  out = out.replace(/(?<![\p{L}\p{M}])lamían(g?)(?![\p{L}\p{M}])/gu, "lamian$1");
  // Wolff w-singkaxmut: naningkámot / maningkámot / paningkámot
  out = out.replace(/(?<![\p{L}\p{M}])([PMNpmn])aningkamot(?![\p{L}\p{M}])/gu, "$1aningkámot");
  // Wolff w-s-889: sayo (NO grave!)
  out = out.replace(/(?<![\p{L}\p{M}])Sayò(?![\p{L}\p{M}])/gu, "Sayo");
  out = out.replace(/(?<![\p{L}\p{M}])sayò(?![\p{L}\p{M}])/gu, "sayo");
  // Wolff w-uxliq subhead 'ulì' ("go home", NO acute on u): fix wrong makaúlì / pag-úlì / inig úlì / og úlì
  if (rank !== 2185 && rank !== 1772 && rank !== 4540) {
    out = out.replace(/(?<![\p{L}\p{M}])Makaúlì(?![\p{L}\p{M}])/gu, "Makaulì");
    out = out.replace(/(?<![\p{L}\p{M}])makaúlì(?![\p{L}\p{M}])/gu, "makaulì");
    out = out.replace(/(?<![\p{L}\p{M}])pag-úlì(?![\p{L}\p{M}])/gu, "pag-ulì");
    out = out.replace(/(?<![\p{L}\p{M}])Pag-úlì(?![\p{L}\p{M}])/gu, "Pag-ulì");
    out = out.replace(/\binig\s+úlì\b/gu, "inig ulì");
    out = out.replace(/\bog\s+úlì\b/gu, "og ulì");
  }
  // Bunye & Yap: missing linker 'nga' between 'dúgang' and following noun
  out = out.replace(/\b(Dúgang|dúgang)\s+(?!nga\b|pa\b|na\b|og\b|sa\b|ang\b|ug\b|kini\b|kanà\b|ko\b|ka\b|siya\b|mi\b|ta\b|sila\b|man\b|ra\b|lang\b)([\p{L}\p{M}]+)/gu, "$1 nga $2");
  return out;
};

for (const c of vocab) {
  for (let col = 6; col <= 8; col++) {
    const parts = c[col].split(" || ");
    if (parts.length !== 3) continue;
    const fixedCeb = applyCebFixes(parts[0], c[0]);
    if (fixedCeb !== parts[0]) {
      c[col] = `${fixedCeb} || ${parts[1]} || ${parts[2]}`;
      globalSweepCount++;
    }
  }
}

// Re-encode VOCAB_GZ_B64 in public/index.html
const newGzB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 }).toString("base64");
const newHtml = html.replace(
  /const VOCAB_GZ_B64 = "[^"]+";/,
  `const VOCAB_GZ_B64 = "${newGzB64}";`
);
fs.writeFileSync(INDEX_HTML_PATH, newHtml, "utf8");

// ---------------------------------------------------------------------------
// 3. Apply Matching Wolff & Bunye & Yap Fixes to public/grammar-data.js
// ---------------------------------------------------------------------------
let grammarSrc = fs.readFileSync(GRAMMAR_JS_PATH, "utf8");
const gBefore = grammarSrc;
grammarSrc = grammarSrc
  .replace(/(?<![\p{L}\p{M}])lamían(g?)(?![\p{L}\p{M}])/gu, "lamian$1")
  .replace(/(?<![\p{L}\p{M}])gipanglamían(?![\p{L}\p{M}])/gu, "gipanglamian")
  .replace(/(?<![\p{L}\p{M}])([PMNpmn])aningkamot(?![\p{L}\p{M}])/gu, "$1aningkámot")
  .replace(/(?<![\p{L}\p{M}])makaúlì(?![\p{L}\p{M}])/gu, "makaulì")
  .replace(/'úlì'\s*\('go home'\)/gu, "'ulì' ('go home')")
  .replace(/mohulam sa ímong libro/gu, "mohulam og libro")
  .replace(/nihulam sa ímong libro/gu, "nihulam og libro")
  .replace(/mohulam sa ímong untà libro/gu, "mohulam og untà libro");

if (grammarSrc !== gBefore) {
  fs.writeFileSync(GRAMMAR_JS_PATH, grammarSrc, "utf8");
}

console.log(`Applied deep audit successfully: targetedEdits=${edits}, globalSentenceSweeps=${globalSweepCount}, grammarUpdated=${grammarSrc !== gBefore}`);
