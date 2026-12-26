// 103 everyday Cebuano words (Part A: Daily Expressions, Time, Food & Kitchen, Home & Clothing)
// Each entry: [word, posEn, tl, [ [ceb, en, tl], [ceb, en, tl], [ceb, en, tl] ]]
export const EXTRA_WORDS_A = [
  // Everyday Expressions, Colloquialisms & Time (22)
  ["lagi", "(part) indeed, yes, really (emphatic confirmation)", "nga / oo nga", [
    ["Lami lagi kaayo ang imong giluto!", "What you cooked really is delicious!", "Masarap nga talaga ang niluto mo!"],
    ["Tinuod lagi nga moabot siya ugma.", "It is indeed true that she will arrive tomorrow.", "Totoo nga na darating siya bukas."],
    ["Init lagi kaayo ang panahon karong adlawa.", "The weather really is very hot today.", "Mainit nga talaga ang panahon ngayong araw."],
  ]],
  ["simbako", "(intj) God forbid, knock on wood", "huwag naman sana", [
    ["Simbako, ayaw unta og kakusog ang bagyo.", "God forbid, may the storm not grow stronger.", "Huwag naman sana lumakas ang bagyo."],
    ["Mag-amping ka sa pagmaneho aron simbako walay disgrasya.", "Drive carefully so that, God forbid, there is no accident.", "Mag-ingat ka sa pagmamaneho upang huwag naman sanang maaksidente."],
    ["Simbako kon masakit siya sa dili pa ang biyahe.", "God forbid she gets sick before the trip.", "Huwag naman sana siyang magkasakit bago ang biyahe."],
  ]],
  ["buyag", "(intj) praise/blessing to ward off the evil eye", "pwera usog", [
    ["Buyag, tambok ug himsog kaayo ang imong bata!", "Blessings, your baby is so chubby and healthy!", "Pwera usog, mataba at malusog ang anak mo!"],
    ["Buyag, paspas kaayo siya makakat-on sa eskwelahan.", "Blessings, she learns so quickly at school.", "Pwera usog, ang bilis niyang matuto sa paaralan."],
    ["Nindot kaayo ang tubo sa imong mga tanom, buyag!", "Your plants are growing so nicely, blessings!", "Ang ganda ng tubo ng mga halaman mo, pwera usog!"],
  ]],
  ["intawn", "(intj/part) poor thing, please, oh dear (compassion/plea)", "naman / kawawa naman", [
    ["Tabangi intawn ang tigulang sa pagtabok sa dalan.", "Please help the elderly person cross the street.", "Tulungan mo naman ang matanda sa pagtawid sa kalsada."],
    ["Gikapoy intawn kaayo siya human sa tibuok adlaw nga trabaho.", "Poor thing, he is so tired after a full day of work.", "Kawawa naman, pagod na pagod siya pagkatapos ng buong araw na trabaho."],
    ["Ayaw intawn siya kasab-i kay gamay pa siya.", "Please do not scold him since he is still little.", "Huwag mo naman siyang pagalitan dahil maliit pa siya."],
  ]],
  ["pasensya", "(n/intj) patience; excuse me, sorry", "pasensya / paumanhin", [
    ["Pasensya na gyud sa akong pagkaulahi karon.", "I am truly sorry for being late today.", "Pasensya na talaga sa pagkahuli ko ngayon."],
    ["Kinahanglan og taas nga pasensya sa pagtudlo sa mga bata.", "Teaching children requires a lot of patience.", "Kailangan ng mahabang pasensya sa pagtuturo sa mga bata."],
    ["Pasensya, pwede ba ko mangutana kon asa ang merkado?", "Excuse me, may I ask where the market is?", "Pasensya na, maaari ba akong magtanong kung nasaan ang palengke?"],
  ]],
  ["kadyot", "(adv/n) just a moment, briefly, a short while", "sandali lang / saglit", [
    ["Huwat kadyot kay kuhaon lang nako ang akong bag.", "Wait a moment while I just grab my bag.", "Maghintay ka sandali at kukunin ko lang ang bag ko."],
    ["Mopahuway ko og kadyot sa dili pa magluto.", "I will rest briefly before cooking.", "Magpapahinga ako nang saglit bago magluto."],
    ["Kadyot ra gyud ang among panagkita sa mall.", "Our meeting at the mall was really brief.", "Saglit lang talaga ang pagkikita namin sa mall."],
  ]],
  ["kaganina", "(adv) earlier, a while ago", "kanina", [
    ["Nianhi siya sa balay kaganina sa buntag.", "He came by the house earlier this morning.", "Pumunta siya sa bahay kaninang umaga."],
    ["Nikaon na ko og pamahaw kaganina.", "I already ate breakfast earlier.", "Kumain na ako ng almusal kanina."],
    ["Nag-ulan og kusog kaganina apan nihunong na karon.", "It rained hard a while ago, but it has stopped now.", "Umulan nang malakas kanina ngunit tumigil na ngayon."],
  ]],
  ["ganina", "(adv) earlier today, just a while ago (colloquial)", "kanina", [
    ["Ganina pa ko naghuwat nimo diri sa kanto.", "I have been waiting for you here at the corner since earlier.", "Kanina pa ako naghihintay sa iyo rito sa kanto."],
    ["Nakita nako si Marco ganina sa tindahan.", "I saw Marco earlier at the store.", "Nakita ko si Marco kanina sa tindahan."],
    ["Nalingaw mi ganina sa pagtan-aw sa sine.", "We had fun earlier watching the movie.", "Nag-enjoy kami kanina sa panonood ng sine."],
  ]],
  ["kilumkilom", "(n) dusk, twilight", "takipsilim", [
    ["Mouli na ta kay kilumkilom na ug ngitngit na ang dalan.", "Let us go home because it is already dusk and the road is getting dark.", "Umuwi na tayo dahil takipsilim na at dumidilim na ang daan."],
    ["Nindot tan-awon ang langit inig kilumkilom sa baybayon.", "The sky looks lovely at dusk by the beach.", "Magandang pagmasdan ang langit tuwing takipsilim sa dalampasigan."],
    ["Gisiga niya ang suga sa gawas pag-abot sa kilumkilom.", "She turned on the outdoor light when twilight arrived.", "Binuksan niya ang ilaw sa labas pagdating ng takipsilim."],
  ]],
  ["hinay-hinay", "(adv) slowly, gently, little by little", "dahan-dahan", [
    ["Paglakaw og hinay-hinay kay dangog ang salog.", "Walk slowly because the floor is slippery.", "Maglakad nang dahan-dahan dahil madulas ang sahig."],
    ["Hinay-hinay lang sa pagkaon kay init pa ang sabaw.", "Eat slowly because the soup is still hot.", "Dahan-dahan lang sa pagkain dahil mainit pa ang sabaw."],
    ["Hinay-hinay nga naayo ang iyang samad.", "His wound healed little by little.", "Dahan-dahang gumaling ang kanyang sugat."],
  ]],
  ["dalion", "(v) to hurry up, rush, do quickly", "madaliin / bilisan", [
    ["Ayaw dalion ang trabaho aron walay sayop.", "Do not rush the work so there are no mistakes.", "Huwag madaliin ang trabaho upang walang mali."],
    ["Dalion nato pag-andam kay hapit na molarga ang bus.", "Let us hurry and get ready because the bus is about to leave.", "Bilisan nating maghanda dahil malapit nang umalis ang bus."],
    ["Kinahanglan dalion ang pagpadala sa importante nga sulat.", "Sending the important letter needs to be done quickly.", "Kailangang bilisan ang pagpapadala ng mahalagang sulat."],
  ]],
  ["talagsa", "(adv) rarely, seldom", "bihira / madalang", [
    ["Talagsa ra siya mokaon sa gawas kay magluto siya sa balay.", "She rarely eats out because she cooks at home.", "Bihira lang siyang kumain sa labas dahil nagluluto siya sa bahay."],
    ["Talagsa ra kaayo moulan dinhi panahon sa ting-init.", "It very seldom rains here during summer.", "Napakabihira umulan dito tuwing tag-init."],
    ["Talagsa na lang mi magkita sukad nibalhin siya sa layo.", "We seldom see each other since he moved far away.", "Bihira na lang kami magkita mula nang lumipat siya sa malayo."],
  ]],
  ["panagsa", "(adv) occasionally, once in a while", "paminsan-minsan", [
    ["Panagsa ra ko moinom og kape inig gabii.", "I only drink coffee at night once in a while.", "Paminsan-minsan lang ako umiinom ng kape sa gabi."],
    ["Mobisita siya sa iyang probinsya panagsa.", "He visits his province occasionally.", "Bumibisita siya sa kanyang probinsya paminsan-minsan."],
    ["Maayo ang magpahuway sa bukid panagsa.", "It is good to relax in the mountains once in a while.", "Mabuting magpahinga sa bundok paminsan-minsan."],
  ]],
  ["tagpila", "(pron/adv) how much each (price per item)", "magkano isa / tig-magkano", [
    ["Tagpila ang usa ka kilo nga mangga?", "How much is one kilogram of mangoes?", "Magkano ang isang kilo ng mangga?"],
    ["Nangutana siya kon tagpila ang bag-ong sapatos.", "He asked how much the new shoes cost.", "Nagtanong siya kung magkano ang bagong sapatos."],
    ["Tagpila man ning preskong saging, Manang?", "How much are these fresh bananas, ma'am?", "Magkano po itong sariwang saging, Ate?"],
  ]],
  ["halos", "(adv) almost, nearly", "halos", [
    ["Halos nahuman na namo ang tibuok proyekto.", "We have almost finished the entire project.", "Halos natapos na namin ang buong proyekto."],
    ["Halos tanan nga estudyante nakaapil sa programa.", "Nearly all the students joined the program.", "Halos lahat ng estudyante ay nakasali sa programa."],
    ["Halos usa ka oras mi naghuwat sa terminal.", "We waited at the terminal for almost an hour.", "Halos isang oras kaming naghintay sa terminal."],
  ]],
  ["bawal", "(adj/v) forbidden, prohibited, not allowed", "bawal", [
    ["Bawal ang pagpanigarilyo sulod sa ospital.", "Smoking is forbidden inside the hospital.", "Bawal ang paninigarilyo sa loob ng ospital."],
    ["Bawal mosulod dinhi kon walay ID.", "It is not allowed to enter here without an ID.", "Bawal pumasok dito kung walang ID."],
    ["Gisultihan mi nga bawal ang saba sa librarya.", "We were told that noise is prohibited in the library.", "Sinabihan kaming bawal ang maingay sa aklatan."],
  ]],
  ["tsada", "(adj) nice, cool, awesome, pleasant (Visayan)", "maganda / astig", [
    ["Tsada kaayo ang bag-ong parke duol sa dagat.", "The new park near the sea is really nice.", "Ang ganda talaga ng bagong parke malapit sa dagat."],
    ["Tsada paminawon ang iyang tingog kon mokanta siya.", "Her voice sounds awesome when she sings.", "Ang sarap pakinggan ng boses niya kapag kumakanta siya."],
    ["Tsada ang panahon karon para magpiknik.", "The weather is lovely today for a picnic.", "Maganda ang panahon ngayon para magpiknik."],
  ]],
  ["ayos", "(adj/intj) fine, okay, all good, well-arranged", "ayos", [
    ["Ayos ra ko, salamat sa imong pagpangutana.", "I am doing fine, thank you for asking.", "Ayos lang ako, salamat sa pagtatanong mo."],
    ["Ayos kaayo ang pagkahikay sa mga lingkoranan.", "The chairs are arranged very neatly.", "Ayos na ayos ang pagkakaayos ng mga upuan."],
    ["Ayos! Magkita ta ugma sa alas diyes.", "Great! Let us meet tomorrow at ten o'clock.", "Ayos! Magkita tayo bukas nang alas diyes."],
  ]],
  ["pasagdi", "(v) leave it alone, let it be, ignore it", "hayaan mo na / pabayaan", [
    ["Pasagdi lang ang ulan kay mohunong ra na unya.", "Just leave the rain be because it will stop later.", "Hayaan mo na lang ang ulan dahil titigil din iyan mamaya."],
    ["Pasagdi sila kon dili sila ganahan maminaw.", "Let them be if they do not want to listen.", "Hayaan mo na sila kung ayaw nilang makinig."],
    ["Ayaw kabalaka, pasagdi na lang ang gamay nga sayop.", "Do not worry, just ignore the small mistake.", "Huwag kang mag-alala, hayaan mo na lang ang maliit na pagkakamali."],
  ]],
  ["tinuoray", "(adv/adj) genuinely, sincerely, for real", "totoong-totoo / taos-puso", [
    ["Tinuoray ko nga nagpasalamat sa imong tabang.", "I sincerely thank you for your help.", "Taos-puso akong nagpapasalamat sa tulong mo."],
    ["Tinuoray siya nga naningkamot alang sa iyang pamilya.", "He is genuinely working hard for his family.", "Totoong nagsisikap siya para sa kanyang pamilya."],
    ["Tinuoray ba nga mobalhin na mo sa Cebu?", "Are you really moving to Cebu for good?", "Totoo ba talagang lilipat na kayo sa Cebu?"],
  ]],
  ["swerte", "(n/adj) luck, good fortune; lucky", "swerte", [
    ["Swerte kaayo ta kay nakalingkod dayon ta sa bus.", "We are very lucky because we got seats on the bus right away.", "Napakaswerte natin dahil nakaupo agad tayo sa bus."],
    ["Nagdala kuno og swerte ang maayong buhat.", "Good deeds are said to bring good fortune.", "Nagdadala raw ng swerte ang mabuting gawa."],
    ["Swerte siya nga naa siyay matinabangon nga mga higala.", "She is lucky to have helpful friends.", "Swerte siya na mayroon siyang matulunging mga kaibigan."],
  ]],
  ["dimalas", "(n/adj) bad luck, misfortune; unlucky", "malas", [
    ["Dimalas kaayo kay nakalimtan nako ang payong samtang nag-ulan.", "How unlucky that I forgot my umbrella while it is raining.", "Ang malas dahil nakalimutan ko ang payong habang umuulan."],
    ["Ayaw tuo sa dimalas; paningkamot lang gyud.", "Do not believe in bad luck; just keep trying hard.", "Huwag maniwala sa malas; magsikap ka lang talaga."],
    ["Dimalas ang iyang adlaw kay nawala ang iyang yawe.", "His day was unlucky because he lost his key.", "Malas ang araw niya dahil nawala ang kanyang susi."],
  ]],

  // Food, Drinks & Kitchen (41)
  ["meryenda", "(n) snack, afternoon snack", "meryenda", [
    ["Nag-andam si Nanay og saging ug kape para meryenda.", "Mom prepared bananas and coffee for snack.", "Naghanda si Nanay ng saging at kape para sa meryenda."],
    ["Unsa man ang atong meryenda karong hapon?", "What is our snack this afternoon?", "Ano ang meryenda natin ngayong hapon?"],
    ["Gipalit niya og bingka ang iyang mga kauban sa meryenda.", "She bought rice cakes for her coworkers at snack time.", "Binilhan niya ng bibingka ang kanyang mga kasamahan sa meryenda."],
  ]],
  ["pinya", "(n) pineapple", "pinya", [
    ["Tam-is kaayo ang hinog nga pinya gikan sa Bukidnon.", "The ripe pineapple from Bukidnon is very sweet.", "Napakatamis ng hinog na pinya mula sa Bukidnon."],
    ["Naghiwa siya og pinya para sa among panghimagas.", "She sliced pineapple for our dessert.", "Naghiwa siya ng pinya para sa aming panghimagas."],
    ["Ganahan ko moinom og bugnaw nga dyus sa pinya.", "I like drinking cold pineapple juice.", "Gusto kong uminom ng malamig na katas ng pinya."],
  ]],
  ["kalamansi", "(n) calamansi, Philippine lime", "kalamansi", [
    ["Pugai og kalamansi ang imong pansit aron mas lami.", "Squeeze calamansi on your noodles so it tastes better.", "Pigaan mo ng kalamansi ang pansit mo para mas masarap."],
    ["Init nga tubig nga may kalamansi ang maayo sa ubo.", "Warm water with calamansi is good for a cough.", "Maligamgam na tubig na may kalamansi ang mabuti sa ubo."],
    ["Daghan og bunga ang among tanom nga kalamansi sa luyo.", "Our calamansi plant in the back has lots of fruit.", "Maraming bunga ang aming tanim na kalamansi sa likod."],
  ]],
  ["ahos", "(n) garlic", "bawang", [
    ["Gisaha una ang ahos ug sibuyas sa mantika.", "Sauté the garlic and onion in oil first.", "Igisa muna ang bawang at sibuyas sa mantika."],
    ["Humot kaayo ang sinangag nga kan-on nga daghan og ahos.", "Fried rice with plenty of garlic smells wonderful.", "Napakabango ng sinangag na kanin na maraming bawang."],
    ["Nipalit ko og duha ka ulo nga ahos sa merkado.", "I bought two bulbs of garlic at the market.", "Bumili ako ng dalawang ulo ng bawang sa palengke."],
  ]],
  ["luya", "(n) ginger", "luya", [
    ["Butangi og luya ang tinola aron mawala ang langsa.", "Add ginger to the tinola soup to remove any fishy smell.", "Lagyan mo ng luya ang tinola para mawala ang lansa."],
    ["Nagpabukal siya og salabat nga hinimo sa preskong luya.", "She boiled ginger tea made from fresh ginger.", "Nagpakulo siya ng salabat na gawa sa sariwang luya."],
    ["Maayo ang luya para sa sakit sa tutunlan.", "Ginger is good for a sore throat.", "Mabuti ang luya para sa masakit na lalamunan."],
  ]],
  ["talong", "(n) eggplant", "talong", [
    ["Lami kaayo ang torta nga talong sa pamahaw.", "Eggplant omelet is very delicious for breakfast.", "Napakasarap ng tortang talong sa almusal."],
    ["Nagsugba sila og talong sa nataran.", "They grilled eggplants in the yard.", "Nag-ihaw sila ng talong sa bakuran."],
    ["Presko ang mga talong nga gibaligya sa tindahan.", "The eggplants sold at the store are fresh.", "Sariwa ang mga talong na ibinebenta sa tindahan."],
  ]],
  ["kalabasa", "(n) squash, pumpkin", "kalabasa", [
    ["Maayo sa mata ang pagkaon og kalabasa.", "Eating squash is good for the eyes.", "Mabuti sa mata ang pagkain ng kalabasa."],
    ["Nagluto si Lola og utan nga may kalabasa ug malunggay.", "Grandma cooked vegetable soup with squash and moringa.", "Nagluto si Lola ng gulay na may kalabasa at malunggay."],
    ["Tam-is ug humok ang linung-ag nga kalabasa.", "The boiled squash is sweet and tender.", "Matamis at malambot ang nilagang kalabasa."],
  ]],
  ["kangkong", "(n) water spinach", "kangkong", [
    ["Adobong kangkong ang among sud-an sa paniudto.", "Adobo water spinach is our viand for lunch.", "Adobong kangkong ang ulam namin sa tanghalian."],
    ["Gihugasan niya og maayo ang kangkong sa dili pa giluto.", "She washed the water spinach thoroughly before cooking.", "Hinugasan niya nang mabuti ang kangkong bago niluto."],
    ["Barato ug sustansyado kaayo ang kangkong.", "Water spinach is inexpensive and very nutritious.", "Mura at napakasustansya ng kangkong."],
  ]],
  ["patatas", "(n) potato", "patatas", [
    ["Gipanitan niya ang mga patatas para sa nilaga.", "She peeled the potatoes for the stew.", "Binalatan niya ang mga patatas para sa nilaga."],
    ["Ganahan ang mga bata sa piniritong patatas.", "The children love fried potatoes.", "Gusto ng mga bata ang pritong patatas."],
    ["Butangi og patatas ug karot ang karne.", "Add potatoes and carrots to the meat.", "Lagyan mo ng patatas at karot ang karne."],
  ]],
  ["karot", "(n) carrot", "karot", [
    ["Gihiwa niya og gagmay ang karot para sa pansit.", "She sliced the carrots finely for the noodles.", "Hiniwa niya nang maliliit ang karot para sa pansit."],
    ["Kagumkom ug presko ang karot sa salad.", "The carrots in the salad are crunchy and fresh.", "Malutong at sariwa ang karot sa salad."],
    ["Nipalit si Tatay og usa ka kilo nga karot.", "Dad bought one kilo of carrots.", "Bumili si Tatay ng isang kilo ng karot."],
  ]],
  ["repolyo", "(n) cabbage", "repolyo", [
    ["Lami ang ginisang repolyo nga may sardinas.", "Sautéed cabbage with sardines is tasty.", "Masarap ang ginisang repolyo na may sardinas."],
    ["Gihugasan niya ang matag dahon sa repolyo.", "She washed every leaf of the cabbage.", "Hinugasan niya ang bawat dahon ng repolyo."],
    ["Nagdugang siya og repolyo sa sabaw sa baka.", "He added cabbage to the beef soup.", "Nagdagdag siya ng repolyo sa sabaw ng baka."],
  ]],
  ["sili", "(n) chili pepper", "sili", [
    ["Ayaw daghana ang sili kay halang kaayo.", "Do not put too much chili because it is very spicy.", "Huwag mong damihan ang sili dahil napakaanghang."],
    ["Ganahan si Kuya og sawsawan nga may toyo ug sili.", "Older brother likes dipping sauce with soy sauce and chili.", "Gusto ni Kuya ng sawsawan na may toyo at sili."],
    ["Namunga na ang among tanom nga sili sa kaang.", "Our chili plant in the pot is bearing fruit now.", "Namumunga na ang tanim naming sili sa paso."],
  ]],
  ["asukar", "(n) sugar", "asukal", [
    ["Usa ra ka kutsarita nga asukar ang ibutang sa akong kape.", "Put only one teaspoon of sugar in my coffee.", "Isang kutsaritang asukal lang ang ilagay sa kape ko."],
    ["Nahutdan na ta og asukar sa kusina.", "We have run out of sugar in the kitchen.", "Naubusan na tayo ng asukal sa kusina."],
    ["Dili maayo ang sobra ka daghan nga asukar.", "Too much sugar is not healthy.", "Hindi mabuti ang sobrang daming asukal."],
  ]],
  ["suka", "(n) vinegar", "suka", [
    ["Isawsaw ang sinugbang isda sa suka nga may sili.", "Dip the grilled fish in vinegar with chili.", "Isawsaw ang inihaw na isda sa sukang may sili."],
    ["Aslom ug humot ang natural nga suka sa lubi.", "Natural coconut vinegar is sour and fragrant.", "Maasim at mabango ang natural na sukang niyog."],
    ["Kinahanglan og suka ug toyo sa pagluto og adobo.", "Cooking adobo requires vinegar and soy sauce.", "Kailangan ng suka at toyo sa pagluluto ng adobo."],
  ]],
  ["toyo", "(n) soy sauce", "toyo", [
    ["Palihog itunol ang botelya sa toyo.", "Please pass the bottle of soy sauce.", "Pakiaabot ang bote ng toyo."],
    ["Gisagol niya ang toyo ug kalamansi para sa sawsawan.", "She mixed soy sauce and calamansi for the dip.", "Hinalo niya ang toyo at kalamansi para sa sawsawan."],
    ["Gamay ra nga toyo ang gibutang niya aron dili parat.", "He added only a little soy sauce so it would not be salty.", "Kaunting toyo lang ang inilagay niya para hindi maalat."],
  ]],
  ["patis", "(n) fish sauce", "patis", [
    ["Ang patis makapadugang og lami sa sabaw.", "Fish sauce adds extra flavor to soup.", "Nakadaragdag ng sarap sa sabaw ang patis."],
    ["Patan-awa kon naa pay patis sa aparador.", "Check if there is still fish sauce in the cupboard.", "Tingnan mo kung may patis pa sa paminggalan."],
    ["Nagbutang siya og gamay nga patis sa tinola.", "She put a little fish sauce in the tinola.", "Naglagay siya ng kaunting patis sa tinola."],
  ]],
  ["mantika", "(n) cooking oil", "mantika", [
    ["Painita una ang mantika sa kawali sa dili pa magprito.", "Heat the cooking oil in the pan first before frying.", "Painitin muna ang mantika sa kawali bago magprito."],
    ["Nipalit ko og usa ka litro nga mantika sa tindahan.", "I bought one liter of cooking oil at the store.", "Bumili ako ng isang litrong mantika sa tindahan."],
    ["Pahiri ang sobra nga mantika gamit ang tisyu.", "Blot the excess cooking oil using tissue paper.", "Punasan ang sobrang mantika gamit ang tisyu."],
  ]],
  ["sinigang", "(n) sour tamarind soup stew", "sinigang", [
    ["Lami kaayo ang init nga sinigang kon mag-ulan.", "Hot sinigang soup is delicious when it rains.", "Napakasarap ng mainit na sinigang kapag umuulan."],
    ["Nagluto si Papa og sinigang nga pasayan ug kangkong.", "Dad cooked shrimp and water spinach sinigang.", "Nagluto si Papa ng sinigang na hipon at kangkong."],
    ["Paborito sa among pamilya ang aslom nga sinigang.", "Our family's favorite is sour sinigang.", "Paborito ng pamilya namin ang maasim na sinigang."],
  ]],
  ["tinola", "(n) ginger chicken or fish soup", "tinola", [
    ["Nagluto si Mama og tinola nga manok nga may kapayas.", "Mom cooked chicken tinola with green papaya.", "Nagluto si Mama ng tinolang manok na may papaya."],
    ["Maayo sa lawas ang init nga sabaw sa tinola.", "Warm tinola broth is comforting for the body.", "Mabuti sa katawan ang mainit na sabaw ng tinola."],
    ["Humot kaayo ang tinola tungod sa luya ug dahon sa sili.", "The tinola smells wonderful because of the ginger and chili leaves.", "Napakabango ng tinola dahil sa luya at dahon ng sili."],
  ]],
  ["bingka", "(n) baked rice cake (bibingka)", "bibingka", [
    ["Humot kaayo ang bag-ong luto nga bingka sa Mandaue.", "Freshly baked rice cake in Mandaue smells heavenly.", "Napakabango ng bagong lutong bibingka sa Mandaue."],
    ["Nagpalit mi og bingka human sa simba sa kaadlawon.", "We bought bibingka after the dawn mass.", "Bumili kami ng bibingka pagkatapos ng simbang gabi."],
    ["Lami kaayo ang bingka kon ipares sa init nga tsokolate.", "Rice cake is delicious paired with hot chocolate.", "Masarap ang bibingka kapag ipinares sa mainit na tsokolate."],
  ]],
  ["tsa", "(n) tea", "tsaa", [
    ["Moinom siya og init nga tsa matag hapon.", "She drinks hot tea every afternoon.", "Umiinom siya ng mainit na tsaa tuwing hapon."],
    ["Nagtimpla ko og bugnaw nga tsa nga may yelo.", "I prepared iced tea with ice cubes.", "Nagtimpla ako ng malamig na tsaa na may yelo."],
    ["Makahupay sa kakapoy ang humot nga tsa.", "Fragrant tea helps soothe tiredness.", "Nakakawala ng pagod ang mabangong tsaa."],
  ]],
  ["dyus", "(n) fruit juice", "juice / katas ng prutas", [
    ["Bugnaw nga dyus sa mangga ang giorder niya.", "She ordered cold mango juice.", "Malamig na mango juice ang inorder niya."],
    ["Nagtimpla si Ate og dyus para sa mga bisita.", "Older sister made juice for the guests.", "Nagtimpla si Ate ng juice para sa mga bisita."],
    ["Presko kaayo ang dyus nga gikan sa tinuod nga prutas.", "Juice made from real fruit is very refreshing.", "Napakapresko ng juice na gawa sa totoong prutas."],
  ]],
  ["serbesa", "(n) beer", "serbesa", [
    ["Nag-inom sila og bugnaw nga serbesa sa salu-salo.", "They drank cold beer at the gathering.", "Uminom sila ng malamig na serbesa sa salu-salo."],
    ["Dili ko moinom og serbesa kon magmaneho ko.", "I do not drink beer when I am driving.", "Hindi ako umiinom ng serbesa kapag nagmamaneho ako."],
    ["Nagbutang siya og usa ka botelyang serbesa sa lamesa.", "He placed a bottle of beer on the table.", "Naglagay siya ng isang boteng serbesa sa mesa."],
  ]],
  ["yelo", "(n) ice", "yelo", [
    ["Butangi og yelo ang akong baso kay init kaayo.", "Put ice in my glass because it is very hot.", "Lagyan mo ng yelo ang baso ko dahil napakainit."],
    ["Natunaw dayon ang yelo ilalom sa kainit sa adlaw.", "The ice melted quickly under the heat of the sun.", "Natunaw agad ang yelo sa ilalim ng init ng araw."],
    ["Nagpalit siya og usa ka putos nga yelo sa tindahan.", "He bought a bag of ice at the store.", "Bumili siya ng isang supot ng yelo sa tindahan."],
  ]],
  ["tinapay", "(n) bread", "tinapay", [
    ["Init pa ang tinapay nga among gipalit sa panaderya.", "The bread we bought from the bakery is still warm.", "Mainit pa ang tinapay na binili namin sa panaderya."],
    ["Gipahiran niya og mantekilya ang tinapay.", "She spread butter on the bread.", "Pinahiran niya ng mantikilya ang tinapay."],
    ["Tinapay ug gatas ang pamahaw sa mga bata.", "Bread and milk are the children's breakfast.", "Tinapay at gatas ang almusal ng mga bata."],
  ]],
  ["ayskrim", "(n) ice cream", "sorbetes / ice cream", [
    ["Nalipay ang mga bata dihang nakakaon sila og ayskrim.", "The children were delighted when they ate ice cream.", "Natuwa ang mga bata nang makakain sila ng sorbetes."],
    ["Mangga ug tsokolate ang paborito niyang ayskrim.", "Mango and chocolate are her favorite ice cream flavors.", "Mangga at tsokolate ang paborito niyang sorbetes."],
    ["Dali kauna ang ayskrim kay hapit na matunaw.", "Eat the ice cream quickly because it is about to melt.", "Bilisan mong kainin ang sorbetes dahil malapit nang matunaw."],
  ]],
  ["keso", "(n) cheese", "keso", [
    ["Ganahan ko og init nga pandesal nga may keso.", "I love warm pandesal with cheese.", "Gusto ko ng mainit na pandesal na may keso."],
    ["Gikudkod niya ang keso sa ibabaw sa spaghetti.", "She grated cheese on top of the spaghetti.", "Kinudkod niya ang keso sa ibabaw ng spaghetti."],
    ["Lami ug parat-parat ang keso nga gibaligya sa merkado.", "The cheese sold at the market is tasty and lightly salty.", "Masarap at bahagyang maalat ang kesong ibinebenta sa palengke."],
  ]],
  ["mantekilya", "(n) butter", "mantikilya", [
    ["Gitunaw niya ang mantekilya sa init nga kawali.", "She melted the butter in the hot pan.", "Tinunaw niya ang mantikilya sa mainit na kawali."],
    ["Humot ang tinapay nga gibutangan og mantekilya.", "Bread topped with butter smells delicious.", "Mabango ang tinapay na nilagyan ng mantikilya."],
    ["Ibutang ang mantekilya sa pridyider aron dili matunaw.", "Put the butter in the refrigerator so it does not melt.", "Ilagay ang mantikilya sa refrigerator upang hindi matunaw."],
  ]],
  ["harina", "(n) flour", "harina", [
    ["Nagsagol siya og harina, itlog, ug gatas para sa keyk.", "She mixed flour, eggs, and milk for the cake.", "Naghahalo siya ng harina, itlog, at gatas para sa keyk."],
    ["Nipalit ko og usa ka kilo nga harina sa merkado.", "I bought one kilo of flour at the market.", "Bumili ako ng isang kilong harina sa palengke."],
    ["Gisala niya ang harina aron hamis ang masa.", "She sifted the flour so the batter would be smooth.", "Sinala niya ang harina upang maging makinis ang masa."],
  ]],
  ["gata", "(n) coconut milk", "gata", [
    ["Lami kaayo ang isda nga giluto sa preskong gata.", "Fish cooked in fresh coconut milk is very delicious.", "Napakasarap ng isdang niluto sa sariwang gata."],
    ["Gipuga ni Nanay ang kinudkod nga lubi aron mokuha og gata.", "Mom squeezed the grated coconut to extract coconut milk.", "Piniga ni Nanay ang kinudkod na niyog upang makakuha ng gata."],
    ["Nagluto sila og utan nga may gata ug kalabasa.", "They cooked vegetables with coconut milk and squash.", "Nagluto sila ng gulay na may gata at kalabasa."],
  ]],
  ["kutsara", "(n) spoon", "kutsara", [
    ["Palihog kuhaa ang kutsara ug tinidor sa kusina.", "Please get the spoon and fork from the kitchen.", "Pakikuha ang kutsara at tinidor sa kusina."],
    ["Gihugasan niya ang tanang kutsara human sa panihapon.", "She washed all the spoons after dinner.", "Hinugasan niya ang lahat ng kutsara pagkatapos ng hapunan."],
    ["Gamita ang kutsara sa paghigop sa init nga sabaw.", "Use the spoon to sip the hot soup.", "Gamitin mo ang kutsara sa paghigop ng mainit na sabaw."],
  ]],
  ["kutsarita", "(n) teaspoon", "kutsarita", [
    ["Nagdugang siya og usa ka kutsarita nga asin sa sabaw.", "She added one teaspoon of salt to the soup.", "Nagdagdag siya ng isang kutsaritang asin sa sabaw."],
    ["Gamita ang kutsarita sa pagkutaw sa imong kape.", "Use the teaspoon to stir your coffee.", "Gamitin mo ang kutsarita sa paghalo ng kape mo."],
    ["Duha ka kutsarita nga tambal ang giinom sa bata.", "The child drank two teaspoons of medicine.", "Dalawang kutsaritang gamot ang ininom ng bata."],
  ]],
  ["plato", "(n) plate, dish", "plato", [
    ["Ibutang ang mga limpyo nga plato sa lamesa.", "Put the clean plates on the table.", "Ilagay ang malilinis na plato sa mesa."],
    ["Pag-amping kay mabuak ang bildo nga plato.", "Be careful because the glass plate can break.", "Mag-ingat ka dahil mababasag ang babasaging plato."],
    ["Nanghugas si Marco og mga plato pagkahuman og kaon.", "Marco washed the plates after eating.", "Naghugas si Marco ng mga plato pagkatapos kumain."],
  ]],
  ["kawali", "(n) frying pan, wok", "kawali", [
    ["Nagprito siya og itlog sa dako nga kawali.", "He fried eggs in the large frying pan.", "Nagprito siya ng itlog sa malaking kawali."],
    ["Init pa ang kawali busa ayaw hikapa.", "The frying pan is still hot, so do not touch it.", "Mainit pa ang kawali kaya huwag mong hawakan."],
    ["Gihugasan niya ang kawali gamit ang sabon ug tubig.", "She washed the pan with soap and water.", "Hinugasan niya ang kawali gamit ang sabon at tubig."],
  ]],
  ["kalan", "(n) stove", "kalan", [
    ["Palonga ang kalan kon maluto na ang kan-on.", "Turn off the stove once the rice is cooked.", "Patayin ang kalan kapag luto na ang kanin."],
    ["Nagpabukal si Tatay og tubig sa kalan.", "Dad boiled water on the stove.", "Nagpakulo si Tatay ng tubig sa kalan."],
    ["Gipahiran niya ang kalan aron limpyo ang kusina.", "She wiped the stove so the kitchen stays clean.", "Pinunasan niya ang kalan upang malinis ang kusina."],
  ]],
  ["abohan", "(n) hearth, traditional kitchen cooking area", "abohan / lutuan", [
    ["Nagluto si Lola og tinola sa abohan nga kahoy ang sugnod.", "Grandma cooked tinola on the wood-fired hearth.", "Nagluto si Lola ng tinola sa abohang de-kahoy."],
    ["Limpyo ug hapsay tan-awon ang ilang abohan sa probinsya.", "Their traditional cooking hearth in the province looks neat and clean.", "Malinis at maayos tingnan ang kanilang lutuan sa probinsya."],
    ["Nagtigom sila og uga nga kahoy duol sa abohan.", "They stacked dry firewood near the hearth.", "Nag-ipon sila ng tuyong kahoy malapit sa abohan."],
  ]],
  ["lababo", "(n) sink, washbasin", "lababo", [
    ["Ibutang ang mga hugaw nga baso sa lababo.", "Put the dirty glasses in the sink.", "Ilagay ang maruruming baso sa lababo."],
    ["Nanghugas siya og kamot sa lababo sa dili pa mokaon.", "He washed his hands at the sink before eating.", "Naghugas siya ng kamay sa lababo bago kumain."],
    ["Nabarado ang tubo ilalom sa lababo sa kusina.", "The pipe under the kitchen sink got clogged.", "Bumara ang tubo sa ilalim ng lababo sa kusina."],
  ]],
  ["pridyider", "(n) refrigerator, fridge", "refrigerator / ref", [
    ["Ibutang ang nahibilin nga sud-an sa pridyider.", "Put the leftover viand in the refrigerator.", "Ilagay ang natirang ulam sa refrigerator."],
    ["Naay bugnaw nga tubig sulod sa pridyider.", "There is cold water inside the fridge.", "May malamig na tubig sa loob ng ref."],
    ["Ayaw pasagdi nga abli ang pultahan sa pridyider.", "Do not leave the refrigerator door open.", "Huwag mong hayaang bukas ang pinto ng ref."],
  ]],
  ["sandok", "(n) ladle, serving spoon", "sandok", [
    ["Gamita ang sandok sa pagkuha og sabaw.", "Use the ladle to scoop some soup.", "Gamitin mo ang sandok sa pagkuha ng sabaw."],
    ["Nahulog ang sandok sa salog busa gihugasan niya kini.", "The ladle fell on the floor, so she washed it.", "Nahulog ang sandok sa sahig kaya hinugasan niya ito."],
    ["Nangita si Mama sa kahoy nga sandok sa kusina.", "Mom is looking for the wooden ladle in the kitchen.", "Hinahanap ni Mama ang kahoy na sandok sa kusina."],
  ]],
  ["tadtaran", "(n) chopping board", "sangkalan / tadtaran", [
    ["Gihiwa niya ang sibuyas sa ibabaw sa tadtaran.", "She chopped the onions on top of the chopping board.", "Hiniwa niya ang sibuyas sa ibabaw ng sangkalan."],
    ["Hugasi og maayo ang tadtaran human maghiwa og karne.", "Wash the chopping board well after cutting meat.", "Hugasan nang mabuti ang sangkalan pagkatapos maghiwa ng karne."],
    ["Baga ug lig-on ang bag-o namong kahoy nga tadtaran.", "Our new wooden chopping board is thick and sturdy.", "Makapal at matibay ang bago naming kahoy na sangkalan."],
  ]],
  ["garapon", "(n) glass jar", "garapon", [
    ["Gisulod ni Lola ang kendi sa limpyo nga garapon.", "Grandma put the candies inside a clean jar.", "Inilagay ni Lola ang kendi sa malinis na garapon."],
    ["Sirad-i og hugot ang taklob sa garapon sa asukar.", "Close the lid of the sugar jar tightly.", "Isara nang mahigpit ang takip ng garapon ng asukal."],
    ["Puno sa biskwit ang garapon sa ibabaw sa lamesa.", "The jar on top of the table is full of biscuits.", "Puno ng biskwit ang garapon sa ibabaw ng mesa."],
  ]],

  // Home, Rooms, Tools & Clothing (40)
  ["kwarto", "(n) room, bedroom", "kwarto / silid", [
    ["Limpyo ug hayahay ang iyang kwarto.", "Her bedroom is clean and airy.", "Malinis at maaliwalas ang kanyang kwarto."],
    ["Palonga ang suga inig gawas nimo sa kwarto.", "Turn off the light when you leave the room.", "Patayin ang ilaw paglabas mo ng kwarto."],
    ["Nagtuon siya sulod sa iyang kwarto aron hilom.", "He studied inside his room so it would be quiet.", "Nag-aral siya sa loob ng kanyang kwarto upang tahimik."],
  ]],
  ["banyo", "(n) bathroom", "banyo / palikuran", [
    ["Asa dapit ang banyo dinhi, palihog?", "Where is the bathroom here, please?", "Saan banda ang banyo rito, pakiusap?"],
    ["Limpyo kaayo ang banyo sa ilang balay.", "The bathroom in their house is very clean.", "Napakalinis ng banyo sa bahay nila."],
    ["Nagligo siya sa banyo sa dili pa molakaw.", "He took a shower in the bathroom before leaving.", "Naligo siya sa banyo bago umalis."],
  ]],
  ["kasilyas", "(n) restroom, toilet", "palikuran / kubeta", [
    ["Nangita ang bisita sa kasilyas sa restawran.", "The guest looked for the restroom in the restaurant.", "Hinanap ng bisita ang palikuran sa restawran."],
    ["Gihugasan niya ang kasilyas kada semana.", "She cleans the toilet every week.", "Nililinis niya ang kubeta tuwing linggo."],
    ["Siguroa nga naay tubig sa kasilyas.", "Make sure there is water in the restroom.", "Siguraduhin na may tubig sa palikuran."],
  ]],
  ["balkonahe", "(n) balcony, porch", "balkonahe", [
    ["Nag-inom sila og kape sa balkonahe sayo sa buntag.", "They drank coffee on the balcony early in the morning.", "Nagkape sila sa balkonahe nang maaga sa umaga."],
    ["Bugnaw ang hangin dinhi sa balkonahe inig gabii.", "The breeze is cool here on the balcony at night.", "Malamig ang hangin dito sa balkonahe sa gabi."],
    ["Daghan siya og mga tanom nga bulak sa balkonahe.", "She has many flowering plants on the balcony.", "Marami siyang halamang namumulaklak sa balkonahe."],
  ]],
  ["hagdanan", "(n) stairs, staircase", "hagdanan", [
    ["Pag-amping sa pagkanaog sa hagdanan.", "Be careful going down the stairs.", "Mag-ingat ka sa pagbaba sa hagdanan."],
    ["Nisaka siya sa hagdanan padulong sa ikaduhang andana.", "She climbed the stairs toward the second floor.", "Umakyat siya sa hagdanan papunta sa ikalawang palapag."],
    ["Gisilhigan niya ang abog sa hagdanan.", "He swept the dust off the staircase.", "Winalis niya ang alikabok sa hagdanan."],
  ]],
  ["nataran", "(n) yard, front yard, courtyard", "bakuran", [
    ["Nagduwa ang mga bata sa lapad nga nataran.", "The children are playing in the wide yard.", "Naglalaro ang mga bata sa malawak na bakuran."],
    ["Gisilhigan ni Tatay ang mga laya nga dahon sa nataran.", "Dad swept the dry leaves in the yard.", "Winalis ni Tatay ang mga tuyong dahon sa bakuran."],
    ["Nindot magpahuway ilalom sa kahoy sa nataran.", "It is nice to relax under the tree in the yard.", "Masarap magpahinga sa ilalim ng puno sa bakuran."],
  ]],
  ["garahe", "(n) garage", "garahe", [
    ["Giparada niya ang sakyanan sulod sa garahe.", "He parked the car inside the garage.", "Ipinarada niya ang sasakyan sa loob ng garahe."],
    ["Nag-ayo siya sa iyang bisikleta sa garahe.", "He repaired his bicycle in the garage.", "Nag-ayos siya ng kanyang bisikleta sa garahe."],
    ["Gisirad-an nila ang pultahan sa garahe inig gabii.", "They closed the garage door at night.", "Isinara nila ang pinto ng garahe sa gabi."],
  ]],
  ["unan", "(n) pillow", "unan", [
    ["Humok kaayo ang bag-ong unan sa higdaanan.", "The new pillow on the bed is very soft.", "Napakalambot ng bagong unan sa kama."],
    ["Gipulihan niya ang punda sa iyang unan.", "She changed her pillowcase.", "Pinalitan niya ang punda ng kanyang unan."],
    ["Dili ko makatulog kon walay unan.", "I cannot sleep without a pillow.", "Hindi ako makatulog kung walang unan."],
  ]],
  ["moskitero", "(n) mosquito net", "kulambo", [
    ["Nagbitay si Lola og moskitero aron dili mapaakan og lamok.", "Grandma hung a mosquito net so we would not get bitten by mosquitoes.", "Nagsabit si Lola ng kulambo upang hindi makagat ng lamok."],
    ["Gipilo niya ang moskitero pagkabuntag.", "She folded the mosquito net in the morning.", "Tinupi niya ang kulambo kinaumagahan."],
    ["Limpyo ug bag-ong laba ang ilang moskitero.", "Their mosquito net is clean and freshly washed.", "Malinis at bagong laba ang kanilang kulambo."],
  ]],
  ["kurtina", "(n) curtain", "kurtina", [
    ["Giablihan niya ang kurtina aron mosulod ang kahayag sa adlaw.", "She opened the curtain to let sunlight in.", "Binuksan niya ang kurtina upang pumasok ang sikat ng araw."],
    ["Puti ug gaan ang bag-ong kurtina sa sala.", "The new curtain in the living room is white and light.", "Puti at magaan ang bagong kurtina sa sala."],
    ["Gilabhan nila ang mga kurtina sa dili pa ang pista.", "They washed the curtains before the fiesta.", "Nilabhan nila ang mga kurtina bago ang pista."],
  ]],
  ["sepilyo", "(n) toothbrush", "sepilyo", [
    ["Ayaw kalimti pagdala ang imong sepilyo sa biyahe.", "Do not forget to bring your toothbrush on the trip.", "Huwag mong kalimutang dalhin ang sepilyo mo sa biyahe."],
    ["Nagpalit siya og bag-ong sepilyo sa botika.", "He bought a new toothbrush at the pharmacy.", "Bumili siya ng bagong sepilyo sa botika."],
    ["Puli-puli og sepilyo kada tulo ka bulan.", "Replace your toothbrush every three months.", "Magpalit ng sepilyo tuwing tatlong buwan."],
  ]],
  ["salamin", "(n) mirror, eyeglasses", "salamin", [
    ["Nitan-aw siya sa salamin sa dili pa mogawas sa balay.", "She looked in the mirror before leaving the house.", "Tumingin siya sa salamin bago umalis ng bahay."],
    ["Gipahiran niya ang abog sa salamin sa kwarto.", "He wiped the dust off the bedroom mirror.", "Pinunasan niya ang alikabok sa salamin sa kwarto."],
    ["Nagsul-ob si Lolo og salamin inig magbasa siya og libro.", "Grandpa wears eyeglasses when reading a book.", "Nagsusuot si Lolo ng salamin kapag nagbabasa ng libro."],
  ]],
  ["kabo", "(n) water dipper, scoop", "tabo", [
    ["Gamita ang kabo sa pagkuha og tubig gikan sa balde.", "Use the dipper to scoop water from the bucket.", "Gamitin mo ang tabo sa pagkuha ng tubig mula sa balde."],
    ["Asa man ang asul nga kabo sa banyo?", "Where is the blue water dipper in the bathroom?", "Nasaan ang asul na tabo sa banyo?"],
    ["Gibubo niya ang usa ka kabo nga tubig sa mga tanom.", "She poured a dipper of water on the plants.", "Ibinuhos niya ang isang tabong tubig sa mga halaman."],
  ]],
  ["planggana", "(n) washbasin, laundry basin", "palanggana", [
    ["Gibutang niya ang mga labada sa dakong planggana.", "She put the laundry in the large basin.", "Inilagay niya ang mga labahin sa malaking palanggana."],
    ["Puno sa tubig nga may sabon ang planggana.", "The basin is full of soapy water.", "Puno ng tubig na may sabon ang palanggana."],
    ["Gihugasan nila ang mga prutas sulod sa planggana.", "They washed the fruits inside the basin.", "Hinugasan nila ang mga prutas sa loob ng palanggana."],
  ]],
  ["karsones", "(n) pants, trousers", "pantalon", [
    ["Nagsul-ob siya og bag-ong karsones sa iyang trabaho.", "He wore new pants to work.", "Nagsuot siya ng bagong pantalon sa trabaho niya."],
    ["Gipamubo sa mananahi ang taas nga karsones.", "The tailor shortened the long trousers.", "Pinaiklian ng mananahi ang mahabang pantalon."],
    ["Gihayhay niya ang basa nga karsones sa gawas.", "She hung the wet pants outside to dry.", "Isinampay niya ang basang pantalon sa labas."],
  ]],
  ["sayal", "(n) skirt", "palda", [
    ["Asul ang sayal nga uniporme sa eskwelahan.", "The school uniform skirt is blue.", "Asul ang palda ng uniporme sa paaralan."],
    ["Angay kaayo niya ang bulaklakon nga sayal.", "The floral skirt looks very fitting on her.", "Bagay na bagay sa kanya ang mabulaklak na palda."],
    ["Giplantsa ni Ate ang iyang sayal para ugma.", "Older sister ironed her skirt for tomorrow.", "Pinalantsa ni Ate ang kanyang palda para bukas."],
  ]],
  ["blusa", "(n) blouse", "blusa", [
    ["Puti nga blusa ang iyang gisul-ob sa miting.", "She wore a white blouse to the meeting.", "Puting blusa ang isinuot niya sa pulong."],
    ["Gipilo niya og maayo ang iyang mga blusa sa aparador.", "She folded her blouses neatly in the closet.", "Tinupi niya nang maayos ang kanyang mga blusa sa aparador."],
    ["Humok ug bugnaw sa panit kini nga blusa.", "This blouse feels soft and cool on the skin.", "Malambot at presko sa balat ang blusang ito."],
  ]],
  ["sando", "(n) sleeveless undershirt, tank top", "sando", [
    ["Nagsul-ob lang siya og sando sa balay kay init ang panahon.", "He only wore a tank top at home because the weather is hot.", "Naka-sando lang siya sa bahay dahil mainit ang panahon."],
    ["Nipalit si Tatay og tulo ka puti nga sando.", "Dad bought three white undershirts.", "Bumili si Tatay ng tatlong puting sando."],
    ["Komportable kaayo matulog nga nagsul-ob og sando.", "It is very comfortable to sleep wearing a tank top.", "Napakakomportableng matulog nang nakasuot ng sando."],
  ]],
  ["dyaket", "(n) jacket", "dyaket", [
    ["Pagdala og dyaket kay tugnaw kaayo sa bukid.", "Bring a jacket because it is very cold in the mountains.", "Magdala ka ng dyaket dahil napakalamig sa bundok."],
    ["Gisul-ob niya ang iyang dyaket aron dili mabasa sa taligsik.", "He put on his jacket so he would not get wet in the drizzle.", "Isinuot niya ang kanyang dyaket upang hindi mabasa sa ambon."],
    ["Nakalimtan niya ang iyang itom nga dyaket sa opisina.", "He forgot his black jacket at the office.", "Nakalimutan niya ang itim niyang dyaket sa opisina."],
  ]],
  ["medyas", "(n) socks", "medyas", [
    ["Nagsul-ob siya og limpyo nga medyas sa dili pa mag-sapatos.", "He put on clean socks before wearing shoes.", "Nagsuot siya ng malinis na medyas bago magsapatos."],
    ["Nawala ang usa sa pares sa akong puti nga medyas.", "One of my pair of white socks went missing.", "Nawala ang isa sa pares ng puti kong medyas."],
    ["Baga ang medyas nga iyang gigamit sa pagdagan.", "The socks she used for running are thick.", "Makapal ang medyas na ginamit niya sa pagtakbo."],
  ]],
  ["sandalyas", "(n) sandals", "sandalyas", [
    ["Komportable ilakaw sa baybayon ang iyang sandalyas.", "Her sandals are comfortable to walk in on the beach.", "Komportableng ilakad sa dalampasigan ang kanyang sandalyas."],
    ["Gihubo niya ang iyang sandalyas sa gawas sa pultahan.", "She took off her sandals outside the door.", "Hinubad niya ang kanyang sandalyas sa labas ng pinto."],
    ["Nipalit siya og bag-ong sandalyas para sa bakasyon.", "She bought new sandals for the vacation.", "Bumili siya ng bagong sandalyas para sa bakasyon."],
  ]],
  ["payong", "(n) umbrella", "payong", [
    ["Pagdala pirmi og payong kay kalit ra moulan.", "Always bring an umbrella because it rains suddenly.", "Magdala palagi ng payong dahil biglang umuulan."],
    ["Gigamit niya ang payong aron makalikay sa kainit sa adlaw.", "She used the umbrella to shield herself from the hot sun.", "Ginamit niya ang payong upang makaiwas sa init ng araw."],
    ["Nabali ang payong tungod sa kusog nga hangin.", "The umbrella broke because of the strong wind.", "Nabali ang payong dahil sa malakas na hangin."],
  ]],
  ["bakus", "(n) belt", "sinturon", [
    ["Gihugtan niya ang iyang bakus kay luag ang karsones.", "He tightened his belt because the pants were loose.", "Hinigpitan niya ang kanyang sinturon dahil maluwag ang pantalon."],
    ["Panit ang materyales sa iyang itom nga bakus.", "His black belt is made of leather.", "Balat ang materyales ng itim niyang sinturon."],
    ["Asa man nako gibutang ang akong bakus?", "Where did I put my belt?", "Saan ko ba nailagay ang sinturon ko?"],
  ]],
  ["singsing", "(n) ring", "singsing", [
    ["Bulawan ang singsing nga gihatag sa iyang pamanhonon.", "The ring given by her fiancé is gold.", "Ginto ang singsing na ibinigay ng kanyang nobyo."],
    ["Nagsidlak ang gamay nga bato sa iyang singsing.", "The small stone on her ring is sparkling.", "Kumikinang ang maliit na bato sa kanyang singsing."],
    ["Gihubo niya ang iyang singsing sa dili pa manghugas.", "She took off her ring before washing dishes.", "Hinubad niya ang kanyang singsing bago maghugas."],
  ]],
  ["kwintas", "(n) necklace", "kwintas", [
    ["Nindot kaayo ang kwintas nga hinimo sa perlas.", "The necklace made of pearls is very lovely.", "Napakaganda ng kwintas na gawa sa perlas."],
    ["Giregalo niya sa iyang inahan ang pilak nga kwintas.", "She gifted her mother a silver necklace.", "Iniregalo niya sa kanyang ina ang pilak na kwintas."],
    ["Nabuak ang kadenilya sa iyang paboritong kwintas.", "The clasp of her favorite necklace broke.", "Nasira ang kawit ng paborito niyang kwintas."],
  ]],
  ["ariyos", "(n) earrings", "hikaw", [
    ["Nagsul-ob siya og yano nga ariyos sa kasal.", "She wore simple earrings to the wedding.", "Nagsuot siya ng simpleng hikaw sa kasal."],
    ["Nawala ang usa ka ariyos niya sa baybayon.", "She lost one of her earrings at the beach.", "Nawala ang isa niyang hikaw sa dalampasigan."],
    ["Angay kaayo niya ang gamay nga bulawan nga ariyos.", "The small gold earrings suit her very well.", "Bagay na bagay sa kanya ang maliliit na gintong hikaw."],
  ]],
  ["pulseras", "(n) bracelet", "pulseras", [
    ["Gihimo sa bata ang mabulokon nga pulseras para sa iyang higala.", "The child made a colorful bracelet for her friend.", "Ginawa ng bata ang makulay na pulseras para sa kanyang kaibigan."],
    ["Gisul-ob niya ang pulseras sa iyang tuong pulso.", "She wore the bracelet on her right wrist.", "Isinuot niya ang pulseras sa kanyang kanang pulso."],
    ["Nipalit sila og mga pulseras nga hinimo sa kabhang.", "They bought bracelets made of seashells.", "Bumili sila ng mga pulseras na gawa sa kabibe."],
  ]],
  ["butones", "(n) button (on clothing)", "butones", [
    ["Natangtang ang usa ka butones sa iyang polo.", "One button came off his shirt.", "Natanggal ang isang butones ng kanyang polo."],
    ["Gitahi ni Nanay ang luag nga butones sa blusa.", "Mom sewed the loose button on the blouse.", "Tinahi ni Nanay ang maluwag na butones sa blusa."],
    ["Isira ang tanang butones sa imong dyaket kay tugnaw.", "Fasten all the buttons on your jacket because it is cold.", "Isara ang lahat ng butones ng dyaket mo dahil malamig."],
  ]],
  ["siper", "(n) zipper", "siper", [
    ["Nastruck ang siper sa akong bag busa hinay-hinay nako gibira.", "My bag's zipper got stuck, so I pulled it gently.", "Naipit ang siper ng bag ko kaya dahan-dahan kong hinila."],
    ["Isira ang siper sa imong pitaka aron dili mahulog ang kwarta.", "Close the zipper of your wallet so the money does not fall out.", "Isara ang siper ng pitaka mo upang hindi mahulog ang pera."],
    ["Gipailisan niya ang guba nga siper sa iyang karsones.", "He had the broken zipper on his pants replaced.", "Pinalitan niya ang sirang siper ng kanyang pantalon."],
  ]],
  ["manggas", "(n) sleeve", "manggas", [
    ["Taas og manggas ang iyang gisul-ob nga sinina.", "The shirt he is wearing has long sleeves.", "Mahaba ang manggas ng damit na suot niya."],
    ["Gilukot niya ang manggas sa dili pa manghugas og plato.", "He rolled up his sleeves before washing the dishes.", "Tiniklop niya ang manggas bago maghugas ng plato."],
    ["Nabasa ang manggas sa iyang dyaket sa ulan.", "The sleeve of her jacket got wet in the rain.", "Nabasa ang manggas ng kanyang dyaket sa ulan."],
  ]],
  ["kwelyo", "(n) collar", "kwelyo", [
    ["Gitarong niya ang kwelyo sa iyang puti nga polo.", "He straightened the collar of his white shirt.", "Inayos niya ang kwelyo ng puti niyang polo."],
    ["Gikuskosan niya og maayo ang kwelyo aron mawala ang mantsa.", "She scrubbed the collar well to remove the stain.", "Kinuskos niya nang mabuti ang kwelyo upang mawala ang mantsa."],
    ["Limpyo ug plantsado ang kwelyo sa iyang uniporme.", "The collar of his uniform is clean and pressed.", "Malinis at plantsado ang kwelyo ng uniporme niya."],
  ]],
  ["plantsa", "(n/v) clothes iron; to iron", "plantsa", [
    ["Ibutang sa luwas nga dapit ang init nga plantsa.", "Place the hot iron in a safe spot.", "Ilagay sa ligtas na lugar ang mainit na plantsa."],
    ["Ayaw kalimti pag-ibot sa kordon sa plantsa.", "Do not forget to unplug the iron's cord.", "Huwag kalimutang bunutin ang saksakan ng plantsa."],
    ["Gipaplantsa niya ang uniporme gamit ang bag-ong plantsa.", "She ironed the uniform using the new iron.", "Pinalantsa niya ang uniporme gamit ang bagong plantsa."],
  ]],
  ["gunting", "(n) scissors", "gunting", [
    ["Gigamit niya ang gunting sa pagputol sa papel.", "She used the scissors to cut the paper.", "Ginamit niya ang gunting sa paggupit ng papel."],
    ["Hait kaayo kini nga gunting busa pag-amping.", "These scissors are very sharp, so be careful.", "Napakatalas ng gunting na ito kaya mag-ingat ka."],
    ["Iuli ang gunting sa kahon pagkahuman og gamit.", "Return the scissors to the box after using them.", "Ibalik ang gunting sa kahon pagkatapos gamitin."],
  ]],
  ["kandado", "(n) padlock, lock", "kandado", [
    ["Gisirad-an niya ang gate gamit ang lig-on nga kandado.", "He locked the gate using a sturdy padlock.", "Isinara niya ang gate gamit ang matibay na kandado."],
    ["Nawala ang yawe sa kandado sa bodega.", "The key to the storeroom padlock got lost.", "Nawala ang susi ng kandado ng bodega."],
    ["Tayaon na ang daan nga kandado busa ilisan na nato.", "The old padlock is rusty now, so let us replace it.", "Kinalawang na ang lumang kandado kaya palitan na natin."],
  ]],
  ["yawi", "(n) key", "susi", [
    ["Asa nimo gibutang ang yawi sa atong balay?", "Where did you put our house key?", "Saan mo nilagay ang susi ng bahay natin?"],
    ["Gikuptan niya og maayo ang yawi sa sakyanan.", "He held onto the car key carefully.", "Hinawakan niya nang mabuti ang susi ng sasakyan."],
    ["Nagpahimo mi og reserba nga yawi sa tindahan.", "We had a spare key made at the shop.", "Nagpagawa kami ng reserbang susi sa tindahan."],
  ]],
  ["bombilya", "(n) light bulb", "bumbilya", [
    ["Napundir ang bombilya sa kusina busa ngitngit.", "The light bulb in the kitchen burned out, so it is dark.", "Napundi ang bumbilya sa kusina kaya madilim."],
    ["Gipulihan ni Tatay ang bombilya og LED nga makatipid sa kuryente.", "Dad replaced the bulb with an energy-saving LED.", "Pinalitan ni Tatay ang bumbilya ng LED na matipid sa kuryente."],
    ["Hayag kaayo ang bag-ong bombilya sa sala.", "The new light bulb in the living room is very bright.", "Napakaliwanag ng bagong bumbilya sa sala."],
  ]],
  ["baterya", "(n) battery", "baterya", [
    ["Hapit na mahurot ang baterya sa akong selpon.", "My phone's battery is almost empty.", "Malapit nang maubos ang baterya ng selpon ko."],
    ["Nagpalit siya og bag-ong baterya para sa relo sa bungbong.", "He bought a new battery for the wall clock.", "Bumili siya ng bagong baterya para sa orasan sa dingding."],
    ["Kinahanglan og duha ka baterya ang plaslayt.", "The flashlight needs two batteries.", "Kailangan ng dalawang baterya ang flashlight."],
  ]],
  ["martilyo", "(n) hammer", "martilyo", [
    ["Gigamit sa karpintero ang martilyo sa paglansang sa kahoy.", "The carpenter used the hammer to nail the wood.", "Ginamit ng karpintero ang martilyo sa pagpako ng kahoy."],
    ["Palihog itunol ang martilyo sa ibabaw sa kahon.", "Please hand me the hammer on top of the box.", "Pakiaabot ang martilyo sa ibabaw ng kahon."],
    ["Bug-at ug lig-on ang puthaw nga martilyo.", "The steel hammer is heavy and sturdy.", "Mabigat at matibay ang bakal na martilyo."],
  ]],
  ["lansang", "(n) nail (metal fastener)", "pako", [
    ["Pag-amping kay naay natagak nga lansang sa dalan.", "Be careful because there is a fallen nail on the road.", "Mag-ingat ka dahil may nahulog na pako sa daan."],
    ["Nagpalit siya og usa ka kilo nga lansang sa hardware.", "He bought one kilo of nails at the hardware store.", "Bumili siya ng isang kilong pako sa hardware."],
    ["Gilansang niya ang tabla gamit ang tulo ka lansang.", "He nailed the plank using three nails.", "Ipinako niya ang tabla gamit ang tatlong pako."],
  ]],
  ["lubid", "(n) rope", "lubid", [
    ["Gihigot nila ang bangka gamit ang baga nga lubid.", "They tied the boat using a thick rope.", "Itinali nila ang bangka gamit ang makapal na lubid."],
    ["Lig-on kaayo kini nga lubid para sa hayhayan.", "This rope is very strong for a clothesline.", "Napakatibay ng lubid na ito para sa sampayan."],
    ["Giputol niya ang taas nga lubid gamit ang kutsilyo.", "He cut the long rope using a knife.", "Pinutol niya ang mahabang lubid gamit ang kutsilyo."],
  ]],
];
