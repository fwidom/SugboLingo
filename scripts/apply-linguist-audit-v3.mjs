#!/usr/bin/env node
/**
 * Deep Linguistic Audit v3 for SugboLingo:
 * Remediates every card-level, translation, non-Latin Unicode, homograph,
 * grammar, naturalness, and Wolff-diacritic issue across all 5,000 word cards
 * and 15,000 sample sentences in public/index.html (VOCAB_GZ_B64).
 *
 * Idempotent: safe to re-run before apply-wolff-accents.mjs & sync-wolff-dict-bin.mjs.
 */
import fs from "node:fs";
import zlib from "node:zlib";

const INDEX_HTML_PATH = "public/index.html";

let html = fs.readFileSync(INDEX_HTML_PATH, "utf8");
const b64Match = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!b64Match) throw new Error("VOCAB_GZ_B64 not found in public/index.html");
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(b64Match[1], "base64")).toString("utf8"));
const byRank = new Map(vocab.map((row) => [row[0], row]));

let cardsPatched = 0;
let sentencesPatched = 0;

function patchCard(rank, updates) {
  const row = byRank.get(rank);
  if (!row) throw new Error(`Card rank ${rank} not found`);
  if (updates.hw !== undefined) row[1] = updates.hw;
  if (updates.en !== undefined) row[4] = updates.en;
  if (updates.tl !== undefined) row[5] = updates.tl;
  if (updates.s1 !== undefined) row[6] = updates.s1;
  if (updates.s2 !== undefined) row[7] = updates.s2;
  if (updates.s3 !== undefined) row[8] = updates.s3;
  cardsPatched++;
}

// ===========================================================================
// PART 1: CORRUPTED UNICODE, BROKEN DEFINITIONS & MISASSIGNED HOMOGRAPH CARDS
// ===========================================================================

// #186 baryo — S2 TL had Hungarian word "összefont"
patchCard(186, {
  s2: "Nagtinabangay ang mga táwo sa baryo sa pista. || The people in the barrio helped each other during the fiesta. || Nagtulungan ang mga tao sa nayon tuwing pista.",
});

// #1297 kaayóhan — S1 EN had Bengali "তিনি"
patchCard(1297, {
  s1: "Nagtrabáho siya pag-áyo álang sa kaayóhan sa íyang pamilya. || He worked hard for the welfare of his family. || Nagtrabaho siya nang mabuti para sa kapakanan ng kanyang pamilya.",
});

// #2736 magbantay — S2 TL had Chinese "pit钱包"
patchCard(2736, {
  s2: "Kinahanglan kang magbantay sa ímong pitáka kay daghang táwo diri. || You need to watch out for your wallet because there are many people here. || Kailangan mong mag-ingat sa iyong pitaka dahil maraming tao rito.",
});

// #2787 nakahibálo — S1 CEB had Japanese Katakana "サプライpris" + walà + naka-
patchCard(2787, {
  s1: "Nakahibálo na ko nga náa diay kay sorprésa pára nákò. || I found out that you actually had a surprise for me. || Nalaman ko na mayroon ka palang sorpresa para sa akin.",
});

// #203 úna — Wolff has úna (no grave! distinct from úsà)
patchCard(203, { hw: "úna" });

// #381 lokal — leaked Wolff example in EN definition
patchCard(381, { en: "(adj) local / native to a particular area" });

// #408 wala'y — S1 had "gabún-og ang ulan" (bruise!) instead of "nagbunok ang ulan" & "Walà'y" grave before 'y
patchCard(408, {
  s1: "Wala'y kláse karong adláwa kay nagbunok ang ulan. || There is no class today because it is raining heavily. || Walang klase ngayong araw dahil malakas ang ulan.",
  s2: "Wala'y sulod ang pitáka nga ákong nakit-an sa dálan. || The wallet that I found on the street has no contents. || Walang laman ang pitakang nakita ko sa daan.",
  s3: "Wala'y táwo sa balay pag-abot nákò ganína. || There was no one at home when I arrived earlier. || Walang tao sa bahay pagdating ko kanina.",
});

// #493 bokal — Wolff bukal (unmarked) = provincial board member (búkal = boil)
patchCard(493, { hw: "bokal" });

// #540 proyekto — leaked "v make a project"
patchCard(540, { en: "(n/v) project / plan / make a project" });

// #577 túna — Wolff túnà = wallow in mud!! Fish is túna; also fix S1 Tagalog "gi-íhaw" (ihaw in Ceb = butcher) -> "sinugba"
patchCard(577, {
  hw: "túna",
  s1: "Lamì ang túna nga sinugba. || Grilled tuna is tasty. || Masarap ang inihaw na tuna.",
  s2: "Mopalit ta og túna sa merkádo. || Let's buy tuna at the market. || Bibili tayo ng tuna sa palengke.",
  s3: "Dílì ko ganáhan mokáon og túna karon. || I don't like to eat tuna right now. || Ayaw kong kumain ng tuna ngayon.",
});

// #598 lito — Wolff litu (unmarked) = buy/sell grain for home consumption (S1-S3 had inconsistent líto/litò)
patchCard(598, {
  hw: "lito",
  s1: "Milito si Tátay og duha ka sáko nga mais sa merkádo pára sa pamilya. || Father bought two sacks of corn at the market for the family. || Bumili si Tatay ng dalawang sakong mais sa palengke para sa pamilya.",
  s2: "Maglito kita og bugas sa lungsod sa dílì pa moabot ang bagyo. || Let us buy rice in town before the typhoon arrives. || Bumili tayo ng bigas sa bayan bago dumating ang bagyo.",
  s3: "Kinahanglan ko molito og mais pára sa ákong mga manok. || I need to buy corn for my chickens. || Kailangan kong bumili ng mais para sa aking mga manok.",
});

// #629 tálì — Wolff tálì₂ = tie/bind/between (matches TL "pagitan / tali"; old EN had obscure fowl weaning)
patchCard(629, {
  hw: "tálì",
  en: "(n/v) tie / cord / bind / tie up / between (two people or groups)",
  tl: "tali / itali / pagitan",
  s1: "Hugti ang tálì sa sáko aron dílì mayab-an ang bugas. || Tighten the tie on the sack so the rice will not spill. || Higpitan mo ang tali ng sako para hindi matapon ang bigas.",
  s2: "Nindot ang maáyong relasyon sa tálì sa duha ka pamilya. || The good relationship between the two families is wonderful. || Maganda ang mabuting relasyon sa pagitan ng dalawang pamilya.",
  s3: "Palíhog ihígot kining lig-on nga tálì sa kahon. || Please tie this sturdy cord around the box. || Pakitali itong matibay na tali sa kahon.",
});

// #631 lake & #2874 laki — Wolff laki (unmarked) = male animal/plant (láki = exceptional ability); fix TL "lake"
patchCard(631, {
  hw: "lake",
  tl: "lalaki (hayop o halaman)",
  s1: "Ang lake nga irò kusog modágan. || The male dog runs fast. || Ang lalaking aso ay mabilis tumakbo.",
  s2: "Pílì og lake nga manok pára sa sábong. || Choose a male chicken for the cockfight. || Pumili ng lalaking manok para sa sabong.",
  s3: "Ang ákong irò kay lake, búsà kusog kini modágan. || My dog is a male, so he runs fast. || Ang aso ko ay lalaki, kaya mabilis itong tumakbo.",
});
patchCard(2874, { hw: "laki" });

// #791 lúna & #4855 lóna — Wolff lúna = canvas (lunà = vacant lot!); fix TL & #4855 broken S1/S2
patchCard(791, {
  hw: "lúna",
  tl: "lona",
  s1: "Gipalit níya ang lúna pára sa íyang painting. || He bought the canvas for his painting. || Binili niya ang lona para sa kanyang painting.",
  s2: "Kinahanglan ko og bag-ong lúna pára sa arte. || I need a new canvas for my art. || Kailangan ko ng bagong lona para sa sining.",
  s3: "Gipintálan níya ang lúna pára sa íyang proyekto. || He painted the canvas for his project. || Pinintahan niya ang lona para sa kanyang proyekto.",
});
patchCard(4855, {
  hw: "lóna",
  tl: "lona",
  s1: "Giputos námò ang mga kahon og lóna aron dílì mabasà. || We wrapped the boxes with canvas so they wouldn't get wet. || Binalot namin ng lona ang mga kahon para hindi mabasa.",
  s2: "Ilísi na nang dáan nga lóna sa atop sa bodéga. || Replace that old canvas on the warehouse roof already. || Palitan mo na ang lumang lona sa bubong ng bodega.",
  s3: "Gigámit námò ang lóna pára sa ámong tolda. || We used canvas for our tent. || Ginamit namin ang lona para sa aming tolda.",
});

// #827 isa — S1 had "sa salà" (sin!) instead of "sa sála" (living room) & S2 had "Gusto nákò og"
patchCard(827, {
  s1: "Palíhog og ísa sa bug-at nga kahon didto sa sála. || Please lift the heavy box over there in the living room. || Pakiangat ang mabigat na kahon doon sa sala.",
  s2: "Gusto ko og isa ka tása nga ínit nga kape. || I want one cup of hot coffee. || Gusto ko ng isang tasa ng mainit na kape.",
  s3: "Palíhog ísa sa ímong kamot kon kahibalo ka. || Please raise your hand if you know. || Paki-itaas ang iyong kamay kung alam mo.",
});

// #830 púsò — separate water pump (which is #2765 póso) & fix S3 "Gusto nákò mokáon" -> "Gusto ko mokáon"
patchCard(830, {
  en: "(n) hanging rice (woven coconut-leaf rice pouch) / heart / banana blossom",
  tl: "puso (kanin sa dahon ng niyog) / puso",
  s3: "Gusto ko mokáon og púsò ug inasal. || I want to eat hanging rice and roasted pork. || Gusto kong kumain ng puso at inasal.",
});

// #858 tok — Wolff tuk (unmarked) = knocking sound (tók = poke stick)
patchCard(858, { hw: "tok" });

// #897 títì — Wolff títì₂ = elder brother/respectful male address (S1 & S2 already used si Títì as elder brother!)
patchCard(897, {
  hw: "títì",
  en: "(n) elder brother / respectful address for an older male sibling or relative",
  tl: "kuya / nakatatandang kapatid na lalaki",
  s1: "Nagpadúlong na si Títì sa balay sa ámong apohan. || Older brother is heading to our grandmother's house. || Papunta na si Kuya sa bahay ng aming lola.",
  s2: "Gidala ni Títì ang íyang libro sa eskweláhan. || Older brother brought his book to school. || Dinala ni Kuya ang kanyang libro sa paaralan.",
  s3: "Mitábang si Títì sa paglútò og panihápon sa kusína. || Older brother helped cook dinner in the kitchen. || Tumulong si Kuya sa pagluluto ng hapunan sa kusina.",
});

// #916 timailhan — leaked "v indicate"
patchCard(916, { en: "(n/v) sign / symbol / mark / indicate" });

// #926 sáko — restore rank-926 real Cebuano word "sack / burlap bag" (old EN pulled obscure sakù "thrust buttocks"!)
patchCard(926, {
  hw: "sáko",
  en: "(n) sack / burlap bag / sackful",
  tl: "sako",
  s1: "Nagpalit si Tátay og duha ka sáko nga bugas sa merkádo. || Father bought two sacks of rice at the market. || Bumili si Tatay ng dalawang sakong bigas sa palengke.",
  s2: "Bug-at kaáyo ang sáko sa mais nga íyang gipas-an. || The sack of corn that he carried on his shoulder is very heavy. || Napakabigat ng sako ng mais na pinasan niya.",
  s3: "Isulod sa sáko ang mga napúpò nga kamóte. || Put the harvested sweet potatoes inside the sack. || Ilagay sa sako ang mga inaning kamote.",
});

// #933 kakà — Wolff kakà = spider (kàkà = stammer / tobacco tar!)
patchCard(933, {
  hw: "kakà",
  s1: "Naghímò og balay ang gamay nga kakà sa suok sa bintánà. || The small spider built a web in the corner of the window. || Gumawa ng bahay ang maliit na gagamba sa sulok ng bintana.",
  s2: "Nahadlok ang bátà pagkakítà níya sa dakong kakà sa bungbong. || The child was scared upon seeing the big spider on the wall. || Natakot ang bata nang makita niya ang malaking gagamba sa dingding.",
  s3: "Nindot tan-áwon ang págat sa kakà nga napunò sa yamog sa buntag. || The spider's web covered in morning dew looks lovely. || Magandang tingnan ang sapot ng gagamba na puno ng hamog sa umaga.",
});

// #1053 pakò — Wolff pakù = wings / ventral fin (paku = edible fern!)
patchCard(1053, {
  hw: "pakò",
  s1: "Kusog ang mga pakò sa agíla samtang naglupad kini sa langit. || The eagle's wings are strong as it soars in the sky. || Malakas ang mga pakpak ng agila habang lumilipad ito sa langit.",
  s2: "Nasamdan ang pakò sa gamay nga langgam sa hardin. || The small bird's wing in the garden was injured. || Nasugatan ang pakpak ng maliit na ibon sa hardin.",
  s3: "Mabulokon kaáyo ang mga pakò sa alibangbang. || The butterfly's wings are very colorful. || Napakakulay ng mga pakpak ng paruparo.",
});

// #1144 bahò — Wolff bahù = foul odor / smelly (báhu = bass / no wonder!)
patchCard(1144, {
  hw: "bahò",
  s1: "Bahò kaáyo ang basúra kon dílì ilábay dáyon. || Garbage smells very bad if it is not thrown away right away. || Napakabaho ng basura kapag hindi itinapon kaagad.",
  s2: "Gisirhan níya ang bintánà kay náay bahò sa silíngan. || He closed the window because there was a foul smell from next door. || Isinara niya ang bintana dahil may mabahong amoy mula sa kapitbahay.",
  s3: "Manghúgas ka og kamot aron mawálà ang bahò sa isdà. || Wash your hands so the fishy odor goes away. || Maghugas ka ng kamay upang mawala ang amoy ng isda.",
});

// #1306 usay — fix ungrammatical "usay ka" (usay = usa + 'y, predicate marker!)
patchCard(1306, {
  en: "(pron/num) one who / one that / only one (contraction of 'usa + y')",
  tl: "isa ang / iisa ang (pinaikling 'usa + y')",
  s1: "Usay rason ngánong nalípay siya mao ang pag-abot sa íyang pamilya. || One reason why she is happy is the arrival of her family. || Isang dahilan kung bakit siya masaya ay ang pagdating ng kanyang pamilya.",
  s2: "Usay náa sa sulod sa kahon nga gihátag níya kanákò. || Only one is inside the box that he gave me. || Iisa ang nasa loob ng kahong ibinigay niya sa akin.",
  s3: "Siya usay mitábang kanámò sa panahon sa kalisod. || He was also one who helped us in times of hardship. || Isa rin siya sa tumulong sa amin sa panahon ng kahirapan.",
});

// #1308 lamésa — S1 had typo "Glimpyohan" + tense mismatch (will clean)
patchCard(1308, {
  s1: "Limpyóhan nákò ang lamésa human námò og káon sa panihápon. || I will clean the table after we eat our dinner. || Lilinisin ko ang mesa pagkatapos naming kumain ng hapunan.",
});

// #1315 tika — restore rank-1315 essential Cebuano contraction (ta + ikaw = "I ... you")
patchCard(1315, {
  hw: "tika",
  en: "(pron) I ... you (colloquial contraction of 'ta + ikaw', e.g., 'Gihigugma tika')",
  tl: "kita (ako ... sa iyo; pinaikling 'ta + ikaw')",
  s1: "Gihigugma tika sa tibuok nákong kasingkásing. || I love you with all my heart. || Mahal kita nang buong puso ko.",
  s2: "Palitan tika og lamì nga pagkáon inig-úlì nákò. || I will buy you delicious food when I get home. || Ibibili kita ng masarap na pagkain pag-uwi ko.",
  s3: "Tudlóan tika kon unsáon pagsulti og Binisayà. || I will teach you how to speak Cebuano. || Tuturuan kita kung paano magsalita ng Cebuano.",
});

// #1322 abilidad — leaked "v obtain a certain ability"
patchCard(1322, { en: "(n) ability / skill / capability / talent" });

// #1326 diyos — leaked Wolff example in EN definition
patchCard(1326, { en: "(n) God / deity / Supreme Being" });

// #1489 kolehiyo — Wiktionary colonial primary gloss fixed to modern meaning
patchCard(1489, { en: "(n) college / university / institution of higher learning" });

// #1550 poste — leaked Wolff example in EN definition
patchCard(1550, { en: "(n) post / utility pole / pillar" });

// #1551 yàyà — Wolff yàyà = sluggish / slow-moving (yáya = nursemaid)
patchCard(1551, { hw: "yàyà" });

// #1613 pulò & #3643 polò — Wolff pulù = island (púlu = polo shirt / knife handle!)
patchCard(1613, {
  hw: "pulò",
  s1: "Nindot kaáyo magbakasyon sa usa ka hilit nga pulò. || It is so nice to spend a vacation on a remote island. || Napakagandang magbakasyon sa isang liblib na pulo.",
  s2: "Gilibot námò ang tibuok pulò sakay sa ámong motorsiklo. || We toured the whole island riding our motorcycle. || Nilibot namin ang buong pulo sakay ng aming motorsiklo.",
  s3: "Nindot malígò sa dágat sa maong gamay nga pulò. || It's nice to swim in the sea on that small island. || Masarap maligo sa dagat sa maliit na pulo na iyon.",
});
patchCard(3643, {
  hw: "polò",
  en: "(n) island (variant spelling of 'pulò')",
  tl: "pulo / isla",
  s1: "Gisúroy námò ang matag polò sa maong lalawígan. || We toured every island in that province. || Nilibot namin ang bawat pulo sa lalawigang iyon.",
  s2: "Gamay ra ang polò nga nahimutang sa sidlakan. || The island located in the east is quite small. || Maliit lang ang pulo na matatagpuan sa silangan.",
  s3: "Nindot suróyon ang matag polò sa Pilipínas. || It is nice to visit every island in the Philippines. || Magandang libutin ang bawat pulo sa Pilipinas.",
});

// #1625 ihap — leaked Wolff example in EN definition
patchCard(1625, { en: "(v/n) count / reckon / number" });

// #1637 túbò — clarify sense (túbò = grow/growth/interest vs túbo = pipe) and fix S1/S3
patchCard(1637, {
  hw: "túbò",
  en: "(v/n) grow / sprout / growth / profit / interest",
  tl: "tubo / paglaki / paglago / interes",
  s1: "Ang túbò sa mga tanom paspas kaáyo. || The growth of the plants is very fast. || Ang paglaki ng mga halaman ay napakabilis.",
  s2: "Nagdako ang túbò sa ílang gamay nga negosyo karong tuíga. || The profit of their small business grew this year. || Lumaki ang tubo ng kanilang maliit na negosyo ngayong taon.",
  s3: "Paspas ang túbò sa mga tanom sa hardin. || The growth of the plants in the garden is fast. || Mabilis ang paglago ng mga halaman sa hardin.",
});

// #1672 habol — Wolff habul = blanket/woven cloth (hábul = dull/blunt!)
patchCard(1672, {
  hw: "habol",
  s1: "Bugnaw ang panahon búsà gikinahanglan nákò ang bagà nga habol. || The weather is cold so I need a thick blanket. || Malamig ang panahon kaya kailangan ko ng makapal na kumot.",
  s2: "Gihatágan níya og limpyo nga habol ang íyang igsóon nga natúlog. || He gave a clean blanket to his sibling who was sleeping. || Binigyan niya ng malinis na kumot ang kanyang kapatid na natutulog.",
  s3: "Bugnaw ang panahon búsà gamíta ang bagà nga habol. || The weather is cold so use the thick blanket. || Malamig ang panahon kaya gamitin mo ang makapal na kumot.",
});

// #1675 tótal — Wolff tútal = sum / add up (tutal = anyway)
patchCard(1675, { hw: "tótal" });

// #1795 kóno — Wolff kúnu = large rice mill (kunu = hearsay); fix TL "sigasig" -> "gilingan ng palay"
patchCard(1795, {
  hw: "kóno",
  en: "(n) large rice mill / rice-milling warehouse",
  tl: "gilingan ng palay / kono",
  s1: "Gidala sa mga mag-uúma ang ílang áni sa kóno aron galíngon. || The farmers brought their harvest to the rice mill to be milled. || Dinala ng mga magsasaka ang kanilang ani sa gilingan ng palay upang gilingin.",
  s2: "Nagubà ang makina sa kóno mao nga nahúnong ang trabáho. || The machine in the rice mill broke down, so work stopped. || Nasira ang makina ng gilingan kaya nahinto ang trabaho.",
  s3: "Daghan kaáyo ang humay nga gipagáling sa kóno. || There is a lot of rice being milled at the rice mill. || Maraming palay ang ipinagiling sa gilingan ng palay.",
});

// #1813 táhas — everyday Cebuano meaning (not obscure supernatural sub-sense)
patchCard(1813, { en: "(n) task / duty / mission / assignment" });

// #1835 alágad — remove leaked Wolff example & match alágad (serve / servant / follower)
patchCard(1835, {
  hw: "alágad",
  en: "(v/n) serve / minister / public servant / follower",
  tl: "maglingkod / lingkod / tagapaglingkod / alagad",
  s1: "Nagalágad siya sa lungsod ísip matinud-ánong opisyal. || He serves the town as an honest official. || Naglilingkod siya sa bayan bilang tapat na opisyal.",
  s2: "Matinud-ánong alágad siya sa simbahan sulod sa daghang túig. || He has been a faithful servant of the church for many years. || Tapat siyang lingkod ng simbahan sa loob ng maraming taon.",
  s3: "Andam kami nga moalágad sa katawhan sa tanang higáyon. || We are ready to serve the people at all times. || Handa kaming maglingkod sa taumbayan sa lahat ng pagkakataon.",
});

// #1839 lána — clean everyday meaning (oil / coconut oil / fuel)
patchCard(1839, { en: "(n) oil / coconut oil / gasoline / fuel" });

// #1874 patad — Wolff patad (unmarked) = bet / wager (pátad = scattered)
patchCard(1874, { hw: "patad" });

// #1976 balángay — align TL with both boat & community senses
patchCard(1976, {
  en: "(n) ancient Visayan wooden plank boat / barangay community",
  tl: "balangay / sinaunang bangka / barangay",
});

// #2112 dáyong — fix wrong TL "lulunok" -> "magtulungan / magbuhat nang sabay-sabay"
patchCard(2112, {
  en: "(v) work together / carry something jointly (two or more people)",
  tl: "magtulungan / magbuhat nang sabay-sabay",
});

// #2186 abága — restore real meaning "shoulder" (matches TL "balikat" & S1-S2; replace bad S2 handúraw & S3 sweet potato)
patchCard(2186, {
  hw: "abága",
  en: "(n/v) shoulder / carry on one's shoulder / take responsibility for",
  tl: "balikat / balikatin",
  s1: "Gipikpik níya ang ákong abága aron mahupay ang ákong gibátì. || He patted my shoulder to comfort me. || Tinapik niya ang balikat ko upang mapagaan ang loob ko.",
  s2: "Sakit ang ákong abága kay nagpas-an ko og bug-at nga kahon ganína. || My shoulder hurts because I carried a heavy box earlier. || Masakit ang balikat ko dahil nagbuhat ako ng mabigat na kahon kanina.",
  s3: "Gisandig sa bátà ang íyang úlo sa abága sa íyang amahan. || The child rested his head on his father's shoulder. || Isinandal ng bata ang kanyang ulo sa balikat ng kanyang ama.",
});

// #2252 sulud — fix TL "nilalaman" and uninflected verb in S2
patchCard(2252, {
  tl: "pumasok / loob",
  s2: "Giingnan ko níya nga dílì molingkod ug dílì mosulud sa kwarto. || He told me not to sit down and not to go into the room. || Sinabi niya sa akin na huwag umupo at huwag pumasok sa silid.",
});

// #2303 hilo — Wolff hilu (unmarked) = poison (hílu = thread!)
patchCard(2303, {
  hw: "hilo",
  s1: "Namatay ang irò tungod kay nakainom kini og hilo. || The dog died because it ingested poison. || Namatay ang aso dahil nakainom ito ng lason.",
  s2: "Gipasidan-an mi sa ámong ginikánan báhin sa hilo sa ilagà. || Our parents warned us about the rat poison. || Binalaan kami ng aming mga magulang tungkol sa lason sa daga.",
  s3: "Ayaw pagduwa-duwa sa mga botilya kay básin náay sulod nga hilo. || Do not play with the bottles as they might contain poison. || Huwag paglaruan ang mga bote dahil baka may lamang lason.",
});

// #2316 táta — Wolff táta = father / dad (tàtà = worn out!)
patchCard(2316, { hw: "táta" });

// #2362 tígì — fix S2 Tagalog "manlalaro" -> "magdudúlà" & drop unrelated "/ small anchovy" (which is unmarked tigi)
patchCard(2362, {
  en: "(n/v) competition / contest / pit against each other",
  tl: "paligsahan / kompetisyon",
  s2: "Grábe ang tígì sa mga magdudúlà. || The competition between the players is intense. || Matindi ang paligsahan ng mga manlalaro.",
});

// #2363 barángan — clean definition (drop unrelated Indian goosegrass homograph)
patchCard(2363, { en: "(n) sorcerer / practitioner of Visayan barang folk magic" });

// #2522 gusò — Wolff gusù = edible seaweed / sea moss
patchCard(2522, { hw: "gusò" });

// #2544 tóo — fix uninflected verb in S1/S3 and TL typo "Kuman ka" -> "Kumanan ka"
patchCard(2544, {
  s1: "Dílì ko motóo sa íyang mga istorya. || I do not believe his stories. || Hindi ako naniniwala sa kanyang mga kwento.",
  s2: "Likò sa too kon makakítà ka og eskína. || Turn right if you see a corner. || Kumanan ka kung makakita ka ng kanto.",
  s3: "Motóo ka ba nga náay multo niíning baláya? || Do you believe that there is a ghost in this house? || Naniniwala ka ba na may multo sa bahay na ito?",
});

// #2568 lában — Wolff lában = defend / take sides with (laban = greater in number)
patchCard(2568, { hw: "lában" });

// #2709 pii — Wolff pii (unmarked) = not perfectly round / lopsided (píi = P.E.); fix TL "pie" -> "tabingi / hindi bilog"
patchCard(2709, {
  hw: "pii",
  en: "(adj) lopsided / not perfectly round or circular / out of true",
  tl: "tabingi / hindi bilog",
  s1: "Pii ang porma sa íyang gihímò nga língin. || The circle he made is not perfectly round. || Tabingi ang hugis ng ginawa niyang bilog.",
  s2: "Dílì língin, pii ang hitsúra sa maong bóla. || It's not round, the ball looks lopsided. || Hindi bilog, tabingi ang hitsura ng bolang iyon.",
  s3: "Pii ang porma sa gihímò nímo nga língin. || The circle you made is not perfectly round. || Tabingi ang hugis ng ginawa mong bilog.",
});

// #2765 póso — Wolff púsu (no grave!) = artesian well / water pump (púsù = heart / banana blossom)
patchCard(2765, {
  hw: "póso",
  s1: "Mangarga mi og túbig sa póso kay napálong ang grípo. || We will fetch water at the artesian well because the faucet ran dry. || Kukuha kami ng tubig sa poso dahil walang tulo ang gripo.",
  s2: "Náa pay karáang póso sa luyo sa ámong eskweláhan. || There is still an old artesian well at the back of our school. || Mayroon pang lumang poso sa likod ng aming paaralan.",
  s3: "Adúna bay póso sa duol nga barangay pára sa túbig? || Is there an artesian well in the nearby barangay for water? || Mayroon bang poso sa malapit na barangay para sa tubig?",
});

// #2818 sahì — Wolff sahì = different from others (sáhì = similar!)
patchCard(2818, {
  hw: "sahì",
  tl: "naiiba / iba / bukod-tangi",
  s1: "Lahì ra gyud ang sahì nga disenyo sa ímong sinínà. || The unique design of your dress is really different. || Iba talaga ang bukod-tanging disenyo ng damit mo.",
  s2: "Gipangítà nákò ang sahì nga kláse sa sapátos pára sa kasal. || I am looking for the special kind of shoes for the wedding. || Hinahanap ko ang natatanging uri ng sapatos para sa kasal.",
  s3: "Gipangítà nákò ang sahì nga kolor sa pintal pára sa kwarto. || I am looking for a different paint color for the room. || Hinahanap ko ang naiibang kulay ng pintura para sa kwarto.",
});

// #3056 tolo — all 3 sentences use "three" (unmarked tolo/tulo, distinct from túlò = drop)
patchCard(3056, {
  hw: "tolo",
  en: "(num) three (variant of 'tulo')",
  tl: "tatlo",
});

// #3084 ágay — Wolff ágay = flow/trickle from faucet (agay = ouch!); fix wrong TL "aray" & uninflected CEB/TL
patchCard(3084, {
  hw: "ágay",
  tl: "agos / umagos / tumulo",
  s1: "Dílì na moágay ang túbig sa grípo. || The water from the faucet won't flow anymore. || Hindi na umaagos ang tubig sa gripo.",
  s2: "Nag-ágay ang lúhà sa íyang mga mata. || Tears flow from her eyes. || Umaagos ang luha sa kanyang mga mata.",
  s3: "Nag-ágay ang túbig gíkan sa grípo. || Water is flowing from the faucet. || Umaagos ang tubig mula sa gripo.",
});

// #3090 báli — Wolff bálì (acute + grave) = broken; báli = never mind
patchCard(3090, {
  s2: "Bálì ang tiil sa lingkuránan. || The leg of the chair is broken. || Bali ang paa ng upuan.",
});

// #3156 pastor — remove Wolff caron "pastǒr" -> "pastor"
patchCard(3156, {
  hw: "pastor",
  s1: "Nagsangyaw ang pastor sa simbahan matag Dominggo. || The pastor preaches at church every Sunday. || Nangangaral ang pastor sa simbahan tuwing Linggo.",
  s2: "Nag-ampo ang pastor álang sa kalínaw sa komunidad. || The pastor prayed for the peace of the community. || Nanalangin ang pastor para sa kapayapaan ng komunidad.",
  s3: "Nagtambag ang pastor sa mga batan-on nga magbinuótan. || The pastor advised the youth to be good. || Nagpayo ang pastor sa mga kabataan na magpakabuti.",
});

// #3378 tunò — Wolff tunù = coconut milk (túnu = musical tune!)
patchCard(3378, {
  hw: "tunò",
  s1: "Palíhog dugángi og lamì nga tunò ang ginataan. || Please add tasty coconut milk to the ginataan. || Pakidagdagan ng masarap na gata ang ginataan.",
  s2: "Nindot ang lamì sa utan kay gisagúlan og bag-ong tunò. || The vegetable dish tastes great because fresh coconut milk was mixed in. || Masarap ang gulay dahil hinaluan ng bagong gata.",
  s3: "Lamì ang lútò nga náay daghang tunò sa lubi. || The dish is delicious with lots of coconut milk. || Masarap ang luto na maraming gata ng niyog.",
});

// #3385 abat — Wolff abat (unmarked) = supernatural being / ghost (ábat = hold on to)
patchCard(3385, { hw: "abat" });

// #3392 bángon — Wolff bángun = get up from lying down (bangun = yam / floor beam)
patchCard(3392, { hw: "bángon" });

// #3553 púli — restore real Cebuano meaning "replacement / substitute / take turns" (matches TL!)
patchCard(3553, {
  hw: "púli",
  en: "(n/v) replacement / substitute / take turns / replace someone",
  tl: "kapalit / halili / pumalit / maghalinhinan",
  s1: "Siya ang púli sa ámong maestro samtang nagbakasyon kini. || She is the substitute for our teacher while he is on vacation. || Siya ang kapalit ng aming guro habang nagbabakasyon ito.",
  s2: "Magpúli-púli kita og bantay sa tindáhan aron makapahúway ang tanan. || Let us take turns watching the store so everyone can rest. || Maghalinhinan tayo sa pagbabantay ng tindahan upang makapagpahinga ang lahat.",
  s3: "Ngítà pa sila og maáyong púli pára sa nabakante nga trabáho. || They are still looking for a good replacement for the vacant job. || Naghahanap pa sila ng mabuting kapalit para sa bakanteng trabaho.",
});

// #3554 puyò — Wolff puyù = live/reside/stay still (púyù = pouch); fix uninflected S1/S2
patchCard(3554, {
  hw: "puyò",
  en: "(v) live / reside / stay / keep still",
  tl: "tira / manirahan / manatili / tumahimik",
  s1: "Ása man diay ka nagpuyò karon? || Where do you live now? || Saan ka ba nakatira ngayon?",
  s2: "Gusto lang ko mopuyò sa probinsya. || I just want to live in the province. || Gusto ko lang manirahan sa probinsya.",
  s3: "Puyò lang úsà dinhi samtang nag-ulan pa. || Just stay here for a while while it is still raining. || Manatili ka lang muna rito habang umuulan pa.",
});

// #3564 sukdanan — replace hallucinated "traditional shaman from Northern Bohol" with real "measure / standard / criterion"
patchCard(3564, {
  hw: "sukdanan",
  en: "(n) measure / standard / criterion / measuring tool (root: sukod)",
  tl: "panukat / pamantayan / sukatan",
  s1: "Taas ang sukdanan sa eskweláhan pára sa mga iskólar. || The school has high standards for its scholars. || Mataas ang pamantayan ng paaralan para sa mga iskolar.",
  s2: "Gamíta ang tárong nga sukdanan sa pagtábas sa téla. || Use the proper measuring tool when cutting the cloth. || Gamitin ang tamang panukat sa pagtabas ng tela.",
  s3: "Ang pagkamatinud-ánon maoy sukdanan sa tinúod nga lider. || Honesty is the standard of a true leader. || Ang katapatan ang pamantayan ng isang tunay na pinuno.",
});

// #3695 láya — Wolff láya = shallow-water cast net (layà = freshwater fish / withered!)
patchCard(3695, {
  hw: "láya",
  en: "(n) conical cast net for shallow-water fishing",
  tl: "lambat (panghuli ng isda)",
  s1: "Gigámit níya ang láya sa pagpangisdà sa mabaw nga dágat. || He used the cast net for fishing in the shallow sea. || Ginamit niya ang lambat sa pangingisda sa mababaw na dagat.",
  s2: "Gisabwag níya ang láya sa baybáyon sayo sa buntag. || He cast the net along the shore early in the morning. || Inihagis niya ang lambat sa baybayin nang maaga sa umaga.",
  s3: "Gipangítà níya ang íyang láya sa dílì pa siya mangisdà. || He looked for his cast net before going fishing. || Hinanap niya ang kanyang lambat bago mangisda.",
});

// #3697 lúib — Wolff lúib = betray/unfaithful (remove nonsensical cigarette S1 & align all 3 sentences with lúib!)
patchCard(3697, {
  hw: "lúib",
  en: "(v/n) betray / be unfaithful / disloyalty / betrayal",
  tl: "taksil / pagtataksil / magtaksil",
  s1: "Dílì maáyo ang paglúib sa pagsálig sa ímong higála. || It is not good to betray the trust of your friend. || Hindi mabuti ang pagtataksil sa tiwala ng iyong kaibigan.",
  s2: "Nasakitan kaáyo siya human maglúib ang íyang kauban. || She was deeply hurt after her partner was unfaithful. || Labis siyang nasaktan matapos magtaksil ang kanyang kasama.",
  s3: "Ayaw paglúib sa mga táwong misálig kanímo. || Do not betray the people who trusted you. || Huwag kang magtaksil sa mga taong nagtiwala sa iyo.",
});

// #3730 tínà — Wolff tínà = dye / tint (tinà = brown rot!)
patchCard(3730, { hw: "tínà" });

// #3759 bangkà — fix S2 unnatural "modala sa bangkà" for treating to dinner
patchCard(3759, {
  s2: "Siya ang mobangka kanátò sa panihápon karong gabíi. || He will be the one to treat us to dinner tonight. || Siya ang manlilibre sa atin sa hapunan ngayong gabi.",
});

// #3953 lab-as — fix hanging TL "sariwang" -> "sariwa" & S2 "Gusto nákò og" -> "Gusto ko og"
patchCard(3953, {
  tl: "sariwa",
  s2: "Gusto ko og lab-as nga utanon pára sa ámong panihápon. || I want fresh vegetables for our dinner. || Gusto ko ng sariwang gulay para sa aming hapunan.",
});

// #3955 labay — Wolff labay (unmarked) = pass by (lábay = throw away!); fix truncated EN "by s" & S2
patchCard(3955, {
  hw: "labay",
  en: "(v) pass by / go past (labay) / throw away (lábay)",
  tl: "daan / lipas / tapon",
  s2: "Kanúnay ko molabay sa inyong balay matag adlaw. || I always pass by your house every single day. || Lagi akong dumadaan sa bahay ninyo araw-araw.",
});

// #4295 síbo & #4990 sébu — Wolff síbu = animal fat / tallow
patchCard(4295, { hw: "síbo" });
patchCard(4990, { hw: "sébu" });

// #4300 sugang — fix Tagalogized "Papatya", "walà gigámit", and "sa salà" (sin -> living room!)
patchCard(4300, {
  s2: "Palónga ang sugang dílì ginagámit. || Turn off the light that is not being used. || Patayin mo ang ilaw na hindi ginagamit.",
  s3: "Palónga ang sugang háyag kaáyo sa sála. || Turn off the light that is very bright in the living room. || Patayin mo ang ilaw na napakaliwanag sa sala.",
});

// #4377 tóyo — Wolff túyu (no grave!) = soy sauce (túyù = purpose!)
patchCard(4377, {
  hw: "tóyo",
  s1: "Palíhog itunol ang botilya sa tóyo pára sa ákong sawsáwan. || Please pass the bottle of soy sauce for my dipping sauce. || Pakiabot ang bote ng toyo para sa aking sawsawan.",
  s2: "Lamì ang sinugbang isdà kon isawsaw sa tóyo nga may kalamansì. || Grilled fish is delicious when dipped in soy sauce with calamansi. || Masarap ang inihaw na isda kapag isinawsaw sa toyo na may kalamansi.",
  s3: "Gamay ra nga tóyo ang ibutang sa adobo aron dílì moparat. || Put just a little soy sauce in the adobo so it won't get too salty. || Kaunting toyo lang ang ilagay sa adobo para hindi umalat.",
});

// #4423 pásò — Wolff pásù = burn / scald (pásu = walk slowly!)
patchCard(4423, {
  hw: "pásò",
  s1: "Gibutángan níya og bugnaw nga túbig ang gamay nga pásò sa kamot. || She ran cool water over the small burn on her hand. || Binuhusan niya ng malamig na tubig ang maliit na paso sa kamay.",
  s2: "Pag-amping sa ínit nga mantíkà aron dílì mapásò. || Be careful with hot oil so you do not get burned. || Mag-ingat sa mainit na mantika upang hindi mapaso.",
  s3: "Hinay-hínay na nga naáyo ang íyang pásò sa bukton. || The burn on his arm is slowly healing. || Dahan-dahan nang gumagaling ang paso niya sa braso.",
});

// #4528 lúbog — Wolff lúbug = murky/muddy (lubug = sit slumped!)
patchCard(4528, {
  hw: "lúbog",
  s1: "Lúbog ang túbig sa subà human sa kusog nga ulan. || The river water is murky after the heavy rain. || Malabo ang tubig sa ilog pagkatapos ng malakas na ulan.",
  s2: "Ayaw pag-inom og lúbog nga túbig. || Do not drink cloudy water. || Huwag uminom ng malabong tubig.",
  s3: "Nahímong tin-aw pag-usab ang lúbog nga sapà pagkasunod adlaw. || The muddy stream became clear again the next day. || Naging malinaw muli ang malabong sapa kinabukasan.",
});

// #4597 bayong — Wolff bayung (unmarked) = adolescent cock (báyung = hardwood); fix slang TL "bagets na manok"
patchCard(4597, {
  hw: "bayong",
  tl: "batang tandang / tatyaw",
  s1: "Aktíbo kaáyo ang bayong nga manok sa silíngan. || The neighbor's young rooster is very active. || Napakaaktibo ng batang tandang ng kapitbahay.",
  s2: "Gipakáon na nákò ang bayong nákò nga manok. || I already fed my young rooster. || Pinakain ko na ang batang tandang ko.",
  s3: "Dakò kaáyo og tíngog ang bayong nga manok sa ámong silíngan. || The neighbor's young rooster has a very loud crow. || Malakas na malakas tumilaok ang batang tandang ng aming kapitbahay.",
});

// #4672 lambò — Wolff lambù = grow lush / prosper / flourish (lambu = cotton cord)
patchCard(4672, {
  hw: "lambò",
  en: "(v) grow lush / prosper / flourish / thrive",
  tl: "umunlad / yumabong / lumago",
});

// #4716 bat — Wolff bat (unmarked) = baseball bat (bát = rifle butt)
patchCard(4716, { hw: "bat" });

// #4758 najud — fix double "na gyud ... najud" and ungrammatical sentence-initial "Najud,"
patchCard(4758, {
  s1: "Mao najud ni ang ákong gipangítà. || This is really what I was looking for. || Ito na talaga ang hinahanap ko.",
  s2: "Dílì najud ko mobálik sa maong dapit. || I really will not return to that place anymore. || Hindi na talaga ako babalik sa lugar na iyon.",
  s3: "Dílì najud ko mopalit niánang matánga sa sapátos. || I definitely will not buy that type of shoe anymore. || Hindi na talaga ako bibili ng ganyang uri ng sapatos.",
});

// #4763 nána — Wolff nána (no grave!) = aunt/elder woman (nánà = pus!! All 3 sentences talk about Auntie!)
patchCard(4763, {
  hw: "nána",
  en: "(n) aunt / auntie / respectful title for an older woman",
  tl: "tiya / tita / nana",
  s1: "Ang ákong nána ang nag-atiman kanákò sa bátà pa ko. || My aunt took care of me when I was a child. || Ang aking tiya ang nag-alaga sa akin noong bata pa ako.",
  s2: "Palíhog tawga si Nána kay mangáon na ta. || Please call Auntie because we are going to eat. || Pakitawag si Tita dahil kakain na tayo.",
  s3: "Nána, pwéde ko ba mangáyò og gamay nga túbig? || Auntie, may I ask for a little water? || Tiya, pwede ba akong humingi ng kaunting tubig?",
});

// #4869 páre — Wolff pári (no grave!) = buddy / kumpadre (párì = priest!!); fix walà nagkítà -> walà magkítà & sila páre
patchCard(4869, {
  hw: "páre",
  s1: "Kumusta na man ka dihà, páre? Dúgay na ta walà magkítà. || How are you doing there, buddy? We haven't seen each other in a long time. || Kumusta ka na diyan, pare? Matagal na tayong hindi nagkita.",
  s2: "Nag-inom sila si páre sa sílong samtang nag-istorya báhin sa negosyo. || Buddy and his friends were drinking downstairs while talking about business. || Nag-inom sina pare sa ibaba habang nag-uusap tungkol sa negosyo.",
  s3: "Páre, adúna kay sobra nga kwarta nga mahulaman? || Buddy, do you have extra money I can borrow? || Pare, may sobra ka bang pera na mahihiram?",
});

// #4843 tampi — Wolff tampi (unmarked) = riverbank / shore (tampì = tuck cloth)
patchCard(4843, { hw: "tampi" });

// #4872 búong — Wolff búung = shatter/break (buung = commit suicide!); fix all 3 ungrammatical sentences!
patchCard(4872, {
  hw: "búong",
  s1: "Nahúlog ang báso sa salog ug nabúong kini. || The glass fell on the floor and shattered into pieces. || Nahulog ang baso sa sahig at nabasag ito.",
  s2: "Pag-amping sa pagdala sa pláto aron dílì kini mabúong. || Be careful carrying the plate so it won't shatter. || Mag-ingat sa pagdadala ng plato upang hindi ito mabasag.",
  s3: "Nabúong ang pláto nga nahúlog gíkan sa lamésa. || The plate that fell from the table shattered. || Nabasag ang platong nahulog mula sa mesa.",
});

// #4981 palò — Wolff palù = hit / slap in punishment (palu = disappointed)
patchCard(4981, { hw: "palò" });

// --- Deep Audit v3.1 card fixes (caught by audit-wolff-diacritics.mjs & audit-sentence-gloss.mjs) ---

// #1226 samad — sentences all use noun "wound" (Tagalog: sugat); align POS with noun+verb
patchCard(1226, {
  hw: "samad",
  en: "(n/v) wound / cut / hurt",
});

// #1292 sílag — Wolff sílag (acute!) = envy / resentment (no unaccented entry in Wolff)
patchCard(1292, {
  hw: "sílag",
  en: "(n/v) envy / resentment / be envious",
  s1: "Dílì maáyo nga adúna kay sílag sa ímong silíngan. || It is not good to be envious of your neighbor. || Hindi maganda na mayroon kang inggit sa iyong kapitbahay.",
  s2: "Gipapaháwà níya ang sílag sa íyang kasingkásing. || He drove away the bitterness from his heart. || Pinalayas niya ang poot mula sa kanyang puso.",
  s3: "Ayaw pagbaton og sílag sa ímong isigkatáwo. || Do not harbor envy toward your fellow man. || Huwag kang magkaroon ng inggit sa iyong kapwa.",
});

// #1381 Carcar & #1823 Guihulngan & #2659 Tabogon & #4857 Islam — proper nouns (no final acute!)
patchCard(1381, { hw: "Carcar" });
patchCard(1823, { hw: "Guihulngan" });
patchCard(2659, {
  hw: "Tabogon",
  s1: "Ang Tabogon usa ka lungsod sa amihanang Sugbo. || Tabogon is a municipality in northern Cebu. || Ang Tabogon ay isang bayan sa hilagang Cebu.",
  s2: "Tabogon ang ílang destinasyon karong bakasyon. || Tabogon is their destination this vacation. || Tabogon ang kanilang destinasyon ngayong bakasyon.",
  s3: "Tabogon ang lungsod nga ákong gipuy-an karon. || Tabogon is the town where I live now. || Tabogon ang bayan na tinitirhan ko ngayon.",
});
patchCard(4857, { hw: "Islam" });

// #1481 mura — was misdefined as "(n) muslim woman" (Wolff múra) while TL & all 3 sentences are "seems like / as if" (Wolff mura = mau ra)!
patchCard(1481, {
  hw: "mura",
  en: "(adv/part) seems like / looks like / as if",
  tl: "parang / tila",
});

// #1514 lungag — fix S2 uninflected verb "Ayaw lungag ang bungbong" -> "Ayaw lungága ang bungbong"
patchCard(1514, {
  s2: "Ayaw lungága ang bungbong sa balay. || Don't bore a hole in the house wall. || Huwag mong butasan ang dingding ng bahay.",
});

// #1868 intan — remove non-Wolff final acute
patchCard(1868, {
  hw: "intan",
  s1: "Mangutána ta sa intan báhin niíni. || Let's ask the captain about this. || Magtanong tayo sa kapitan tungkol dito.",
  s2: "Si intan ang nag-organisar sa pista. || The captain is the one who organized the fiesta. || Si kapitan ang nag-organisa ng pista.",
});

// #2451 ari — Wolff ari (unaccented!) = come/go here (ári₂ = niíri); fix S2 "og damlag" -> "ugmà"
patchCard(2451, {
  hw: "ari",
  s1: "Ari diri sa landong kay ínit kaáyo sa adlaw. || Come here in the shade because it is very hot in the sun. || Punta rito sa lilim dahil napakainit sa araw.",
  s2: "Palíhog og ari sa opisína ugmà pára sa ímong dokumento. || Please come to the office tomorrow for your document. || Mangyaring magpunta rito sa opisina bukas para sa iyong dokumento.",
  s3: "Ari diri sa ákong kílid aron makadungog ka. || Come here by my side so you can hear. || Punta rito sa tabi ko para makarinig ka.",
});

// #2971 bukubuko — remove spurious "/ small cuttlefish" pasted from unrelated Wolff bukùbúkù
patchCard(2971, {
  hw: "bukubuko",
  en: "(n) back (of the body)",
  tl: "likod",
});

// #3583 basahóna — definite noun "this book" (penult stress, NOT final acute & NOT imperative verb "Read"!)
patchCard(3583, {
  hw: "basahóna",
  s1: "Basáha ang mga instruksyon niíning basahóna sa dílì pa magsúgod. || Read the instructions in this book before starting. || Basahin ang mga tagubilin sa aklat na ito bago magsimula.",
  s2: "Nindot kaáyo ang sulod niíning basahóna. || The contents of this book are very nice. || Napakaganda ng nilalaman ng aklat na ito.",
  s3: "Basáha ang mga pahína niíning basahóna sa dílì pa ka matúlog. || Read the pages of this book before you sleep. || Basahin ang mga pahina ng aklat na ito bago ka matulog.",
});

// #3753 bágos — inflect verb properly & strip final acute on makapangos
patchCard(3753, {
  s1: "Gusto níyang bagóson ang káhoy aron mahímong hámis. || He wants to smoothen the wood so it becomes smooth. || Gusto niyang pakinisin ang kahoy upang maging makinis.",
  s3: "Bagósa ang káhoy aron dílì kini makapangos sa kamot. || Smoothen the wood so it will not scrape the hand. || Pakinisin ang kahoy upang hindi ito makagasgas sa kamay.",
});

// #3792 daot — fix bare verb "Ayaw daot" -> "Ayaw pagdáot" in S1 & S3
patchCard(3792, {
  s1: "Ayaw pagdáot sa ákong gihímò. || Do not destroy what I made. || Huwag mong sirain ang ginawa ko.",
  s3: "Ayaw pagdáot sa mga tanom kay gihagóan kini og tanom ni nánay. || Don't destroy the plants because Mom worked hard to plant them. || Huwag mong sirain ang mga halaman dahil pinaghirapan itong itanim ni nanay.",
});

// #3880 húbò — Wolff húbù = take off clothing; use natural Cebuano imperatives in S1-S3
patchCard(3880, {
  hw: "húbò",
  s1: "Húbòa ang ímong sapátos sa dílì pa mosulod. || Take off your shoes before entering. || Hubarin mo ang iyong sapatos bago pumasok.",
  s2: "Húbòa ang ímong jacket kay ínit. || Take off your jacket because it's hot. || Hubarin mo ang iyong jacket dahil mainit.",
  s3: "Paghúbò sa ímong jacket kay ínit kaáyo sa gawas. || Take off your jacket because it is very hot outside. || Maghubad ka ng jacket mo dahil mainit masyado sa labas.",
});

// #4336 tunob — Wolff tunub (unaccented!) = step on; use natural "Ayaw pagtunob"
patchCard(4336, {
  hw: "tunob",
  s1: "Ayaw pagtunob sa mga tanom sa garden. || Do not step on the plants in the garden. || Huwag kang tumapak sa mga halaman sa hardin.",
  s2: "Nasayop ko og tunob sa lápok ganína. || I accidentally stepped on the mud earlier. || Nagkamali ako ng pagtapak sa putik kanina.",
  s3: "Ayaw pagtunob sa mga búlak sa átong garden. || Do not step on the flowers in our garden. || Huwag kang tumapak sa mga bulaklak sa hardin natin.",
});

// #4859 ambò — Wolff ambù = overlook from high point; fix false-friend TL "laktaw" & inflect verb in S1-S3
patchCard(4859, {
  hw: "ambò",
  tl: "dumanaw / tumanaw",
  s1: "Ganáhan siyang moambò gíkan sa búkid aron makítà ang tibuok lungsod. || He likes to look down from the mountain to see the whole town. || Gusto niyang dumanaw mula sa bundok para makita ang buong bayan.",
  s2: "Nitúngas siya sa tórre aron mag-ambò sa talan-áwon sa dágat. || He climbed the tower to overlook the view of the sea. || Umakyat siya sa tore para tanawin ang tanawin ng dagat.",
  s3: "Gusto nákong moambò sa mga sakayan gíkan sa taas nga bungtod. || I want to overlook the boats from the high hill. || Gusto kong tanawin ang mga bangka mula sa mataas na burol.",
});

// #4901 Kabisay — remove spurious acute on proper noun
patchCard(4901, {
  hw: "Kabisay",
  s1: "Daghang turista ang mobisíta sa Kabisay karong tuíga. || Many tourists will visit the Visayas this year. || Maraming turista ang bibisita sa Visayas ngayong taon.",
  s2: "Nagdakò siya sa usa ka probinsya sa Kabisay. || He grew up in a province in the Visayas. || Lumaki siya sa isang probinsya sa Visayas.",
  s3: "Daghang mga isla ang makítà sa Kabisay. || Many islands can be seen in the Visayas. || Maraming mga isla ang makikita sa Kabisayaan.",
});

// ===========================================================================
// PART 2: SPECIFIC SENTENCE GRAMMAR, NATURALNESS & TYPO FIXES
// ===========================================================================
const SPECIFIC_SENT_FIXES = {
  "116:2": "Dílì ko ganáhan sa sábà nga musika. || I do not like loud music. || Hindi ko gusto ang maingay na musika.",
  "126:2": "Siya ang únang nakaabot sa finish line. || He was the first to reach the finish line. || Siya ang unang nakarating sa finish line.",
  "159:2": "Kanúnay nákong hinumduman ang íyang tambag. || I always remember his advice. || Lagi kong inaalala ang kanyang payo.",
  "215:2": "Walà siya masukò sa ákong gibúhat, hinúon nalípay pa siya. || He wasn't angry at what I did; on the contrary, he was even happy. || Hindi siya nagalit sa ginawa ko, bagkus ay natuwa pa siya.",
  "232:2": "Kasagáran mag-ulan dinhi sa átò kon moabot na ang Hunyo. || It usually rains here in our place when June arrives. || Karaniwang umuulan dito sa atin kapag dumating na ang Hunyo.",
  "304:2": "Adúnay tambal ang matag sakit kon magpatambal sa doktor. || Every illness has a cure if you seek treatment from a doctor. || May gamot ang bawat sakit kung magpapagamot sa doktor.",
  "351:1": "Nindot molingkod sa landong sa dakò nga punóan. || It is nice to sit in the shade of the big tree trunk. || Masarap umupo sa lilim ng malaking punong-kahoy.",
  "414:1": "Mipalit ko og preskong isdà sa merkádo ganíhang buntag. || I bought fresh fish at the market this morning. || Bumili ako ng sariwang isda sa palengke kaninang umaga.",
  "447:1": "Nagkinahanglan og tábang ang tigúlang sa pagtabok sa dálan. || The elderly person needs help crossing the street. || Nangangailangan ng tulong ang matanda sa pagtawid sa daan.",
  "463:3": "Nakítà na ba ninyo ang inyong bag? || Have you already seen your bag? || Nakita na ba ninyo ang inyong bag?",
  "546:1": "Unsa man ang ángay kong ingnon sa ákong máma inig gawas nákò? || What should I tell my mother when I go out? || Ano ba ang dapat kong sabihin sa nanay ko kapag lalabas ako?",
  "606:1": "Ayaw síge og hílak, day, kay gwápa pa man ka. || Stop crying, dear, because you are still pretty. || Huwag ka nang umiyak nang umiyak, iha, dahil maganda ka pa naman.",
  "629:1": "Hugti ang tálì sa sáko aron dílì mayábò ang bugas. || Tighten the tie on the sack so the rice will not spill. || Higpitan mo ang tali ng sako upang hindi matapon ang bigas.",
  "664:2": "Punò na kaáyo ang kaldero sa lamì nga sabaw. || The pot is already completely full of delicious soup. || Puno na puno na ang kaldero ng masarap na sabaw.",
  "682:2": "Naabot na ang pakéte nga gipalit nákò gíkan sa Manila. || The package I bought from Manila has already arrived. || Dumating na ang paketeng binili ko mula sa Maynila.",
  "732:2": "Walà níya ipakítà ang íyang kasakit sa íyang pamilya. || He did not show his suffering to his family. || Hindi niya ipinakita ang kanyang pagdurusa sa kanyang pamilya.",
  "775:3": "Gipangítà nákò ang ákong pitáka sa tibuok balay. || I looked for my wallet in the whole house. || Hinanap ko ang aking pitaka sa buong bahay.",
  "839:2": "Sakit kaáyo ang ákong likod kay síge ko og lingkod. || My back hurts so much because I've been sitting for a long time. || Masakit na masakit ang likod ko dahil lagi akong nakaupo.",
  "842:3": "Ang pulis nagbantay sa kadalánan karong gabíi. || The police are guarding the streets tonight. || Nagbabantay ang pulis sa mga kalsada ngayong gabi.",
  "884:1": "Maáyo kaáyo ang karakter sa bátà sa maong salída. || The child's character in that movie is brilliant. || Napakahusay ng karakter ng bata sa pelikulang iyon.",
  "919:2": "Sakit ang ákong bukton kay nagbisikléta ko. || My arm hurts because I rode a bike. || Masakit ang braso ko dahil nagbisikleta ako.",
  "948:1": "Hubog na kaáyo siya kay síge og inom og Tanduay. || He is already very drunk because he kept drinking Tanduay. || Lasing na lasing na siya dahil sige sa pag-inom ng Tanduay.",
  "975:3": "Ínit pa ang sabaw, ayaw úsà og inom. || The soup is still hot, do not drink it yet. || Mainit pa ang sabaw, huwag muna uminom.",
  "986:3": "Walà ko kasabot sa teknikal nga termino nga gigámit. || I did not understand the technical term used. || Hindi ko naintindihan ang teknikal na terminong ginamit.",
  "1022:1": "Danlog ang bato tungod sa daghang lúmot. || The stone is slippery because of the moss. || Madulas ang bato dahil sa maraming lumot.",
  "1119:2": "Bugkosa ang dalunggan sa sáko aron dílì mayábò ang bugas. || Tie the ear of the sack securely so the rice won't spill out. || Itali nang mahigpit ang tainga ng sako para hindi matapon ang bigas.",
  "1148:2": "Nakaingon si Ana nga nahadlok siya sa ngitngit. || Ana managed to say that she was scared of the dark. || Nasabi ni Ana na natatakot siya sa dilim.",
  "1161:1": "Gibutángan níya og unod ang pán nga íyang gipalit. || She filled the bread she bought with meat. || Nilagyan niya ng laman ang tinapay na binili niya.",
  "1183:2": "Kining tradisyon adúnay lawom nga gigikánan. || This tradition has a deep origin. || Ang tradisyong ito ay may malalim na pinagmulan.",
  "1240:3": "Mikidlap-kidlap ang nag-inusárang bitúon sa ngitngit nga lángit. || The single star twinkled in the dark sky. || Kumikislap ang nag-iisang bituin sa madilim na langit.",
  "1282:2": "Nakadungog ko sa ímong tawag bísan kusog ang ulan. || I was able to hear your call even though the rain was loud. || Narinig ko ang tawag mo kahit malakas ang ulan.",
  "1327:2": "Dílì ko ganáhan nga gisal-ótan ang ákong pakigpúlong. || I did not like my speech being interrupted. || Hindi ko nagustuhan na siningitan ang aking talumpati.",
  "1327:3": "Gisal-ótan níya ang estorya sa uban samtang nagtígom sila. || He interrupted the others' conversation while they were meeting. || Siningitan niya ang usapan ng iba habang nagpupulong sila.",
  "1366:1": "Nakakáon na ba kamo sa inyong panihápon? || Have you already eaten your dinner? || Nakakain na ba kayo ng inyong hapunan?",
  "1370:3": "Bugnaw kaáyo ang huyohoy sa hángin sa gabíi. || The evening breeze is very cool. || Napakalamig ng simoy ng hangin sa gabi.",
  "1403:1": "Molíhok dáyon ko inigkahuman nákò og káon. || I will move / get to work right after I finish eating. || Kikilos agad ako pagkatapos kong kumain.",
  "1413:1": "Dakò kaáyo ang kasubò sa pamilya tungod sa pagkawálà sa ílang apohan. || The family felt deep sorrow over the loss of their grandparent. || Malaki ang kalungkutan ng pamilya dahil sa pagkawala ng kanilang lolo o lola.",
  "1420:2": "Nagtábì sila sa likod samtang nagtudlò ang maestra. || They were chatting in the back while the teacher was teaching. || Nagkukuwentuhan sila sa likod habang nagtuturo ang guro.",
  "1424:2": "Ayaw pagbasà og kamot kon gíkan ka nagtrabáho, básin mapasmo. || Don't wet your hands if you just finished working, you might get pasma. || Huwag kang magbasa ng kamay kung galing ka sa trabaho, baka ka mapasma.",
  "1437:3": "Ngánong walà man nímo isul-ob ang ímong kálò? || Why didn't you wear your hat? || Bakit hindi mo isinuot ang iyong sumbrero?",
  "1447:1": "Ipakítà ang ímong dokumento sa gwardiya. || Show your document to the guard. || Ipakita ang iyong dokumento sa guwardiya.",
  "1453:2": "Nalímot siya sa íyang gipalit nga pasalubong. || He forgot about the souvenir he bought. || Nakalimutan niya ang binili niyang pasalubong.",
  "1473:1": "Makahadlok ang kusog nga kílat ug dalugdog gabíi. || The strong lightning and thunder last night were scary. || Nakakatakot ang malakas na kidlat at kulog kagabi.",
  "1479:3": "Dílì siya motubag kon walà pa siya pangutan-a. || He will not answer if he has not been asked yet. || Hindi siya sasagot kung hindi pa siya tinatanong.",
  "1493:3": "Gilaóman námò ang íyang pag-abot karong hápon. || We expected his arrival this afternoon. || Inaasahan namin ang kanyang pagdating ngayong hapon.",
  "1537:2": "Pinaági sa kahiusáhan, nalampasan níla ang mga pagsulay. || Through unity, they overcame the trials. || Sa pamamagitan ng pagkakaisa, nalampasan nila ang mga pagsubok.",
  "1554:2": "Ségi ka og pahíyom bísan og gikápoy ka na. || You keep on smiling even though you are already tired. || Patuloy ka sa pagngiti kahit pagod ka na.",
  "1560:2": "Nahímong milyonaryo ang makaw tungod sa íyang negosyo sa téla. || The Chinese merchant became a millionaire because of his textile business. || Naging milyonaryo ang negosyanteng Tsino dahil sa kanyang negosyo sa tela.",
  "1568:2": "Kahibalo na mobása ug mosulat sa alpabéto ang ákong manghod. || My younger sibling already knows how to read and write the alphabet. || Marunong nang magbasa at magsulat ng alpabeto ang aking nakababatang kapatid.",
  "1570:2": "Gamíta kining bentilador aron mabugnaw ang ínit nga lawak. || Use this electric fan so the warm room can be cooled down. || Gamitin mo ang bentilador na ito upang lumamig ang mainit na silid.",
  "1581:1": "Sulayan nákò og lútò kining bag-ong resipe karong gabíi. || I will try to cook this new recipe tonight. || Susubukan kong lutuin ang bagong resipe na ito ngayong gabi.",
  "1616:3": "Nakaadto ka na ba niadtong baláya sa búkid, kadtong gihisgotan níya? || Have you been to that house in the mountains that he mentioned? || Nakapunta ka na ba sa bahay na iyon sa bundok na binanggit niya?",
  "1652:2": "Gikonsiderar sa manedyer ang íyang maáyong sugyot. || The manager considered his good suggestion. || Isinaalang-alang ng manedyer ang kanyang magandang mungkahi.",
  "1670:2": "Gitúyò níya ang pagsayo aron makatábang sa pagpangandam. || He intentionally arrived early to help with the preparations. || Sinadya niyang agahan upang makatulong sa paghahanda.",
  "1678:2": "Kanúnay siyang nagpílì sa matárong nga dálan bísan unsa pa kalisod. || He always chooses the just path no matter how difficult it is. || Lagi niyang pinipili ang matuwid na daan gaano man ito kahirap.",
  "1685:1": "Largo lang úsà og lakaw kay náa pa koy kuháon kadiyot. || Just go ahead and leave first because I still need to get something quickly. || Tumuloy ka na muna sa paglakad dahil may kukunin pa ako saglit.",
  "1686:1": "Giuhaw kaáyo ko human sa ámong taas nga pagdágan sa plása. || I felt very thirsty after our long run at the plaza. || Uhaw na uhaw ako pagkatapos ng mahaba naming pagtakbo sa plasa.",
  "1700:1": "Ang súsing púlong niíning lektyur mao ang pagtinabangay. || The keyword of this lecture is cooperation. || Ang susing salita ng panayam na ito ay pagtutulungan.",
  "1744:2": "Gihangyò sa magtutudlò ang mga estudyante nga manglimpyo sa klasehánan. || The teacher requested the students to clean the classroom. || Pinakiusapan ng guro ang mga estudyante na maglinis ng silid-aralan.",
  "1747:1": "Gipangáyò níya ang ákong pasaylo human sa íyang sayop. || She asked for my forgiveness after her mistake. || Hiningi niya ang aking patawad pagkatapos ng kanyang pagkakamali.",
  "1769:2": "Gusto sa ákong pag-umangkon nga mahímong usa ka modélo. || My niece wants to become a fashion model. || Gusto ng aking pamangkin na maging isang modelo.",
  "1839:2": "Gisultíhan ko níya nga mopalit og lána sa estasyon sa gás. || She told me to buy gasoline at the gas station. || Sinabihan niya akong bumili ng gasolina sa gasolinahan.",
  "1888:3": "Makausa ra ko nakakità og búhì nga halò. || I have only seen a live monitor lizard once. || Minsan lang akong nakakita ng buhay na bayawak.",
  "1933:1": "Sakit sa kasingkásing ang nahitabò. || What happened is heartbreaking. || Masakit sa puso ang nangyari.",
  "1994:3": "Ása kahà milupad ang banog? || Where did the hawk fly off to? || Saan kaya lumipad ang lawin?",
  "2050:2": "Mikaylap ang alimyon sa lútò nga kape sa tibuok kusína sa buntag. || The sweet smell of brewed coffee drifted all over the kitchen in the morning. || Kumalat ang halimuyak ng bagong timplang kape sa buong kusina sa umaga.",
  "2062:2": "Gihapin og limpyo nga panapton ang imáhen sa dílì pa kini iparada. || The religious image is covered with a clean cloth before it is paraded. || Binalutan ng malinis na tela ang imahen bago ito iparada.",
  "2064:2": "Gibutang níya ang sundang sa luwas nga dapit sa bodéga. || He put the bolo in a safe place in the storage room. || Inilagay niya ang itak sa ligtas na lugar sa bodega.",
  "2077:1": "Gisul-ob níya ang puting kamisadentro sa adlaw sa kasal. || He wore the white barong on the wedding day. || Isinuot niya ang puting barong sa araw ng kasal.",
  "2093:3": "Ayaw ibán-aw ang mantíkà sa salog kay madanlog ang mga táwo. || Don't spill oil on the floor because people will slip. || Huwag magtapon ng mantika sa sahig dahil madudulas ang mga tao.",
  "2158:2": "Nakabantay ko nga gabíi na diay kaáyo sa gawas. || I noticed that it was already very late at night outside. || Napansin ko na gabi na pala nang husto sa labas.",
  "2188:3": "Náa koy sobrang kwarta nga pwéde ipahulam kanímo. || I have extra money that I can lend you. || May sobra akong pera na maaari kong ipahiram sa iyo.",
  "2197:3": "Lisod sabton ang terminong siyentipiko sa libro. || The scientific term in the book is hard to understand. || Mahirap intindihin ang terminong siyentipiko sa libro.",
  "2200:3": "Ibulag nákò ang mga basúra sa malatà ug dílì malatà. || I will separate the garbage into biodegradable and non-biodegradable. || Paghihiwalayin ko ang mga basura sa nabubulok at hindi nabubulok.",
  "2201:1": "Inánay lang og lakaw kay bag-o pa ka naáyo. || Walk slowly and gradually since you just recovered. || Dahan-dahan lang sa paglakad dahil kagagaling mo lang.",
  "2201:2": "Inánay og kawagtang ang sakit sa íyang úlo. || His headache gradually disappeared. || Unti-unting nawala ang sakit ng kanyang ulo.",
  "2201:3": "Inánay nga nawagtang ang sakit sa ákong tiyan. || My stomach ache is gradually going away. || Unti-unting nawawala ang sakit ng aking tiyan.",
  "2205:1": "Gibátì nákò ang kakápoy human sa taas nga biyáhe. || I felt exhaustion after the long trip. || Naramdaman ko ang pagod pagkatapos ng mahabang biyahe.",
  "2208:2": "Ayaw tugóti nga maghárì ang kasubò sa ímong kinabúhì. || Don't let sadness rule your life. || Huwag mong hayaang maghari ang kalungkutan sa buhay mo.",
  "2212:2": "Labihan ka gwápa sa íyang gisul-ob nga besti. || The dress she is wearing is extremely pretty. || Napakaganda ng damit na kanyang isinusuot.",
  "2258:2": "Giduaw níya ang íyang igsóon sa bilanggoan. || He visited his brother in prison. || Dinalaw niya ang kanyang kapatid sa bilangguan.",
  "2508:1": "Motúbò ra kining tanom kon ímong bubóan og túbig. || This plant will grow if you water it. || Tutubo lang ang halamang ito kung didiligan mo ng tubig.",
  "2526:2": "Nilakaw ang ákong amahan padúlong sa opisína. || My father walked toward the office. || Naglakad ang aking ama patungo sa opisina.",
  "2537:2": "Nakapalit ko og sinínà nga baráto ra kaáyo. || I bought clothes that were very inexpensive. || Nakabili ako ng damit na napakamura lang.",
  "2546:3": "Sus, ngánong walà man nímo isulti kanákò? || Oh my, why didn't you tell me? || Naku, bakit hindi mo sinabi sa akin?",
  "2553:3": "Gáhì na ang kan-on kay walà man tabóni. || The rice is already hard because it wasn't covered. || Matigas na ang kanin dahil hindi tinakpan.",
  "2587:2": "Ayaw pagbutang og papilit kay pilit kaáyo sa kamot. || Do not put glue because it sticks tightly to the hand. || Huwag maglagay ng pandikit dahil napakalagkit sa kamay.",
  "2629:2": "Lamì kaáyo kan-on ang tambis kon ituslob sa asin. || Watery rose apples are very delicious to eat when dipped in salt. || Napakasarap kainin ng tambis kapag isinawsaw sa asin.",
  "2634:1": "Giinom sa mga tigúlang ang bahalína samtang nag-estorya sila. || The elders drank the aged coconut wine while they were talking. || Ininom ng mga matatanda ang bahalina habang nag-uusap sila.",
  "2634:2": "Nahímong perpekto ang lamì sa bahalína kay dúgay kini nahumod. || The taste of the coconut wine became perfect because it was aged long. || Naging perpekto ang lasa ng bahalina dahil matagal itong naimbak.",
  "2635:2": "Nagdala si Nánay og sardínas ug tinápay sa ámong láag. || Mom brought sardines and bread for our trip. || Nagdala si Nanay ng sardinas at tinapay sa aming lakad.",
  "2642:2": "Modakò ang balay human sa ílang pag-áyo niíni. || The house will expand after their renovation. || Lalaki ang bahay pagkatapos ng kanilang pagkukumpuni rito.",
  "2647:1": "Ang karáang balaraw gipakítà sa museyo. || The old dagger was displayed in the museum. || Ang lumang balaraw ay ipinakita sa museo.",
  "2657:2": "Masimhot sa hángin ang bahò sa ulan. || The scent of rain can be smelled in the air. || Naaamoy sa hangin ang amoy ng ulan.",
  "2671:2": "Siya ang batid nga kusinéro nga molútò sa pista karon. || He is the skilled chef who will cook at the fiesta today. || Siya ang bihasang kusinero na magluluto sa pista ngayon.",
  "2687:3": "Gigakos nákò ang ákong inahan sa dihang nakítà nákò siya. || I hugged my mother when I saw her. || Niyakap ko ang aking ina nang makita ko siya.",
  "2688:2": "Gihatod nákò ang bátà sa eskweláhan kaganíhang buntag. || I brought the child to school earlier this morning. || Inihatid ko ang bata sa paaralan kaninang umaga.",
  "2700:2": "Naglakaw kami og tulo ka kilometro paíngon sa eskweláhan. || We walked three kilometers going to school. || Naglakad kami ng tatlong kilometro papunta sa paaralan.",
  "2715:2": "Walà siya mahadlok sa bísan unsang hulgà gíkan sa íyang kaáway. || He was not afraid of any threat from his enemy. || Hindi siya natakot sa anumang banta mula sa kanyang kaaway.",
  "2775:2": "Nagdali-dali siya og lakaw aron dílì maulahi sa kláse. || He hurried along so he wouldn't be late for class. || Nagmadali siya sa paglakad upang hindi mahuli sa klase.",
  "2789:1": "Nakamatikod ko nga nahurot na diay ang ákong kwarta sa pitáka. || I noticed that the money in my wallet had already run out. || Napansin ko na naubos na pala ang pera ko sa pitaka.",
  "2789:3": "Nakamatikod siya nga nag-ulan na diay sa gawas. || He noticed that it was already raining outside. || Napansin niya na umuulan na pala sa labas.",
  "2850:2": "Nagtrabáho siya hantod sa kagabhíon aron mahuman ang proyekto. || He worked until nighttime to finish the project. || Nagtrabaho siya hanggang gabi upang matapos ang proyekto.",
  "2903:2": "Dílì ka mohílak kay náa ra ko diri. || Don't cry because I am just here. || Huwag kang umiyak dahil narito lang ako.",
  "2903:3": "Mohílak ang bátà kon dílì nímo palitan og ice cream. || The child will cry if you don't buy him ice cream. || Iiyak ang bata kung hindi mo siya bibilhan ng sorbetes.",
  "2919:2": "Nalísang ang bátà sa kalit nga pagkidlap sa kílat. || The child was frightened by the sudden flash of lightning. || Natakot ang bata sa biglang pagkislap ng kidlat.",
  "3019:1": "Ayaw síge og timang kon walà ka pangutan-a. || Don't keep chiming in if you weren't asked. || Huwag kang sumingit nang sumingit kung hindi ka tinatanong.",
  "3069:3": "Miinom siya og ínit nga tsá aron mawálà ang kabidlì sa íyang bàbà. || She drank hot tea to get rid of the greasy aftertaste in her mouth. || Uminom siya ng mainit na tsaa upang mawala ang umay sa kanyang bibig.",
  "3227:3": "Mihangyò ba ang ímong igsóon og dúgang bálon sa eskweláhan? || Did your sibling ask for extra allowance for school? || Humingi ba ang kapatid mo ng dagdag na baon sa paaralan?",
  "3278:3": "Nagtindog ang mga táwo sa linya pára sa pagkáon. || The people are standing in line for food. || Nakatayo ang mga tao sa pila para sa pagkain.",
  "3293:2": "Nakurat si Máma kay kalit lang mi misulod. || Mama was shocked because we suddenly entered. || Nagulat si Mama dahil bigla lang kaming pumasok.",
  "3316:3": "Nisamot ang íyang kasakit sa dihang walà siya tubaga. || His pain intensified when he was not answered. || Lumala ang kanyang sakit nang hindi siya sagutin.",
  "3396:1": "Gubà ang usa ka bugsay búsà lisod magbugsay sa sakayan. || One oar is broken so it is hard to row the boat. || Sira ang isang sagwan kaya mahirap magsagwan sa bangka.",
  "3406:2": "Giusab níla ang gambálay sa research paper aron mas kláro. || They changed the structure of the research paper to be clearer. || Binago nila ang balangkas ng research paper upang mas malinaw.",
  "3523:2": "Nitíngog ang radyo sa dihang gipislit nákò ang buton. || The radio made a sound when I pressed the button. || Tumunog ang radyo nang pindutin ko ang buton.",
  "3553:3": "Nangítà pa sila og maáyong púli pára sa nabakante nga trabáho. || They are still looking for a good replacement for the vacant job. || Naghahanap pa sila ng magandang kapalit para sa nabakanteng trabaho.",
  "3561:2": "Ayaw sígeg káon og kendi kay madáot ang ímong ngípon. || Stop eating candy constantly or your teeth will get ruined. || Huwag kang kain nang kain ng kendi dahil masisira ang ngipin mo.",
  "3619:1": "Magkasábut ra kaming tanan kon mag-estoryahanay mig tárong. || We will all come to understand each other if we talk properly. || Magkakaintindihan lang kaming lahat kung mag-uusap kami nang maayos.",
  "3654:2": "Nagsíge og istorya ang duha ka higála sa kláse. || The two friends kept talking during class. || Panay ang kuwentuhan ng dalawang magkaibigan sa klase.",
  "3691:1": "Náa pa ba kay usa ka péso kay kulang ang ákong plíte? || Do you happen to have one peso because my fare is short? || May isa ka pa bang piso dahil kulang ang pamasahe ko?",
  "3730:2": "Gibutangan nákò og tínà ang karáan nga sinínà aron moitom kini. || I dyed the old dress so it would turn black. || Nilagyan ko ng tina ang lumang damit upang umitim ito.",
  "3757:3": "Ang pagtábang sa isigkaingon usa ka baláan nga búhat. || Helping one's neighbor is a holy deed. || Ang pagtulong sa kapwa ay isang banal na gawain.",
  "3798:2": "Kinahanglan nákò pirmahan kining importante nga transaksyon. || I need to sign this important transaction. || Kailangan kong pirmahan ang mahalagang transaksyong ito.",
  "3823:2": "Gihunà-húnà nákò ang ímong tambag sa tibuok gabíi. || I thought about your advice the whole night. || Inisip ko ang iyong payo sa buong gabi.",
  "3825:3": "Gikaingon sa mga táwo nga lamì ang pagkáon niíning restawran. || It is said by people that the food in this restaurant is delicious. || Sinasabi ng mga tao na masarap ang pagkain sa restawrang ito.",
  "3826:2": "Naghíwà siya og pinya pára sa ámong panam-is. || She sliced pineapple for our dessert. || Naghiwa siya ng pinya para sa aming panghimagas.",
  "3905:3": "Nabara ang túbo ilálom sa labábo sa kusína. || The pipe under the kitchen sink got clogged. || Nabarado ang tubo sa ilalim ng lababo sa kusina.",
  "3925:3": "Nakabátì ko og kaluod sa bahò sa basúra sa dálan. || I felt disgust at the smell of the trash on the road. || Nakaramdam ako ng pandidiri sa amoy ng basura sa daan.",
  "3926:1": "Gibátì nákò ang kalúya sa ákong láwas human sa taas nga biyáhe. || I felt weakness in my body after the long trip. || Naramdaman ko ang panghihina ng aking katawan pagkatapos ng mahabang biyahe.",
  "3951:1": "Ayaw pagdágan sa pader kay kuyáwa kaáyo ug delikádo! || Don't run on the wall because it's very scary and dangerous! || Huwag kang tumakbo sa pader dahil nakakatakot at delikado!",
  "3985:1": "Nasangit ang síper sa ákong bag búsà hinay-hínay nákò gibira. || My bag's zipper got stuck, so I pulled it gently. || Sumabit ang siper ng bag ko kaya dahan-dahan ko itong hinila.",
  "4020:1": "Makamatay ang pagkáon sa mga ihalas nga uhong kon dílì ka sigurádo. || Eating wild mushrooms can be deadly if you are not sure. || Nakamamatay ang pagkain ng ligaw na kabute kung hindi ka sigurado.",
  "4020:2": "Ang grábe nga lala sa hálas mahímong makamatay sa irò. || Severe snake venom can be deadly to dogs. || Ang matinding kamandag ng ahas ay maaaring makamatay sa aso.",
  "4038:1": "Sigurádo kong malímot siya sa ímong gisulti kon dílì nímo pahinumdoman. || I am sure he will forget what you said if you don't remind him. || Sigurado akong makakalimutan niya ang sinabi mo kung hindi mo siya ipapaalala.",
  "4058:2": "Dílì ko ganáhan sa matánga sa táwo nga síge og panlibak. || I do not like that type of person who keeps on gossiping. || Hindi ko gusto ang ganyang uri ng tao na laging naninira.",
  "4075:3": "Mitunghà ang ákong amígo sa party bísan walà imbitaha. || My friend showed up at the party even though uninvited. || Dumalo ang aking kaibigan sa salu-salo kahit hindi imbitado.",
  "4081:2": "Molambò ang mga tanom kon bubóan og túbig ug abóno. || Plants will grow and thrive if watered and fertilized. || Lalago ang mga halaman kung didiligan ng tubig at lalagyan ng pataba.",
  "4140:1": "Nakabálo na ko nga náa diay kláse karong adláwa. || I found out that there actually is class today. || Nalaman ko na may klase pala ngayong araw.",
  "4145:2": "Nakahigayon ko pag-istorya kaníya sa dílì pa siya molakaw. || I got a chance to talk to her before she left. || Nagkaroon ako ng pagkakataong makausap siya bago siya umalis.",
  "4148:2": "Nindot ug komportable ang ílang sála pára sa mga bisíta. || Their living room is nice and comfortable for visitors. || Maganda at komportable ang kanilang sala para sa mga bisita.",
  "4151:1": "Nakasulti na gyud ko sa tinúod bísan sa ákong kahadlok. || I was finally able to tell the truth despite my fear. || Nasabi ko na rin ang totoo sa kabila ng aking takot.",
  "4154:1": "Nakatúlog na ko og tárong human mihúnong ang sábà sa silíngan. || I was able to sleep properly after the neighbor's noise stopped. || Nakatulog na ako nang maayos matapos huminto ang ingay ng kapitbahay.",
  "4421:1": "Gilípong siya kay walà siya makapamahaw. || She felt dizzy because she wasn't able to eat breakfast. || Nahilo siya dahil hindi siya nakapag-almusal.",
  "4462:2": "Maghuwat úsà nga mohúnong ang dyíp sa dílì pa monáog. || Wait for the jeepney to stop before getting off. || Maghintay muna na huminto ang dyip bago bumaba.",
  "4515:2": "Ángay kaáyo níya ang bulákon nga sayal. || The floral skirt looks very fitting on her. || Bagay na bagay sa kanya ang mabulaklak na palda.",
  "4516:3": "Gibáid níya ang gunting aron mahímong háit pag-usab. || He sharpened the scissors so they would become sharp again. || Hinasa niya ang gunting upang maging matalas muli.",
  "4576:2": "Punò kaáyo ang dyíp nga ákong gisakyan ganíhang buntag. || The jeepney I rode this morning was very full. || Punong-puno ang dyip na sinakyan ko kaninang umaga.",
  "4632:2": "Nadaog siya sa kontes tungod sa íyang nindot nga tíngog. || She won the competition because of her beautiful voice. || Nanalo siya sa paligsahan dahil sa kanyang magandang boses.",
  "4711:3": "Ayaw sígeg barbon sa mga handáan sa baryo. || Do not just go to village feasts just to eat. || Huwag kang puro makikain lang sa mga handaan sa baryo.",
  "4714:3": "Masumpáyan pa ba kahà kining nabugto nga písì? || Can this broken rope still be joined together? || Maidurugtong pa kaya itong naputol na lubid?",
  "4738:2": "Mudakò ang negosyo kon tarúngon nímo og dumála. || The business will expand if you manage it properly. || Lalaki ang negosyo kung aayusin mo ang pamamahala.",
  "4740:2": "Si Ana mutábang sa íyang manghod sa paghímò sa buluhaton sa balay. || Ana will help her younger sibling do the homework. || Tutulungan ni Ana ang kanyang nakababatang kapatid sa paggawa ng takdang-aralin.",
  "4743:2": "Nagtuon sila og ininglis aron makatrabáho sa call center. || They are studying English to work in a call center. || Nag-aaral sila ng Ingles upang makapagtrabaho sa call center.",
  "4744:1": "Nagbásol siya kay walà níya pamináwa ang íyang máma. || He is regretting because he didn't listen to his mother. || Nagsisisi siya dahil hindi niya pinakinggan ang kanyang nanay.",
  "4748:2": "Nikamang dáyon ang gamay nga hálas paíngon sa lasang. || The small snake quickly slithered away toward the forest. || Gumapang agad ang maliit na ahas patungo sa gubat.",
  "4749:1": "Nagkúlang ang ákong kwarta pára sa pléte. || My money fell short for the fare. || Kinulang ang aking pera para sa pamasahe.",
  "4809:3": "Ang púlong nga kusog usa ka adberbiyo sa pahayag. || The word 'kusog' (fast/loud) is an adverb in the sentence. || Ang salitang 'kusog' ay isang pang-abay sa pangungusap.",
  "4815:3": "Gamíta ang pangdaghanang porma sa púlong sa ímong sinulat. || Use the plural form of the word in your essay. || Gamitin ang pangmaramihang anyo ng salita sa iyong sanaysay.",
  "4841:1": "Nakakità ko og dáan nga kastilyo sa ákong pagbiyáhe sa Europa. || I saw an old castle during my trip to Europe. || Nakakita ako ng lumang kastilyo sa aking paglalakbay sa Europa.",
  "4985:1": "Ang tubero ang tigdugtong sa mga nag-agas nga túbo sa kusína. || The plumber is the one who regularly joins the leaking pipes in the kitchen. || Ang tubero ang nagdurugtong sa mga tumutulong tubo sa kusina.",
  "4989:1": "Ayaw pagdágan sa kasagbotan kay tunokon kaáyo ang mga tanom didto. || Do not run in the bush because the plants there are very spiny. || Huwag kang tumakbo sa damuhan dahil matinik masyado ang mga halaman doon.",
};

for (const [key, val] of Object.entries(SPECIFIC_SENT_FIXES)) {
  const [rStr, siStr] = key.split(":");
  const row = byRank.get(Number(rStr));
  if (!row) throw new Error(`Missing rank ${rStr}`);
  row[5 + Number(siStr)] = val;
  sentencesPatched++;
}

// ===========================================================================
// PART 3: SYSTEMATIC GRAMMAR & DIACRITIC NORMALIZATIONS ACROSS ALL 15,000 SENTENCES
// ===========================================================================
const GEN_TO_NOM = {
  nákò: "ko", nako: "ko",
  nímo: "ka", nimo: "ka",
  níya: "siya", niya: "siya",
  nátò: "ta", nato: "ta",
  námò: "mi", namo: "mi",
  ninyo: "mo",
  níla: "sila", nila: "sila",
};

const CARON_MAP = { ǎ: "a", ě: "e", ǐ: "i", ǒ: "o", ǔ: "u", Ǎ: "A", Ě: "E", Ǐ: "I", Ǒ: "O", Ǔ: "U" };

let autoFixedGusto = 0;
let autoFixedWalaNaka = 0;
let autoFixedHyphens = 0;
let autoFixedCarons = 0;

for (const row of vocab) {
  const hwBare = row[1].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  // Strip Wolff loanword carons from headwords too (if any)
  if (/[ǎěǐǒǔǍĚǏǑǓ]/.test(row[1])) {
    row[1] = row[1].replace(/[ǎěǐǒǔǍĚǏǑǓ]/g, (ch) => CARON_MAP[ch] || ch);
    autoFixedCarons++;
  }

  for (let si = 6; si <= 8; si++) {
    if (typeof row[si] !== "string" || !row[si].includes("||")) continue;
    const segs = row[si].split(" || ");
    let ceb = segs[0].trim();
    const origCeb = ceb;

    // 1. Strip Wolff loanword carons (eksǎm -> eksam, manedyěr -> manedyer, direktǒr -> direktor, etc.)
    if (/[ǎěǐǒǔǍĚǏǑǓ]/.test(ceb)) {
      ceb = ceb.replace(/[ǎěǐǒǔǍĚǏǑǓ]/g, (ch) => CARON_MAP[ch] || ch);
      autoFixedCarons++;
    }

    // 2. Fix Gusto/Ganahan/Kinahanglan + (ba/pa/na/lang) + genitive + og -> nominative + og
    //    (e.g. "Gusto nákò og..." -> "Gusto ko og...", "Gusto ba nímo og..." -> "Gusto ka ba og...")
    ceb = ceb.replace(
      /\b(Gusto|gusto|Ganáhan|ganáhan|Ganahan|ganahan|Kinahanglan|kinahanglan)\s+ba\s+(nákò|nako|nímo|nimo|níya|niya|nátò|nato|námò|namo|ninyo|níla|nila)\s+og\b/g,
      (m, v, gen) => {
        const nom = GEN_TO_NOM[gen.toLowerCase()];
        if (!nom) return m;
        autoFixedGusto++;
        if (["ko", "ka", "ta", "mi", "mo"].includes(nom)) return `${v} ${nom} ba og`;
        return `${v} ba ${nom} og`;
      }
    );
    ceb = ceb.replace(
      /\b(Gusto|gusto|Ganáhan|ganáhan|Ganahan|ganahan|Kinahanglan|kinahanglan)(\s+(?:pa|na|lang|ra|gyud|jud))?\s+(nákò|nako|nímo|nimo|níya|niya|nátò|nato|námò|namo|ninyo|níla|nila)\s+og\b/g,
      (m, v, part, gen) => {
        const nom = GEN_TO_NOM[gen.toLowerCase()];
        if (!nom) return m;
        autoFixedGusto++;
        return `${v}${part || ""} ${nom} og`;
      }
    );

    // 3. Fix walà + naka- -> walà + maka- (standard Cebuano afactual/non-factual after walà)
    //    Skip only if the card's own headword starts with naka- (handled above via affirmative rewrites)
    if (!hwBare.startsWith("naka")) {
      const nextCeb = ceb.replace(
        /\b([Ww]al[aà](?:\s+(?:pa|na|man|gyud|jud|ba|ko|ka|siya|sila|kami|kita|kamo|ta|mi|mo|níya|niya|nákò|nako|nímo|nimo|nátò|nato|námò|namo|níla|nila)){0,3}\s+)naka([a-zà-ÿñ]{3,})\b/g,
        (m, pre, stem) => {
          autoFixedWalaNaka++;
          return `${pre}maka${stem}`;
        }
      );
      ceb = nextCeb;
    }

    // 4. Fix bogus consonant hyphens on native Cebuano roots (pag-búhat -> pagbúhat, pag-dúlà -> pagdúlà, mag-bakasyon -> magbakasyon)
    const beforeHyph = ceb;
    ceb = ceb
      .replace(/\b([Pp]ag)-([bB]úhat|[bB]uhat|[dD]úlà|[dD]ula|[dD]úwà|[lL]akaw|[kK]áon|[kK]aon|[sS]ulat|[bB]ása|[lL]útò)\b/g, "$1$2")
      .replace(/\b([MmNn]ag)-([bB]akasyon|[pP]ista)\b/g, "$1$2")
      .replace(/\b([MmNn]ag)-fiesta\b/gi, "$1pista");
    if (ceb !== beforeHyph) autoFixedHyphens++;

    if (ceb !== origCeb) {
      row[si] = `${ceb} || ${segs[1].trim()} || ${segs[2].trim()}`;
      sentencesPatched++;
    }
  }
}

const newB64 = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 }).toString("base64");
html = html.replace(/const VOCAB_GZ_B64 = "[^"]+";/, `const VOCAB_GZ_B64 = "${newB64}";`);
fs.writeFileSync(INDEX_HTML_PATH, html, "utf8");

console.log(`✅ Deep Audit v3 applied to VOCAB_GZ_B64:`);
console.log(`   Cards patched explicitly: ${cardsPatched}`);
console.log(`   Sentences patched: ${sentencesPatched}`);
console.log(`   Auto-fixed Gusto/Ganahan genitive+og: ${autoFixedGusto}`);
console.log(`   Auto-fixed walà + naka- -> maka-: ${autoFixedWalaNaka}`);
console.log(`   Auto-fixed bogus consonant hyphens: ${autoFixedHyphens}`);
console.log(`   Auto-stripped Wolff carons (ǎ/ě/ǒ): ${autoFixedCarons}`);
