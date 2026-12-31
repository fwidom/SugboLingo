import fs from "node:fs";
import zlib from "node:zlib";

const HTML_PATH = "public/index.html";
const GRAMMAR_PATH = "public/grammar-data.js";
const DICT_PATH = "public/wolff-dict.bin";

const html = fs.readFileSync(HTML_PATH, "utf8");
const mVocab = html.match(/const VOCAB_GZ_B64\s*=\s*"([^"]+)";/);
if (!mVocab) throw new Error("VOCAB_GZ_B64 not found in public/index.html");
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(mVocab[1], "base64")).toString("utf8"));
if (vocab.length !== 5000) throw new Error(`Expected 5000 cards, got ${vocab.length}`);

// Helper: find card by exact current headword (safe whether run before or after swaps)
function findCard(hw, fallbackRank) {
  const matches = vocab.filter((v) => v[1] === hw);
  if (matches.length === 1) return matches[0];
  if (fallbackRank && vocab[fallbackRank - 1]?.[1] === hw) return vocab[fallbackRank - 1];
  const byRank = fallbackRank ? vocab[fallbackRank - 1] : null;
  if (byRank) return byRank;
  throw new Error(`Card not found: hw=${hw} fallbackRank=${fallbackRank}`);
}

let unit1CardUpdates = 0;
let appWideSentenceUpdates = 0;

function setCardFields(hw, fallbackRank, updates) {
  const card = findCard(hw, fallbackRank);
  let changed = false;
  if (updates.hw && card[1] !== updates.hw) { card[1] = updates.hw; changed = true; }
  if (updates.en && card[4] !== updates.en) { card[4] = updates.en; changed = true; }
  if (updates.tl && card[5] !== updates.tl) { card[5] = updates.tl; changed = true; }
  if (updates.s1 && card[6] !== updates.s1) { card[6] = updates.s1; changed = true; }
  if (updates.s2 && card[7] !== updates.s2) { card[7] = updates.s2; changed = true; }
  if (updates.s3 && card[8] !== updates.s3) { card[8] = updates.s3; changed = true; }
  if (changed) unit1CardUpdates++;
}

// ============================================================================
// 1. DEEP UNIT 1 CARD-BY-CARD AUDIT (Bunye & Yap 1971 + Wolff 1972)
//    Fixes grammar, everyday spoken Cebuano register, Wolff diacritics, and
//    gloss/Tagalog accuracy across Unit 1 (Lessons 1-10, Ranks 1-100).
// ============================================================================

// #5 ug — natural spoken "sila si Ana ug Marco", everyday "eskwelahan" instead of "librarya"
setCardFields("ug", 5, {
  s2: "Nagtuon sila si Ana ug Marco sa eskwelahan. || Ana and Marco are studying at school. || Nag-aaral sina Ana at Marco sa paaralan.",
});

// #6 mga — natural spoken existential "Náay daghang mga..."
setCardFields("mga", 6, {
  s1: "Náay daghang mga estudyante sa eskwelahan. || There are many students at school. || May maraming mga estudyante sa paaralan.",
});

// #7 ka — CRITICAL Bunye & Yap grammar fix: passive Nakítà takes genitive nákò (not Tagalog *ko);
//         also remove misleading Tagalog gloss "na" (confused with #8 na in Lesson 1)
setCardFields("ka", 7, {
  tl: "ka (ikaw) / pamilang (panghalip na 'ikaw'; ginagamit din sa pagbibilang, hal. 'usa ka adlaw' = isang araw)",
  s1: "Nakítà nákò siya human sa napúlò ka túig. || I saw him after ten years. || Nakita ko siya pagkalipas ng sampung taon.",
});

// #9 maáyo — everyday spoken "Pirming maáyo ... báhin níya" instead of formal "Kanúnay ... mahitungod kaníya"
setCardFields("maáyo", 9, {
  s2: "Pirming maáyo ang gisulti sa mga táwo báhin níya. || People always say good things about her. || Laging maganda ang sinasabi ng mga tao tungkol sa kanya.",
});

// #11 si — everyday spoken ni- instead of literary mi-
setCardFields("si", 11, {
  s1: "Niinom og usa ka tásang kape si Tomas. || Tomas drank a cup of coffee. || Uminom ng isang tasang kape si Tomas.",
});

// #12 usa — everyday spoken ni- instead of literary mi-
setCardFields("usa", 12, {
  s1: "Niinom ko og usa ka básong túbig. || I drank one glass of water. || Uminom ako ng isang basong tubig.",
});

// #15 íyang — natural predicate-first everyday spoken Cebuano instead of poetic SVO calque
setCardFields("íyang", 15, {
  s1: "Lamì kaáyo ang íyang gilútò nga sud-an. || The dish she cooked is very delicious. || Napakasarap ng ulam na niluto niya.",
});

// #18 bása — everyday spoken "dyaryo karong buntága" (instead of archaic "mantaláan");
//            CRITICAL Bunye & Yap fix: add missing "pa" in "sa dílì pa ka motubag"
setCardFields("bása", 18, {
  s2: "Nagbása si Ana og balità sa dyaryo karong buntága. || Ana is reading the news in the newspaper this morning. || Nagbabasa si Ana ng balita sa diyaryo ngayong umaga.",
  s3: "Basáha pag-áyo ang mga pangutána sa dílì pa ka motubag. || Read the questions carefully before you answer. || Basahin nang mabuti ang mga tanong bago ka sumagot.",
});

// #22 mao — everyday spoken "Mao ni..." instead of stiff textbook "Kini mao ang..."
setCardFields("mao", 22, {
  s1: "Mao ni ang ámong bag-ong balay. || This is our new house. || Ito ang aming bagong bahay.",
  s2: "Mao kanà ang ákong gipangítà ganína. || That is what I was looking for earlier. || Iyan ang hinahanap ko kanina.",
});

// #23 gusto — everyday spoken "pod" instead of formal "usab"; fix clunky double "og" in S3
setCardFields("gusto", 23, {
  s2: "Gusto pod nákò kini nga kolor. || I also like this color. || Gusto ko rin ang kulay na ito.",
  s3: "Gusto siya makakat-on molútò og adóbo. || He wants to learn how to cook adobo. || Gusto niyang matutong magluto ng adobo.",
});

// #25 kay — CRITICAL Bunye & Yap grammar fix: walà requires afactual mo- ("walà ko moadto"), NEVER *walà ko niadto
setCardFields("kay", 25, {
  s1: "Walà ko moadto kay kusog kaáyo ang ulan. || I did not go because the rain was very heavy. || Hindi ako pumunta dahil napakalakas ng ulan.",
});

// #28 kaáyo — CRITICAL Bunye & Yap fix: "kaíla" takes nominative actor + sa ("Kaíla kaáyo siya sa..."), not Tagalog *Kaíla níya ang
setCardFields("kaáyo", 28, {
  s2: "Kaíla kaáyo siya sa ímong máma. || She knows your mother very well. || Kilalang-kilala niya ang iyong nanay.",
});

// #29 níya — everyday spoken instead of stiff calque "sa hílom"
setCardFields("níya", 29, {
  s2: "Gibása níya ang mensáhe sa íyang selpon. || She read the message on her phone. || Binasa niya ang mensahe sa kanyang selpon.",
});

// #30 apan — CRITICAL Bunye & Yap grammar fix: walà requires afactual ma- ("mahuman"), NEVER *walà ... nahuman
setCardFields("apan", 30, {
  s3: "Naningkamot siya, apan walà pa gihápon mahuman. || He tried hard, however it is still not finished. || Nagsikap siya, ngunit hindi pa rin tapos.",
});

// #31 ákong — everyday spoken "Maestra" instead of formal "Magtutudlò"
setCardFields("ákong", 31, {
  s2: "Maestra ang ákong magulang nga babáye. || My older sister is a teacher. || Guro ang aking nakatatandang kapatid na babae.",
});

// #35 kon — natural spoken future condition "kon moulan karon"
setCardFields("kon", 35, {
  s2: "Dílì ta molakaw kon moulan karon. || We will not leave if it rains today. || Hindi tayo aalis kung uulan ngayon.",
});

// #37 pilipínas — natural predicate-first everyday spoken Cebuano
setCardFields("pilipínas", 37, {
  s3: "Buótan ug maabiabíhon kaáyo ang mga táwo sa Pilipínas. || People in the Philippines are very kind and hospitable. || Mababait at napakamaabiabihin ng mga tao sa Pilipinas.",
});

// #38 niíni — fix missing subject pronoun "ko" in S1 (Bunye & Yap order: ko before ba) + note everyday spoken "áni" in gloss
setCardFields("niíni", 38, {
  en: "(pron) of this / to this / in this (standard/formal indirect form of 'kini'; everyday spoken: 'áni')",
  tl: "nito / dito (pormal na di-tuwirang anyo ng 'kini'; karaniwang sinasalita: 'áni')",
  s1: "Pwéde ko ba mohulam niíni nga páyong? || May I borrow this umbrella? || Puwede ko bang hiramin ang payong na ito?",
});

// #39 púlong — natural everyday spoken sentence instead of formal proverb calque ("hulagway takos")
setCardFields("púlong", 39, {
  s2: "Daghay bag-ong púlong nga ákong nakat-ónan karon. || I learned many new words today. || Maraming bagong salita ang natutuhan ko ngayon.",
});

// #41 lugar — fix redundant pleonasm "kining dapíta nga lugar" ("this place that is a place")
setCardFields("lugar", 41, {
  s2: "Paboríto nákò kini nga lugar kay bugnaw kaáyo. || This place is my favorite because it is very cool. || Paborito ko itong lugar na ito kasi napakalamig.",
});

// #43 maong — CRITICAL Bunye & Yap clitic order ("Gikápoy kaáyo siya") + Wolff final glottal stop ("niulì")
setCardFields("maong", 43, {
  s1: "Gikápoy kaáyo siya, maong niulì siya og sayo. || She was very tired, so she went home early. || Pagod na pagod siya, kaya umuwi siya nang maaga.",
});

// #45 ako — use full "ako" in natural Bunye & Yap sentence-initial/predicate-focus position (not formal post-verbal *Nagtuon ako)
setCardFields("ako", 45, {
  s2: "Ako ang naglútò sa ámong panihápon ganína. || I am the one who cooked our dinner earlier. || Ako ang nagluto ng aming hapunan kanina.",
});

// #46 túbig — fix semantically absurd "hungry after drinking cold water" + missing verbal affix
setCardFields("túbig", 46, {
  s1: "Giúhaw na kaáyo ko, gusto ko moinom og bugnaw nga túbig. || I am very thirsty now, I want to drink cold water. || Uhaw na uhaw na ako, gusto kong uminom ng malamig na tubig.",
});

// #47 adúnay — predicate-first Cebuano word order in S3 + note everyday spoken "dúnay"/"náay"
setCardFields("adúnay", 47, {
  en: "(v) there is / has / have (formal existential 'aduna + y'; everyday spoken: 'dúnay' / 'náay')",
  tl: "mayroon / may (pormal na anyo ng 'aduna + y'; karaniwang sinasalita: 'dúnay' / 'náay')",
  s3: "Adúnay duha ka iring ug usa ka irò si Ana. || Ana has two cats and one dog. || May dalawang pusa at isang aso si Ana.",
});

// #49 ba — everyday spoken "Pwéde ko ba mohulam..." (Bunye & Yap order: 1-syllable pronoun ko before ba)
setCardFields("ba", 49, {
  s2: "Pwéde ko ba mohulam sa ímong bisikléta? || May I borrow your bicycle? || Puwede ko bang hiramin ang bisikleta mo?",
});

// #50 wala — natural spoken Cebuano without formal "nahimutang"
setCardFields("wala", 50, {
  s2: "Wala nga kamot ang íyang gigámit sa pagsulat. || He uses his left hand for writing. || Kaliwang kamay ang ginagamit niya sa pagsulat.",
  s3: "Náa sa wala nga báhin sa dálan ang tindáhan. || The store is on the left side of the road. || Nasa kaliwang bahagi ng daan ang tindahan.",
});

// #51 pamilya — fix Tagalog typo "Nagdidihapon" -> "Naghahapunan" + natural Cebuano "nag-estoryahay ug nagkatáwa"
setCardFields("pamilya", 51, {
  s3: "Nagpanihápon ang ámong pamilya samtang nag-estoryahay ug nagkatáwa. || Our family was having dinner while chatting and laughing. || Naghahapunan ang aming pamilya habang nagkukuwentuhan at nagtatawanan.",
});

// #52 binisayà — replace archaic literary "Buot kong ugmáron" with everyday spoken Cebuano
setCardFields("binisayà", 52, {
  s1: "Gusto ko makakat-on og maáyo sa Binisayà. || I want to learn Cebuano really well. || Gusto kong matuto nang mabuti ng Bisaya.",
});

// #57 karon — CRITICAL Bunye & Yap fix: actor-focus verb after gusto takes nominative "ka" (not Tagalog *gusto nímo molakaw)
setCardFields("karon", 57, {
  s1: "Ngánong gusto ka molakaw karon? || Why do you want to leave now? || Bakit gusto mong umalis ngayon?",
});

// #59 álang — clarify register in gloss
setCardFields("álang", 59, {
  en: "(prep) for / intended for (formal/standard equivalent of everyday 'pára')",
  tl: "para sa / ukol sa (pormal na katumbas ng karaniwang 'pára')",
});

// #61 ingon — CRITICAL Bunye & Yap fix: "Niingon siya nga..." (not Tagalog *Ingon níya nga); natural everyday S2
setCardFields("ingon", 61, {
  s1: "Niingon siya nga mobálik siya ugmà. || She said that she will come back tomorrow. || Sinabi niyang babalik siya bukas.",
  s2: "Ingon áni ang sakto nga paági sa paglútò ánà. || This is the right way to cook that. || Ganito ang tamang paraan ng pagluluto niyan.",
});

// #62 táwo — Wolff "plása", everyday "inig pista" (instead of formal "atol"), everyday S3
setCardFields("táwo", 62, {
  s1: "Daghang táwo sa plása inig pista. || There are many people in the plaza during fiesta. || Maraming tao sa plasa kapag pista.",
  s3: "Kinsa man to nga táwo sa gawas? || Who is that person outside? || Sino ba ang taong iyon sa labas?",
});

// #63 bisayà — everyday spoken Cebuano instead of stiff "Mapasigarbóhon" and poetic "áwit"
setCardFields("bisayà", 63, {
  s1: "Bisayà siya ug gíkan siya sa Sugbo. || She is Visayan and she is from Cebu. || Bisaya siya at galing siya sa Cebu.",
  s2: "Ganáhan ko mamínaw og mga kantang Bisayà. || I love listening to Visayan songs. || Gusto kong makinig ng mga kantang Bisaya.",
});

// #65 salámat — natural spoken Cebuano instead of awkward calque "Dakò kaáyo nákong salámat sa ímong dakong tábang"
setCardFields("salámat", 65, {
  s2: "Salámat sa pag-anhi nímo sa ámong balay. || Thank you for coming to our house. || Salamat sa pagpunta mo sa aming bahay.",
  s3: "Daghan kaáyong salámat sa ímong tábang. || Thank you very much for your help. || Maraming-maraming salamat sa iyong tulong.",
});

// #66 káon — concise everyday spoken S1; fix unnatural "*pára magkaon" in S3
setCardFields("káon", 66, {
  s1: "Káon na ta kay lútò na ang panihápon! || Let us eat now because dinner is ready! || Kain na tayo dahil luto na ang hapunan!",
  s3: "Káon úsà og gamay sa dílì pa ka molakaw. || Eat a little first before you leave. || Kumain ka muna nang kaunti bago ka umalis.",
});

// #69 párì — everyday spoken ni- instead of literary mi-
setCardFields("párì", 69, {
  s2: "Nidúaw ang párì sa masakiton námong silíngan. || The priest visited our sick neighbor. || Dumalaw ang pari sa aming may sakit na kapitbahay.",
});

// #71 may — everyday spoken enclitic "ta" instead of formal post-verbal "kita"
setCardFields("may", 71, {
  s1: "May bisíta ta sa balay karon. || We have a visitor at home today. || May bisita tayo sa bahay ngayon.",
});

// #72 bísan — everyday spoken "Pwéde ka moanhi" instead of formal "Mahímong moulan"
setCardFields("bísan", 72, {
  s2: "Pwéde ka moanhi sa bísan unsang orása. || You can come at any time at all. || Puwede kang pumunta rito sa kahit anong oras.",
});

// #73 pinulongan — everyday spoken "nindot" instead of poetic "matahom"
setCardFields("pinulongan", 73, {
  s3: "Nindot kaáyo nga pinulongan ang Binisayà. || Cebuano is a very beautiful language. || Napakagandang wika ng Bisaya.",
});

// #74 pápa — capitalize Pápa consistently + fix Tagalog typo "Tulungan ko" -> "Tutulungan ko"
setCardFields("pápa", 74, {
  s1: "Nipalit si Pápa og prútas pára námò. || Dad bought fruits for us. || Bumili si Papa ng mga prutas para sa amin.",
  s2: "Tabangan nákò si Pápa sa pag-áyo sa sakyanan. || I will help Dad fix the car. || Tutulungan ko si Papa sa pag-aayos ng kotse.",
  s3: "Si Pápa ang nagdrayb sa ámong sakyanan padúlong sa opisína. || Dad drives our car on the way to the office. || Si Papa ang nagmamaneho ng sasakyan namin papuntang opisina.",
});

// #75 diin — Bunye & Yap + Wolff primary spoken meaning ("where? [past]") + relative "where"
setCardFields("diin", 75, {
  en: "(adv/pron) where? (past tense question, e.g., 'Diin ka gíkan?' = Where did you come from?; also relative 'where')",
  tl: "saan (nakaraan) / kung saan (tanong para sa nakaraang lugar, hal. 'Diin ka gíkan?'; ginagamit ding pang-ugnay)",
  s1: "Diin ka gíkan ganína? || Where did you come from earlier? || Saan ka galing kanina?",
  s2: "Diin man mo nangáon kagabíi? || Where did you all eat last night? || Saan ba kayo kumain kagabi?",
  s3: "Kini ang eskwelahan diin ko nagtuon kaniadto. || This is the school where I studied before. || Ito ang paaralan kung saan ako nag-aral noon.",
});

// #76 uban — everyday spoken enclitic "ta" instead of formal "kita"
setCardFields("uban", 76, {
  s3: "Makakat-on ta gíkan sa kasinatían sa uban. || We can learn from the experience of others. || Matututo tayo mula sa karanasan ng iba.",
});

// #79 lakaw — CRITICAL Bunye & Yap fix: replace ungrammatical "*gusto nákò nga lakaw na ta" with natural spoken Cebuano
setCardFields("lakaw", 79, {
  s1: "Lakaw na ta karon kay gabíi na. || Let us leave now because it is already nighttime. || Alis na tayo ngayon dahil gabi na.",
  s2: "Layò pa ang átong lakaw padúlong sa balay. || Our walk toward home is still far. || Malayo pa ang lakad natin papunta sa bahay.",
  s3: "Lakaw na, kay maulahi ka unyà sa kláse. || Go now, or you will be late for class. || Umalis ka na, baka mahuli ka pa sa klase.",
});

// #81 tanan — everyday spoken ni- instead of literary mi-
setCardFields("tanan", 81, {
  s3: "Nagpasalámat siya sa tanan nga nitábang. || He thanked everyone who helped. || Nagpasalamat siya sa lahat ng tumulong.",
});

// #82 duha — everyday spoken ni- instead of literary mi-
setCardFields("duha", 82, {
  s3: "Nidúaw sila sa amóa niáging duha ka adlaw. || They visited us the past two days. || Dumalaw sila sa amin noong nakaraang dalawang araw.",
});

// #83 ikaw — add natural linker "nga" in S2
setCardFields("ikaw", 83, {
  s2: "Gusto ko nga ikaw ang mouban nákò sa merkádo. || I want you to accompany me to the market. || Gusto kong ikaw ang sumama sa akin sa palengke.",
});

// #84 unsa — replace Tagalog calque "*Unsa ang óras" (Cebuano says "Unsang orása") with natural spoken "unsa" question
setCardFields("unsa", 84, {
  s2: "Unsa man ang átong buháton karong Sabado? || What are we going to do this Saturday? || Ano ba ang gagawin natin ngayong Sabado?",
});

// #88 bóla — authentic Bisaya "Mánong" instead of Tagalog "kuya"
setCardFields("bóla", 88, {
  s2: "Nawálà ang bóla nga gipalit ni Mánong. || The ball that older brother bought is missing. || Nawala ang bolang binili ni Kuya.",
});

// #92 gayod — everyday spoken "námò" instead of formal "kanámò"
setCardFields("gayod", 92, {
  s2: "Tinúod gayod ang íyang gisulti námò. || What she told us is really true. || Totoo nga ang sinabi niya sa amin.",
});

// #93 libro — fix awkward Tagalog translation in S1
setCardFields("libro", 93, {
  s1: "Gipalit nákò kining bag-ong libro sa mall kagahápon. || I bought this new book at the mall yesterday. || Binili ko ang bagong librong ito sa mall kahapon.",
});

// #96 daghan — everyday spoken "Pasensya na" (not heavy "Pasaylóa ko") and "karong tuíga" (not formal "niíning tuíga")
setCardFields("daghan", 96, {
  s1: "Pasensya na, daghan ko og gibúhat karon. || Sorry, I have a lot to do right now. || Pasensya na, marami akong ginagawa ngayon.",
  s3: "Daghan siya og nabása nga libro karong tuíga. || She read many books this year. || Marami siyang nabasang libro ngayong taon.",
});

// #98 ngadto — everyday spoken ni- instead of literary mi-
setCardFields("ngadto", 98, {
  s1: "Nibiyáhe ko ngadto sa lain-láing báhin sa násod. || I traveled to different parts of the country. || Naglakbay ako patungo sa iba't ibang bahagi ng bansa.",
});

// #99 dì — CRITICAL Bunye & Yap fix: Tagalog calque "*magútom" -> authentic Cebuano "gutómon"
setCardFields("dì", 99, {
  s1: "Kon dì ka mokáon, gutómon ka unyà. || If you do not eat, you will get hungry later. || Kung hindi ka kakain, magugutom ka mamaya.",
});

// #100 kumusta — natural everyday spoken Unit 1 greetings
setCardFields("kumusta", 100, {
  s1: "Kumusta ka na karon? Dúgay na ta walà magkítà! || How are you doing now? We have not seen each other in a long time! || Kumusta ka na ngayon? Ang tagal na nating hindi nagkikita!",
  s2: "Kumusta ang ímong trabáho karon? || How is your work going today? || Kumusta ang trabaho mo ngayon?",
});

// ============================================================================
// 2. APP-WIDE TARGETED FIXES FOR IDENTICAL BUNYE & YAP / WOLFF BUGS IN UNITS 2-50
// ============================================================================

// Fix #101 human S1 & #112 túig S1: Tagalog passive *Nakítà ko siya -> Cebuano Nakítà nákò siya
setCardFields("human", 101, {
  s1: "Nakítà nákò siya human sa napúlò ka túig. || I saw him after ten years. || Nakita ko siya pagkalipas ng sampung taon.",
});
setCardFields("túig", 112, {
  s1: "Nakítà nákò siya human sa napúlò ka túig. || I saw him after ten years. || Nakita ko siya pagkalipas ng sampung taon.",
});

// #124 mahímò S1: natural everyday spoken "nímo" instead of formal "kanímo" (keeping Bunye & Yap ko before ba)
setCardFields("mahímò", 124, {
  s1: "Mahímò ko ba mangutána nímo? || May I ask you a question? || Puwede ba akong magtanong sa iyo?",
});

// Fix #387 hunaw S1: missing "pa" in "sa dílì pa ka mokáon"
setCardFields("hunaw", 387, {
  s1: "Paghunaw úsà sa ímong mga kamot sa dílì pa ka mokáon. || Wash your hands first before you eat. || Maghugas ka muna ng kamay bago ka kumain.",
});

// Fix #1156 tátaw S2 & S3: Bunye & Yap clitic order (kaáyo before siya)
setCardFields("tátaw", 1156, {
  s2: "Tátaw sa íyang nawong nga gikápoy kaáyo siya. || It is obvious on her face that she is very tired. || Halata sa mukha niya na pagod na pagod siya.",
  s3: "Tátaw kaáyo sa íyang nawong nga nalípay kaáyo siya. || It is very obvious on her face that she is very happy. || Halatang-halata sa mukha niya na tuwang-tuwa siya.",
});

// Fix #2986 katarúngan S3: Bunye & Yap walà + afactual mo- (not *walà ka niadto)
setCardFields("katarúngan", 2986, {
  s3: "Hatági ko og katarúngan ngáno nga walà ka moadto. || Give me a reason why you did not go. || Bigyan mo ako ng dahilan kung bakit hindi ka pumunta.",
});

// Fix ALL remaining walà + na- afactual violations in Units 2-50:
// For cards whose headword is NOT na-, replace factual na- with afactual ma-;
// For cards whose headword IS na-, rewrite the sentence into grammatical affirmative Cebuano!
setCardFields("basúra", 223, {
  s2: "Bahò na kaáyo ang basúra kay walà makolekta gahápon. || The garbage smells very bad now because it was not collected yesterday. || Mabaho na ang basura dahil hindi ito nakolekta kahapon.",
});
setCardFields("kunong", 1938, {
  s3: "Kunong dátò na siya pero walà pa nákò makítà. || Rumor has it he is rich now, though I have not seen him yet. || Mayaman na raw siya pero hindi ko pa nakikita.",
});
setCardFields("nakítà", 128, {
  s1: "Nakítà na gyud nákò ang nawálà kong pitáka! || I finally found my lost wallet! || Nakita ko na rin sa wakas ang nawawala kong pitaka!",
});
setCardFields("nahunàhúnà", 1421, {
  s1: "Nahunàhúnà nákò nga basin moabot ka karon. || It crossed my mind that you might arrive today. || Naisip ko na baka dumating ka ngayon.",
  s3: "Nahunàhúnà na nákò ang maáyong solusyon sa probléma. || I have already thought of a good solution to the problem. || Naisip ko na ang magandang solusyon sa problema.",
});
setCardFields("nahibalo", 1607, {
  s2: "Nahibalo na ko nga náa diay ka sa maong panagtigom. || I found out that you were actually at that meeting. || Nalaman ko na nandoon ka pala sa pagtitipong iyon.",
});
setCardFields("nahunàhunaan", 1763, {
  s2: "Nahunàhunaan sa ákong igsóon ang maáyong paági sa pagsulbad sa probléma. || My sibling thought of a good way to solve the problem. || Naisip ng kapatid ko ang magandang paraan upang malutas ang problema.",
});
setCardFields("nabatyagan", 1827, {
  s1: "Nabatyagan dáyon sa bátà ang pag-abot sa íyang inahan. || The child immediately sensed his mother's arrival. || Agad naramdaman ng bata ang pagdating ng kanyang ina.",
  s3: "Nabatyagan nákò ang kakápoy human sa taas nga trabáho. || I felt the exhaustion after the long work. || Naramdaman ko ang pagod pagkatapos ng mahabang trabaho.",
});
setCardFields("nabantáyan", 3251, {
  s1: "Nabantáyan dáyon sa guwardiya ang pag-ági sa kawatan. || The guard immediately noticed the thief passing by. || Agad napansin ng guwardiya ang pagdaan ng magnanakaw.",
});
setCardFields("nahátag", 4133, {
  s1: "Nahátag na gyud ang ayúda sa mga biktima sa bagyo. || The relief aid has finally been given to the typhoon victims. || Naibigay na rin ang ayuda sa mga biktima ng bagyo.",
});
setCardFields("natugkad", 4768, {
  s2: "Natugkad na nákò ang tinúod nga hinungdan sa probléma. || I have finally fathomed the true cause of the problem. || Naunawaan ko na nang malalim ang tunay na dahilan ng problema.",
});

// Fix Wolff missing final glottal stop on headwords #2804 niúli -> niulì & #4155 nakaúli -> nakaulì
if (vocab.some((v) => v[1] === "niúli")) {
  setCardFields("niúli", 2804, {
    hw: "niulì",
    s1: "Niulì si Juan sa ílang balay kay gabíi na kaáyo. || Juan went home to their house because it was very late at night. || Umuwi si Juan sa kanilang bahay dahil gabi na.",
    s2: "Niulì ang mga estudyante human sa ílang kláse. || The students went home after their class. || Umuwi ang mga estudyante pagkatapos ng kanilang klase.",
    s3: "Niulì na ang mga trabahante human sa ílang shift. || The workers have gone home after their shift. || Umuwi na ang mga manggagawa pagkatapos ng kanilang shift.",
  });
}
if (vocab.some((v) => v[1] === "nakaúli")) {
  setCardFields("nakaúli", 4155, {
    hw: "nakaulì",
    s1: "Nakaulì si Ana sa ilahang balay sa búkid pagkahápon. || Ana was able to get home to their house in the mountains in the afternoon. || Nakauwi si Ana sa kanilang bahay sa bundok kinahapunan.",
    s2: "Nakaulì ra gihápon mi bísan og nag-ulan pag-áyo. || We still managed to get home even though it rained hard. || Nakauwi pa rin kami kahit umulan nang malakas.",
    s3: "Nakaulì na ba ang ímong tátay gíkan sa trabáho? || Has your dad made it home from work yet? || Nakauwi na ba ang tatay mo mula sa trabaho?",
  });
}

// Fix broken double-prefix on #4687 magtanyag S3 ("Mangáhas ako pag magtanyag...")
setCardFields("magtanyag", 4687, {
  s3: "Gusto ko magtanyag og tábang nímo kon kinahanglan ka. || I want to offer help to you if you need any. || Gusto kong mag-alok ng tulong sa iyo kung kailangan mo.",
});

// ============================================================================
// 3. SYSTEMATIC APP-WIDE SWEEP ACROSS ALL 15,000 SENTENCES
//    - gusto + genitive + actor-focus verb -> nominative (Bunye & Yap 1971)
//    - pláza -> plása (Wolff 1972)
//    - niúli/miúli/moúli/nakaúli/makaúli -> final grave ì (Wolff úlì)
//    - post-verbal formal ako/kita -> everyday spoken ko/ta (when not card HW)
//    - literary mi- common verbs -> everyday spoken ni- (when card HW doesn't start with mi-)
// ============================================================================

const WB = "(?<![\\p{L}\\p{M}])";
const WE = "(?![\\p{L}\\p{M}])";

const genToNom = {
  "nákò": "ko",
  "nímo": "ka",
  "níya": "siya",
  "námò": "mi",
  "nátò": "ta",
  "níla": "sila",
};

const reGustoGenAf = new RegExp(
  WB + "(gusto)\\s+(nákò|nímo|níya|námò|nátò|níla)\\s+((?:mo|mag|mang|maka)[\\p{L}\\p{M}-]{3,})" + WE,
  "giu"
);

const rePostVerbalAkoKita = new RegExp(
  WB + "((?:nag|ni|mi|mo|mag|maka|naka|ma|na)[\\p{L}\\p{M}-]{3,})\\s+(ako|kita)" + WE,
  "giu"
);

const MI_TO_NI = [
  ["miinom", "niinom"],
  ["miabot", "niabot"],
  ["midúaw", "nidúaw"],
  ["mibiyáhe", "nibiyáhe"],
  ["mitábang", "nitábang"],
  ["miadto", "niadto"],
  ["milakaw", "nilakaw"],
  ["mikáon", "nikáon"],
  ["misulti", "nisulti"],
  ["mipalit", "nipalit"],
  ["miulì", "niulì"],
  ["miúli", "niulì"],
  ["miági", "niági"],
  ["miáging", "niáging"],
  ["miháwà", "niháwà"],
  ["mihawa", "nihawa"],
  ["misulod", "nisulod"],
  ["migawas", "nigawas"],
  ["mihátag", "nihátag"],
  ["mihatag", "nihatag"],
  ["misakay", "nisakay"],
  ["mibálik", "nibálik"],
  ["mibalik", "nibalik"],
  ["mitubag", "nitubag"],
  ["milingkod", "nilingkod"],
  ["mitindog", "nitindog"],
  ["midágan", "nidágan"],
  ["miingon", "niingon"],
];

function preserveCase(orig, repl) {
  if (!orig) return repl;
  if (orig[0] === orig[0].toUpperCase() && orig[0] !== orig[0].toLowerCase()) {
    return repl[0].toUpperCase() + repl.slice(1);
  }
  return repl;
}

const stripD = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

for (const row of vocab) {
  const hwBare = stripD(row[1]);
  for (let si = 6; si <= 8; si++) {
    if (typeof row[si] !== "string" || !row[si].includes("||")) continue;
    const parts = row[si].split(" || ");
    let ceb = parts[0];
    const origCeb = ceb;

    // (a) gusto + genitive + actor-focus verb -> nominative
    ceb = ceb.replace(reGustoGenAf, (full, g, pron, verb) => {
      const nom = genToNom[pron.toLowerCase()];
      if (!nom) return full;
      return `${g} ${nom} ${verb}`;
    });

    // (b) Wolff úlì final glottal stop
    ceb = ceb.replace(new RegExp(WB + "(ni|mi|mo|naka|maka)úli" + WE, "giu"), (full, pref) => {
      return preserveCase(full, pref.toLowerCase() + "ulì");
    });

    // (c) Wolff plása
    ceb = ceb.replace(new RegExp(WB + "pláza" + WE, "giu"), (full) => preserveCase(full, "plása"));

    // (d) Post-verbal formal ako/kita -> everyday spoken ko/ta (when card HW is not ako/kita)
    if (hwBare !== "ako" && hwBare !== "kita") {
      ceb = ceb.replace(rePostVerbalAkoKita, (full, verb, pron) => {
        const pLow = pron.toLowerCase();
        // Skip if verb + pron is followed by "nga" only? No, "Nalípay ko nga..." and "Mahadlok ta..." are 100% natural!
        const repl = pLow === "ako" ? "ko" : "ta";
        return `${verb} ${repl}`;
      });
    }

    // (e) Literary mi- -> everyday spoken ni- (when card HW doesn't start with mi-)
    if (!hwBare.startsWith("mi")) {
      for (const [miForm, niForm] of MI_TO_NI) {
        const re = new RegExp(WB + miForm + WE, "giu");
        ceb = ceb.replace(re, (full) => preserveCase(full, niForm));
      }
    }

    if (ceb !== origCeb) {
      parts[0] = ceb;
      row[si] = parts.join(" || ");
      appWideSentenceUpdates++;
    }
  }
}

// ============================================================================
// 4. SEPARATE SIMILAR-MEANING / CONFUSABLE CARDS IN THE SAME LESSON
//    Swaps cards cleanly across adjacent lessons (both VOCAB_GZ_B64 AND
//    public/wolff-dict.bin's cardMap simultaneously so dictionary links stay
//    100% lossless even without .git!).
// ============================================================================

const wb = JSON.parse(zlib.gunzipSync(fs.readFileSync(DICT_PATH)).toString("utf8"));

// Each swap is specified by [hwA, hwB] so running this script a second time is idempotent!
const LESSON_SEPARATION_SWAPS = [
  // Unit 1 (Lessons 1-10): separate 3rd-person pronouns, cause/effect pair, and time-word cluster
  ["íyang", "túbig"],         // L2 (#15) <-> L5 (#46): separates íyang from siya (#20) in L2
  ["tungod", "adlaw"],        // L5 (#44) <-> L8 (#77): separates tungod from maong (#43) in L5
  ["niadtong", "párì"],       // L6 (#58) <-> L7 (#69): separates niadtong from óras (#55) & karon (#57) in L6

  // Units 2-50: separate all genuine same-lesson synonymous / same-root confusable pairs
  ["gihímò", "lahì"],         // L29 (#285) <-> L30 (#291): separates gihímò from nahímò (#282)
  ["giingon", "paglitok"],    // L42 (#417) <-> L43 (#422): separates giingon from naásoy (#413)
  ["naghátag", "bagyong"],    // L82 (#815) <-> L83 (#821): separates naghátag from ihátag (#812)
  ["masinátì", "gobernador"], // L112 (#1116) <-> L113 (#1121): separates masinátì from makasinátì (#1113)
  ["gisultíhan", "unod"],     // L116 (#1158) <-> L117 (#1161): separates gisultíhan from pagsulti (#1153)
  ["makahátag", "ábi"],       // L127 (#1264) <-> L128 (#1271): separates makahátag from maghátag (#1262)
  ["nakadungog", "sáad"],     // L129 (#1282) <-> L130 (#1291): separates nakadungog from nadunggan (#1281)
  ["himóon", "pondo"],        // L147 (#1468) <-> L148 (#1471): separates himóon from gihímong (#1463)
  ["nahibaloan", "pagkalit"], // L161 (#1608) <-> L162 (#1611): separates nahibaloan from nahibalo (#1607)
  ["gipangáyò", "kalihúkan"], // L175 (#1747) <-> L176 (#1751): separates gipangáyò from gihangyò (#1744)
  ["manang", "gikláro"],      // L186 (#1855) <-> L187 (#1862): separates manang from maguwang (#1853)
  ["makadungog", "kinhason"], // L240 (#2400) <-> L239 (#2384): separates makadungog from madunggan (#2391)
  ["dálang", "pamilyar"],     // L246 (#2455) <-> L247 (#2462): separates dálang from bitbit (#2454)
  ["kaláay", "langsa"],       // L317 (#3168) <-> L318 (#3172): separates kaláay from pool (#3165)
  ["gimithì", "sartin"],      // L342 (#3419) <-> L343 (#3421): separates gimithì from gimahal (#3418)
  ["kumáre", "molambò"],      // L408 (#4078) <-> L409 (#4081): separates kumáre from kumpáre (#4073)
  ["nakigsulti", "nangkà"],   // L416 (#4158) <-> L417 (#4163): separates nakigsulti from nakasulti (#4151)
  ["suwat", "táhod"],         // L431 (#4308) <-> L432 (#4314): separates suwat from suláta (#4303)
  ["kinamanghóran", "gúnit"], // L444 (#4434) <-> L445 (#4441): separates kinamanghóran from kamagulángan (#4433)
  ["língì", "lukso"],         // L448 (#4474) <-> L447 (#4461): separates língì from hangad (#4472) & lantaw (#4475)
  ["lantaw", "dakop"],        // L448 (#4475) <-> L449 (#4481): separates lantaw from hangad (#4472)
  ["pakáon", "tiyanggi"],     // L450 (#4494) <-> L449 (#4483): separates pakáon from nagkaon (#4499)
];

// Only apply a swap if hwA is STILL in its original lesson (so re-running is 100% idempotent!)
const originalLessonOfA = {
  "íyang": 2, "tungod": 5, "niadtong": 6,
  "gihímò": 29, "giingon": 42, "naghátag": 82, "masinátì": 112,
  "gisultíhan": 116, "makahátag": 127, "nakadungog": 129, "himóon": 147,
  "nahibaloan": 161, "gipangáyò": 175, "manang": 186, "makadungog": 240,
  "dálang": 246, "kaláay": 317, "gimithì": 342, "kumáre": 408,
  "nakigsulti": 416, "suwat": 431, "kinamanghóran": 444,
  "língì": 448, "lantaw": 448, "pakáon": 450,
};

let swapsApplied = 0;
for (const [hwA, hwB] of LESSON_SEPARATION_SWAPS) {
  const idxA = vocab.findIndex((v) => v[1] === hwA);
  const idxB = vocab.findIndex((v) => v[1] === hwB);
  if (idxA === -1 || idxB === -1) {
    throw new Error(`Swap target missing: ${hwA} (${idxA}) <-> ${hwB} (${idxB})`);
  }
  const lessonA = Math.floor(idxA / 10) + 1;
  if (lessonA !== originalLessonOfA[hwA]) {
    continue; // Already swapped on a previous run
  }
  // Swap cards in vocab
  const tmp = vocab[idxA];
  vocab[idxA] = vocab[idxB];
  vocab[idxB] = tmp;
  vocab[idxA][0] = idxA + 1;
  vocab[idxB][0] = idxB + 1;

  // Swap cardMap entries in wolff-dict.bin simultaneously so sync-wolff-dict-bin preserves exact Wolff entry IDs!
  const tmpMap = wb.cardMap[idxA];
  wb.cardMap[idxA] = wb.cardMap[idxB];
  wb.cardMap[idxB] = tmpMap;

  // If either pointed to a w-sup-<rank> entry, keep its entry ID aligned with the new rank!
  for (const idx of [idxA, idxB]) {
    const entry = wb.entries[wb.cardMap[idx]];
    if (entry && entry.sup && entry.id.startsWith("w-sup-")) {
      entry.id = `w-sup-${idx + 1}`;
    }
  }
  swapsApplied++;
}

// Re-save public/wolff-dict.bin with swapped cardMap before sync-wolff-dict-bin.mjs runs
if (swapsApplied > 0) {
  fs.writeFileSync(DICT_PATH, zlib.gzipSync(Buffer.from(JSON.stringify(wb), "utf8"), { level: 9 }));
}

// Re-save VOCAB_GZ_B64 in public/index.html + bump script cache-busters
const newB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 }).toString("base64");
let newHtml = html.replace(/const VOCAB_GZ_B64\s*=\s*"[^"]+";/, `const VOCAB_GZ_B64 = "${newB64}";`);
newHtml = newHtml
  .replace(/grammar-data\.js\?v=\d+/g, "grammar-data.js?v=15")
  .replace(/archipelago-data\.js\?v=\d+/g, "archipelago-data.js?v=15")
  .replace(/sentence-gloss\.js\?v=\d+/g, "sentence-gloss.js?v=15")
  .replace(/wolff-dictionary\.js\?v=\d+/g, "wolff-dictionary.js?v=15");
fs.writeFileSync(HTML_PATH, newHtml, "utf8");

// ============================================================================
// 5. MINOR DIACRITIC FIXES IN public/grammar-data.js DISCOVERED DURING SWEEP
// ============================================================================
let grammarSrc = fs.readFileSync(GRAMMAR_PATH, "utf8");
const origGrammar = grammarSrc;
grammarSrc = grammarSrc
  .replaceAll("Mokaon unta kami ... pero layo ra", "Mokáon untà kami ... pero layò ra")
  .replaceAll("Nikaon nag saging < Nikaon na ug saging", "Nikáon nag ságing < Nikáon na ug ságing")
  .replaceAll("Factual main clause nikatawa siya.", "Factual main clause nikatáwa siya.");

let grammarChanged = false;
if (grammarSrc !== origGrammar) {
  fs.writeFileSync(GRAMMAR_PATH, grammarSrc, "utf8");
  grammarChanged = true;
}

console.log(JSON.stringify({
  unit1CardUpdates,
  appWideSentenceUpdates,
  swapsApplied,
  grammarChanged,
}, null, 2));
