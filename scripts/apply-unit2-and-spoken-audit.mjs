import fs from "node:fs";
import zlib from "node:zlib";

const HTML_PATH = "public/index.html";
const DICT_PATH = "public/wolff-dict.bin";

const html = fs.readFileSync(HTML_PATH, "utf8");
const mVocab = html.match(/const VOCAB_GZ_B64\s*=\s*"([^"]+)";/);
if (!mVocab) throw new Error("VOCAB_GZ_B64 not found in public/index.html");
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(mVocab[1], "base64")).toString("utf8"));
if (vocab.length !== 5000) throw new Error(`Expected 5000 cards, got ${vocab.length}`);

function findCard(hw, fallbackRank) {
  const matches = vocab.filter((v) => v[1] === hw);
  if (matches.length === 1) return matches[0];
  if (fallbackRank && vocab[fallbackRank - 1]?.[1] === hw) return vocab[fallbackRank - 1];
  const byRank = fallbackRank ? vocab[fallbackRank - 1] : null;
  if (byRank) return byRank;
  throw new Error(`Card not found: hw=${hw} fallbackRank=${fallbackRank}`);
}

let unit2CardUpdates = 0;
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
  if (changed) unit2CardUpdates++;
}

// ============================================================================
// 1. DEEP UNIT 2 CARD-BY-CARD AUDIT (Lessons 11-20, Ranks 101-200)
//    Bunye & Yap (1971) spoken Cebuano grammar + Wolff (1972) diacritics
// ============================================================================

// #101 human — everyday spoken "mall" instead of unnatural "librarya"
setCardFields("human", 101, {
  s2: "Human sa kláse, moadto mi sa mall. || After class, we will go to the mall. || Pagkatapos ng klase, pupunta kami sa mall.",
});

// #102 káda — CRITICAL Bunye & Yap fix: Náa koy kláse (missing -y!); everyday "námò"; habitual "Mamálit"
setCardFields("káda", 102, {
  s1: "Náa koy kláse káda adlaw gawas sa Dominggo. || I have classes every day except Sunday. || May pasok ako kada araw maliban sa Linggo.",
  s2: "Gihatágan níya og regálo káda usa námò. || She gave a gift to each one of us. || Binigyan niya ng regalo kada isa sa amin.",
  s3: "Mamálit ko og paninda káda Lúnes sa merkádo. || I buy merchandise every Monday at the market. || Namimili ako ng paninda tuwing Lunes sa palengke.",
});

// #103 kita — showcase full "kita" in natural everyday spoken sentence-initial/focused position + gloss note
setCardFields("kita", 103, {
  en: "(pron) we / us (inclusive full form: includes the listener; everyday post-verbal short form: 'ta')",
  tl: "tayo (buong anyo na kasama ang kausap; pinaikling anyo pagkatapos ng pandiwa: 'ta')",
  s1: "Kita ang modáog niíni nga dúlà! || We are the ones who will win this game! || Tayo ang mananalo sa larong ito!",
  s2: "Kita ra man diay duha ang náa dinhi. || It turns out it is just the two of us here. || Tayo lang pala dalawa ang nandito.",
});

// #104 anáa — note formal register vs everyday spoken "náa"
setCardFields("anáa", 104, {
  en: "(v) there is / exists / is present (formal existential verb; everyday spoken: 'náa')",
  tl: "naroon / nasa / mayroon (pormal na pandiwang nagsasaad ng kinaroroonan; karaniwang sinasalita: 'náa')",
});

// #105 kang — CRITICAL Tagalog leak fix: "bulak ... kang Maria/Pedro" -> "bulaklak ... kay Maria/Pedro"
setCardFields("kang", 105, {
  s1: "Gihátag kini nga búlak kang Maria. || This flower was given to Maria. || Ibinigay ang bulaklak na ito kay Maria.",
  s2: "Nagpadala og sulat si Juan kang Pedro. || Juan sent a letter to Pedro. || Nagpadala ng liham si Juan kay Pedro.",
});

// #106 nímo — everyday spoken "nákò" instead of formal "kanákò"
setCardFields("nímo", 106, {
  s3: "Salámat sa regálo nga gihátag nímo nákò. || Thank you for the gift you gave me. || Salamat sa regalong ibinigay mo sa akin.",
});

// #114 anak — everyday spoken "nákò" & "Nalípay kaáyo" instead of formal "kanákò" & "Mapasigarbóhon"
setCardFields("anak", 114, {
  s2: "Gipaila-íla níya nákò ang íyang anak nga laláki. || He introduced his son to me. || Ipinakilala niya sa akin ang kanyang anak na lalaki.",
  s3: "Nalípay kaáyo ang mga ginikánan sa ílang anak. || The parents are very happy with their child. || Masayang-masaya ang mga magulang sa kanilang anak.",
});

// #116 ganáhan — fix Tagalog interference "*ka bang moinom" -> Cebuano "ka ba moinom"
setCardFields("ganáhan", 116, {
  s3: "Ganáhan ka ba moinom og ínit nga tsokoláte? || Do you like to drink hot chocolate? || Gusto mo bang uminom ng mainit na tsokolate?",
});

// #119 daghang — everyday spoken "nitambong" instead of literary "mitambong"
setCardFields("daghang", 119, {
  s2: "Daghang táwo ang nitambong sa konsiyerto. || Many people attended the concert. || Maraming tao ang dumalo sa konsiyerto.",
});

// #120 karong — everyday spoken "mi" (instead of post-verbal "kami") and "Unsay"
setCardFields("karong", 120, {
  s1: "Busy kaáyo mi karong adláwa. || We are very busy today. || Abalang-abala kami ngayong araw.",
  s3: "Unsay ímong pláno karong katapúsan sa semána? || What are your plans this weekend? || Ano ang iyong plano ngayong katapusan ng linggo?",
});

// #121 enéro — capitalize Tagalog "Enero" in S3
setCardFields("enéro", 121, {
  s3: "Nagsúgod ang ámong bakasyon sa únang adlaw sa Enéro. || Our vacation started on the first day of January. || Nagsimula ang aming bakasyon sa unang araw ng Enero.",
});

// #127 náa — natural spoken possessive order in S2 + everyday "nákò" in S3
setCardFields("náa", 127, {
  s2: "Náa ra sa ákong bulsa ang yáwi. || The key is just right inside my pocket. || Nasa bulsa ko lang ang susi.",
  s3: "Náa bay naghulat nákò sa gawas sa pultahan? || Is there someone waiting for me outside the door? || May naghihintay ba sa akin sa labas ng pinto?",
});

// #131 mahímong — everyday spoken "moulan ... maong" instead of formal "mag-ulan ... búsà"
setCardFields("mahímong", 131, {
  s2: "Mahímong moulan karong hápon maong pagdala og páyong. || It might rain this afternoon so bring an umbrella. || Maaaring umulan mamayang hapon kaya magdala ka ng payong.",
});

// #132 búsà — note formal register vs everyday "maong" + everyday "námò" in S1
setCardFields("búsà", 132, {
  en: "(conj) therefore / so / thus (formal/standard equivalent of everyday 'maong')",
  tl: "kaya / samakatuwid (pormal na katumbas ng karaniwang 'maong')",
  s1: "Nagkasakit siya, búsà walà siya makapanihápon uban námò. || He got sick, so he did not get to eat dinner with us. || Nagkasakit siya, kaya hindi siya nakisalo sa hapunan namin.",
});

// #135 gobyerno — fix opposite meaning in S3 ("pára sa mga mag-uúma", not "sa mga mag-uúma")
setCardFields("gobyerno", 135, {
  s3: "Nangáyò og tábang ang gobyerno pára sa mga mag-uúma. || The government asked for help for the farmers. || Humingi ng tulong ang pamahalaan para sa mga magsasaka.",
});

// #136 sulod — everyday spoken "Náa ra" instead of formal "Anáa ra"
setCardFields("sulod", 136, {
  s2: "Náa ra sa sulod sa bág ang ímong pitáka. || Your wallet is just inside the bag. || Nasa loob lang ng bag ang pitaka mo.",
});

// #138 adúna — CRITICAL Bunye & Yap fix: missing -y in "Adúna kamiy" + register note in gloss
setCardFields("adúna", 138, {
  en: "(v) there is / has / have (formal existential verb; everyday spoken: 'dúna' / 'náa')",
  tl: "mayroon / may (pormal na salitang nagsasaad ng pagkakaroon; karaniwang sinasalita: 'dúna' / 'náa')",
  s2: "Adúna kamiy gitágò nga sorprésa pára nímo. || We have a surprise hidden for you. || Mayroon kaming itinagong sorpresa para sa iyo.",
});

// #139 alas — everyday spoken "Niabot" instead of "Naabot"
setCardFields("alas", 139, {
  s2: "Niabot siya sa balay alas diyes sa gabíi. || He arrived at the house at ten o'clock at night. || Dumating siya sa bahay alas diyes ng gabi.",
});

// #140 dihà — fix missing "-y" in "Unsa may gihímò nímo" + consistent Wolff spelling "bintánà"
setCardFields("dihà", 140, {
  s2: "Unsa may gihímò nímo dihà sa kanto? || What are you doing there at the corner? || Ano ba ang ginagawa mo diyan sa kanto?",
  s3: "Ibalhin ang lingkoránan dihà sa duol sa bintánà. || Move the chair there near the window. || Ilipat ang upuan diyan sa malapit sa bintana.",
});

// #141 bag-ong — fix awkward Tagalog in S2
setCardFields("bag-ong", 141, {
  s2: "Gipalit nákò kining bag-ong sapátos gahápon. || I bought these new shoes yesterday. || Binili ko itong bagong sapatos kahapon.",
});

// #142 hangtod — 5-vowel consistency "moabot" instead of 3-vowel "moabut"
setCardFields("hangtod", 142, {
  s1: "Hulat dinhi hangtod moabot ang bus. || Wait here until the bus arrives. || Maghintay ka rito hanggang dumating ang bus.",
});

// #144 estudyante — fix Tagalog tense typo "Tulungan ko" -> "Tutulungan ko"
setCardFields("estudyante", 144, {
  s2: "Tabangan nákò ang estudyante sa íyang proyekto. || I will help the student with his project. || Tutulungan ko ang estudyante sa kanyang proyekto.",
});

// #146 butang — Bunye & Yap demonstrative agreement "kini nga butang" + everyday "námò" + fix TL typo "Paki-lagay"
setCardFields("butang", 146, {
  s2: "Importante kaáyo kini nga butang pára námò. || This thing is very important to us. || Napakahalaga ng bagay na ito para sa amin.",
  s3: "Palíhog og butang sa ímong tsinélas sa gawas. || Please put your slippers outside. || Pakilagay ang iyong tsinelas sa labas.",
});

// #149 pinaági — fix CEB/EN/TL semantic mismatch in S2 ("paningkámot") + fix Tagalog typo "Elumabot" -> "Dumating"
setCardFields("pinaági", 149, {
  s2: "Nakúhà níya ang trabáho pinaági sa íyang paningkámot. || He got the job through his hard work. || Nakuha niya ang trabaho sa pamamagitan ng kanyang pagsisikap.",
  s3: "Nakaabot ang hinábang pinaági sa helikopter sa búkid. || The aid arrived by means of a helicopter in the mountains. || Dumating ang tulong sa pamamagitan ng helikopter sa kabundukan.",
});

// #151 dihang — CRITICAL semantic fix: "laktaw" means "skip/jump over", NOT "walk"! Use "nisáka" ("went up onto")
setCardFields("dihang", 151, {
  s3: "Natingála ang tanan sa dihang nisáka siya sa entabládo. || Everyone was surprised when she stepped up onto the stage. || Nagulat ang lahat nang umakyat siya sa entablado.",
});

// #152 paggámit — CRITICAL Cebuano leak in Tagalog ("ng kamot" -> "ng kamay") + natural Cebuano imperative
setCardFields("paggámit", 152, {
  s3: "Hugási ang kamot sa dílì pa ang paggámit sa kutsára. || Wash your hands before using the spoon. || Maghugas ng kamay bago ang paggamit ng kutsara.",
});

// #154 dáyon — natural everyday spoken S1 + fix Tagalog hyphen typo "Pag-dating" -> "Pagdating"
setCardFields("dáyon", 154, {
  s1: "Káon dáyon samtang ínit pa ang pagkáon! || Eat right away while the food is still hot! || Kumain ka agad habang mainit pa ang pagkain!",
  s2: "Pag-abot nákò sa balay, natúlog dáyon ko. || When I arrived home, I went to sleep immediately. || Pagdating ko sa bahay, natulog agad ako.",
});

// #155 lámang — clarify register vs everyday "lang" / "ra"
setCardFields("lámang", 155, {
  en: "(adv) only / just / merely (formal/standard equivalent of everyday 'lang' / 'ra')",
  tl: "lamang / lang (pormal na katumbas ng karaniwang 'lang' / 'ra')",
});

// #157 dakong — fix "gabíi" -> "kagabíi" for "last night"
setCardFields("dakong", 157, {
  s1: "Náay dakong súnog sa píkas barangay kagabíi. || There was a big fire in the other barangay last night. || May malaking sunog sa kabilang barangay kagabi.",
});

// #159 kanúnay — note everyday spoken "pirmi" + natural aspect "mahinumduman" in S2
setCardFields("kanúnay", 159, {
  en: "(adv) always / constantly (standard equivalent of everyday 'pirmi')",
  tl: "palagi / lagi (pamantayang katumbas ng karaniwang 'pirmi')",
  s2: "Kanúnay nákò mahinumduman ang íyang tambag. || I always remember his advice. || Lagi kong naaalala ang kanyang payo.",
});

// #161 unyà — CRITICAL missing subject "ko" in S1 + Wolff final glottal stop "únà" in S3
setCardFields("unyà", 161, {
  s1: "Moadto ko sa merkádo unyà sa hápon. || I will go to the market later in the afternoon. || Pupunta ako sa palengke mamayang hapon.",
  s3: "Manghúgas únà ko og pláto unyà manglaba. || I will wash the dishes first, then do the laundry. || Maghugas muna ako ng plato saka maglalaba.",
});

// #162 kultúra — everyday spoken "Náa tay" instead of formal "Adúna kitay"
setCardFields("kultúra", 162, {
  s1: "Náa tay nindot ug dátò nga kultúra. || We have a beautiful and rich culture. || Mayroon tayong maganda at mayamang kultura.",
});

// #163 higála — fix Tagalog future tense "Magkikita" in S2
setCardFields("higála", 163, {
  s2: "Magkítà mi sa ákong higála ugmà sa mall. || My friend and I will meet tomorrow at the mall. || Magkikita kami ng kaibigan ko bukas sa mall.",
});

// #165 niíning — note formal register + fix Cebuano leak in Tagalog ("nitong panahona" -> "sa panahong ito")
setCardFields("niíning", 165, {
  en: "(pron) of this / in this (formal linked form of 'niini'; everyday spoken: 'áning' / 'karong')",
  tl: "nitong / sa itong (pormal na anyo ng 'niini' na may '-ng'; karaniwang sinasalita: 'áning' / 'karong')",
  s1: "Kinahanglan gyud nátò ang panaghiúsa niíning panahóna. || We really need unity in times like this. || Kailangan talaga natin ang pagkakaisa sa panahong ito.",
});

// #167 siyudad — CRITICAL Bunye & Yap fix: "Gusto ko mopuyò" (not Tagalog genitive *Gusto nákò mabúhì)
setCardFields("siyudad", 167, {
  s2: "Gusto ko mopuyò sa hílom nga lugar kaysa sa siyudad. || I want to live in a quiet place rather than in the city. || Gusto kong tumira sa tahimik na lugar kaysa sa siyudad.",
});

// #170 untà — natural spoken "dílì moulan" in S3
setCardFields("untà", 170, {
  s3: "Untà dílì moulan sa átong lakaw. || I hope it does not rain on our trip. || Sana ay hindi umulan sa ating lakad.",
});

// #171 gánì — replace near-duplicate S3 with fresh everyday spoken example
setCardFields("gánì", 171, {
  s3: "Nindot gánì ang panahon karon, mangadto ta sa dágat! || The weather is actually nice today, let us go to the beach! || Maganda nga ang panahon ngayon, pumunta tayo sa dagat!",
});

// #172 eskwelahan — everyday spoken "Náay" instead of formal "Adúnay"
setCardFields("eskwelahan", 172, {
  s2: "Náay bag-ong gym sa ámong eskwelahan karon. || There is a new gym in our school now. || May bagong gym sa aming paaralan ngayon.",
});

// #173 kaugalíngon — replace near-duplicate S3 with fresh everyday spoken example
setCardFields("kaugalíngon", 173, {
  s3: "Dúna na siyay kaugalíngon nga negosyo karon. || She already has her own business now. || Mayroon na siyang sariling negosyo ngayon.",
});

// #176 lólo — capitalize Lólo consistently + predicate-first Cebuano word order in S1
setCardFields("lólo", 176, {
  s1: "Naglingkod si Lólo sa silya samtang nagbása. || Grandpa is sitting on the chair while reading. || Nakaupo si Lolo sa silya habang nagbabasa.",
  s2: "Gihatágan ko ni Lólo og kendi kaganína. || Grandpa gave me a candy earlier. || Binigyan ako ni Lolo ng kendi kanina.",
  s3: "Nagpahúway si Lólo sa dúyan karon. || Grandpa is resting in the hammock now. || Nagpapahinga si Lolo sa duyan ngayon.",
});

// #177 pod — 5-vowel "mopalit" in S1 + fix Tagalog tense mismatch ("Kakain" for future "Mokáon") in S2
setCardFields("pod", 177, {
  s1: "Gusto pod ko mopalit og ságing sa merkádo. || I also want to buy bananas at the market. || Gusto ko ring bumili ng saging sa palengke.",
  s2: "Mokáon pod siya og ice cream karong hápon. || He will also eat ice cream this afternoon. || Kakain din siya ng sorbetes ngayong hapon.",
});

// #180 magsusúlat — natural predicate-first spoken Cebuano in S1 & S3
setCardFields("magsusúlat", 180, {
  s1: "Nipirma ang sikat nga magsusúlat sa íyang bag-ong libro. || The famous writer signed his new book. || Pumirma ang sikat na manunulat sa kanyang bagong aklat.",
  s3: "Naghímò og bag-ong estorya ang magsusúlat. || The writer is making a new story. || Gumagawa ng bagong kuwento ang manunulat.",
});

// #181 pwéde — everyday gloss ("can / may / allowed / possible") + spoken "nímo" in S1
setCardFields("pwéde", 181, {
  en: "(v/adj) can / may / allowed / possible",
  s1: "Pwéde ko ba mangutána nímo báhin sa proyekto? || Can I ask you a question about the project? || Pwede ba akong magtanong sa iyo tungkol sa proyekto?",
});

// #183 gawas — fix redundant "Gipagawas ... sa gawas" in S3
setCardFields("gawas", 183, {
  s3: "Náa siya sa gawas naghulat nímo. || She is outside waiting for you. || Nasa labas siya naghihintay sa iyo.",
});

// #185 kami — showcase full "kami" in natural everyday spoken sentence-initial/focused position + gloss note
setCardFields("kami", 185, {
  en: "(pron) we / us (exclusive full form: excludes the listener; everyday post-verbal short form: 'mi')",
  tl: "kami (buong anyo na hindi kasama ang kausap; pinaikling anyo pagkatapos ng pandiwa: 'mi')",
  s1: "Kami ang magdala sa pagkáon ugmà. || We are the ones who will bring the food tomorrow. || Kami ang magdadala ng pagkain bukas.",
  s2: "Kami ra ang nahabilin sa balay karon. || Only we are left at home right now. || Kami lang ang naiwan sa bahay ngayon.",
});

// #191 dakò — everyday spoken "Náay" instead of formal "Adúnay"
setCardFields("dakò", 191, {
  s1: "Náay dakò nga balay sa daplin sa baybáyon. || There is a big house beside the beach. || May malaking bahay sa tabi ng dagat.",
});

// #193 silang — CRITICAL VOICE FIX: "*Gipalit silang tanan" ("all of them were bought"!) -> "Nipalit silang tanan"
setCardFields("silang", 193, {
  s2: "Nipalit silang tanan og bag-ong sinínà. || All of them bought new clothes. || Bumili silang lahat ng bagong damit.",
});

// #194 sad — CRITICAL Bunye & Yap fix: "Gusto sad ko mokat-on" (not genitive *Gusto sad nákò mokat-on)
setCardFields("sad", 194, {
  s1: "Gusto sad ko mokat-on og Iningles. || I also want to learn English. || Gusto ko ring matuto ng Ingles.",
});

// #197 íya — CRITICAL Bunye & Yap fix: bare "íya" cannot directly precede a noun without linker; use predicate possessive!
setCardFields("íya", 197, {
  s1: "Íya kining páyong nga nahabilin sa sakyanan. || This umbrella left in the vehicle is his. || Kanya itong payong na naiwan sa sasakyan.",
  s2: "Íya ra gyud ang nindot nga sinínà sa party. || Hers is really the prettiest dress at the party. || Kanya lang talaga ang magandang damit sa party.",
  s3: "Íya kini nga pitáka nga nakítà gahápon. || This wallet that was found yesterday is his. || Kanya ang pitakang ito na nakita kahapon.",
});

// #198 tingáli — use Cebuano "maulahi" instead of Taglish "malate"
setCardFields("tingáli", 198, {
  s2: "Tingáli masukò ang maestra kon maulahi ka. || Maybe the teacher will get angry if you are late. || Siguro ay magagalit ang guro kung mahuhuli ka.",
});

// ============================================================================
// 2. APP-WIDE TARGETED FIXES FOR IDENTICAL UNIT 2 PATTERNS IN UNITS 3-50
// ============================================================================

// Missing -y on existential Adúna / Náa + pronoun + indefinite noun
setCardFields("marso", 405, {
  s2: "Adúna kamiy selebrasyon sa ámong anibersaryo karong Marso. || We have a celebration for our anniversary this March. || Mayroon kaming pagdiriwang ng aming anibersaryo ngayong Marso.",
});
setCardFields("regular", 1475, {
  s2: "Adúna kamiy regular nga tígum matag Biyernes. || We have a regular meeting every Friday. || Mayroon kaming regular na pagpupulong tuwing Biyernes.",
});
setCardFields("míting", 2448, {
  s1: "Náa miy importanteng míting karong alas dos sa hápon. || We have an important meeting today at two o'clock in the afternoon. || Mayroon kaming mahalagang pulong ngayong alas dos ng hapon.",
});
setCardFields("mubong", 4095, {
  s2: "Adúna kamiy gibúhat nga mubong míting karong adláwa. || We held a short meeting today. || Mayroon kaming ginawang maikling pulong ngayong araw.",
});

// gusto + particle + genitive + actor-focus / intransitive ma- verb (respecting Bunye & Yap clitic order!)
setCardFields("láin", 318, {
  s1: "Gusto ko mopalit og láin nga sapátos. || I want to buy another pair of shoes. || Gusto kong bumili ng ibang sapatos.",
});
setCardFields("pud", 483, {
  s1: "Gusto pud ko moadto sa baybáyon karong Sabado. || I also want to go to the beach this Saturday. || Gusto ko ring pumunta sa dalampasigan ngayong Sabado.",
});
setCardFields("mangga", 547, {
  s1: "Gusto kaáyo ko mokáon og hinog nga mangga karong hápon. || I really want to eat ripe mangoes this afternoon. || Gustong-gusto kong kumain ng hinog na mangga ngayong hapon.",
});
setCardFields("malígò", 1044, {
  s2: "Gusto ko malígò kay ínit kaáyo ang adlaw. || I want to take a bath because the sun is very hot. || Gusto kong maligo dahil napakainit ng araw.",
});
setCardFields("matúlog", 1343, {
  s1: "Gusto na ko matúlog kay kápoy na ko. || I want to sleep now because I am already tired. || Gusto ko nang matulog dahil pagod na ako.",
  s3: "Gikápoy na kaáyo ko maong gusto na ko matúlog. || I am already very tired so I want to sleep now. || Pagod na pagod na ako kaya gusto ko nang matulog.",
});
setCardFields("bíno", 1987, {
  s3: "Gusto ka ba moinom og bíno karong gabíi? || Do you want to drink wine tonight? || Gusto mo bang uminom ng alak ngayong gabi?",
});
setCardFields("átis", 2299, {
  s1: "Gusto kaáyo ko mokáon og átis kon hinog na. || I really want to eat sugar apple when it is ripe. || Gustong-gusto kong kumain ng atis kapag hinog na.",
});
setCardFields("magsulat", 2488, {
  s3: "Gusto ka ba magsulat og bálak pára sa íya? || Do you want to write a poem for her? || Gusto mo bang magsulat ng tula para sa kanya?",
});
setCardFields("motokar", 2783, {
  s1: "Gusto ko untà motokar og gitára sa entabládo karong gabíi. || I would like to play the guitar on stage tonight. || Gusto ko sanang tumugtog ng gitara sa entablado ngayong gabi.",
});
setCardFields("biskwit", 4813, {
  s3: "Gusto ka ba mokáon og biskwit samtang nagtan-aw og salída? || Do you want to eat biscuits while watching a movie? || Gusto mo bang kumain ng biskwit habang nanonood ng pelikula?",
});

// Passive Giagni + Tagalog *ko -> Cebuano nákò + Wolff únà
setCardFields("giagni", 3110, {
  s2: "Giagni nákò siya nga mokáon únà sa dílì pa molakaw. || I urged him to eat first before leaving. || Inanyayahan ko siyang kumain muna bago umalis.",
});

// Broken "Ayaw og maguol" + 3-vowel "mutábang"
setCardFields("maguol", 2489, {
  s1: "Dílì ka angay maguol kay náa ra ko kanúnay motábang nímo. || You should not worry because I am always here to help you. || Hindi ka dapat mag-alala dahil nandito lang ako palagi para tulungan ka.",
});

// Tagalog "sariwang" leaked into Cebuano sentences -> Cebuano "preskong" (+ 5-vowel mopalit)
setCardFields("utanon", 737, {
  s1: "Gipalit níya kining preskong utanon sa merkádo. || She bought these fresh vegetables at the market. || Binili niya itong sariwang gulay sa palengke.",
});
setCardFields("túa", 1491, {
  s2: "Túa sa merkádo ang ákong inahan namalit og preskong isdà. || My mother is over at the market buying fresh fish. || Naroon sa palengke ang aking ina na bumibili ng sariwang isda.",
});
setCardFields("nangadto", 4161, {
  s2: "Nangadto sila sa merkádo aron mopalit og preskong isdà. || They went to the market to buy fresh fish. || Pumunta sila sa palengke upang bumili ng sariwang isda.",
});

// Cebuano "bulak" leaked into Tagalog on #4638 iapil S3
setCardFields("iapil", 4638, {
  s3: "Iapil kining mga búlak sa ímong dala. || Include these flowers in what you are bringing. || Pakisama ang mga bulaklak na ito sa dala mo.",
});

// ============================================================================
// 3. SYSTEMATIC APP-WIDE SWEEP (5-vowel mo-, Wolff únà, literary mi- -> ni-)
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

const MU_TO_MO = [
  ["mupalit", "mopalit"],
  ["moabut", "moabot"],
  ["muabot", "moabot"],
  ["mutábang", "motábang"],
  ["muadto", "moadto"],
  ["mukaon", "mokáon"],
  ["mukáon", "mokáon"],
];

const MORE_MI_TO_NI = [
  ["mitambong", "nitambong"],
  ["mihúnong", "nihúnong"],
  ["midúol", "nidúol"],
  ["miapil", "niapil"],
  ["misulat", "nisulat"],
];

const reUnaVerb = new RegExp(
  WB + "(maghúgas|lingkod|hulat|pahúway|káon|ínom|paghulat|paglingkod|maghulat|magpahúway|mokáon|moinom)\\s+úna" + WE,
  "giu"
);

for (const row of vocab) {
  const hwBare = stripD(row[1]);
  for (let si = 6; si <= 8; si++) {
    if (typeof row[si] !== "string" || !row[si].includes("||")) continue;
    const parts = row[si].split(" || ");
    let ceb = parts[0];
    const orig = ceb;

    if (!hwBare.startsWith("mu") && !hwBare.endsWith("abut")) {
      for (const [muF, moF] of MU_TO_MO) {
        ceb = ceb.replace(new RegExp(WB + muF + WE, "giu"), (f) => preserveCase(f, moF));
      }
    }

    if (!hwBare.startsWith("mi")) {
      for (const [miF, niF] of MORE_MI_TO_NI) {
        ceb = ceb.replace(new RegExp(WB + miF + WE, "giu"), (f) => preserveCase(f, niF));
      }
    }

    ceb = ceb.replace(reUnaVerb, (full, v) => `${v} únà`);

    if (ceb !== orig) {
      parts[0] = ceb;
      row[si] = parts.join(" || ");
      appWideSentenceUpdates++;
    }
  }
}

// ============================================================================
// 4. SEPARATE SIMILAR-MEANING CARDS IN UNIT 2 LESSONS
// ============================================================================

const wb = JSON.parse(zlib.gunzipSync(fs.readFileSync(DICT_PATH)).toString("utf8"));

const UNIT2_SWAPS = [
  ["ángay", "biktima", 11], // L11 (#110) <-> L13 (#129): separates ángay ("ought/should") from kinahanglan ("need/must")
  ["adúna", "máyo", 14],    // L14 (#138) <-> L16 (#158): separates adúna ("there is") from dihà ("there")
];

let swapsApplied = 0;
for (const [hwA, hwB, origLessonA] of UNIT2_SWAPS) {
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
  .replace(/grammar-data\.js\?v=\d+/g, "grammar-data.js?v=16")
  .replace(/archipelago-data\.js\?v=\d+/g, "archipelago-data.js?v=16")
  .replace(/sentence-gloss\.js\?v=\d+/g, "sentence-gloss.js?v=16")
  .replace(/wolff-dictionary\.js\?v=\d+/g, "wolff-dictionary.js?v=16");
fs.writeFileSync(HTML_PATH, newHtml, "utf8");

console.log(JSON.stringify({
  unit2CardUpdates,
  appWideSentenceUpdates,
  swapsApplied,
}, null, 2));
