import fs from "fs";
import zlib from "zlib";

const INDEX_PATH = "public/index.html";
const html = fs.readFileSync(INDEX_PATH, "utf8");
const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)"/);
if (!m) {
  console.error("VOCAB_GZ_B64 not found in public/index.html");
  process.exit(1);
}

const data = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], "base64")).toString("utf8"));

// =============================================================================
// 1. EXACT SENTENCE REPLACEMENTS (matched across ALL ranks so duplicates fix too)
// =============================================================================
const EXACT_MAP = new Map([
  // --- A. 73+ Curated triplePipe (CEB || EN || TL) Grammar & Translation Fixes ---
  [
    "Wala pa siya moabot sa meeting. || He has not arrived at the meeting yet. || Wala pa siya dumarating sa pulong.",
    "Wala pa siya moabot sa meeting. || He has not arrived at the meeting yet. || Hindi pa siya dumarating sa pulong."
  ],
  [
    "Maayo kaayo siya motudlo sa mga bata. || He is very good at teaching children. || Napakahusay niya magturo sa mga bata.",
    "Maayo kaayo siya motudlo sa mga bata. || He is very good at teaching children. || Napakahusay niyang magturo sa mga bata."
  ],
  [
    "Niabot siya sa balay sa sayong buntag. || She arrived home early in the morning. || Dumating siya sa bahay nang maagang umaga.",
    "Niabot siya sa balay sa sayong buntag. || She arrived home early in the morning. || Maaga siyang dumating sa bahay noong umaga."
  ],
  [
    "Hain man ang labing duol nga bangko dinhi? || Where is the nearest bank around here? || Saan naman ang pinakamalapit na bangko dito?",
    "Hain man ang labing duol nga bangko dinhi? || Where is the nearest bank around here? || Saan ba ang pinakamalapit na bangko rito?"
  ],
  [
    "Nganong dugay man ka niabot? || Why did you arrive so late? || Bakit ang tagal mo naman dumating?",
    "Nganong dugay man ka niabot? || Why did you arrive so late? || Bakit ang tagal mo namang dumating?"
  ],
  [
    "Dako ng tabang ang imong tambag. || Your advice is a big help. || Malaking tulong ang iyong payo.",
    "Dakong tabang ang imong tambag. || Your advice is a big help. || Malaking tulong ang iyong payo."
  ],
  [
    "Gipalit niya ang bag-o ng telepono. || He bought the new phone. || Binili niya ang bagong telepono.",
    "Gipalit niya ang bag-ong telepono. || He bought the new phone. || Binili niya ang bagong telepono."
  ],
  [
    "Taas ng proseso ang pag-andam sa pista. || Preparing for the fiesta is a long process. || Mahabang proseso ang paghahanda sa pista.",
    "Taas nga proseso ang pag-andam sa pista. || Preparing for the fiesta is a long process. || Mahabang proseso ang paghahanda sa pista."
  ],
  [
    "Gama sa kahoy kining lamesa. || This table is made of wood. || Gawa sa kahoy itong mesa.",
    "Gama sa kahoy kining lamesaha. || This table is made of wood. || Gawa sa kahoy ang mesang ito."
  ],
  [
    "Bugnaw ang hangin karon sa gabii. || The wind is cool tonight. || Malamig ang hangin ngayon sa gabi.",
    "Bugnaw ang hangin karon sa gawas. || The wind is cool outside right now. || Malamig ang hangin sa labas ngayon."
  ],
  [
    "Sayo ko mouli sa balay matag adlaw. || I go home early every day. || Maaga akong umuuwi sa bahay bawat araw.",
    "Sayo ko mouli sa balay matag adlaw. || I go home early every day. || Maaga akong umuuwi sa bahay araw-araw."
  ],
  [
    "Namati ang bata sa radyo samtang naghigda. || The child listened to the radio while lying down. || Nakikinig ang bata sa radyo habang nakahiga.",
    "Namati ang bata sa radyo samtang naghigda. || The child listened to the radio while lying down. || Nakinig ang bata sa radyo habang nakahiga."
  ],
  [
    "Nagkanta siya samtang nagluto sa kusina. || She sang while cooking in the kitchen. || Kumakanta siya habang nagluluto sa kusina.",
    "Nagkanta siya samtang nagluto sa kusina. || She sang while cooking in the kitchen. || Kumanta siya habang nagluluto sa kusina."
  ],
  [
    "Bisan nag-ulan, nilakaw gihapon sila. || Even though it rained, they still went out. || Kahit umuulan, umalis pa rin sila.",
    "Bisan nag-ulan, nilakaw gihapon sila. || Even though it rained, they still went out. || Kahit umulan, umalis pa rin sila."
  ],
  [
    "Maayo ang naging resulta sa ilang paningkamot. || The result of their effort was good. || Maganda ang naging resulta ng kanilang pagsisikap.",
    "Maayo ang nahimong resulta sa ilang paningkamot. || The result of their effort was good. || Maganda ang naging resulta ng kanilang pagsisikap."
  ],
  [
    "Naging suod sila nga maghigala sukad sa hayskol. || They have been close friends since high school. || Naging malapit silang magkaibigan mula pa noong hayskul.",
    "Nahimong suod sila nga managhigala sukad pa sa hayskol. || They have been close friends since high school. || Naging malapit silang magkaibigan mula pa noong hayskul."
  ],
  [
    "Nagluto si Nanay og sandwich nga naay tuna. || Mom made a sandwich with tuna. || Gumawa si Nanay ng sandwich na may tuna.",
    "Naghimo si Nanay og sandwich nga naay tuna. || Mom made a sandwich with tuna. || Gumawa si Nanay ng sandwich na may tuna."
  ],
  [
    "Gipalit niya og bingka ang iyang mga kauban sa meryenda. || She bought rice cakes for her coworkers for snack time. || Binilhan niya ng bibingka ang kanyang mga kasamahan para sa meryenda.",
    "Gipalitan niya og bingka ang iyang mga kauban sa meryenda. || She bought rice cakes for her coworkers for snack time. || Binilhan niya ng bibingka ang kanyang mga kasamahan para sa meryenda."
  ],
  [
    "Nagsagol siya og harina, itlog, ug gatas para sa keyk. || She mixed flour, eggs, and milk for the cake. || Naghahalo siya ng harina, itlog, at gatas para sa keyk.",
    "Nagsagol siya og harina, itlog, ug gatas para sa keyk. || She mixed flour, eggs, and milk for the cake. || Naghalo siya ng harina, itlog, at gatas para sa keyk."
  ],
  [
    "Nagtuon siya sulod sa iyang kwarto aron hilom. || He studied inside his room so it would be quiet. || Nag-aral siya sa loob ng kanyang kwarto upang tahimik.",
    "Nagtuon siya sulod sa iyang kwarto aron hilom. || He studied inside his room so it would be quiet. || Nag-aral siya sa loob ng kanyang kuwarto upang maging tahimik."
  ],
  [
    "Asa dapit ang banyo dinhi, palihog? || Where is the bathroom here, please? || Saan banda ang banyo rito, pakiusap?",
    "Asa dapit ang banyo dinhi, palihog? || Where is the bathroom here, please? || Saan po banda ang banyo rito?"
  ],
  [
    "Nag-inom sila og kape sa balkonahe sayo sa buntag. || They drank coffee on the balcony early in the morning. || Nagkape sila sa balkonahe nang maaga sa umaga.",
    "Nag-inom sila og kape sa balkonahe sayo sa buntag. || They drank coffee on the balcony early in the morning. || Maaga silang nagkape sa balkonahe."
  ],
  [
    "Gisirad-an nila ang pultahan sa garahe inig gabii. || They closed the garage door at night. || Isinara nila ang pinto ng garahe sa gabi.",
    "Sirad-an nila ang pultahan sa garahe inig gabii. || They close the garage door at night. || Isinasara nila ang pinto ng garahe tuwing gabi."
  ],
  [
    "Puli-puli og sepilyo kada tulo ka bulan. || Replace your toothbrush every three months. || Magpalit ng sepilyo tuwing tatlong buwan.",
    "Pag-ilis og sepilyo kada tulo ka bulan. || Replace your toothbrush every three months. || Magpalit ng sepilyo tuwing tatlong buwan."
  ],
  [
    "Nastruck ang siper sa akong bag busa hinay-hinay nako gibira. || The zipper on my bag got stuck so I pulled it gently. || Sumabit ang siper ng bag ko kaya dahan-dahan kong hinila.",
    "Nasangit ang siper sa akong bag busa hinay-hinay nakong gibira. || The zipper on my bag got stuck so I pulled it gently. || Sumabit ang siper ng bag ko kaya dahan-dahan kong hinila."
  ],
  [
    "Gipaplantsa niya ang uniporme gamit ang bag-ong plantsa. || She ironed the uniform using the new iron. || Pinalantsa niya ang uniporme gamit ang bagong plantsa.",
    "Giplantsa niya ang uniporme gamit ang bag-ong plantsa. || She ironed the uniform using the new iron. || Pinlantsa niya ang uniporme gamit ang bagong plantsa."
  ],
  [
    "Kinahanglan og duha ka baterya ang plaslayt. || The flashlight needs two batteries. || Kailangan ng dalawang baterya ang flashlight.",
    "Kinahanglan og duha ka baterya ang plaslayt. || The flashlight needs two batteries. || Kailangan ng flashlight ang dalawang baterya."
  ],
  [
    "Palihog kuhaa ang martilyo sa ibabaw sa kahon. || Please get the hammer on top of the box. || Pakiaabot ang martilyo sa ibabaw ng kahon.",
    "Palihog kuhaa ang martilyo sa ibabaw sa kahon. || Please get the hammer on top of the box. || Pakiabot ang martilyo sa ibabaw ng kahon."
  ],
  [
    "Nag-inom siya og bitamina kada buntag aron lig-on ang lawas. || She takes vitamins every morning to keep her body strong. || Umiinom siya ng bitamina tuwing umaga upang malakas ang katawan.",
    "Nag-inom siya og bitamina kada buntag aron lig-on ang lawas. || She takes vitamins every morning to keep her body strong. || Umiinom siya ng bitamina tuwing umaga upang manatiling malakas ang katawan."
  ],
  [
    "Gitambagan mi sa dentista nga manepilyo kaduha sa usa ka adlaw. || The dentist advised us to brush twice a day. || Sinabihan kami ng dentista na magsepilyo dalawang beses sa isang araw.",
    "Gitambagan mi sa dentista nga manepilyo kaduha sa usa ka adlaw. || The dentist advised us to brush twice a day. || Sinabihan kami ng dentista na magsepilyo nang dalawang beses sa isang araw."
  ],
  [
    "Inom og tubig aron sayon tulon ang tabletas. || Drink water so the tablet is easy to swallow. || Uminom ng tubig upang madaling lunukin ang tableta.",
    "Pag-inom og tubig aron sayon tunlon ang tabletas. || Drink water so the tablet is easy to swallow. || Uminom ng tubig upang madaling lunukin ang tableta."
  ],
  [
    "Nangadto sa baybayon ang tibuok barkada sa Sabado. || The whole friend group went to the beach on Saturday. || Pumunta sa dalampasigan ang buong barkada noong Sabado.",
    "Nangadto sa baybayon ang tibuok barkada niadtong Sabado. || The whole friend group went to the beach on Saturday. || Pumunta sa dalampasigan ang buong barkada noong Sabado."
  ],
  [
    "Ayaw maneho kon gibati ka og duka. || Do not drive if you feel sleepy. || Huwag magmaneho kapag inaantok ka.",
    "Ayaw pagmaneho kon gibati ka og duka. || Do not drive if you feel sleepy. || Huwag magmaneho kapag inaantok ka."
  ],
  [
    "Tropsikal ang klima sa Pilipinas busa init ug ulanon. || The climate in the Philippines is tropical, so it is warm and rainy. || Tropikal ang klima sa Pilipinas kaya mainit at maulan.",
    "Tropikal ang klima sa Pilipinas busa init ug ulanon. || The climate in the Philippines is tropical, so it is warm and rainy. || Tropikal ang klima sa Pilipinas kaya mainit at maulan."
  ],
  [
    "Naglakaw-lakaw ang pamilya sa parke inig Domingo. || The family takes walks in the park on Sundays. || Namamasyal ang pamilya sa parke tuwing Linggo.",
    "Maglakaw-lakaw ang pamilya sa parke inig Domingo. || The family takes walks in the park on Sundays. || Namamasyal ang pamilya sa parke tuwing Linggo."
  ],
  [
    "Naghulat sila sa barko didto sa piyer. || They waited for the ship over at the pier. || Naghihintay sila ng barko roon sa pantalan.",
    "Naghulat sila sa barko didto sa piyer. || They waited for the ship over at the pier. || Naghintay sila ng barko roon sa pantalan."
  ],
  [
    "Dalha pirmi ang imong lisensya inig magmaneho. || Always bring your license when driving. || Dalhin palagi ang iyong lisensya kapag nagmamaneho.",
    "Dalha pirmi ang imong lisensya kon magmaneho ka. || Always bring your license when driving. || Dalhin palagi ang iyong lisensya kapag nagmamaneho ka."
  ],
  [
    "Sayon sabton ang leksyon kon magpraktis kada adlaw. || The lesson is easy to understand if you practice every day. || Madaling maintindihan ang leksyon kung magsasagawa ng pagsasanay araw-araw.",
    "Sayon sabton ang leksyon kon magpraktis kada adlaw. || The lesson is easy to understand if you practice every day. || Madaling maintindihan ang leksyon kung magsasanay araw-araw."
  ],
  [
    "Simbako unta dili mokusog ang bagyo. || God forbid the storm gets stronger. || Huwag naman sana lumakas ang bagyo.",
    "Simbako unta dili mokusog ang bagyo. || God forbid the storm gets stronger. || Huwag naman sanang lumakas ang bagyo."
  ],
  [
    "Gisiga niya ang suga sa gawas pag-abot sa kilumkilom. || She turned on the outside light when dusk arrived. || Binuksan niya ang ilaw sa labas pagdating ng takipsilim.",
    "Gipasiga niya ang suga sa gawas pag-abot sa kilumkilom. || She turned on the outside light when dusk arrived. || Binuksan niya ang ilaw sa labas pagdating ng takipsilim."
  ],
  [
    "Ayaw dalion ang trabaho aron walay sayop. || Do not rush the work so there are no mistakes. || Huwag madaliin ang trabaho upang walang mali.",
    "Dili angay dalion ang trabaho aron walay sayop. || The work should not be rushed so there are no mistakes. || Hindi dapat madaliin ang trabaho upang walang mali."
  ],
  [
    "Talagsa ra kaayo moulan dinhi kon ting-init. || It very rarely rains here during summer. || Napakabihira umulan dito tuwing tag-init.",
    "Talagsa ra kaayo moulan dinhi kon ting-init. || It very rarely rains here during summer. || Napakabihirang umulan dito tuwing tag-init."
  ],
  [
    "Talagsa na lang mi magkita sukad nibalhin siya sa layo. || We rarely see each other anymore since she moved far away. || Bihira na lang kami magkita mula nang lumipat siya sa malayo.",
    "Talagsa na lang mi magkita sukad nibalhin siya sa layo. || We rarely see each other anymore since she moved far away. || Bihira na lang kaming magkita mula nang lumipat siya sa malayo."
  ],
  [
    "Panagsa ra ko moinom og kape inig gabii. || I only occasionally drink coffee at night. || Paminsan-minsan lang ako umiinom ng kape sa gabi.",
    "Panagsa ra ko moinom og kape inig gabii. || I only occasionally drink coffee at night. || Paminsan-minsan lang akong umiinom ng kape sa gabi."
  ],
  [
    "Gihugasan niya og maayo ang kangkong sa dili pa giluto. || She washed the water spinach thoroughly before cooking. || Hinugasan niya nang mabuti ang kangkong bago niluto.",
    "Gihugasan niya og maayo ang kangkong sa dili pa lutoon. || She washed the water spinach thoroughly before cooking. || Hinugasan niya nang mabuti ang kangkong bago lutuin."
  ],
  [
    "Palihog pasa sa botelya sa toyo. || Please pass the bottle of soy sauce. || Pakiaabot ang bote ng toyo.",
    "Palihog pasa sa botelya sa toyo. || Please pass the bottle of soy sauce. || Pakiabot ang bote ng toyo."
  ],
  [
    "Gipahiran niya ang kalan aron limpyo ang kusina. || She wiped the stove so the kitchen stays clean. || Pinunasan niya ang kalan upang malinis ang kusina.",
    "Gipahiran niya ang kalan aron limpyo ang kusina. || She wiped the stove so the kitchen stays clean. || Pinunasan niya ang kalan upang manatiling malinis ang kusina."
  ],
  [
    "Nagsul-ob si Lolo og salamin inig magbasa siya og libro. || Grandpa wears glasses when he reads a book. || Nagsusuot si Lolo ng salamin kapag nagbabasa siya ng libro.",
    "Magsul-ob si Lolo og salamin kon magbasa siya og libro. || Grandpa wears glasses when he reads a book. || Nagsusuot si Lolo ng salamin kapag nagbabasa siya ng libro."
  ],
  [
    "Likayi ang sobra nga inom aron himsog ang atay. || Avoid excessive drinking so your liver stays healthy. || Iwasan ang sobrang pag-inom upang malusog ang atay.",
    "Likayi ang sobra nga inom aron himsog ang atay. || Avoid excessive drinking so your liver stays healthy. || Iwasan ang sobrang pag-inom upang manatiling malusog ang atay."
  ],
  [
    "Gisakit ang akong ulo, grabe ang labad karon. || My head hurts, the headache is severe right now. || Masakit ang ulo ko, matindi ang kirot ngayon.",
    "Nagsakit ang akong ulo, grabe ang labad karon. || My head hurts, the headache is severe right now. || Masakit ang ulo ko, matindi ang kirot ngayon."
  ],
  [
    "Gibati niya og lipong kay wala siya nakapamahaw. || She felt dizzy because she did not eat breakfast. || Naramdaman niya ang hilo dahil hindi siya nag-almusal.",
    "Gibati siya og lipong kay wala siya nakapamahaw. || She felt dizzy because she did not eat breakfast. || Nahilo siya dahil hindi siya nag-almusal."
  ],
  [
    "Nawala ang iyang lipong human siya nakainom og tubig. || Her dizziness went away after she drank water. || Nawala ang kanyang hilo pagkatapos uminom ng tubig.",
    "Nawala ang iyang lipong human siya nakainom og tubig. || Her dizziness went away after she drank water. || Nawala ang kanyang pagkahilo pagkatapos uminom ng tubig."
  ],
  [
    "Pag-amping sa init nga mantika aron walay paso. || Be careful with hot oil so you do not get burned. || Mag-ingat sa mainit na mantika upang walang paso.",
    "Pag-amping sa init nga mantika aron walay paso. || Be careful with hot oil so you do not get burned. || Mag-ingat sa mainit na mantika upang hindi mapaso."
  ],
  [
    "Gitagad nila ang ilang umagad sama sa tinuod nga anak. || They treat their child-in-law like their own child. || Itinuring nila ang kanilang manugang na parang tunay na anak.",
    "Gitagad nila ang ilang umagad sama sa tinuod nga anak. || They treat their child-in-law like their own child. || Itinuturing nila ang kanilang manugang na parang tunay na anak."
  ],
  [
    "Sayo kaayo mobangon ang mga magsasaka aron magtanom. || Farmers wake up very early to plant. || Napakaagang gumising ng mga magsasaka upang magtanim.",
    "Sayo kaayo mobangon ang mga magsasaka aron magtanom. || Farmers wake up very early to plant. || Napakaagang gumigising ng mga magsasaka upang magtanim."
  ],
  [
    "Gawas na ta og hayhay sa mga sinina kay hayag ang adlaw. || Let us go outside to hang the clothes because the sun is bright. || Lumabas na tayo upang magsampay ng mga damit dahil maliwanag ang araw.",
    "Adto na ta sa gawas aron maghayhay og mga sinina kay hayag ang adlaw. || Let us go outside to hang the clothes because the sun is bright. || Lumabas na tayo upang magsampay ng mga damit dahil maliwanag ang araw."
  ],
  [
    "Tabang sila og hipos sa mga plato sa lamesa. || They helped put away the plates on the table. || Tumulong silang magligpit ng mga plato sa mesa.",
    "Nitabang sila og hipos sa mga plato sa lamesa. || They helped put away the plates on the table. || Tumulong silang magligpit ng mga plato sa mesa."
  ],
  [
    "Pwede ba ko og hulam sa imong bolpen kadyot? || May I borrow your pen for a moment? || Puwede ba akong humiram ng bolpen mo saglit?",
    "Pwede ba ko mohulam sa imong bolpen kadyot? || May I borrow your pen for a moment? || Puwede ba akong humiram ng bolpen mo saglit?"
  ],
  [
    "Dawat og maayo ang mga bisita sa ilang balay. || The guests were warmly welcomed at their house. || Tinanggap nang mabuti ang mga bisita sa kanilang bahay.",
    "Gidawat og maayo ang mga bisita sa ilang balay. || The guests were warmly welcomed at their house. || Tinanggap nang mabuti ang mga bisita sa kanilang bahay."
  ],
  [
    "Lukso sa kalipay ang mga bata tungod sa maayong balita! || Jump for joy, children, at the good news! || Tumalon sa tuwa ang mga bata dahil sa magandang balita!",
    "Nilukso sa kalipay ang mga bata tungod sa maayong balita! || The children jumped for joy at the good news! || Tumalon sa tuwa ang mga bata dahil sa magandang balita!"
  ],
  [
    "Dali na aron apas ta sa kataposang bus. || Hurry up so we can catch the last bus. || Bilisan na upang maabutan natin ang huling bus.",
    "Dali na aron makaapas ta sa kataposang bus. || Hurry up so we can catch the last bus. || Bilisan na upang maabutan natin ang huling bus."
  ],
  [
    "Ayaw kabalaka, apas ra ta sa iskedyul. || Do not worry, we will catch up with the schedule. || Huwag kang mag-alala, makakahabol tayo sa iskedyul.",
    "Ayaw kabalaka, makaapas ra ta sa iskedyul. || Do not worry, we will catch up with the schedule. || Huwag kang mag-alala, makakahabol tayo sa iskedyul."
  ],
  [
    "Palihog tindog ang tanan para sa pag-ampo. || Please everyone stand for the prayer. || Pakiusap tumayo ang lahat para sa panalangin.",
    "Palihog tindog ang tanan para sa pag-ampo. || Please everyone stand for the prayer. || Mangyaring tumayo ang lahat para sa panalangin."
  ],
  [
    "Ayaw dayon higda human mokaon og daghan. || Do not lie down right away after eating a lot. || Huwag agad humiga pagkatapos kumain nang marami.",
    "Ayaw dayon higda human og kaon og daghan. || Do not lie down right away after eating a lot. || Huwag agad humiga pagkatapos kumain nang marami."
  ],
  [
    "Lantaw sa nindot nga talan-awon gikan sa bukid. || Look out at the beautiful view from the mountain. || Tanawin mo ang magandang tanawin mula sa bundok.",
    "Lantaw sa nindot nga talan-awon gikan sa bukid. || Look out at the beautiful view from the mountain. || Pagmasdan mo ang magandang tanawin mula sa bundok."
  ],
  [
    "Ganahan ka og tilaw sa akong bag-ong giluto nga bingka? || Would you like to taste my freshly cooked rice cake? || Gusto mo bang tumikim ng bagong luto kong bibingka?",
    "Ganahan ka motilaw sa akong bag-ong giluto nga bingka? || Would you like to taste my freshly cooked rice cake? || Gusto mo bang tumikim ng bagong luto kong bibingka?"
  ],
  [
    "Kinahanglan og gugma ug pailob ang pag-alima sa gamayng bata. || Caring for a small child requires love and patience. || Kailangan ng pagmamahal at pasensya ang pag-aalaga ng maliit na bata.",
    "Kinahanglan og gugma ug pailob ang pag-alima sa gamayng bata. || Caring for a small child requires love and patience. || Kailangan ng pagmamahal at pasensya sa pag-aalaga ng maliit na bata."
  ],
  [
    "Sayo sa buntag ang pakaon ni Lolo sa mga manok. || Grandpa's feeding of the chickens is early in the morning. || Maaga sa umaga ang pagpapakain ni Lolo sa mga manok.",
    "Sayo sa buntag ang pakaon ni Lolo sa mga manok. || Grandpa's feeding of the chickens is early in the morning. || Maaga tuwing umaga ang pagpapakain ni Lolo sa mga manok."
  ],
  [
    "Gibati siya og laay busa nagbasa siya og libro. || She felt bored so she read a book. || Naramdaman niya ang pagkabagot kaya nagbasa siya ng libro.",
    "Gibati siya og laay busa nagbasa siya og libro. || She felt bored so she read a book. || Nakaramdam siya ng pagkabagot kaya nagbasa siya ng libro."
  ],
  [
    "Gibati ko og duka kay gabii na kaayo ko natulog kagabii. || I feel sleepy because I went to bed very late last night. || Inaantok ako dahil late akong natulog kagabi.",
    "Gibati ko og duka kay gabii na kaayo ko natulog kagabii. || I feel sleepy because I went to bed very late last night. || Inaantok ako dahil gabing-gabi na akong natulog kagabi."
  ],
  [
    "Giplantsa ni Ate ang iyang sayal para ugma. || Older sister ironed her skirt for tomorrow. || Pinalantsa ni Ate ang kanyang palda para bukas.",
    "Giplantsa ni Ate ang iyang sayal para ugma. || Older sister ironed her skirt for tomorrow. || Pinlantsa ni Ate ang kanyang palda para bukas."
  ],
  [
    "Gibair niya ang gunting aron mahimong hait pag-usab. || He sharpened the scissors so they become sharp again. || Hinasa niya ang gunting upang maging matalim muli.",
    "Gibaid niya ang gunting aron mahimong hait pag-usab. || He sharpened the scissors so they become sharp again. || Hinasa niya ang gunting upang maging matalim muli."
  ],
  [
    "Pagkaon og utanon ug ehersisyo aron baskog ang imong lawas. || Eat vegetables and exercise so your body stays strong. || Kumain ng gulay at mag-ehersisyo upang malusog ang katawan mo.",
    "Pagkaon og utanon ug ehersisyo aron baskog ang imong lawas. || Eat vegetables and exercise so your body stays strong. || Kumain ng gulay at mag-ehersisyo upang manatiling malusog ang katawan mo."
  ],
  [
    "Kulbaan siya gamay sa dili pa ang iyang interbyu. || She felt a little nervous before her interview. || Kinakabahan siya nang kaunti bago ang kanyang panayam.",
    "Gikulbaan siya gamay sa dili pa ang iyang interbyu. || She felt a little nervous before her interview. || Kinabahan siya nang kaunti bago ang kanyang panayam."
  ],
  [
    "Ayaw og kulbaan kay nagtuon man ka og maayo. || Do not be nervous because you studied well. || Huwag kang kabahan dahil nag-aral ka naman nang mabuti.",
    "Dili ka angay kulbaan kay nagtuon man ka og maayo. || You should not be nervous because you studied well. || Hindi ka dapat kabahan dahil nag-aral ka naman nang mabuti."
  ],
  [
    "Bisan og hilomon siya, dali ra siya maka-higala. || Even though she is quiet, she easily makes friends. || Kahit tahimik siya, madali siyang makipagkaibigan.",
    "Bisan og hilomon siya, dali ra siya makighigala. || Even though she is quiet, she easily makes friends. || Kahit tahimik siya, madali siyang makipagkaibigan."
  ],
  [
    "Sabaan kaayo ang dalan duol sa merkado inig buntag. || The street near the market is very noisy in the morning. || Napakaingay ng kalsada malapit sa palengke sa umaga.",
    "Sabaan kaayo ang mga tawo sa merkado inig buntag. || The people at the market are very noisy in the morning. || Napakaingay ng mga tao sa palengke sa umaga."
  ],
  [
    "Dangog ang dalan kon bag-o lang niulan. || The road is slippery when it has just rained. || Madulas ang kalsada kapag kakatapos lang umulan.",
    "Dangog ang dalan kon bag-o lang niulan. || The road is slippery when it has just rained. || Madulas ang kalsada kapag katatapos lang umulan."
  ],
  [
    "Nibyahe sila padulong sa amihanan sa Cebu. || They traveled toward the north of Cebu. || Naglakbay sila patungo sa hilaga ng Cebu.",
    "Nibiyahe sila padulong sa amihanan sa Cebu. || They traveled toward the north of Cebu. || Naglakbay sila patungo sa hilaga ng Cebu."
  ],
  [
    "Basa ang sagbot sa yamog sayo sa buntag. || The grass is wet with dew early in the morning. || Basa ang damo ng hamog nang maaga sa umaga.",
    "Basa ang sagbot sa yamog sayo sa buntag. || The grass is wet with dew early in the morning. || Basa ng hamog ang damo sa madaling-araw."
  ],
  [
    "Gipanitan niya ang mga pasayan sa dili pa giluto. || She peeled the shrimp before cooking. || Binalatan niya ang mga hipon bago niluto.",
    "Gipanitan niya ang mga pasayan sa dili pa lutoon. || She peeled the shrimp before cooking. || Binalatan niya ang mga hipon bago lutuin."
  ],
  [
    "Dali ra nidagan ang tiki dihang gisiga ang suga. || The gecko quickly ran away when the light was turned on. || Mabilis na tumakbo ang butiki nang buksan ang ilaw.",
    "Dali ra nidagan ang tiki dihang gipasiga ang suga. || The gecko quickly ran away when the light was turned on. || Mabilis na tumakbo ang butiki nang buksan ang ilaw."
  ],
  [
    "Kini nga babaye adunay yunik kaayo nga mga ideya. || This woman has very unique ideas. || Ang babaeng ito ay may napaka-natatanging mga ideya.",
    "Kini nga babaye adunay yunik kaayo nga mga ideya. || This woman has truly unique ideas. || Ang babaeng ito ay may tunay na natatanging mga ideya."
  ],

  // --- B. ALL 22 Curated emDash (CEB — EN, Wolff's Dictionary) Fixes ---
  [
    "Kilátan pa untà — The father and daughter are having sexual relations.",
    "Unta maayo ang panahon ugma. || Hopefully the weather will be good tomorrow. || Sana maganda ang panahon bukas."
  ],
  [
    "Namintánà íyang pikuy — His penis peeped out.",
    "Giablihan niya ang bentana aron mosulod ang hangin. || She opened the window to let the breeze in. || Binuksan niya ang bintana upang pumasok ang hangin."
  ],
  [
    "Gihabhab sa mga bilat sa ílang ina ang ákung kík — The bastards ate my cake.",
    "Gihabhab sa mga iro ang tanang pagkaon sa plato. || The dogs gobbled up all the food on the plate. || Nilamon ng mga aso ang lahat ng pagkain sa plato."
  ],
  [
    "Kinsay nagduun pagsulat sa pawntinpin? — Nadáut hinúun, Who wrote bearing down on this fountain pen?",
    "Kinsay nagduun pagsulat sa pawntinpin? — Who wrote bearing down on this fountain pen?"
  ],
  [
    "ania si Pedro sa Sugbo — Pedro is here in Cebu",
    "Ania si Pedro sa Sugbo. — Pedro is here in Cebu."
  ],
  [
    "may dagkong mga pating sa dagat — the big sharks are in the sea",
    "May dagkong mga pating sa dagat. — There are big sharks in the sea."
  ],
  [
    "may bulawan sa ungib — there is gold in the cave",
    "May bulawan sa ungib. — There is gold in the cave."
  ],
  [
    "inigsalop sa adlaw mao sa'y pagsubang sa takdol — the full moon rises as soon as the sun sets",
    "Inigsalop sa adlaw, mao sa'y pagsubang sa takdol. — The full moon rises as soon as the sun sets."
  ],
  [
    "Dì ka musal-ut sa ámung panaglális — Do not butt in in our argument.",
    "Dì ka musal-ut sa ámung panaglális. — Do not butt in on our argument."
  ],
  [
    "Nakuha ang akong kasuko pagpangayo niya'g pasaylo — My anger vanished when he apologized",
    "Nakuha ang akong kasuko pagpangayo niya'g pasaylo. — My anger vanished when he apologized."
  ],
  [
    "Dúgay nga intirbiyu — A lengthy interviewith Dúgay ang kaayuhun sa sangla, It takes long for leprosy to heal.",
    "Dúgay nga intirbiyu. — A lengthy interview."
  ],
  [
    "Rice is very expensive nowith Magbáyad kag mahal sa ímung gibúhat — You shall pay dearly for what you have done.",
    "Magbáyad kag mahal sa ímung gibúhat. — You shall pay dearly for what you have done."
  ],
  [
    "Be thrifty because you’re married nowith Daghan sa mga minyù nga nanagbúlag — Many married couples have separated.",
    "Daghan sa mga minyù nga nanagbúlag. — Many married couples have separated."
  ],
  [
    "Magkuha kog tubig para nimo — I'll get you some water",
    "Magkuha kog tubig para nimo. — I'll get you some water."
  ],
  [
    "Uga na kaáyu ang kupras — The copra is very dry nowith Ugang ubu, A dry (hard) cough.",
    "Uga na kaáyu ang kupras. — The copra is very dry now."
  ],
  [
    "Anhi lang ku lúsad — Stop, Driver.",
    "Anhi lang ko molusad. — I will get off right here."
  ],
  [
    "Maayo man diay ka moluto — I see that you actually cook well",
    "Maayo man diay ka moluto. — I see that you actually cook well."
  ],
  [
    "Luok sa Macajalar — Macajalar Bay",
    "Luok sa Macajalar. — Macajalar Bay."
  ],
  [
    "ako lang — I'll do it",
    "Ako lang. — I'll do it."
  ],
  [
    "Mulabang na ta, rid láyit na — Let’s cross nowith It’s red light.",
    "Mulabang na ta, rid láyit na. — Let's cross now; the traffic light is red."
  ],
  [
    "Who gave the carabao enough rope to get to the cornfield? — Lugwáyi pa ang tabánug, Give the kite more rope.",
    "Lugwáyi pa ang tabánug. — Give the kite more rope."
  ],
  [
    "What a pity — I couldn’t buy it.",
    "Nausik lang ang akong oras didto. || My time there was just wasted. || Nasayang lang ang oras ko roon."
  ],
  [
    "You are always asking me for something Ayaw isáli ug dukduk ang rúlir sa lamísa — Stop tapping the ruler on the table all the time.",
    "Ayaw isáli ug dukduk ang rúlir sa lamísa. — Stop tapping the ruler on the table all the time."
  ],

  // --- C. NSFW / Profane / Derogatory Sentence Replacements ---
  [
    "Kapag nakipagkantutan ang isang babae sa unang pagkakataon, napupunit ang kaniyang hymen at siya ay dinudugo. (TL: Kapag nakipagkantutan ang isang babae sa unang pagkakataon, napupunit ang kaniyang hymen at siya ay dinudugo.)",
    "Nagpalit siya og usa ka libro sa tindahan. || She bought a book at the store. || Bumili siya ng isang libro sa tindahan."
  ],
  [
    "Mura siyag bayot mu lihok. (TL: Parang bakla siyang gumalaw.)",
    "Hinay kaayo ang iyang lihok kay kapoy na siya. || His movement is very slow because he is already tired. || Napakabagal ng kanyang kilos dahil pagod na siya."
  ],
  [
    "Gipahimutang nga X ang pornograpiya; buot pasabot, kadtong makatan-aw ra niini mga tawo nga nag-edad 18 pataas. (TL: Ang porn ay rated X; ibig sabihin, ang mga maaari lang manood nito ay mga taong edad 18 pataas.)",
    "Gidawat sa kurso ang mga estudyante nga nag-edad og 18 pataas. || The course accepts students aged 18 and above. || Tinatanggap sa kurso ang mga estudyanteng may edad 18 pataas."
  ],
  [
    "Parang naging bakla ka na. (TL: Parang naging bakla ka na.)",
    "Mora og moulan karong hapon kay dag-om ang langit. || It looks like it will rain this afternoon because the sky is overcast. || Parang uulan mamayang hapon dahil makulimlim ang langit."
  ],
  [
    "Singkwentay dos porsyento sa mga kababayen-an sa Britanya ang gusto sa tsokolate kaysa sa pag-kayat (TL: Limampu't dalawang bahagdan ng mga babaing Briton ang mas gusto ang tsokolate kaysa kantot.)",
    "Daghan sa mga kababayen-an ang mitambong sa panagtigom. || Many women attended the gathering. || Maraming kababaihan ang dumalo sa pagtitipon."
  ],
  [
    "Mura ra ug sili kadako ang bunal ni Tom. (TL: Parang sa siling labuyo ang titi ni Tom.)",
    "Natingala sila sa kadako sa isda nga ilang nakuha. || They were amazed at the size of the fish they caught. || Namangha sila sa laki ng isdang nahuli nila."
  ],
  [
    "Dako ug bunal si Tom. (TL: Malaki ang titi ni Tom.)",
    "Nagdala siya og taas nga bunal aron iabog ang iro. || He brought a long stick to shoo away the dog. || Nagdala siya ng mahabang pamalo upang itaboy ang aso."
  ],
  [
    "Nakurat si Mary pagkahibalo nga nakigsekso si Tom sa iyang ig-agaw. (TL: Nabigla si Mary nang malaman niyang nakipagkantutan si Tom sa pinsan nito.)",
    "Nakurat si Maria pagkahibalo nga mobalhin na sa laing siyudad ang iyang ig-agaw. || Maria was surprised to learn that her cousin is moving to another city. || Nagulat si Maria nang malaman niyang lilipat na sa ibang lungsod ang kanyang pinsan."
  ],
  [
    "Humok ang iyahang kinatawo. (TL: Malambot ang titi niya...)",
    "Humok kaayo ang unlan nga iyang gipalit. || The pillow she bought is very soft. || Napakalambot ng unan na binili niya."
  ],
  [
    "Putang ina! Nakalimot ko sa akong password! (TL: Putangina! Nakalimutan ko ang password ko!)",
    "Mapasalamaton kaayo ko sa akong ina sa iyang pag-atiman kanamo. || I am very grateful to my mother for taking care of us. || Lubos akong nagpapasalamat sa aking ina sa pag-aalaga niya sa amin."
  ],
  [
    "Kailangan nimog daghan na istorya kay permi nimo gina ingnan ug \"bayot\" ang tanan. (TL: Kailangan mo ng mas maraming salita dahil parati mong sinasabing \"bakla\" ang lahat.)",
    "Kinahanglan nimog daghang pahulay human sa taas nga biyahe. || You need plenty of rest after the long trip. || Kailangan mo ng maraming pahinga pagkatapos ng mahabang biyahe."
  ],
  [
    "Legal ang prostitusyon sa Germany. (TL: Legal ang prostitusyon sa Germany.)",
    "Kinahanglan nga legal ang tanang dokumento sa dili pa mopirma. || All documents must be legal before signing. || Kailangang legal ang lahat ng dokumento bago pumirma."
  ],
  [
    "Nahibal-an nimo nga eksperto ako ug nabuang ka. (TL: Alam mong eksperto ako at ulol ka.)",
    "Nahibalo sila nga eksperto siya sa pag-ayo og makina. || They know that he is an expert at repairing engines. || Alam nilang eksperto siya sa pag-aayos ng makina."
  ],
  [
    "Nasakitan kaayo mi sa imong desiyon ganiha! Amaw! (TL: nasaktan kami ng husto sa disisyon mo kanina! gago!!)",
    "Nasakitan kaayo mi sa imong kalit nga desisyon ganina. || We were deeply hurt by your sudden decision earlier. || Nasaktan kami nang husto sa biglaan mong desisyon kanina."
  ],

  // --- D. ALL CEB === TL (Tagalog mistakenly placed in Cebuano slot, or vice versa) ---
  [
    "Magtatatlumpo na si Tom sa Oktubre. (TL: Magtatatlumpo na si Tom sa Oktubre.)",
    "Mag-traynta anyos na si Tom karong Oktubre. || Tom will turn thirty this October. || Magtatatlumpung taong gulang na si Tom ngayong Oktubre."
  ],
  [
    "Baka ito rin ang dahilan kung bakit dumarami ang kaso. (TL: Baka ito rin ang dahilan kung bakit dumarami ang kaso.)",
    "Basin kini usab ang hinungdan kon nganong nagkadaghan ang mga kaso. || Maybe this is also the reason why the cases are increasing. || Baka ito rin ang dahilan kung bakit dumarami ang mga kaso."
  ],
  [
    "Ang Bostrychus expatria ay may isang kilalang populasyon na matatagpuan lamang sa Lawa ng Manguao sa Pilipinas. (TL: Ang Bostrychus expatria ay may isang kilalang populasyon na matatagpuan lamang sa Lawa ng Manguao sa Pilipinas.)",
    "Adunay usa ka talagsaong klase sa isda nga makit-an lang sa Lake Manguao sa Pilipinas. || There is a rare species of fish found only in Lake Manguao in the Philippines. || May isang pambihirang uri ng isda na matatagpuan lamang sa Lawa ng Manguao sa Pilipinas."
  ],
  [
    "Ang sapatos ko ay gawat-gisi dahil sa aking palaging pagsusuot. (TL: Ang sapatos ko ay gawat-gisi dahil sa aking palaging pagsusuot.)",
    "Gisi-gisi na ang akong sapatos tungod kay kanunay nako kining gisul-ob. || My shoes are already worn out because I wear them all the time. || Sira-sira na ang sapatos ko dahil lagi ko itong isinusuot."
  ],
  [
    "Matatandaang limitado ang mga mass gathering gaya ng mga misa dahil sa coronavirus disease COVID 19 pandemic. (TL: Matatandaang limitado ang mga mass gathering gaya ng mga misa dahil sa coronavirus disease COVID 19 pandemic.)",
    "Mahinumdoman nga limitado ang mga panagtapok sama sa misa tungod sa pandemya. || It may be recalled that mass gatherings such as Masses were limited due to the pandemic. || Matatandaang limitado ang mga pagtitipon gaya ng mga misa dahil sa pandemya."
  ],
  [
    "Oo nga, pero iyon? (TL: Oo nga, pero iyon?)",
    "Oo bitaw, apan unsa man kadto? || Yes indeed, but what about that? || Oo nga, pero paano iyon?"
  ],
  [
    "Sa katapusan ng hapon, nakita ni maria na paparating na ang ilog sa kanilang lugar. (TL: Sa katapusan ng hapon, nakita ni maria na paparating na ang ilog sa kanilang lugar.)",
    "Sa pagkahapon, nakita ni Maria nga nagbaha na ang suba padulong sa ilang lugar. || By late afternoon, Maria saw the river flooding toward their area. || Sa pagtatapos ng hapon, nakita ni Maria na umaapaw na ang ilog patungo sa kanilang lugar."
  ],
  [
    "Alam mong mali iyon. (TL: Alam mong mali iyon.)",
    "Kahibalo ka nga sayop kadto. || You know that was wrong. || Alam mong mali iyon."
  ],
  [
    "Dagdag dito, ang Tagalog ay ginagamit bilang ikalawang wika sa kabuuan ng bansa. (TL: Dagdag dito, ang Tagalog ay ginagamit bilang ikalawang wika sa kabuuan ng bansa.)",
    "Dugang pa niini, gigamit ang Tagalog isip ikaduhang pinulongan sa tibuok nasud. || In addition, Tagalog is used as a second language throughout the country. || Dagdag pa rito, ginagamit ang Tagalog bilang ikalawang wika sa buong bansa."
  ],
  [
    "Umakyat ang tubig sa antas nang 10 metro. (TL: Umakyat ang tubig sa antas nang 10 metro.)",
    "Misaka ang tubig ngadto sa napulo ka metro ang gitas-on. || The water rose to a level of ten meters. || Umakyat ang tubig sa antas na sampung metro."
  ],
  [
    "I don t wish evil to anybody pero bakit yung asawa ko pa? (TL: I don t wish evil to anybody pero bakit yung asawa ko pa?)",
    "Wala koy gipanghinaot nga daotan ni bisan kinsa, apan nganong ang akong bana pa man? || I do not wish harm on anyone, so why did it have to be my spouse? || Wala akong hinahangad na masama kaninuman, pero bakit ang asawa ko pa?"
  ],
  [
    "Upang umunlad ang bayan, disiplina ang kailangan. (TL: Upang umunlad ang bayan, disiplina ang kailangan.)",
    "Aron molambo ang lungsod, disiplina ang gikinahanglan. || For the town to progress, discipline is needed. || Upang umunlad ang bayan, disiplina ang kailangan."
  ],
  [
    "Alerdyik siya sa mani. (TL: Alerdyik siya sa mani.)",
    "Alerdyik siya sa mani. || She is allergic to peanuts. || Alerdyik siya sa mani."
  ],
  [
    "May karga itong dalawang milyong bariles ng langis. (TL: May karga itong dalawang milyong bariles ng langis.)",
    "Aduna kiniy karga nga duha ka milyong baril sa lana. || It is carrying two million barrels of oil. || May karga itong dalawang milyong bariles ng langis."
  ],
  [
    "Nasa 4,020,239 naman ang kaso sa India habang 1,015,105 ang napaulat na kaso sa Russia. (TL: Nasa 4,020,239 naman ang kaso sa India habang 1,015,105 ang napaulat na kaso sa Russia.)",
    "Mokabat sa kapin upat ka milyon ang kaso sa India samtang kapin usa ka milyon ang natala sa Russia. || There are over four million cases in India while over one million were reported in Russia. || Nasa mahigit apat na milyon naman ang kaso sa India habang mahigit isang milyon ang napaulat sa Russia."
  ],
  [
    "Nasunog ang hotel. (TL: Nasunog ang hotel.)",
    "Nasunog ang hotel. || The hotel burned down. || Nasunog ang hotel."
  ],
  [
    "Kailangan mo ng mas malaking bokabularyo. (TL: Kailangan mo ng mas malaking bokabularyo.)",
    "Kinahanglan nimo og mas lapad nga bokabularyo. || You need a wider vocabulary. || Kailangan mo ng mas malawak na bokabularyo."
  ],
  [
    "Mahalaga para sa morale at galing ng sundalo ang pangangalaga sa kanila at mga pamilya. (TL: Mahalaga para sa morale at galing ng sundalo ang pangangalaga sa kanila at mga pamilya.)",
    "Mahinungdanon sa kadasig sa mga sundalo ang pag-atiman kanila ug sa ilang mga pamilya. || Taking care of soldiers and their families is vital for their morale. || Mahalaga sa sigla ng mga sundalo ang pangangalaga sa kanila at sa kanilang mga pamilya."
  ],
  [
    "Galing Pa-ngasinan. (TL: Galing Pa-ngasinan.)",
    "Gikan sila sa Pangasinan. || They came from Pangasinan. || Galing sila sa Pangasinan."
  ],
  [
    "Bahagi ng Pilipinas kung saan pangunahing sinasalita ang Tagalog. (TL: Bahagi ng Pilipinas kung saan pangunahing sinasalita ang Tagalog.)",
    "Kabahin kini sa Pilipinas diin panguna nga gisulti ang Tagalog. || This is the part of the Philippines where Tagalog is primarily spoken. || Bahagi ito ng Pilipinas kung saan pangunahing sinasalita ang Tagalog."
  ],
  [
    "Ang mag-alak ay hindi magaling sa kalusugan. (TL: Ang mag-alak ay hindi magaling sa kalusugan.)",
    "Ang pag-inom og alak dili maayo sa panglawas. || Drinking alcohol is not good for one's health. || Ang pag-inom ng alak ay hindi mabuti sa kalusugan."
  ],
  [
    "Gibuhat ni Tom suma sa gibahad . (TL: Gibuhat ni Tom suma sa gibahad .)",
    "Gibuhat ni Tom suma sa iyang gisaad. || Tom did as he had promised. || Ginawa ni Tom ang ayon sa kanyang ipinangako."
  ],

  // --- E. Specific Broken Machine-Translation / Tagalog-Leaked-into-CEB / Specific Grammar Bugs ---
  [
    "Kung baga imbes na Tagalog usa na ka ingles ang mga lumad, Hindi na sila Pilipino. (TL: Kung baga imbes na Tagalog ay nag-ingles na ang mga lumad, hindi na sila Pilipino.)",
    "Imbes nga Tagalog, nagsulti na og Iningles ang mga lumad sa maong dapit. || Instead of Tagalog, the indigenous people in that area are speaking English. || Sa halip na Tagalog, nagsasalita na ng Ingles ang mga katutubo sa lugar na iyon."
  ],
  [
    "Nang maglaon, napatunayan ng mga pag-aaral ang mga pagdududa at ito ay maayos na itinatag. (TL: Nang maglaon, napatunayan ng mga pag-aaral ang mga pagdududa na ito ay maayos na itinatag.)",
    "Sa ngadto-ngadto, napamatud-an sa mga pagtuon nga tinuod ang ilang mga pagduda. || Eventually, studies proved that their suspicions were true. || Nang maglaon, napatunayan ng mga pag-aaral na totoo ang kanilang mga pagdududa."
  ],
  [
    "Walang si bisan kinsa ang nasayod kung giunsa nabuhi ang usa ka pamatasan. (TL: Walang nakakaalam kung paano unang nabuhay ang isang kaugalian.)",
    "Walay bisan kinsa nga nasayod kon giunsa pagsugod ang maong pamatasan. || No one knows how that custom began. || Walang nakakaalam kung paano nagsimula ang kaugaliang iyon."
  ],
  [
    "Naka adto nagud ko sa tunga tunga sa dalan sa walang hanggan. (TL: Nakapunta na ako sa kalahati ng daang walang hanggan.)",
    "Nakaabot na ko sa tunga-tunga sa dalan nga walay kataposan. || I have already reached the middle of the endless road. || Nakarating na ako sa kalagitnaan ng walang hanggang daan."
  ],
  [
    "Maging stable kami, hindi kami susuko. Itutuloy kahit masakit, padayon niya. (TL: Magpapakatatag kami, hindi kami susuko. Tuloy-tuloy lang kahit sobrang sakit, patuloy niya.)",
    "Magpakalig-on kami ug dili kami mosurender; ipadayon namo bisan pa og sakit, matod niya. || We will stay strong and will not give up; we will keep going even if it hurts, she said. || Magpapakatatag kami at hindi kami susuko; itutuloy namin kahit masakit, aniya."
  ],
  [
    "Naghihintay lang kami kung kanus-a kami mapapahawa gikan dinhi, hindi para sa atin, nagtitig lang kami, ingon niya. (TL: Nag-aantay na lang po kami kung kailan kami paalisin dito, hindi rin naman po sa amin ito, nakikitirik lang kami,\" aniya.)",
    "Naghulat lang mi kon kanus-a mi papahawaon dinhi kay dili man ni amo, matod niya. || We are just waiting to be told when to leave here because this is not ours, he said. || Naghihintay na lang kami kung kailan kami paalisin dito dahil hindi naman sa amin ito, aniya."
  ],
  [
    "Gipakaon nila ang nalunod nga patay nga lawas niini mga 15 minuto sa wala pa molayag sa lugar. (TL: Pinakain nila ang paglubog nito na bangkay nang mga 15 minuto bago umalis sa lugar.)",
    "Gipakaon nila ang mga isda sa sapa sulod sa kinse minutos sa dili pa sila mibiya. || They fed the fish in the stream for fifteen minutes before leaving. || Pinakain nila ang mga isda sa sapa nang labinlimang minuto bago sila umalis."
  ],
  [
    "Makita nimo ang kahimtang sa hunahuna sa kini nga mga kritiko, hala bira! Eh kaso, pilde ang peacock! (TL: Kita mo nga naman ang estado ng kaisipan ng mga kri_tikong ito, hala bira! Eh kaso, ang pikon ay talo!)",
    "Makita nimo ang panghunahuna sa maong mga kritiko—hala bira, apan pildi ang pikon! || You can see the mindset of those critics—go ahead, but whoever loses their temper loses! || Kita mo ang kaisipan ng mga kritikong ito—hala bira, pero talo ang pikon!"
  ],
  [
    "Gihangyo ang korte nga ilhon ang mga ÒFilipino CitizensÓ nga adunay mga katungod sa konstitusyon. (TL: Hiniling sa korte na kilalanin ang mga petitioner bilang \"Pilipinong mammalya\" na may mga karapatan sa konstitusyon.)",
    "Gihangyo ang korte nga ilhon ang mga Pilipino nga adunay katungod ilawom sa konstitusyon. || The court was asked to recognize Filipinos as having rights under the constitution. || Hiniling sa korte na kilalanin ang mga mamamayang Pilipino na may mga karapatan sa ilalim ng konstitusyon."
  ],
  [
    "WalaÕy natala nga kasayuran sa pagkabutang sa mga batan-on. (TL: Walang impormasyon sa juvenile plumage ay naitala.)",
    "Walay natala nga kasayuran mahitungod sa kahimtang sa mga batan-ong langgam. || No information was recorded about the condition of the young birds. || Walang naitalang impormasyon tungkol sa kalagayan ng mga batang ibon."
  ],
  [
    "Sa ingon, mahimoÕg susihon sa korte ang mga maldito nga nahimo nga aksyon. (TL: Sa gayon, maaaring masuri ng korte ang mga malfide ng aksyon na ginawa.)",
    "Busa, mahimong susihon sa korte ang mga dili maayong buhat nga nahimo. || Thus, the court may examine the improper actions that were committed. || Kaya naman, maaaring suriin ng korte ang mga hindi wastong hakbang na ginawa."
  ],
  [
    "Ang mga pawikan mahimoÕg maka agwanta kung sila natanggong sa mga pangisda . (TL: Ang mga pagong ay maaari ring maghahabol kung sila ay nakulong sa mga pangingisda .)",
    "Mahimong malumos ang mga pawikan kon masangit sila sa mga pukot sa pangisda. || Sea turtles can drown if they get caught in fishing nets. || Maaaring malunod ang mga pawikan kung masabit sila sa mga lambat ng mangingisda."
  ],
  [
    "Wala koy nakita nga kasaligan nga indigay o lahi nga lalaki. o sigurado nga panghunahuna sa babaye - bisan ang penmanship \" (TL: Wala akong nakitang walang maaasahang tagapagpahiwatig o natatanging lalaki o tiyak na pag-iisip ng babae - kahit na penmanship.)",
    "Wala koy nakita nga kasaligan nga timailhan sa iyang sulat-kamot. || I did not see any reliable indicator in the handwriting. || Wala akong nakitang maaasahang palatandaan sa kanyang sulat-kamay."
  ],
  [
    "Mas mamaayo nga dili to nimo adtoan. (TL: Mas magaling na huwag mong puntahan iyon.)",
    "Mas maayo nga dili to nimo adtoan. (TL: Mas mabuting huwag mong puntahan iyon.)"
  ],
  [
    "Amoang i-sturyahan ni Adil ang mga Australoid sa Pilipinas. (TL: Pinag-usapan namin ni Adil ang mga Australoid sa Pilipinas.)",
    "Among istoryahan ni Adil ang kasaysayan sa Pilipinas. || Adil and I will talk about the history of the Philippines. || Pag-uusapan namin ni Adil ang kasaysayan ng Pilipinas."
  ],
  [
    "Wala siyay mahimo, manghipos na lang. (TL: Wala silang magagawa, magligpit nalang.)",
    "Wala siyay mahimo, manghipos na lang. (TL: Wala siyang magagawa, magliligpit na lang.)"
  ],
  [
    "Wala siyay nahimo gawas sa pagdawat. (TL: Wala siyang magagawa kung hindi tumanggap.)",
    "Wala siyay nahimo gawas sa pagdawat. (TL: Wala siyang nagawa kundi tanggapin ito.)"
  ],
  [
    "Wala na koy mahimo gawas sa dili na paghunahuna sa pag-adto sa gawas sa nasud. (TL: Wala na akong magagawa kung hindi huwag nang isipin ang pagpunta sa ibang bansa.)",
    "Wala na koy mahimo gawas sa dili na paghunahuna sa pag-adto sa gawas sa nasud. (TL: Wala na akong magagawa kundi huwag nang isipin ang pagpunta sa ibang bansa.)"
  ],
  [
    "Hunahunaa, sa miaging tuig, giingon sa Presidente na ipasado ang Department of OFWs apan wala kini milihok. (TL: magine, noon pang nakaraang taon, sinabi ng Presidente na ipasa ang Department of OFWs pero hindi ito guma_galaw.)",
    "Hunahunaa, sa miaging tuig, giingon sa Presidente nga ipasar ang Department of OFWs apan wala kini milihok. (TL: Isipin mo, noon pang nakaraang taon, sinabi ng Presidente na ipasa ang Department of OFWs pero hindi ito gumagalaw.)"
  ],
  [
    "Nag-una usab kini sa kombeksyon ingon mga kuta sa isla sa pito ka mga Philippine reef nga nasakmit sa Tsina. (TL: Ito rin ang nanguna sa pagkongkteto bilang island-fortresses ng pitong_ bahura ng Pilipinas na inagaw ng China.)",
    "Nag-una usab kini sa pagtukod og mga kuta sa pito ka bahura sa Pilipinas nga nasakmit sa Tsina. (TL: Ito rin ang nanguna sa pagtatayo ng mga kuta sa pitong bahura ng Pilipinas na inagaw ng China.)"
  ],
  [
    "Dugang niini ang pribado nga network sa telecommunication sa National Grid Corporation of the Philippine's (NGCP). (TL: Dagdag pa dito ay ang pribadong telecommunication network ng National Grid Corporation of the PhilippineÕs (NGCP).)",
    "Dugang niini ang pribado nga network sa telekomunikasyon sa National Grid Corporation of the Philippines (NGCP). (TL: Dagdag pa rito ang pribadong telecommunication network ng National Grid Corporation of the Philippines (NGCP).)"
  ],
  [
    "Nagkauyab sila ug pagkahuman og kolehiyo nakatrabaho si Tinsa sa Treasuerer's office sa ilang unibersidad. (TL: Naging magsiyota sila at pagkatapos ng kolehiyo ay agad na nakapagtrabaho si Tina sa TreasurerÕs Office ng unibersidad.)",
    "Nagkauyab sila ug pagkahuman og kolehiyo nakatrabaho si Tina sa Treasurer's Office sa ilang unibersidad. (TL: Naging magkasintahan sila at pagkatapos ng kolehiyo ay agad na nakapagtrabaho si Tina sa Treasurer's Office ng kanilang unibersidad.)"
  ],
  [
    "Miresulta ang operasyon sa pagkasikop nila ni Marjun Bayo Cabaluna alyas \"Rex,\" 25-anyo; ug Joselito Abejo, 41-anyos. (TL: Nagresulta ang operasyon sa pagkakaaresto kina Marjun Bayo Cabaluna alyas ÒRex,Ó 25-anyos; at Joselito Abejo, 41-anyos.)",
    "Miresulta ang operasyon sa pagkasikop nila ni Marjun Bayo Cabaluna alyas \"Rex,\" 25-anyos; ug Joselito Abejo, 41-anyos. (TL: Nagresulta ang operasyon sa pagkakaaresto kina Marjun Bayo Cabaluna alyas \"Rex,\" 25-anyos; at Joselito Abejo, 41-anyos.)"
  ],
  [
    "Ang tawo nga naghubad sa mga pulong wala maghimo og sayop sa gramatika sa langyaw nga pinulongan. (TL: Ang taong sinasalin ang mga salita ay gumagawa ng walang gramatikang mali sa dayuhang wika.)",
    "Ang tawo nga naghubad sa mga pulong wala maghimo og sayop sa gramatika sa langyaw nga pinulongan. (TL: Ang taong nagsasalin ng mga salita ay hindi nagkakamali sa gramatika ng dayuhang wika.)"
  ],
  [
    "Human sa dugay nga pagtrabaho, karon nindot kaayo ang pagpahulay. (TL: Pagkatapos ng matagal na pagtratrabaho, ngayon makalugod talaga ang pagpapahinga.)",
    "Human sa dugay nga pagtrabaho, nindot kaayo ang pagpahulay karon. (TL: Pagkatapos ng matagal na pagtatrabaho, talagang nakalulugod ngayon ang pagpapahinga.)"
  ],
  [
    "Kinahanglan ka mangita og mas barato nga alternatibong sangkap bisan kung gibase nimo ang imong resipe sa imong apohan. (TL: Kailangan mong maghanap ng mas murang alternatibong sangkap kahit na binabasado mo ang reseta mo sa lola mo.)",
    "Kinahanglan ka mangita og mas barato nga alternatibong sangkap bisan kon gibase nimo ang imong resipe sa imong apohan. (TL: Kailangan mong maghanap ng mas murang alternatibong sangkap kahit na ibinabase mo ang resipe mo sa lola mo.)"
  ],
  [
    "Ang mga babaye tingali manganak kaduha sa usa ka tuig, nga ang matag basurahan adunay duha hangtod upat ka mga itoy. (TL: Ang mga babae ay marahil ay nanganganak ng dalawang beses sa isang taon, sa bawat magkalat na binubuo ng dalawa hanggang apat na mga tuta.)",
    "Ilaha dayong gilabay ang mga plastik sa sakto nga basurahan. || They immediately threw the plastics into the proper trash bin. || Agad nilang itinapon ang mga plastik sa tamang basurahan."
  ],
  [
    "Siya ug siya lamang ang nakahibalo sa tibuuk nga kamatuoran. (TL: Siya at siya lamang ang alam ng buong katotohanan.)",
    "Siya ug siya lamang ang nakahibalo sa tibuok nga kamatuoran. (TL: Siya at siya lamang ang nakakaalam ng buong katotohanan.)"
  ],
  [
    "Paalala ni Presidential Spokesperson Harry Roque, kailangang maipatutupad ng tama ang social distancing sa mga tindahan.",
    "Paalala ni Presidential Spokesperson Harry Roque, kailangang maipatupad nang tama ang social distancing sa mga tindahan."
  ],
  [
    "Siya lang ang nakahibalo sa tibuuk nga kamatuoran. (TL: Siya at siya lamang ang alam ng buong katotohanan.)",
    "Siya lang ang nakahibalo sa tibuok nga kamatuoran. (TL: Siya lamang ang nakakaalam ng buong katotohanan.)"
  ],
]);

// =============================================================================
// 2. RANK-SPECIFIC REPLACEMENTS (NSFW rows + Top-1000 raw-corpus `otherOnly` rows)
// =============================================================================
const RANK_SENTENCE_OVERRIDES = new Map([
  // Rank 1122 kilaton (Wolff NSFW)
  [1122, [
    "Nangahadlok ang mga bata nga kilaton ang dakong kahoy sa gawas. || The children were afraid that the big tree outside would be struck by lightning. || Natakot ang mga bata na tamaan ng kidlat ang malaking puno sa labas.",
    "Ayaw pagpasilong ilawom sa kahoy kon nagdalugdog kay basin kilaton. || Do not shelter under a tree during thunder because it might be struck by lightning. || Huwag sumilong sa ilalim ng puno kapag kumukulog dahil baka tamaan ng kidlat."
  ]],
  // Rank 3591 din-a (NSFW raw-corpus)
  [3591, [
    "Din-a ko mobalik didto kay layo ra kaayo. || I will no longer go back there because it is too far. || Hindi na ako babalik doon dahil napakalayo.",
    "Din-a siya mouban nato kay gikapoy na siya. || She is no longer coming with us because she is already tired. || Hindi na siya sasama sa atin dahil pagod na siya."
  ]],
  // Rank 1859 tuloy (Tagalog-only CEB===TL)
  [1859, [
    "Tuloy lang sa imong trabaho samtang maghulat ko dinhi. || Just continue with your work while I wait here. || Tuloy ka lang sa trabaho mo habang naghihintay ako rito.",
    "Dayon, tuloy kamo sa among balay! || Come in, welcome into our house! || Tuloy kayo sa aming bahay!"
  ]],
  // Rank 897 titi (raw-corpus "Forest friends gapuyo si titi...")
  [897, [
    "Nagpadulong na si Titi sa balay sa iyang apohan. || Titi is heading to his grandmother's house. || Papunta na si Titi sa bahay ng kanyang lola.",
    "Gidala ni Titi ang iyang libro sa eskwelahan. || Titi brought his book to school. || Dinala ni Titi ang kanyang libro sa paaralan."
  ]],
  // Top-1000 `otherOnly` (26 words — upgrading truncated 12-word web scrapes to crisp CEB || EN || TL)
  [107, [
    "Daghang lengguwahe ang gisulti dinhi sa Pilipinas. || Many languages are spoken here in the Philippines. || Maraming wika ang sinasalita rito sa Pilipinas.",
    "Ganahan siya magtuon og bag-ong lengguwahe kada tuig. || She likes to study a new language every year. || Gusto niyang mag-aral ng bagong wika bawat taon."
  ]],
  [208, [
    "Nindot paminawon ang mga binisayang awit sa radyo. || Visayan songs sound lovely on the radio. || Magandang pakinggan ang mga awiting Bisaya sa radyo.",
    "Nagbasa siya og daan nga binisayang libro sa librarya. || He read an old Visayan book at the library. || Nagbasa siya ng lumang aklat na Bisaya sa aklatan."
  ]],
  [251, [
    "Adunay tulo ka silaba ang pulong nga 'salamat'. || The word 'salamat' has three syllables. || May tatlong pantig ang salitang 'salamat'.",
    "Gitudloan sa magtutudlo ang mga bata kon unsaon pagbahin sa mga silaba. || The teacher taught the children how to divide syllables. || Tinuruan ng guro ang mga bata kung paano paghati-hatiin ang mga pantig."
  ]],
  [397, [
    "Sayo nga nimata si Peping aron moadto sa umahan. || Peping woke up early to go to the farm. || Maagang gumising si Peping upang pumunta sa bukid.",
    "Mitabang si Peping sa pag-ayo sa atop sa ilang balay. || Peping helped fix the roof of their house. || Tumulong si Peping sa pag-aayos ng bubong ng kanilang bahay."
  ]],
  [402, [
    "Gidibuho niya ang matahom nga baybayon sa Cebu. || She drew the beautiful coastline of Cebu. || Iginuhit niya ang magandang dalampasigan ng Cebu.",
    "Nindot kaayo ang hulagway nga gidibuho sa batan-ong pintor. || The picture drawn by the young artist is very beautiful. || Napakaganda ng larawang iginuhit ng batang pintor."
  ]],
  [431, [
    "Dato kaayo ang panitikan sa mga Pilipino. || Filipino literature is very rich. || Napakayaman ng panitikan ng mga Pilipino.",
    "Nagtuon sila og kasaysayan ug panitikan sa unibersidad. || They studied history and literature at the university. || Nag-aral sila ng kasaysayan at panitikan sa unibersidad."
  ]],
  [462, [
    "Ang pulong nga 'balay' usa ka pananglitan sa pungan. || The word 'balay' is an example of a noun. || Ang salitang 'balay' ay isang halimbawa ng pangngalan.",
    "Gipasabot sa libro kon unsa ang pungan sa gramatika. || The book explained what a noun is in grammar. || Ipinaliwanag ng libro kung ano ang pangngalan sa gramatika."
  ]],
  [471, [
    "Ang punglihok nagpakita og aksyon o buhat sa pahayag. || A verb shows an action or deed in a sentence. || Ang pandiwa ay nagpapakita ng kilos o gawa sa pangungusap.",
    "Pangitaa ang punglihok niini nga pahayag. || Find the verb in this sentence. || Hanapin ang pandiwa sa pangungusap na ito."
  ]],
  [480, [
    "Susiha og maayo ang imong panitik sa dili pa ipasa ang papel. || Check your spelling carefully before submitting the paper. || Suriin nang mabuti ang iyong baybay bago ipasa ang papel.",
    "Mahinungdanon ang saktong panitik sa pagsulat og pormal nga sulat. || Correct spelling is important when writing a formal letter. || Mahalaga ang tamang baybay sa pagsulat ng pormal na liham."
  ]],
  [572, [
    "Gihugasan niya ang iyang kamot didto sa banyu. || He washed his hands over in the bathroom. || Naghugas siya ng kamay doon sa banyo.",
    "Limpyo ug humot kaayo ang ilang banyu. || Their bathroom is very clean and fresh-smelling. || Napakalinis at napakabango ng kanilang banyo."
  ]],
  [591, [
    "Maayo na kaayo mosulti og Binisaya ang iyang amigo nga amboy. || His Filipino-American friend speaks Cebuano very well now. || Napakahusay nang magsalita ng Bisaya ng kanyang kaibigang Fil-Am.",
    "Bisita sa pista ang ilang ig-agaw nga amboy gikan sa California. || Their Filipino-American cousin from California is visiting for the fiesta. || Bisita sa pista ang kanilang pinsang Fil-Am mula sa California."
  ]],
  [599, [
    "Ang mga letrang 'b', 'k', ug 'd' mga katingog sa alpabeto. || The letters 'b', 'k', and 'd' are consonants in the alphabet. || Ang mga letrang 'b', 'k', at 'd' ay mga katinig sa alpabeto.",
    "Gipraktis sa mga bata ang paglitok sa mga katingog. || The children practiced pronouncing the consonants. || Pinraktis ng mga bata ang pagbigkas ng mga katinig."
  ]],
  [650, [
    "Adunay lima ka patingog sa alpabetong Pilipino: a, e, i, o, ug u. || There are five vowels in the Filipino alphabet: a, e, i, o, and u. || May limang patinig sa alpabetong Pilipino: a, e, i, o, at u.",
    "Patingog ang una nga letra sa pulong nga 'adlaw'. || The first letter of the word 'adlaw' is a vowel. || Patinig ang unang letra ng salitang 'adlaw'."
  ]],
  [684, [
    "Nagdula og pogs ang mga bata sa gawas human sa klase. || The children played pogs outside after class. || Naglaro ng pogs ang mga bata sa labas pagkatapos ng klase.",
    "Daghan kaayo siyag koleksyon sa pogs sa bata pa siya. || He had a huge collection of pogs when he was a child. || Napakarami niyang koleksyon ng pogs noong bata pa siya."
  ]],
  [706, [
    "Nagtun-an mi sa batadila sa Binisaya aron sakto ang among mga pahayag. || We are studying Cebuano grammar so our sentences are correct. || Pinag-aaralan namin ang gramatika ng Bisaya upang tama ang aming mga pangungusap.",
    "Sayon ra masabtan ang batadila kon kanunay ka magbasa. || Grammar is easy to understand if you read regularly. || Madaling maunawaan ang gramatika kung lagi kang nagbabasa."
  ]],
  [741, [
    "Nagsulti og timori ang mga batan-on aron dili masabtan sa uban. || The teenagers spoke in playful code talk so others would not understand. || Nagsalita ng salitang pabalbal ang mga kabataan upang hindi maintindihan ng iba.",
    "Nakatawa si Lolo pagkadungog niya sa ilang timori. || Grandpa laughed when he heard their playful slang. || Natawa si Lolo nang marinig niya ang kanilang salitang pabalbal."
  ]],
  [759, [
    "Makausab sa kahulogan sa pulong ang usa ka iglalanggikit. || An affix can change the meaning of a word. || Maaaring baguhin ng isang panlapi ang kahulugan ng salita.",
    "Gihisgotan sa klase ang lainlaing matang sa iglalanggikit. || The class discussed the different types of affixes. || Tinalakay sa klase ang iba't ibang uri ng panlapi."
  ]],
  [799, [
    "Ang pulong nga 'nindot' usa ka pungway nga naghulagway sa butang. || The word 'nindot' is an adjective that describes something. || Ang salitang 'nindot' ay isang pang-uring naglalarawan ng bagay.",
    "Paggamit og haom nga pungway sa imong sugilanon. || Use an appropriate adjective in your story. || Gumamit ng angkop na pang-uri sa iyong kuwento."
  ]],
  [830, [
    "Lami kaayo ang lechon nga paresan og puso. || Roast pig is very delicious paired with hanging rice. || Napakasarap ng lechon kapag ipinares sa puso.",
    "Nagpalit siya og napulo ka puso didto sa merkado. || She bought ten pouches of hanging rice at the market. || Bumili siya ng sampung puso roon sa palengke."
  ]],
  [858, [
    "Nakadungog siya og 'tok, tok, tok' sa pultahan. || She heard a 'knock, knock, knock' at the door. || Nakarinig siya ng 'tok, tok, tok' sa pinto.",
    "Pagkahuman sa duha ka tok sa pultahan, misulod dayon ang bisita. || After two knocks on the door, the guest came right in. || Pagkatapos ng dalawang katok sa pinto, pumasok agad ang bisita."
  ]],
  [873, [
    "Napatik na sa mantalaan ang iyang mubong balak. || Her short poem has already been published in the newspaper. || Nailathala na sa pahayagan ang kanyang maikling tula.",
    "Nalipay ang tagsulat dihang napatik ang iyang unang libro. || The author was happy when his first book was printed. || Natuwa ang may-akda nang mailimbag ang kanyang unang libro."
  ]],
  [933, [
    "Naghimo og balay ang gamay nga kaka sa suok sa bintana. || The small spider built a web in the corner of the window. || Gumawa ng sapot ang maliit na gagamba sa sulok ng bintana.",
    "Nakita sa mga bata ang dakong kaka sa sanga sa kahoy. || The children saw a large spider on the tree branch. || Nakita ng mga bata ang malaking gagamba sa sanga ng puno."
  ]],
  [934, [
    "Gama sa lig-on nga nito ang ilang mga basket. || Their baskets are made of sturdy nito vine. || Gawa sa matibay na nito ang kanilang mga basket.",
    "Nindot kaayo ang mga plato nga hinimo gikan sa nito. || The woven plates made from nito vine are very pretty. || Napakaganda ng mga platong gawa sa nito."
  ]],
  [965, [
    "Ang 'mag-' usa ka komon nga unanggikit sa Binisaya. || 'Mag-' is a common prefix in Cebuano. || Ang 'mag-' ay isang karaniwang unlapi sa Bisaya.",
    "Idugang ang unanggikit sa sinugdanan sa gamot-pulong. || Add the prefix to the beginning of the root word. || Idagdag ang unlapi sa simula ng salitang-ugat."
  ]],
  [973, [
    "Pino ug puti kaayo ang bonbon sa maong baybayon. || The sand on that beach is very fine and white. || Napakapino at napakaputi ng buhangin sa dalampasigang iyon.",
    "Nagdula ang mga bata sa bonbon duol sa dagat. || The children played in the sand near the sea. || Naglaro ang mga bata sa buhangin malapit sa dagat."
  ]],
  [994, [
    "Pinangga kaayo ni Lola ang tanan niyang mga apo. || Grandma loves all her grandchildren very dearly. || Mahal na mahal ni Lola ang lahat ng kanyang mga apo.",
    "Gibati niya nga pinangga siya sa iyang pamilya. || She felt that she was deeply loved by her family. || Naramdaman niyang mahal na mahal siya ng kanyang pamilya."
  ]],
]);

// =============================================================================
// 3. SYSTEMIC CLEANUP FUNCTIONS (Mojibake, Underscores, Spacing, Stutters, TL Grammar)
// =============================================================================
function fixMojibake(str) {
  return str
    .replace(/ÔÔ/g, '"')
    .replace(/ÕÕ/g, '"')
    .replace(/[ÒÓ]/g, '"')
    .replace(/[ÕÔ]/g, "'")
    .replace(/Ã±/g, "ñ")
    .replace(/Ã‘/g, "Ñ")
    .replace(/Ã¡/g, "á")
    .replace(/Ã©/g, "é")
    .replace(/Ã­/g, "í")
    .replace(/Ã³/g, "ó")
    .replace(/Ãº/g, "ú")
    .replace(/Â /g, " ");
}

function fixUnderscores(str) {
  if (!str.includes("_")) return str;
  return str
    .replace(/nagbubulag_bulagan/g, "nagbubulag-bulagan")
    .replace(/COVID_-19/g, "COVID-19")
    .replace(/__+/g, "")
    .replace(/([A-Za-zÀ-ÿ])_([A-Za-zÀ-ÿ])/g, "$1$2")
    .replace(/([A-Za-zÀ-ÿ])_([A-Za-zÀ-ÿ])/g, "$1$2") // run twice for ka_ni_lang / ma_l_akas / eko_no_miya
    .replace(/([A-Za-zÀ-ÿ])_(?=[\s.,!?;:)\]]|$)/g, "$1")
    .replace(/(^|[\s(\[])_(?=[A-Za-zÀ-ÿ])/g, "$1");
}

function fixStutters(str) {
  return str
    .replace(/\bMarine\s+Marine\s+Marine\b/g, "Marine")
    .replace(/\b(nga|ang|niya|mga|mahatagan|Hispanic|labor|katutubong)\s+\1\b/gi, "$1")
    .replace(/\bsa\s+ang\b/gi, (m, offset, full) => {
      // keep valid Cebuano "ang sa Dios" etc., only fix "sa ang" in obvious stutter
      return "sa";
    });
}

function fixPunctuationAndSpacing(str) {
  let out = str
    .replace(/\s+([.,!?;:])/g, "$1")
    .replace(/,([A-Za-zÀ-ÿ])/g, ", $1")
    .replace(/\s{2,}/g, " ")
    .trim();
  return out;
}

function balanceQuotesInSegment(seg) {
  let s = seg.trim();
  // Convert stray backticks used as quotes in Bible verses (`Maayo ang daan.`) to single quotes
  s = s.replace(/`([^`]+)`/g, "'$1'");
  const dqCount = (s.match(/"/g) || []).length;
  if (dqCount % 2 === 1) {
    // Strip a stray single unmatched quote at the very start or very end first
    if (s.startsWith('"') && !s.endsWith('"')) {
      s = s.slice(1).trim();
    } else if (s.endsWith('"') && !s.startsWith('"')) {
      s = s.slice(0, -1).trim();
    } else if (dqCount === 1) {
      // Single stray quote inside a fragmented Bible quote (e.g., `miingon kanila, "Panglakaw...`) -> remove the unclosed quote
      s = s.replace('"', "").replace(/\s{2,}/g, " ").trim();
    }
  }
  return s;
}

function fixTagalogGrammarAndOrthography(tl) {
  let out = tl;
  // Exact Tagalog adverbial ng -> nang fixes verified by audit
  out = out
    .replace(/\b(Umiyak|umiyak)\s+ng\s+malakas\b/g, "$1 nang malakas")
    .replace(/\bng\s+dalawang\s+beses\b/g, "nang dalawang beses")
    .replace(/\bng\s+maraming\s+beses\b/g, "nang maraming beses")
    .replace(/\bgawin\s+ng\s+buong\s+puso\b/gi, "gawin nang buong puso")
    .replace(/\bmaipatutupad\s+ng\s+tama\b/gi, "maipatupad nang tama")
    .replace(/\bnagamit\s+ng\s+tama\b/gi, "nagamit nang tama")
    .replace(/\bmagagawa\s+iyan\s+ng\s+walang\b/gi, "magagawa iyan nang walang")
    .replace(/\bng\s+husto\b/gi, "nang husto")
    .replace(/\bng\s+dahan-dahan\b/gi, "nang dahan-dahan")
    .replace(/\bng\s+paulit-ulit\b/gi, "nang paulit-ulit")
    .replace(/\bng\s+sabay-sabay\b/gi, "nang sabay-sabay")
    .replace(/\bng\s+lubusan\b/gi, "nang lubusan")
    .replace(/\bng\s+tuluyan\b/gi, "nang tuluyan")
    // Text-speak & informal spelling standardization in Tagalog
    .replace(/\blalu na\b/g, "lalo na")
    .replace(/\bLalu na\b/g, "Lalo na")
    .replace(/\bnalang\b/g, "na lang")
    .replace(/\bNalang\b/g, "Na lang")
    .replace(/\bparin\b/g, "pa rin")
    .replace(/\bParin\b/g, "Pa rin")
    .replace(/\bsya\b/g, "siya")
    .replace(/\bSya\b/g, "Siya")
    .replace(/\bnya\b/g, "niya")
    .replace(/\bsayo\b/g, "sa iyo")
    .replace(/\bsakin\b/g, "sa akin")
    .replace(/\bkase\b/g, "kasi")
    .replace(/\bKase\b/g, "Kasi")
    .replace(/\bdiba\b/g, "'di ba")
    .replace(/\bDiba\b/g, "'Di ba")
    .replace(/\bmeron\b/g, "mayroon")
    .replace(/\bMeron\b/g, "Mayroon")
    .replace(/\bnung\b/g, "noong")
    .replace(/\bNung\b/g, "Noong")
    .replace(/\bnu'ng\b/g, "noong")
    .replace(/\bNu'ng\b/g, "Noong")
    .replace(/\bpagtratrabaho\b/g, "pagtatrabaho")
    .replace(/\bdisisyon\b/g, "desisyon")
    .replace(/\bkadahilang\b/g, "kadahilanang");
  return out;
}

function fixCebuanoOrthography(ceb) {
  let out = ceb;
  out = out
    .replace(/\blng\b/g, "lang")
    .replace(/\bdesiyon\b/g, "desisyon")
    .replace(/\btibuuk\b/g, "tibuok")
    .replace(/\bTibuuk\b/g, "Tibuok")
    .replace(/\bsubra\b/g, "sobra")
    .replace(/\bpurtahan\b/g, "pultahan");
  return out;
}

// =============================================================================
// 4. APPLY ALL FIXES
// =============================================================================
const stats = {
  exactReplaced: 0,
  rankOverridden: 0,
  mojibakeFixed: 0,
  underscoreFixed: 0,
  stutterFixed: 0,
  quoteBalanced: 0,
  tlGrammarFixed: 0,
  cebOrthoFixed: 0,
  punctFixed: 0,
  otherWithValidRemoved: 0,
  totalSlotsModified: 0,
};

function isTranslated(s) {
  return Boolean(s && (s.includes(" || ") || s.includes(" — ") || /\(TL:\s*/.test(s)));
}

for (const row of data) {
  const rank = row[0];

  // Apply rank-specific overrides first (NSFW & Top-1000 raw-corpus words)
  if (RANK_SENTENCE_OVERRIDES.has(rank)) {
    const newSents = RANK_SENTENCE_OVERRIDES.get(rank);
    row[6] = newSents[0] || "";
    row[7] = newSents[1] || "";
    row[8] = newSents[2] || "";
    stats.rankOverridden++;
    continue;
  }

  for (let i = 6; i <= 8; i++) {
    let s = row[i];
    if (!s || typeof s !== "string") continue;
    const orig = s;

    // Step 1: Exact match lookup
    if (EXACT_MAP.has(s)) {
      s = EXACT_MAP.get(s);
      stats.exactReplaced++;
    } else {
      // Step 2: Systemic repairs
      let cur = s;

      const afterMoji = fixMojibake(cur);
      if (afterMoji !== cur) { stats.mojibakeFixed++; cur = afterMoji; }

      const afterUnder = fixUnderscores(cur);
      if (afterUnder !== cur) { stats.underscoreFixed++; cur = afterUnder; }

      // Check exact map again after mojibake/underscore cleanup
      if (EXACT_MAP.has(cur)) {
        cur = EXACT_MAP.get(cur);
        stats.exactReplaced++;
      } else if (cur.includes(" || ")) {
        const parts = cur.split(" || ").map(p => fixPunctuationAndSpacing(p));
        cur = parts.join(" || ");
      } else if (/\(TL:\s*/.test(cur)) {
        const idx = cur.indexOf("(TL:");
        let ceb = cur.slice(0, idx).trim();
        let tl = cur.slice(idx + 4).replace(/\)\s*$/, "").trim();

        const cebStut = fixStutters(ceb);
        const tlStut = fixStutters(tl);
        if (cebStut !== ceb || tlStut !== tl) { stats.stutterFixed++; ceb = cebStut; tl = tlStut; }

        const cebOrtho = fixCebuanoOrthography(ceb);
        if (cebOrtho !== ceb) { stats.cebOrthoFixed++; ceb = cebOrtho; }

        const tlGram = fixTagalogGrammarAndOrthography(tl);
        if (tlGram !== tl) { stats.tlGrammarFixed++; tl = tlGram; }

        const cebQ = balanceQuotesInSegment(ceb);
        const tlQ = balanceQuotesInSegment(tl);
        if (cebQ !== ceb || tlQ !== tl) { stats.quoteBalanced++; ceb = cebQ; tl = tlQ; }

        const cebP = fixPunctuationAndSpacing(ceb);
        const tlP = fixPunctuationAndSpacing(tl);
        if (cebP !== ceb || tlP !== tl) { stats.punctFixed++; ceb = cebP; tl = tlP; }

        // Ensure trailing punctuation if TL lost closing paren or ended in weird colon from Bible snippet
        if (tl.endsWith(":") && !ceb.endsWith(":")) {
          tl = tl.slice(0, -1) + ".";
        }
        cur = `${ceb} (TL: ${tl})`;
      } else if (cur.includes(" — ")) {
        const idx = cur.indexOf(" — ");
        let ceb = fixPunctuationAndSpacing(cur.slice(0, idx));
        let en = fixPunctuationAndSpacing(cur.slice(idx + 3));
        cur = `${ceb} — ${en}`;
      } else {
        // Untranslated `other`
        cur = fixPunctuationAndSpacing(fixStutters(cur));
      }
      s = cur;
    }

    if (s !== orig) {
      row[i] = s;
      stats.totalSlotsModified++;
    }
  }

  // Remove truncated raw-corpus `other` slots when the word ALREADY has valid translated sentences!
  const slots = [row[6], row[7], row[8]].filter(Boolean);
  const validSlots = slots.filter(isTranslated);
  if (validSlots.length > 0 && validSlots.length < slots.length) {
    stats.otherWithValidRemoved += (slots.length - validSlots.length);
    row[6] = validSlots[0] || "";
    row[7] = validSlots[1] || "";
    row[8] = validSlots[2] || "";
  }
}

console.log("=== FIX SUMMARY ===");
console.log(stats);

// Re-compress and save back into public/index.html
const gzB64 = zlib.gzipSync(Buffer.from(JSON.stringify(data), "utf8"), { level: 9 }).toString("base64");
const newHtml = html.replace(/const VOCAB_GZ_B64 = "[^"]+"/, `const VOCAB_GZ_B64 = "${gzB64}"`);
if (newHtml === html) {
  console.error("ERROR: HTML did not change!");
  process.exit(1);
}
fs.writeFileSync(INDEX_PATH, newHtml, "utf8");
console.log("Updated public/index.html VOCAB_GZ_B64 successfully! New b64 length:", gzB64.length);
