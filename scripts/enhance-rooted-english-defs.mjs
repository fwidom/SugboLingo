import fs from "fs";
import zlib from "zlib";

const DRY_RUN = process.argv.includes("--dry-run");
const HTML_PATH = "public/index.html";
const html = fs.readFileSync(HTML_PATH, "utf8");
const m = html.match(/const VOCAB_GZ_B64 = "([^"]+)";/);
if (!m) throw new Error("VOCAB_GZ_B64 not found");

const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], "base64")).toString("utf8"));

// ============================================================================
// 1. MORPHOLOGY CORRECTIONS (fix edge-case roots discovered in audit)
// ============================================================================
const REMOVE_MORPH = new Set([
  "napoleon", "tagbilaran", "susan", "kakai", "palawan", "palang",
  "paki", "gaya", "upang", "amoy", "pagasa", "magkaroon",
  "nasad", "napod",
]);

const FIX_MORPH = {
  "nangotana": ["pangutana", "nang", "", ""],
  "mamalitay": ["palit", "mang", "", "ay"],
  "nagpangita": ["kita", "nagpang", "", ""],
  "pangita": ["kita", "pang", "", ""],
  "makataronganon": ["tarong", "maka", "", "anon"],
  "makat-unan": ["tuon", "maka", "", "an"],
  "padayonon": ["dayon", "pa", "", "on"],
  "nahauna": ["una", "naha", "", ""],
  "nakalitan": ["kalit", "naka", "", "an"],
  "mag-uuna": ["una", "mag", "", ""],
  "pangayoon": ["pangayo", "", "", "on"],
  "makapangayo": ["pangayo", "maka", "", ""],
  "gipangayo": ["pangayo", "gi", "", ""],
  "mangayo": ["pangayo", "mang", "", ""],
  "pagpangayo": ["pangayo", "pag", "", ""],
  "kagab-ihon": ["gabii", "ka", "", "hon"],
  "gitagaan": ["hatag", "gi", "", "an"],
  "nagtumong": ["tumong", "nag", "", ""],
  "gitambalan": ["tambal", "gi", "", "an"],
  "gipangunahan": ["una", "gipang", "", "han"],
  "nipasaka": ["saka", "nipa", "", ""],
  "hilabi": ["labi", "hi", "", ""],
  "makamaong": ["mao", "maka", "", "ng"],
  "nagkatawa": ["katawa", "nag", "", ""],
  "nakitang": ["kita", "na", "", "ng"],
  "makitang": ["kita", "ma", "", "ng"],
  "kabalo": ["hibalo", "ka", "", ""],
  "kabawo": ["hibalo", "ka", "", ""],
  "makabalo": ["hibalo", "maka", "", ""],
  "nakabalo": ["hibalo", "naka", "", ""],
};

// ============================================================================
// 2. CURATED FULL OVERRIDES FOR SPECIFIC LEXICALIZED / IDIOMATIC / HOMONYM WORDS
// ============================================================================
const EXACT_EN_OVERRIDES = {
  // Proper nouns / non-derived cleaned up
  "napoleon": "(n) Napoleon (proper name)",
  "tagbilaran": "(n) Tagbilaran (capital city of Bohol)",
  "susan": "(n) Susan (proper name)",
  "palawan": "(n) Palawan (island province in the Philippines)",
  "palang": "(adv) only just; still only (contraction of pa + lang)",
  "pagasa": "(n) hope; PAGASA (Philippine weather bureau)",
  "nasad": "(adv) again; also now (contraction of na + sad)",
  "napod": "(adv) again; also now (contraction of na + pod)",
  "paki": "(particle) please (polite request marker)",
  "gaya": "(prep/v) like; similar to; imitate",
  "upang": "(conj) in order to; so that",
  "amoy": "(n/v) smell; scent; odor",
  "magkaroon": "(v) to have; to possess; to acquire",

  // Newly caught homonyms, variants & clitics
  "dunay": "(v) there is; has (existential verb contracted with marker -y)",
  "duna'y": "(v) there is; has (existential verb contracted with marker 'y)",
  "iyahang": "(pron) his; her; its (possessive pronoun with linker -ng)",
  "tawong": "(n) person; human (noun with linker -ng)",
  "kanindot": "(n/adj) beauty; how beautiful! (abstract / exclamatory form)",
  "duwaan": "(n) toy; plaything; playground (locative / instrumental noun)",
  "nagduwa": "(v) is playing; played (progressive / completed, actor focus)",
  "magduwa": "(v) will play; to play (future / infinitive, actor focus)",
  "kaduwa": "(n) playmate; playing partner (associative noun)",
  "kadlawon": "(n) dawn; daybreak (derived temporal noun)",
  "dungganan": "(adj) honorable; respected; dignified (attributive adjective)",
  "dunggan": "(n) ear (shortened noun form)",
  "balaudnon": "(n) legislative bill; proposed law (derived noun)",
  "huwaman": "(v) will be borrowed from; to borrow from (future / infinitive, location focus)",
  "kauwaw": "(n) shame; embarrassment; shyness (abstract noun)",
  "kitang": "(pron) we (inclusive pronoun with linker -ng)",
  "kitay": "(pron) we (inclusive pronoun contracted with subject marker -y)",
  "nakitang": "(adj/v) seen; found (past passive participle with linker -ng)",
  "makitang": "(adj/v) visible; can be seen (potential participle with linker -ng)",
  "pagpangita": "(n) searching; looking for; earning a living (distributive verbal noun)",
  "gipakaon": "(v) was fed; was given food to eat (past / completed causative, object focus)",
  "gikaingon": "(v) was said; is said to be (past / stative, object focus)",
  "gipakaingon": "(v) was mistaken for; was thought to be (past / completed, object focus)",
  "pulang": "(adj) red (color adjective with linker -ng)",
  "katuyoan": "(n) purpose; goal; intention (abstract noun)",
  "tuyoa": "(v/n) do on purpose!; deliberate act (imperative / definite form)",
  "pagdahili": "(n) landslide; collapsing; sliding down (verbal noun)",
  "ulangon": "(v) to be separated; will be set apart (future / infinitive, object focus)",
  "maganda": "(adj) beautiful; lovely (stative adjective)",
  "magandang": "(adj) beautiful; lovely (stative adjective with linker -ng)",
  "kaganda": "(n/adj) beauty; how beautiful! (abstract / exclamatory form)",
  "kalayaan": "(n) freedom; liberty; independence (abstract noun)",
  "malaya": "(adj/v) free; independent; will wilt (stative adjective / future verb)",
  "kabalo": "(v/n) knows; is aware (colloquial short potential form)",
  "kabawo": "(v/n) knows; is aware (colloquial short potential form)",
  "giguyod": "(v) was dragged; was pulled (past / completed, object focus)",
  "kasibot": "(n) zeal; enthusiasm; eagerness (abstract noun)",
  "pagdali-dali": "(n) hurrying; rushing; haste (verbal noun)",
  "kaduha": "(adv) twice; two times (shortened multiplicative adverb)",
  "tubaan": "(n) palm-wine tavern or stand (locative noun)",
  "patuloy": "(adv/v) continuously; continuing; keep going (directional / adverbial form)",
  "mapun-an": "(v) can be added to; will be increased (potential, location / recipient focus)",
  "pun-an": "(v) will be added to; to add more to (future / infinitive, location / recipient focus)",
  "gihuwat": "(v) was waited for; awaited (past / completed, object focus)",
  "naghuwat": "(v) is waiting; waited (progressive / completed, actor focus)",
  "manawag": "(v) will call; to call out (future plural / distributive, actor focus)",
  "mayang": "(n) ricebird; sparrow (noun with linker -ng)",

  // Clean intransitive / idiomatic passive overrides
  "naabot": "(v) arrived; was reached; reached (past potential / completed)",
  "mamatay": "(v) will die; to die (future / stative, actor focus)",
  "gisulod": "(v) was entered; was put inside (past / completed, object focus)",
  "gipagawas": "(v) was released; was brought out; was let out (past / completed causative, object focus)",
  "gipaabot": "(v) was awaited; was expected; was conveyed (past / completed causative, object focus)",
  "giabut": "(v) was reached; was overtaken by (past / completed, object focus)",
  "maabot": "(v) can be reached; will arrive at (potential, object focus)",
  "maabut": "(v) can be reached; will arrive at (potential, object focus)",
  "dugokan": "(n) core; essence; central theme; gathering place (locative / derived noun)",
  "gibarogan": "(v) was stood up for; was defended; was upheld (past / completed, location focus)",
  "gipatay": "(v) was killed; was slain (past / completed, object focus)",
  "nanaog": "(v) went down; descended; stepped down (past / completed, actor focus)",
  "giadto": "(v) was visited; went to a place (past / completed, object / goal focus)",
  "natagak": "(v) fell; was dropped accidentally (past accidental / stative)",
  "dangaton": "(v) to be reached; will be attained; outcome (future / infinitive, object focus)",
  "gibalik": "(v) was returned; was brought back; was repeated (past / completed, object focus)",
  "gilusad": "(v) was launched; was rolled out (past / completed, object focus)",
  "gidangatan": "(v/n) fate; outcome; what befell someone (past / resultative, location focus)",
  "gipagula": "(v) was released; was brought out; was aired (past / completed causative, object focus)",
  "nauli": "(v) was returned; was restored; got home (past potential / completed)",
  "ulanon": "(adj/v) rainy; prone to rain; will be rained on (characterizing adjective / future)",

  // Hatag special forms
  "hinatag": "(adj) given as a gift; conferred (past participle / resultative)",
  "manggihatagon": "(adj) generous; charitable (habitual character adjective)",
  "tagai": "(v) give to! (imperative, recipient focus; short colloquial form)",
  "gitagaan": "(v) was given to (past / completed, recipient focus; short form)",
  "kahatagan": "(v) to be granted; can be given to (potential / circumstantial, recipient focus)",

  // Kita special families (see / meet / show / look for / earn / pronoun)
  "pakita": "(v/n) show; make visible; appearance (causative form)",
  "mopakita": "(v) will show; will appear (future causative, actor focus)",
  "magpakita": "(v) will show; to appear (future / infinitive causative, actor focus)",
  "nagpakita": "(v) is showing; showed; appeared (progressive / past causative, actor focus)",
  "mipakita": "(v) showed; appeared (past causative, actor focus)",
  "gipakita": "(v) was shown; displayed (past / completed causative, object focus)",
  "ipakita": "(v) to be shown; will be shown (future / infinitive causative, object focus)",
  "pagpakita": "(n) act of showing; appearance; display (causative verbal noun)",
  "pangita": "(v) look for; search for (distributive / searching verb)",
  "nagpangita": "(v) is looking for; searched for (progressive / past, actor focus)",
  "mangita": "(v) will look for; to search for (future / infinitive, actor focus)",
  "nangita": "(v) looked for; is looking for (past / progressive, actor focus)",
  "gipangita": "(v) was looked for; sought (past / completed, object focus)",
  "pangitaon": "(v) to be searched for; will be looked for (future / infinitive, object focus)",
  "pangitaa": "(v) look for it!; search for it! (imperative, object focus)",
  "kinitaan": "(n) earnings; income; livelihood (resultative noun)",
  "kakita": "(v) able to see; saw (short potential form)",
  "kita'g": "(pron) we (inclusive) + indefinite marker (contraction with 'g)",
  "makigkita": "(v) will meet up with; to see someone (future social / participatory, actor focus)",
  "nakigkita": "(v) met up with (past social / participatory, actor focus)",
  "magkita": "(v) will meet each other; to see one another (future reciprocal, actor focus)",
  "nagkita": "(v) met each other; saw one another (past / progressive reciprocal, actor focus)",
  "nakit-an": "(v) was seen; was found (past potential, location / object focus)",
  "makit-an": "(v) can be seen; will be found (potential, location / object focus)",

  // Ila (pronoun vs recognize/know)
  "ilang": "(pron) their (possessive pronoun with linker -ng)",
  "pag-ila": "(n) recognition; identification; act of knowing (verbal noun)",
  "giila": "(v) was recognized; was known as; acknowledged (past / completed, object focus)",
  "nakaila": "(v) recognized; knew; got to know (past potential, actor focus)",
  "makaila": "(v) can recognize; will know (potential, actor focus)",
  "maila": "(v) can be recognized; will be known (potential, object focus)",
  "naila": "(v) became known; was recognized (past potential, object focus)",
  "moila": "(v) will recognize; acknowledges (future, actor focus)",
  "nagkaila": "(v) got to know each other; became acquainted (past reciprocal)",
  "inila": "(adj) well-known; famous; renowned (participial adjective)",
  "inilang": "(adj) well-known; famous (participial adjective with linker -ng)",
  "kaila": "(n/v) acquaintance; someone known; know someone (relational noun / short potential)",

  // Ulo (head / lead / title)
  "pangulo": "(n) president; leader; chief (agent / title noun)",
  "nangulo": "(v) led; headed; presided over (past / progressive, actor focus)",
  "mangulo": "(v) will lead; to head (future / infinitive, actor focus)",
  "gipangulohan": "(v) was led by; was headed by (past / completed, location / object focus)",
  "giulohan": "(v) was titled; was entitled (past / completed, location / object focus)",
  "nag-ulohan": "(v) is titled; bears the title (progressive / stative, actor focus)",

  // Higayon (event / opportunity)
  "gipahigayon": "(v) was held; was conducted; was organized (past / completed causative, object focus)",
  "ipahigayon": "(v) to be held; will be conducted (future / infinitive causative, object focus)",
  "magpahigayon": "(v) will hold; to conduct or organize (future causative, actor focus)",
  "nagpahigayon": "(v) is holding; conducted; organized (progressive / past causative, actor focus)",
  "pagpahigayon": "(n) holding; conducting; organizing an event (causative verbal noun)",
  "kahigayonan": "(n) opportunity; chance; occasion (abstract noun)",
  "nakahigayon": "(v) found the chance; had the opportunity (past potential, actor focus)",

  // Sabot (understand / explain / agree)
  "gipasabot": "(v) was meant; was explained; was made clear (past causative, object focus)",
  "nagpasabot": "(v) means; signifies; is explaining (progressive / stative causative, actor focus)",
  "ipasabot": "(v) to explain; to be made understood (future / infinitive causative, object focus)",
  "pasabot": "(n/v) meaning; explanation; make understood (causative noun / verb)",
  "kasabotan": "(n) agreement; contract; mutual understanding (collective / abstract noun)",
  "nasabtan": "(v) was understood (past potential, location / object focus)",
  "masabtan": "(v) can be understood; understandable (potential, location / object focus)",

  // Labay (pass by vs throw away)
  "ilabay": "(v) to be thrown away; will be discarded (future / infinitive, conveyance focus)",
  "gilabay": "(v) was thrown away; was thrown at (past / completed, object focus)",
  "labayan": "(v) will be thrown at; to pass by (future / infinitive, location focus)",
  "molabay": "(v) will pass by; passes (future / habitual, actor focus)",
  "milabay": "(v) passed by; elapsed (past / completed, actor focus)",
  "nilabay": "(v) passed by; elapsed (past / completed, actor focus)",
  "naglabay": "(v) is passing by; threw away (progressive / past, actor focus)",
  "paglabay": "(n) passing of time; act of throwing (verbal noun)",

  // Una (first / lead / prioritize)
  "unang": "(adj) first; initial (ordinal adjective with linker -ng)",
  "nag-una": "(v/adj) is leading; goes first; foremost (progressive / stative, actor focus)",
  "nag-unang": "(adj) leading; foremost; primary (linked participle modifying a noun)",
  "nanguna": "(v) led; took the lead; ranked first (past / progressive, actor focus)",
  "miuna": "(v) went first; went ahead (past / completed, actor focus)",
  "nauna": "(v/adj) went first; came earlier; preceding (past / stative)",
  "nahauna": "(adj/v) earliest; first; went ahead (past / stative adjective)",
  "mag-una": "(v) will go first; to lead the way (future / infinitive, actor focus)",
  "pag-una": "(n) going first; taking the lead (verbal noun)",
  "unahon": "(v) to be prioritized; will be done first (future / infinitive, object focus)",
  "gipangunahan": "(v) was led by; was spearheaded by (past / completed, location focus)",
  "mag-uuna": "(n) forerunner; pioneer; one who goes first (agent noun)",

  // Experiencer states (gi- + bodily/emotional state)
  "gigutom": "(v/adj) is hungry; felt hungry (experiencer state, ongoing / past)",
  "giuhaw": "(v/adj) is thirsty; felt thirsty (experiencer state, ongoing / past)",
  "gikapoy": "(v/adj) is tired; felt exhausted (experiencer state, ongoing / past)",
  "giduka": "(v/adj) is sleepy; felt drowsy (experiencer state, ongoing / past)",
  "gihilantan": "(v/adj) has a fever; felt feverish (experiencer state, ongoing / past)",
  "gitugnaw": "(v/adj) feels cold; got chilled (experiencer state, ongoing / past)",
  "gikasubo": "(v) was saddened by; regretted (past / completed experiencer verb)",

  // Measurement nouns (gi-...-on)
  "gitas-on": "(n) height; length (measurement / extent noun)",
  "gidak-on": "(n) size; magnitude (measurement / extent noun)",
  "gibug-aton": "(n) weight; heaviness (measurement / extent noun)",
  "gidaghanon": "(n) quantity; amount; count (measurement / extent noun)",
  "gilapdon": "(n) width; breadth (measurement / extent noun)",
  "giladmon": "(n) depth (measurement / extent noun)",
  "gilay-on": "(n) distance; remoteness (measurement / extent noun)",

  // Specific lexicalized/idiomatic & previously corrupted entries
  "makamao": "(v/adj) knows how to; is capable of; skilled (ability / stative)",
  "makamaong": "(adj) capable; skilled; knowing how (linked ability adjective)",
  "makaako": "(v) can bear to; has the heart to; dares to (potential, actor focus)",
  "inato": "(adj/adv) informal; home-style; local; our way (possessive manner form)",
  "pagtulun-an": "(n) lesson; teaching; doctrine (derived verbal noun)",
  "makat-unan": "(v) can be learned; will be learned (potential, location / object focus)",
  "nakalitan": "(v) was surprised; was caught off guard (past potential / accidental)",
  "pasidaan": "(n/v) warning; caution; give warning (derived noun / verb)",
  "palandunga": "(v) ponder!; reflect on it! (imperative, object focus)",
  "hilabi": "(adv) especially; exceedingly; above all (intensifying adverb)",
  "hilabihan": "(adj/adv) extreme; excessive; very much (intensified form)",
  "nakaparat": "(v/adj) what makes it frustrating or disappointing (stative / idiomatic)",
  "nahimutangan": "(n) location; position; situation (locative / stative noun)",
  "nahimutang": "(v/adj) is located; situated; placed (stative / past)",
  "kalibotan": "(n) world; earth (collective / abstract noun)",
  "kalibutan": "(n) world; earth (collective / abstract noun)",
  "pagkahuman": "(adv/conj) after; afterward; upon finishing (temporal / completion form)",
  "pagkakaron": "(adv) for now; at present; currently (temporal adverbial form)",
  "pagkatinuod": "(adv/n) truly; in truth; truthfulness (adverbial / abstract form)",
  "pagkanindot": "(adj/n) how beautiful!; beauty (exclamatory / abstract noun)",
  "pagkaanindot": "(adj/n) how lovely!; elegance; beauty (exclamatory / abstract noun)",
  "pagkagabii": "(adv) when night fell; at night (temporal completion form)",
  "pagkabuntag": "(adv) the next morning; when morning came (temporal completion form)",
  "pagkaugma": "(adv) the next day; on the following day (temporal completion form)",
  "kagab-ihon": "(n) evening; nightfall; nighttime (temporal abstract noun)",
  "pagkapantay-pantay": "(n) equality; being equal (abstract noun)",
  "gidili": "(v/adj) is forbidden; was prohibited (past / stative, object focus)",
  "pagdili": "(n) prohibition; ban; act of forbidding (verbal noun)",
  "nagtinabangay": "(v) are helping each other; helped one another (reciprocal progressive / past)",
  "magtinabangay": "(v) will help each other; to help one another (reciprocal future / infinitive)",
  "makigtinabangay": "(v) will cooperate with; will join in helping one another (social reciprocal)",
  "mag-asawa": "(n) married couple; husband and wife (reciprocal kinship noun)",
  "magtiayon": "(n) married couple; spouses (reciprocal kinship noun)",
  "magig-agaw": "(n) cousins (to each other) (reciprocal kinship noun)",
  "magsoon": "(n) siblings; brothers and sisters (reciprocal kinship noun)",
  "magsuon": "(n) siblings; brothers and sisters (reciprocal kinship noun)",
  "mananahi": "(n) tailor; seamstress (occupational agent noun)",
  "magsasaka": "(n) farmer (occupational agent noun)",
  "mag-uuma": "(n) farmer; peasant (occupational agent noun)",
  "mangingisda": "(n) fisherman (occupational agent noun)",
  "mananagat": "(n) fisherman; seafarer (occupational agent noun)",
  "magsusulat": "(n) writer; author (occupational agent noun)",
  "magtutudlo": "(n) teacher; instructor (occupational agent noun)",
  "magsisibya": "(n) broadcaster; announcer (occupational agent noun)",
  "manlalaban": "(n) lawyer; attorney; defender (occupational agent noun)",
  "mananaog": "(n) winner; victor (agent noun)",
  "mamalitay": "(n) buyer; shopper; customer (agent noun)",
  "molupyo": "(n) resident; inhabitant (agent noun)",
  "molopyo": "(n) resident; inhabitant (agent noun)",
  "namasol": "(v) went fishing with hook and line (past / progressive, actor focus)",
  "gipadalhan": "(v) was sent (something) (past / completed causative, recipient focus)",
  "gipan-an": "(v) was baited (past / completed, location / object focus)",
  "nag-ulang": "(v) stood between; separated (past / progressive, actor focus)",
  "nagbinisaya": "(v) is speaking Visayan / Cebuano; spoke Visayan (progressive / past, actor focus)",
  "magbinisaya": "(v) will speak Visayan / Cebuano; to speak Visayan (future / infinitive, actor focus)",
  "binisayang": "(adj) Visayan / Cebuano (language adjective with linker -ng)",
  "sinugboanon": "(n/adj) Cebuano language or native of Cebu (derived language / demonym)",
  "sugboanon": "(n/adj) Cebuano; native of Cebu (demonym / gentilic)",
  "sinultihan": "(n) language; dialect; manner of speaking (resultative noun)",
  "panultihon": "(n) proverb; saying; maxim (derived noun)",
  "pinulongan": "(n) language; tongue (derived noun)",
  "ginikanan": "(n) parent; ancestor; origin (resultative noun)",
  "gigikanan": "(n) origin; source; place of origin (locative / resultative noun)",
  "kinabuhi": "(n) life; existence (abstract / resultative noun)",
  "kahimtang": "(n) condition; situation; state (abstract noun)",
  "pinaagi": "(prep/n) by means of; through; method (instrumental preposition / noun)",
  "pamaagi": "(n) method; way; procedure (derived noun)",
  "pamaaging": "(n) method; system (linked noun modifying a clause)",
  "paaging": "(n) way; manner; method (linked noun modifying a clause)",
  "panihapon": "(n) dinner; supper (derived meal noun)",
  "maniudto": "(v) will have lunch; to eat lunch (future / infinitive, actor focus)",
  "pamanhonon": "(n) fiancé; groom-to-be (derived noun)",
  "pag-umangkon": "(n) nephew; niece (derived kinship noun)",
  "kamagulangan": "(n/adj) eldest child; oldest sibling (superlative noun / adjective)",
  "kinamanghoran": "(n/adj) youngest child; youngest sibling (superlative noun / adjective)",
  "kinaadman": "(n) wisdom; knowledge; learning (superlative abstract noun)",
  "gingharian": "(n) kingdom; realm; monarchy (derived locative noun)",
  "piniliay": "(n) election; voting (reciprocal noun)",
  "panagtigom": "(n) gathering; assembly; get-together (collective verbal noun)",
  "kabatan-onan": "(n) youth; young people (collective noun)",
  "kapupud-an": "(n) archipelago; group of islands (collective noun)",
  "katingog": "(n) consonant sound or letter (derived linguistic noun)",
  "punglihokon": "(n) verb (derived grammatical noun)",
  "punglihok": "(n) verb",
  "kausa": "(adv) once; one time (shortened multiplicative adverb)",
  "makausa": "(adv) once; one time (multiplicative adverb)",
  "makadaghan": "(adv) many times; frequently; often (multiplicative adverb)",
  "gikinahanglan": "(v/adj) is needed; was required; necessary (past / stative, object focus)",
  "nagkinahanglan": "(v) needs; is in need of; needed (progressive / stative, actor focus)",
  "kinahanglanon": "(n/v) necessity; requirement; to be needed (derived noun / future object focus)",
  "mokabat": "(v) will amount to; will reach (future, actor focus)",
  "mikabat": "(v) amounted to; reached (past, actor focus)",
  "nikabat": "(v) amounted to; reached (past, actor focus)",
  "nagkalain-lain": "(adj) various; diverse; assorted (plural / distributive adjective)",
  "nagkalainlain": "(adj) various; diverse; assorted (plural / distributive adjective)",
  "nagkahinay": "(v) is slowing down; is weakening gradually (gradual progressive, actor focus)",
  "nagkadugo": "(v/adj) is bleeding; bloodied (gradual / stative progressive)",
  "nagduha-duha": "(v) is doubting; hesitates; hesitated (progressive / past, actor focus)",
  "pagduhaduha": "(n) doubt; hesitation; act of doubting (verbal noun)",
  "nagsapot": "(v/adj) is in a bad mood; got irritated (stative / progressive)",
  "nagmahay": "(v) regrets; felt remorse (progressive / past, actor focus)",
  "nagkanayon": "(v) stated; went on to say (past / narrative, actor focus)",
  "nag-uban": "(v) accompanied; went together; is with (progressive / past, actor focus)",
  "mouban": "(v) will accompany; will go along with (future, actor focus)",
  "miuban": "(v) accompanied; went along with (past, actor focus)",
  "niuban": "(v) accompanied; went along with (past, actor focus)",
  "kauban": "(n) companion; colleague; partner (associative noun)",
  "inubanan": "(prep/adj) accompanied by; together with (participial preposition)",
  "makighigala": "(v) will befriend; to make friends with (future social / participatory)",
  "nangisog": "(v) got angry; acted fiercely or bravely (past / progressive, actor focus)",
  "naghari": "(v) reigned; ruled; prevailed (past / progressive, actor focus)",
  "gihimasmohan": "(v) was treated with a traditional remedy for pasmo (past, recipient focus)",
  "gitambalan": "(v) was treated medically; was healed (past / completed, recipient focus)",
  "nagtumong": "(v) aims at; refers to; is directed toward (progressive / stative, actor focus)",
  "nipasaka": "(v) filed (a case); raised; brought up (past causative, actor focus)",
  "magbulang": "(v) will hold a cockfight; to engage in cockfighting (future, actor focus)",
  "magkatagkatag": "(v) will scatter all over; to spread out widely (future / intensive, actor focus)",
  "nakaugat": "(v) took root; became deeply rooted (past potential / completed, actor focus)",
  "motunhay": "(v) will endure; will last long (future, actor focus)",
  "nagtunhay": "(v) endures; continues to last (progressive / stative, actor focus)",
  "makalibog": "(adj/v) confusing; puzzling (causative adjective)",
  "makahubog": "(adj/v) intoxicating; can make one drunk (causative adjective)",
  "makalipay": "(adj/v) joyful; pleasing; brings happiness (causative adjective)",
  "makaluluoy": "(adj) pitiful; pitiable (causative / intensive adjective)",
  "palabihon": "(v) to be preferred; will be favored over (future causative, object focus)",
  "paghusay": "(n) settlement; resolution; court hearing (verbal noun)",
  "pagbag-o": "(n) change; renewal; act of renewing (verbal noun)",
  "paglapas": "(n) violation; transgression; act of violating (verbal noun)",
  "paghuot": "(n) crowding; congestion; tightening (verbal noun)",
  "pagsaba": "(n) making noise; uproar (verbal noun)",
  "pagbansay": "(n) training; practice; drill (verbal noun)",
  "pagkalit": "(n/adv) suddenness; doing something suddenly (verbal noun)",
  "pagdasig": "(n) encouragement; inspiration; act of motivating (verbal noun)",
  "pagdaghan": "(n) increase; multiplication; growing in number (verbal noun)",
  "paghingpit": "(n) perfecting; completion (verbal noun)",
  "pagtataw": "(n) clarification; emphasizing; stating clearly (verbal noun)",
  "pagtin-aw": "(n) clarification; making clear (verbal noun)",
  "pagsidlak": "(n) shining; sunrise; radiance (verbal noun)",
  "pagminyo": "(n) marrying; getting married (verbal noun)",
  "pagkaminyo": "(n) married state; marriage (abstract noun)",
  "pagkulang": "(n) shortcoming; failing; falling short (verbal noun)",
  "nagkulang": "(v) fell short; is lacking (progressive / past, actor focus)",
  "magdugay": "(v) will take long; will stay long (future, actor focus)",
  "maglisod": "(v) will struggle; will have difficulty (future, actor focus)",
  "naglisod": "(v) is struggling; had difficulty (progressive / past, actor focus)",
  "pagbati": "(n) feeling; emotion; sensation (verbal noun)",
  "pag-andam": "(n) preparation; act of preparing (verbal noun)",
  "pagpangandam": "(n) preparations; getting ready (plural / distributive verbal noun)",
  "pagpanguma": "(n) farming; agriculture (distributive verbal noun)",
  "panguma": "(n/v) farming; tilling the land (distributive noun / verb)",
  "pag-apil": "(n) participation; joining; inclusion (verbal noun)",
  "paggikan": "(n) departure; leaving; coming from (verbal noun)",
  "paghuman": "(n/adv) finishing; completion; after finishing (verbal noun)",
  "pagmahal": "(n) love; affection; cherishing (verbal noun)",
  "pagpadayon": "(n) continuation; act of continuing (causative verbal noun)",
  "padayonon": "(v) to be continued; will be carried on (future causative, object focus)",
  "gipadayon": "(v) was continued; was carried on (past / completed causative, object focus)",
  "ipadayon": "(v) to be continued; keep going with (future / infinitive causative, object focus)",
  "nagpadayon": "(v) is continuing; continued (progressive / past causative, actor focus)",
  "magpadayon": "(v) will continue; to keep going (future / infinitive causative, actor focus)",
  "mipadayon": "(v) continued; went on (past causative, actor focus)",
  "padayon": "(v/adv) continue; keep going; onward (causative / directional)",
  "gipadayag": "(v) was expressed; was declared; was revealed (past causative, object focus)",
  "gipahayag": "(v) was stated; was declared; was announced (past causative, object focus)",
  "nagpahayag": "(v) stated; declared; is announcing (progressive / past causative, actor focus)",
  "ipahayag": "(v) to be declared; will be stated (future / infinitive causative, object focus)",
  "kapahayag": "(n) statement; sentence; expression (abstract / derived noun)",
  "pagpuyo": "(n) living; residing; way of life (verbal noun)",
  "nagpuyo": "(v) lives; is living; resided (progressive / stative, actor focus)",
  "mopuyo": "(v) will live; will reside (future, actor focus)",
  "magpuyo": "(v) will live; to reside; to stay calm (future / infinitive, actor focus)",
  "mipuyo": "(v) lived; resided (past, actor focus)",
  "nipuyo": "(v) lived; resided (past, actor focus)",
  "gipuy-an": "(v) was lived in; is inhabited (past / stative, location focus)",
  "puy-anan": "(n) dwelling; residence; home (locative noun)",
  "nakabalo": "(v) knew; found out; learned (past potential, actor focus)",
  "makabalo": "(v) can know; will find out (potential, actor focus)",
  "kahibalo": "(v/n) knows; is aware; knowledge (stative / short potential)",
  "mahibalo": "(v) will know; will find out (potential, actor focus)",
  "nahibalo": "(v) knows; knew; is aware (stative / past potential)",
  "nahibaloan": "(v) was found out; became known (past potential, location / object focus)",
  "hibaloan": "(v) will be known; to find out (future / infinitive, location / object focus)",
  "nakaplagan": "(v) was found; was discovered (past potential, location / object focus)",
  "mangaon": "(v) will eat (together / plural); let us eat (future plural, actor focus)",
  "nangaon": "(v) ate (together / plural); are eating (past / progressive plural, actor focus)",
  "ipakaon": "(v) to feed; to be given to eat (future / infinitive causative, conveyance focus)",
  "pakaon": "(v/n) feed; feeding; banquet (causative verb / noun)",
  "mikaon": "(v) ate (past / completed, actor focus)",
  "nikaon": "(v) ate (past / completed, actor focus)",
  "pagkaon": "(n) food; meal; act of eating (verbal noun)",
  "daling": "(adj/adv) quick; fast; easy (linked form modifying a noun or verb)",
  "pinakabag-ong": "(adj) newest; latest; most recent (superlative adjective with linker -ng)",
  "midako": "(v) grew bigger; increased in size (past / completed, actor focus)",
  "mudako": "(v) will grow bigger; will expand (future, actor focus)",
  "modako": "(v) will grow bigger; will expand (future, actor focus)",
  "mikalit": "(v) suddenly acted; happened abruptly (past, actor focus)",
  "nikalit": "(v) suddenly acted; happened abruptly (past, actor focus)",
  "motupad": "(v) will sit or stand beside (future, actor focus)",
  "moulan": "(v) will rain (future, actor focus)",
  "nag-ulan": "(v) is raining; rained (progressive / past, actor focus)",
  "miulan": "(v) rained (past, actor focus)",
  "niulan": "(v) rained (past, actor focus)",
  "nagdali-dali": "(v) hurried; is rushing (progressive / past intensive, actor focus)",
  "namatyan": "(n/v) bereaved of; place of a wake (locative / stative noun)",
  "usahan": "(adj/n) singular; single unit (derived grammatical adjective)",
  "unsaon": "(adv/v) how (to do); what to do with (interrogative object-focus verb)",
  "unsay": "(pron) what is (interrogative pronoun contracted with subject marker -y)",
  "kinsay": "(pron) who is (interrogative pronoun contracted with subject marker -y)",
  "walay": "(v/prep) has no; without; there is no (negative existential contracted with -y)",
  "wala'y": "(v/prep) has no; without; there is no (negative existential contracted with 'y)",
  "naa'y": "(v) there is; has (existential verb contracted with 'y)",
  "niay": "(v) here is; has here (proximal existential contracted with -y)",
  "ibabaw": "(n/prep) top; above; surface (locative noun / preposition)",
  "ilalom": "(n/prep) bottom; under; beneath (locative noun / preposition)",
  "itaas": "(n/prep/v) top; above; raise up (locative noun / conveyance verb)",
  "kaayo": "(adv) very; very much; really (intensifying adverb)",
  "paman": "(particle) even still; also (emphatic particle combination)",
  "liboan": "(num) thousands (collective numeral)",
  "gatusan": "(num) hundreds (collective numeral)",
  "minilyon": "(num) millions (collective numeral)",
  "daghang": "(adj) many; much; a lot of (quantifier with linker -ng)",
  "dakong": "(adj) big; large; great (adjective with linker -ng)",
  "maayong": "(adj) good; fine; well (adjective with linker -ng)",
  "miaging": "(adj) past; last; previous (past participle with linker -ng)",
  "niaging": "(adj) past; last; previous (past participle with linker -ng)",
  "nangaging": "(adj) past; bygone; previous (plural past participle with linker -ng)",
  "nahimong": "(v/adj) became; turned into (past potential verb with linker -ng)",
  "mamahimong": "(v/adj) can become; may be; possible (potential verb with linker -ng)",
  "mamahimo": "(v/adj) can become; may be; possible (potential / stative)",
  "pagkahimong": "(n) becoming; turning into (abstract verbal noun with linker -ng)",
  "mahimo": "(v) can; may; will become; is possible (potential, object focus)",
  "nahimo": "(v) became; was made; was done (past potential, object focus)",
  "katapusan": "(n/adj) end; conclusion; final (abstract noun)",
  "kaugalingon": "(n/adj) oneself; one's own (reflexive noun / adjective)",
  "kaugalingon'g": "(adj) one's own (reflexive adjective with linker 'g)",
  "kaugalingong": "(adj) one's own (reflexive adjective with linker -ng)",
  "kadaghanan": "(n/pron) majority; most (collective noun)",
  "katawhan": "(n) people; public; humanity (collective noun)",
  "katilingban": "(n) society; community (collective noun)",
  "kapunongan": "(n) organization; association; union (collective noun)",
  "kalainan": "(n) difference; distinction (abstract noun)",
  "kalahian": "(n) difference; variety; distinction (abstract noun)",
  "kasinatian": "(n) experience (abstract noun)",
  "kalamboan": "(n) progress; growth; prosperity (abstract noun)",
  "kamatayon": "(n) death; mortality (abstract noun)",
  "kalipay": "(n) joy; happiness (abstract noun)",
  "kasakit": "(n) pain; sorrow; suffering (abstract noun)",
  "kalisod": "(n) difficulty; hardship (abstract noun)",
  "kaguol": "(n) sadness; grief; worry (abstract noun)",
  "kahadlok": "(n) fear; fright (abstract noun)",
  "kasuko": "(n) anger; wrath (abstract noun)",
  "kalinaw": "(n) peace; calm; tranquility (abstract noun)",
  "kahayag": "(n) light; brightness (abstract noun)",
  "kangitngit": "(n) darkness (abstract noun)",
  "kainit": "(n) heat; warmth (abstract noun)",
  "kabugnaw": "(n) coldness; coolness (abstract noun)",
  "katin-aw": "(n) clarity; clearness (abstract noun)",
  "kabaskog": "(n) vigor; vitality; health (abstract noun)",
  "kadasig": "(n) enthusiasm; zeal; energy (abstract noun)",
  "kalig-on": "(n) strength; firmness; resilience (abstract noun)",
  "kakusog": "(n) strength; power; speed (abstract noun)",
  "kagamhanan": "(n) government; authority; power (collective / abstract noun)",
  "kagawasan": "(n) freedom; liberty; independence (abstract noun)",
  "kamatuoran": "(n) truth; reality; fact (abstract noun)",
  "katungod": "(n) right; entitlement; duty (abstract noun)",
  "katungdanan": "(n) duty; responsibility; office (abstract noun)",
  "kaayohan": "(n) goodness; welfare; benefit (abstract noun)",
  "kadaotan": "(n) evil; harm; damage (abstract noun)",
  "kalampusan": "(n) success; achievement (abstract noun)",
  "kaugmaon": "(n) future; tomorrow (abstract noun)",
  "kanhiay": "(adv) formerly; in the past; once (temporal adverb)",
  "tunghaan": "(n) school; academy (locative noun)",
  "simbahan": "(n) church; place of worship (locative noun)",
  "lingkoranan": "(n) seat; chair; bench (locative / instrumental noun)",
  "sakyanan": "(n) vehicle; ride; transport (instrumental noun)",
  "tugpahanan": "(n) airport; airfield; landing strip (locative noun)",
  "baroganan": "(n) stand; principle; firm position (abstract / locative noun)",
  "abohan": "(n) hearth; traditional cooking stove (locative noun)",
  "punoan": "(n) tree trunk; base; chief authority (derived noun)",
  "baybayon": "(n) seashore; beach; coastline (derived locative noun)",
  "utanon": "(n) vegetable (derived noun)",
  "apohan": "(n) grandparent (derived kinship noun)",
  "iyaan": "(n) aunt (derived kinship noun)",
  "buotan": "(adj) kind; good-hearted; well-behaved (attributive adjective)",
  "malipayon": "(adj) happy; joyful; cheerful (characterizing adjective)",
  "matinahuron": "(adj) respectful; polite; courteous (characterizing adjective)",
  "matinabangon": "(adj) helpful; supportive (characterizing adjective)",
  "mapasalamaton": "(adj) grateful; thankful (characterizing adjective)",
  "mapailubon": "(adj) patient; enduring; forbearing (characterizing adjective)",
  "mapaubsanon": "(adj) humble; modest (characterizing adjective)",
  "matinud-anon": "(adj) honest; truthful; faithful (characterizing adjective)",
  "makataronganon": "(adj) just; fair; righteous (characterizing adjective)",
  "madanihon": "(adj) attractive; persuasive; appealing (characterizing adjective)",
  "maiyahon": "(adj) selfish; self-centered (characterizing adjective)",
  "ikaduha": "(adj) second; 2nd (ordinal number)",
  "ikatulo": "(adj) third; 3rd (ordinal number)",
  "ikaupat": "(adj) fourth; 4th (ordinal number)",
  "ikalima": "(adj) fifth; 5th (ordinal number)",
  "ikaunom": "(adj) sixth; 6th (ordinal number)",
  "ikapito": "(adj) seventh; 7th (ordinal number)",
  "ikawalo": "(adj) eighth; 8th (ordinal number)",
  "ikasiyam": "(adj) ninth; 9th (ordinal number)",
  "ikanapulo": "(adj) tenth; 10th (ordinal number)",
  "tagsulat": "(n) writer; author (occupational noun)",
  "tagbuhat": "(n) maker; creator; doer (agent noun)",
  "binuhat": "(n) creature; creation; something made (resultative noun)",
  "binuhatan": "(n) deed; work; action (resultative noun)",
  "hinulaman": "(adj/n) borrowed; loaned; on loan (resultative adjective)",
  "pinalit": "(adj/n) bought; store-bought; purchased (resultative adjective)",
  "minahal": "(adj/n) beloved; dearly loved; loved one (resultative adjective / noun)",
  "sinulat": "(n/adj) written work; writing; written (resultative noun / participle)",
  "sinugdanan": "(n) beginning; start; origin (resultative / locative noun)",
  "nagkahulogan": "(v) means; signifies (progressive / stative, location focus)",
  "kahulogan": "(n) meaning; significance; definition (abstract noun)",
  "kahulugan": "(n) meaning; significance; definition (abstract noun)",
  "magbinuotan": "(v) will behave well; to act kindly (future / infinitive, actor focus)",
  "panganlan": "(v) will be named; to name (future / infinitive, location focus)",
  "gipahinumdoman": "(v) was reminded (past / completed causative, recipient focus)",
  "gipasiugdahan": "(v) was initiated; was spearheaded; was launched (past / completed, location focus)",
};

// ============================================================================
// 3. CANONICAL ROOT VERB / BASE GLOSSES (fixes homonyms & noisy Wolff entries)
// ============================================================================
const ROOT_VERB_GLOSSES = {
  "ingon": "say; tell",
  "hatag": "give",
  "kaon": "eat",
  "kita": "see",
  "himo": "make; do",
  "sulti": "speak; tell",
  "sulat": "write",
  "tabang": "help; assist",
  "kuha": "get; take",
  "gamit": "use",
  "dala": "bring; carry",
  "agi": "pass through; experience",
  "tan-aw": "look at; watch",
  "ayo": "fix; repair; heal",
  "pangayo": "ask for; request",
  "hunahuna": "think; consider",
  "palit": "buy; purchase",
  "basa": "read",
  "buhat": "do; make",
  "bati": "feel; sense",
  "butang": "put; place",
  "adto": "go",
  "ari": "come here",
  "tubag": "answer; reply",
  "abot": "arrive; reach",
  "abut": "arrive; reach",
  "balik": "return; go back",
  "dawat": "receive; accept",
  "gawas": "go out; exit",
  "hibalo": "know; find out",
  "balo": "know; find out",
  "sunod": "follow",
  "dungog": "hear",
  "lupad": "fly",
  "tudlo": "teach; point",
  "pangutana": "ask",
  "hilak": "cry; weep",
  "uli": "return home; go home",
  "buhi": "live; release",
  "tawag": "call",
  "gikan": "come from; leave",
  "human": "finish; complete",
  "sabot": "understand",
  "bantay": "watch over; guard",
  "dula": "play",
  "apil": "join; include",
  "lakaw": "walk; leave",
  "hunong": "stop",
  "saka": "climb; go up",
  "pili": "choose; select",
  "daog": "win; defeat",
  "mugna": "create; invent",
  "hinumdom": "remember; recall",
  "sugod": "start; begin",
  "sakay": "ride; board",
  "tuon": "study; learn",
  "hisgot": "mention; discuss",
  "patik": "print; publish",
  "isip": "consider; count",
  "tuo": "believe; obey",
  "tukod": "build; establish",
  "dagan": "run",
  "biya": "leave behind; abandon",
  "sulod": "enter; go inside",
  "lihok": "move; act",
  "tulog": "sleep",
  "patay": "kill; die",
  "barog": "stand up",
  "hiusa": "unite",
  "lingkod": "sit down",
  "luwas": "save; rescue",
  "inom": "drink",
  "pahiyom": "smile",
  "puyo": "live; reside",
  "hulagway": "describe; depict",
  "pasaylo": "forgive; pardon",
  "litok": "pronounce; utter",
  "bukal": "boil",
  "ihi": "urinate",
  "igo": "hit; strike",
  "uyon": "agree; approve",
  "gula": "come out; exit",
  "bilin": "leave behind",
  "tuyo": "intend; do on purpose",
  "baton": "acquire; possess",
  "mata": "wake up",
  "katawa": "laugh",
  "andam": "prepare",
  "lambo": "grow; prosper; develop",
  "sayaw": "dance",
  "sukol": "resist; fight back",
  "suway": "try; attempt",
  "tupad": "sit or stand beside",
  "ulan": "rain",
  "kupot": "hold; grasp",
  "tala": "record; list",
  "kamang": "crawl; creep",
  "ngalan": "name; call",
  "putos": "wrap; pack",
  "tutok": "stare; focus",
  "tubo": "grow; sprout",
  "ginhawa": "breathe",
  "tago": "hide; keep secret",
  "mahal": "love; cherish",
  "damgo": "dream",
  "mantala": "publish; proclaim",
  "pangandoy": "long for; aspire to",
  "paningkamot": "strive; work hard for",
  "latid": "outline; prescribe",
  "mithi": "cherish; aspire to",
  "sinati": "experience",
  "kalit": "surprise; happen suddenly",
  "dayon": "continue; proceed",
  "una": "go first; lead",
  "ila": "recognize; know",
  "dili": "forbid; refuse",
  "kaplag": "find; discover",
  "tambal": "treat; cure",
  "tumong": "aim at; refer to",
  "uban": "accompany; go with",
  "libot": "surround; go around",
  "sala": "sin; err",
  "babag": "block; obstruct",
  "duhaduha": "doubt; hesitate",
  "lapas": "violate; exceed",
  "husay": "settle; resolve",
  "bag-o": "change; renew",
  "dasig": "encourage; inspire",
  "tin-aw": "clarify; make clear",
  "tataw": "state clearly; clarify",
  "hingpit": "perfect; complete",
  "sidlak": "shine",
  "minyo": "marry",
  "kulang": "lack; fall short",
  "dugay": "take long; delay",
  "lisod": "struggle; have difficulty",
  "lipay": "rejoice; make happy",
  "saba": "make noise",
  "huot": "crowd; tighten",
  "bansay": "practice; train",
  "ani": "harvest",
  "isa": "raise; lift",
  "uga": "dry",
  "dako": "grow big",
  "gamay": "grow small; lessen",
  "taas": "rise; lengthen",
  "ubos": "lower; go down",
  "hadlok": "fear; frighten",
  "suko": "get angry",
  "guol": "worry; grieve",
  "hulog": "fall; drop",
  "abli": "open",
  "sira": "close",
  "luto": "cook",
  "hugas": "wash",
  "ligo": "bathe",
  "limpyo": "clean",
  "laba": "wash clothes",
  "kanta": "sing",
  "tugtog": "play music",
  "dagan": "run",
  "ambak": "jump",
  "langoy": "swim",
  "sakay": "ride",
  "bayad": "pay",
  "utang": "borrow; owe",
  "hulam": "borrow",
  "baligya": "sell",
  "puli": "replace; take turns",
  "ilis": "change; replace",
  "sakit": "hurt; ache",
  "kuyog": "go along with; accompany",
  "huwat": "wait",
  "hulat": "wait",
  "paabot": "wait for; expect",
  "pangita": "look for; search",
  "sugot": "agree; consent",
  "balibad": "refuse; decline",
  "tuman": "fulfill; obey",
  "salig": "trust; rely on",
  "laum": "hope; expect",
  "laom": "hope; expect",
  "ampo": "pray",
  "halad": "offer; dedicate",
  "simba": "worship; attend church",
  "pasalamat": "thank; give thanks",
  "pangaliya": "pray; supplicate",
  "dani": "persuade; attract",
  "tingug": "sound; speak up",
  "tingog": "sound; speak up",
  "amgo": "realize; become aware of",
  "tigom": "gather; save",
  "pundok": "gather; group together",
  "tapok": "gather; assemble",
  "bahin": "divide; share",
  "dugang": "add; increase",
  "kuha": "take; get",
  "ibanan": "reduce; subtract",
  "iban": "reduce; lessen",
  "puno": "fill; add to",
  "tapos": "end; finish",
  "human": "finish",
  "undang": "stop; quit",
  "hunong": "stop",
  "pahuway": "rest",
  "pahulay": "rest",
  "bangon": "get up; rise",
  "higda": "lie down",
  "dawat": "receive; accept",
  "hatod": "deliver; escort",
  "padala": "send",
  "kuha": "get; fetch",
  "bitbit": "carry by hand",
  "alsa": "lift",
  "bira": "pull",
  "tulod": "push",
  "duso": "push; advocate",
  "tukmod": "push; motivate",
  "kab-ot": "reach; achieve",
  "abot": "reach; arrive",
  "kuptan": "hold",
  "gunit": "hold; grip",
  "buhi": "let go; live",
  "dakop": "catch; arrest",
  "gukod": "chase; pursue",
  "ikyas": "escape; flee",
  "dagan": "run",
  "laktaw": "skip",
  "tabok": "cross over",
  "subay": "follow; trace",
  "susi": "examine; investigate",
  "tan-aw": "look at; watch",
  "lantaw": "view; watch",
  "sud-ong": "gaze at; observe",
  "paniid": "observe; watch closely",
  "paminaw": "listen",
  "dungog": "hear",
  "simhot": "smell; sniff",
  "tilaw": "taste; try",
  "hikap": "touch",
  "hapyod": "stroke; caress",
  "gakos": "hug; embrace",
  "halok": "kiss",
  "hawok": "kiss",
  "katawa": "laugh",
  "ngisi": "grin; smile",
  "hilak": "cry",
  "syagit": "shout; scream",
  "singgit": "shout; yell",
  "hunghong": "whisper",
  "estorya": "talk; tell a story",
  "istorya": "talk; chat",
  "sulti": "speak; say",
  "pulong": "speak; utter",
  "hangyo": "request; plead",
  "sugo": "command; order",
  "badlong": "scold; reprimand",
  "kasaba": "scold",
  "dayeg": "praise",
  "saulog": "celebrate",
  "saad": "promise",
  "panumpa": "swear; vow",
  "bakak": "lie; tell a falsehood",
  "limbong": "cheat; deceive",
  "ilad": "deceive; trick",
  "kawat": "steal",
  "tulis": "rob",
  "away": "fight; quarrel",
  "sumbag": "punch",
  "patid": "kick",
  "sagpa": "slap",
  "bunal": "beat; hit",
  "pusil": "shoot",
  "dunggab": "stab",
  "tigbas": "hack; slash",
  "putol": "cut; sever",
  "gunting": "cut with scissors",
  "hiwa": "slice",
  "buak": "break; shatter",
  "guba": "destroy; break",
  "sunog": "burn",
  "lunod": "sink; drown",
  "lumos": "drown",
  "wagtang": "lose; disappear",
  "wala": "lose; vanish",
  "pakyas": "fail",
  "sayop": "err; make a mistake",
  "basol": "blame; regret",
  "mahay": "regret",
  "pasaylo": "forgive",
  "kaloy-i": "have mercy on",
  "luoy": "pity; have mercy on",
  "gugma": "love",
  "higugma": "love",
  "dumot": "hate; hold a grudge",
  "kasina": "envy",
  "selos": "be jealous",
  "kaulaw": "be ashamed",
  "ulaw": "shame; embarrass",
  "garbo": "be proud of",
  "katingala": "wonder; be amazed",
  "tingala": "wonder; marvel",
  "kurat": "startle; shock",
  "kuyaw": "frighten; endanger",
  "panalipod": "protect; defend",
  "bantay": "guard; watch",
  "alagad": "serve",
  "serbisyo": "serve",
  "trabaho": "work",
  "hago": "toil; work hard",
  "tuyok": "spin; turn around",
  "liso": "turn; twist",
  "lingi": "look back; turn the head",
  "yukbo": "bow; pay respects",
  "luhod": "kneel",
  "dungo": "bow the head",
  "hangad": "look up",
  "pakpak": "applaud; clap",
  "kaway": "wave",
  "tando": "nod in agreement",
  "lingo": "shake the head",
  "pislit": "press; squeeze",
  "kumot": "crumple; squeeze",
  "higot": "tie; bind",
  "badbad": "untie; unravel",
  "tapot": "stick; cling",
  "pilit": "stick; adhere",
  "bulag": "separate; part ways",
  "tipon": "join; combine",
  "sagol": "mix",
  "bubo": "pour",
  "yabo": "spill",
  "tulo": "drip; leak",
  "agos": "flow",
  "baha": "flood",
  "huyop": "blow",
  "hangin": "blow (wind)",
  "kilat": "flash (lightning)",
  "dalugdog": "thunder",
  "linog": "shake (earthquake)",
  "tanom": "plant",
  "tubo": "grow",
  "bunga": "bear fruit",
  "bulak": "bloom; flower",
  "laya": "wither; wilt",
  "paak": "bite",
  "usap": "chew",
  "tulon": "swallow",
  "suka": "vomit",
  "ubo": "cough",
  "hatsing": "sneeze",
  "hagok": "snore",
  "huy-ab": "yawn",
  "tugpa": "land",
  "lupad": "fly",
  "lawig": "sail; voyage",
  "bugsay": "paddle; row",
  "salom": "dive",
  "lutaw": "float",
  "unlod": "sink",
  "pasa": "pass",
  "duso": "push; move forward",
  "han-ay": "arrange; organize",
  "hapsay": "put in order; tidy",
  "tugot": "allow; permit",
  "pugong": "restrain; hold back",
  "pugos": "force; compel",
  "aghat": "urge; encourage",
  "awhag": "urge; call upon",
  "hulga": "threaten",
  "hadlok": "scare; fear",
  "samok": "disturb; bother",
  "hasol": "hassle; bother",
  "disturbo": "disturb",
  "lingaw": "entertain; enjoy",
  "sadya": "make merry; celebrate",
  "suroy": "stroll; go around",
  "bisita": "visit",
  "duaw": "visit",
  "tambong": "attend",
  "apil": "join; participate",
  "biya": "leave",
  "lakaw": "walk; leave",
  "panaw": "journey; travel; pass away",
  "larga": "depart; set off",
  "uli": "go home; return",
  "balik": "return; come back",
  "abot": "arrive",
  "duol": "approach; come near",
  "palayo": "move away",
  "layo": "distance; go far",
  "pabilin": "remain; stay behind",
  "pundo": "stop; stay",
  "tindog": "stand",
  "barog": "stand",
  "lingkod": "sit",
  "higda": "lie down",
  "tulog": "sleep",
  "mata": "wake up",
  "bangon": "rise; get up",
  "sul-ob": "wear; put on",
  "hubo": "take off (clothes)",
  "tapis": "wrap around",
  "tabon": "cover",
  "bukas": "open",
  "ukab": "open",
  "abli": "open",
  "tak-op": "close; shut",
  "sirado": "close",
  "kandado": "lock",
  "sugba": "grill; roast",
  "prito": "fry",
  "sabaw": "make soup",
  "luto": "cook",
  "init": "heat up; warm",
  "pabugnaw": "cool down",
  "bugnaw": "cool; chill",
  "humol": "soak",
  "basa": "wet; read",
  "pauga": "dry",
  "punas": "wipe",
  "trapo": "wipe",
  "silhig": "sweep",
  "lampaso": "scrub",
  "tahi": "sew",
  "habol": "weave; cover with blanket",
  "himo": "make; create",
  "tukod": "build; erect",
  "panday": "build; do carpentry",
  "ayo": "repair; fix",
  "bantog": "make famous",
  "ila": "recognize; identify",
  "timaan": "remember; mark; note",
  "timan": "remember; mark; note",
  "hinumdom": "remember",
  "kalimot": "forget",
  "limot": "forget",
  "hunahuna": "think",
  "huna-huna": "think",
  "tagna": "guess; predict",
  "tuo": "believe",
  "duda": "doubt",
  "sabot": "understand",
  "hibalo": "know",
  "kat-on": "learn",
  "tuon": "study; learn",
  "tudlo": "teach",
  "maymay": "advise; counsel",
  "tambag": "advise; counsel",
  "pahimangno": "warn; advise",
  "pasidaan": "warn",
  "pahibalo": "inform; notify",
  "sumbong": "report; tell on",
  "taho": "report",
  "balita": "report news; inform",
  "sibya": "broadcast; announce",
  "mantala": "publish; proclaim",
  "butyag": "reveal; disclose",
  "padayag": "express; reveal",
  "tagna": "foretell; guess",
  "isip": "consider; count",
  "ihap": "count",
  "kwenta": "calculate; count",
  "sukod": "measure",
  "timbang": "weigh",
  "tandi": "compare",
  "pili": "choose; select",
  "hukom": "judge; decide",
  "desisyon": "decide",
  "uyon": "agree",
  "supak": "oppose; object",
  "babag": "block; oppose",
  "laban": "defend; side with",
  "bulig": "help; assist",
  "tabang": "help; assist",
  "unong": "stand by; share fate with",
  "salbar": "save; rescue",
  "luwas": "save; rescue",
  "bawi": "recover; take back",
  "baylo": "exchange; trade",
  "ilis": "replace; change",
  "hatag": "give",
  "tugyan": "entrust; surrender",
  "bilin": "leave behind",
  "salin": "leave over",
  "hurot": "use up; finish all",
  "tiwas": "finish; complete",
  "human": "finish",
  "sugod": "begin; start",
  "siugda": "initiate; start",
  "padayon": "continue",
  "lahutay": "persevere; endure",
  "antos": "endure; suffer",
  "agwanta": "endure; bear",
  "ilob": "bear patiently; endure",
  "paningkamot": "strive; make an effort",
  "sulay": "try; test",
  "suway": "try; attempt",
  "testing": "test",
  "pamatud": "prove",
  "matuod": "prove; confirm",
  "tinuod": "verify; come true",
  "pamatuod": "prove; testify",
  "saksi": "witness; testify",
  "angkon": "claim; admit; own",
  "dawat": "accept; receive",
  "salikway": "reject; cast aside",
  "biaybiay": "mock; ridicule",
  "yubit": "mock; scorn",
  "tamay": "despise; look down on",
  "tahod": "respect; honor",
  "respeto": "respect",
  "pasidungog": "honor; pay tribute to",
  "salamat": "thank",
  "dayeg": "praise",
  "ampong": "adopt; shelter",
  "atiman": "take care of; attend to",
  "alima": "nurture; care for",
  "amuma": "care for; nurture",
  "buhi": "raise; support; live",
  "dako": "grow up; raise",
  "matuto": "raise; train",
  "tudlo": "teach",
  "giya": "guide",
  "tultol": "guide; find the way",
  "agak": "lead by the hand; guide",
  "kupot": "hold",
  "gunit": "hold",
  "bitay": "hang",
  "sab-it": "hang up",
  "butang": "put; place",
  "pahimutang": "place; settle",
  "hipos": "keep; put away",
  "tago": "hide; store",
  "tipig": "keep; preserve",
  "amping": "take care; guard carefully",
  "bantay": "watch; guard",
  "pabilin": "stay; remain",
  "hunong": "stop",
  "urong": "stop; pause",
  "paabot": "wait for",
  "hulat": "wait",
  "huwat": "wait",
  "apas": "catch up; follow after",
  "sunod": "follow",
  "uban": "go with; accompany",
  "kuyog": "go with; accompany",
  "dala": "bring; carry",
  "hatod": "deliver; bring",
  "kuha": "get; take",
  "punit": "pick up",
  "pupo": "pick (fruit/flowers)",
  "kutlo": "pick; pluck; quote",
  "ani": "harvest",
  "sanggi": "harvest corn",
  "daro": "plow",
  "tanom": "plant",
  "bisbis": "water (plants)",
  "bubod": "scatter feed",
  "pakaon": "feed",
  "ihaw": "slaughter; butcher",
  "lapa": "butcher",
  "panit": "peel; skin",
  "kuskos": "scrub; rub",
  "dugmok": "crush",
  "galing": "grind",
  "bayo": "pound",
  "lubok": "pound",
  "puga": "squeeze",
  "sala": "filter; strain",
  "takos": "measure out",
  "sandok": "ladle; scoop",
  "kabo": "scoop water",
  "sag-ob": "fetch water",
  "kalos": "fetch water",
  "kaligo": "bathe",
  "ligo": "bathe",
  "hugas": "wash",
  "hilam-os": "wash the face",
  "limugmog": "gargle; rinse the mouth",
  "sudlay": "comb",
  "alot": "cut hair",
  "kiskis": "shave; scrape",
  "katol": "itch",
  "kawot": "scratch; dig",
  "kalot": "dig; scratch",
  "lubong": "bury",
  "hukay": "dig up",
  "tuyhakaw": "rise; tower",
  "tugdok": "plant firmly; erect",
  "pabarog": "erect; set upright",
  "tumba": "fall down; knock down",
  "pukan": "topple; fell",
  "ligid": "roll",
  "dakin-as": "slip",
  "pandol": "stumble; trip",
  "hagsa": "crash; collapse",
  "hagbong": "fall; fail",
  "hulog": "fall; drop",
  "tagak": "drop; fall",
  "katag": "scatter",
  "sabwag": "scatter; broadcast",
  "kaylap": "spread; proliferate",
  "tapok": "pile up; gather",
  "pundok": "assemble; gather",
  "tigom": "collect; save",
  "hipos": "put away; tidy up",
};

// ============================================================================
// 4. ENGLISH VERB CONJUGATION ENGINE
// ============================================================================
const IRREGULAR_VERBS = {
  // base: [past, pp, ing, s3]
  "be": ["was", "been", "being", "is"],
  "have": ["had", "had", "having", "has"],
  "do": ["did", "done", "doing", "does"],
  "go": ["went", "gone", "going", "goes"],
  "say": ["said", "said", "saying", "says"],
  "get": ["got", "gotten", "getting", "gets"],
  "make": ["made", "made", "making", "makes"],
  "know": ["knew", "known", "knowing", "knows"],
  "think": ["thought", "thought", "thinking", "thinks"],
  "take": ["took", "taken", "taking", "takes"],
  "see": ["saw", "seen", "seeing", "sees"],
  "come": ["came", "come", "coming", "comes"],
  "give": ["gave", "given", "giving", "gives"],
  "find": ["found", "found", "finding", "finds"],
  "tell": ["told", "told", "telling", "tells"],
  "become": ["became", "become", "becoming", "becomes"],
  "show": ["showed", "shown", "showing", "shows"],
  "leave": ["left", "left", "leaving", "leaves"],
  "feel": ["felt", "felt", "feeling", "feels"],
  "put": ["put", "put", "putting", "puts"],
  "bring": ["brought", "brought", "bringing", "brings"],
  "begin": ["began", "begun", "beginning", "begins"],
  "keep": ["kept", "kept", "keeping", "keeps"],
  "hold": ["held", "held", "holding", "holds"],
  "write": ["wrote", "written", "writing", "writes"],
  "stand": ["stood", "stood", "standing", "stands"],
  "hear": ["heard", "heard", "hearing", "hears"],
  "let": ["let", "let", "letting", "lets"],
  "mean": ["meant", "meant", "meaning", "means"],
  "set": ["set", "set", "setting", "sets"],
  "meet": ["met", "met", "meeting", "meets"],
  "run": ["ran", "run", "running", "runs"],
  "pay": ["paid", "paid", "paying", "pays"],
  "sit": ["sat", "sat", "sitting", "sits"],
  "speak": ["spoke", "spoken", "speaking", "speaks"],
  "lie": ["lay", "lain", "lying", "lies"],
  "lead": ["led", "led", "leading", "leads"],
  "read": ["read", "read", "reading", "reads"],
  "grow": ["grew", "grown", "growing", "grows"],
  "lose": ["lost", "lost", "losing", "loses"],
  "fall": ["fell", "fallen", "falling", "falls"],
  "send": ["sent", "sent", "sending", "sends"],
  "build": ["built", "built", "building", "builds"],
  "understand": ["understood", "understood", "understanding", "understands"],
  "draw": ["drew", "drawn", "drawing", "draws"],
  "break": ["broke", "broken", "breaking", "breaks"],
  "spend": ["spent", "spent", "spending", "spends"],
  "cut": ["cut", "cut", "cutting", "cuts"],
  "rise": ["rose", "risen", "rising", "rises"],
  "drive": ["drove", "driven", "driving", "drives"],
  "buy": ["bought", "bought", "buying", "buys"],
  "wear": ["wore", "worn", "wearing", "wears"],
  "choose": ["chose", "chosen", "choosing", "chooses"],
  "eat": ["ate", "eaten", "eating", "eats"],
  "drink": ["drank", "drunk", "drinking", "drinks"],
  "sleep": ["slept", "slept", "sleeping", "sleeps"],
  "fly": ["flew", "flown", "flying", "flies"],
  "teach": ["taught", "taught", "teaching", "teaches"],
  "catch": ["caught", "caught", "catching", "catches"],
  "fight": ["fought", "fought", "fighting", "fights"],
  "seek": ["sought", "sought", "seeking", "seeks"],
  "throw": ["threw", "thrown", "throwing", "throws"],
  "blow": ["blew", "blown", "blowing", "blows"],
  "win": ["won", "won", "winning", "wins"],
  "feed": ["fed", "fed", "feeding", "feeds"],
  "bleed": ["bled", "bled", "bleeding", "bleeds"],
  "hide": ["hid", "hidden", "hiding", "hides"],
  "bite": ["bit", "bitten", "biting", "bites"],
  "ride": ["rode", "ridden", "riding", "rides"],
  "tear": ["tore", "torn", "tearing", "tears"],
  "bear": ["bore", "borne", "bearing", "bears"],
  "swear": ["swore", "sworn", "swearing", "swears"],
  "sing": ["sang", "sung", "singing", "sings"],
  "swim": ["swam", "swum", "swimming", "swims"],
  "sink": ["sank", "sunk", "sinking", "sinks"],
  "ring": ["rang", "rung", "ringing", "rings"],
  "wake": ["woke", "woken", "waking", "wakes"],
  "forgive": ["forgave", "forgiven", "forgiving", "forgives"],
  "forget": ["forgot", "forgotten", "forgetting", "forgets"],
  "overcome": ["overcame", "overcome", "overcoming", "overcomes"],
  "hit": ["hit", "hit", "hitting", "hits"],
  "hurt": ["hurt", "hurt", "hurting", "hurts"],
  "shut": ["shut", "shut", "shutting", "shuts"],
  "spread": ["spread", "spread", "spreading", "spreads"],
  "lay": ["laid", "laid", "laying", "lays"],
  "sell": ["sold", "sold", "selling", "sells"],
  "shoot": ["shot", "shot", "shooting", "shoots"],
  "light": ["lit", "lit", "lighting", "lights"],
  "hang": ["hung", "hung", "hanging", "hangs"],
  "dig": ["dug", "dug", "digging", "digs"],
  "stick": ["stuck", "stuck", "sticking", "sticks"],
  "strike": ["struck", "struck", "striking", "strikes"],
  "sweep": ["swept", "swept", "sweeping", "sweeps"],
  "weep": ["wept", "wept", "weeping", "weeps"],
  "creep": ["crept", "crept", "creeping", "creeps"],
  "bend": ["bent", "bent", "bending", "bends"],
  "lend": ["lent", "lent", "lending", "lends"],
  "steal": ["stole", "stolen", "stealing", "steals"],
  "freeze": ["froze", "frozen", "freezing", "freezes"],
  "shine": ["shone", "shone", "shining", "shines"],
  "shake": ["shook", "shaken", "shaking", "shakes"],
  "cling": ["clung", "clung", "clinging", "clings"],
  "swing": ["swung", "swung", "swinging", "swings"],
  "bind": ["bound", "bound", "binding", "binds"],
  "wind": ["wound", "wound", "winding", "winds"],
  "grind": ["ground", "ground", "grinding", "grinds"],
  "weave": ["wove", "woven", "weaving", "weaves"],
  "wring": ["wrung", "wrung", "wringing", "wrings"],
  "spin": ["spun", "spun", "spinning", "spins"],
  "split": ["split", "split", "splitting", "splits"],
  "spit": ["spat", "spat", "spitting", "spits"],
  "slit": ["slit", "slit", "slitting", "slits"],
  "slay": ["slew", "slain", "slaying", "slays"],
  "slide": ["slid", "slid", "sliding", "slides"],
  "sting": ["stung", "stung", "stinging", "stings"],
  "stink": ["stank", "stunk", "stinking", "stinks"],
  "stride": ["strode", "stridden", "striding", "strides"],
  "strive": ["strove", "striven", "striving", "strives"],
  "swell": ["swelled", "swollen", "swelling", "swells"],
  "tread": ["trod", "trodden", "treading", "treads"],
  "cast": ["cast", "cast", "casting", "casts"],
  "cost": ["cost", "cost", "costing", "costs"],
  "burst": ["burst", "burst", "bursting", "bursts"],
  "beat": ["beat", "beaten", "beating", "beats"],
  "bet": ["bet", "bet", "betting", "bets"],
  "bid": ["bid", "bid", "bidding", "bids"],
  "breed": ["bred", "bred", "breeding", "breeds"],
  "deal": ["dealt", "dealt", "dealing", "deals"],
  "flee": ["fled", "fled", "fleeing", "flees"],
  "fling": ["flung", "flung", "flinging", "flings"],
  "forbid": ["forbade", "forbidden", "forbidding", "forbids"],
  "foretell": ["foretold", "foretold", "foretelling", "foretells"],
  "kneel": ["knelt", "knelt", "kneeling", "kneels"],
  "knit": ["knitted", "knitted", "knitting", "knits"],
  "leap": ["leapt", "leapt", "leaping", "leaps"],
  "quit": ["quit", "quit", "quitting", "quits"],
  "rid": ["rid", "rid", "ridding", "rids"],
  "sew": ["sewed", "sewn", "sewing", "sews"],
  "shed": ["shed", "shed", "shedding", "sheds"],
  "shrink": ["shrank", "shrunk", "shrinking", "shrinks"],
  "sow": ["sowed", "sown", "sowing", "sows"],
  "spring": ["sprang", "sprung", "springing", "springs"],
  "thrust": ["thrust", "thrust", "thrusting", "thrusts"],
  "undergo": ["underwent", "undergone", "undergoing", "undergoes"],
  "undertake": ["undertook", "undertaken", "undertaking", "undertakes"],
  "uphold": ["upheld", "upheld", "upholding", "upholds"],
  "upset": ["upset", "upset", "upsetting", "upsets"],
  "withdraw": ["withdrew", "withdrawn", "withdrawing", "withdraws"],
  "withhold": ["withheld", "withheld", "withholding", "withholds"],
  "withstand": ["withstood", "withstood", "withstanding", "withstands"],
  "die": ["died", "died", "dying", "dies"],
  "tie": ["tied", "tied", "tying", "ties"],
  "untie": ["untied", "untied", "untying", "unties"],
  "broadcast": ["broadcast", "broadcast", "broadcasting", "broadcasts"],
  "oversee": ["oversaw", "overseen", "oversaw", "oversees"],
  "outdo": ["outdid", "outdone", "outdoing", "outdoes"],
  "awake": ["awoke", "awoken", "awaking", "awakes"],
  "awaken": ["awakened", "awakened", "awakening", "awakens"],
  "arise": ["arose", "arisen", "arising", "arises"],
};

const DOUBLE_CVC_VERBS = new Set([
  "stop", "drop", "plan", "grab", "clap", "slap", "wrap", "tap", "trap", "snap", "flip", "slip", "trip", "skip",
  "drip", "grip", "rip", "tip", "zip", "ship", "shop", "chop", "hop", "pop", "mop", "rob", "sob", "rub", "scrub",
  "hug", "tug", "drag", "beg", "jog", "log", "nod", "plod", "prod", "step", "ban", "fan", "scan", "jam", "slam",
  "cram", "trim", "skim", "dim", "hum", "drum", "sum", "pin", "grin", "sin", "thin", "tan", "chat", "pat", "bat",
  "fit", "spit", "knit", "rot", "dot", "spot", "plot", "knot", "trot", "jot", "blot", "scar", "star", "stir", "blur",
  "occur", "prefer", "refer", "transfer", "admit", "commit", "permit", "submit", "omit", "emit", "transmit",
  "regret", "equip", "control", "patrol", "compel", "expel", "propel", "repel", "rebel", "excel", "cancel",
  "travel", "label", "level", "model", "marvel", "quarrel", "worship",
]);

function inflectSingleVerb(v, form) {
  const low = v.toLowerCase();
  if (IRREGULAR_VERBS[low]) {
    const [past, pp, ing, s3] = IRREGULAR_VERBS[low];
    if (form === "past") return past;
    if (form === "pp") return pp;
    if (form === "ing") return ing;
    if (form === "s3") return s3;
    return low;
  }
  if (form === "base") return low;
  if (form === "s3") {
    if (/(s|sh|ch|x|z|o)$/.test(low)) return low + "es";
    if (/[^aeiou]y$/.test(low)) return low.slice(0, -1) + "ies";
    return low + "s";
  }
  if (form === "ing") {
    if (low.endsWith("ie")) return low.slice(0, -2) + "ying";
    if (low.endsWith("e") && !/(ee|ye|oe)$/.test(low)) return low.slice(0, -1) + "ing";
    if (DOUBLE_CVC_VERBS.has(low)) return low + low[low.length - 1] + "ing";
    if (low.endsWith("c")) return low + "king";
    return low + "ing";
  }
  // past / pp
  if (low.endsWith("e")) return low + "d";
  if (/[^aeiou]y$/.test(low)) return low.slice(0, -1) + "ied";
  if (DOUBLE_CVC_VERBS.has(low)) return low + low[low.length - 1] + "ed";
  if (low.endsWith("c")) return low + "ked";
  return low + "ed";
}

function inflectVerbPhrase(phrase, form) {
  let s = phrase.trim().replace(/^to\s+/i, "").trim();
  if (!s) return "";
  // Handle "be <adj/pp>"
  if (/^be\s+/i.test(s)) {
    const rest = s.slice(3).trim();
    if (form === "base") return `be ${rest}`;
    if (form === "past") return `was ${rest}`;
    if (form === "pp") return `been ${rest}`;
    if (form === "ing") return `being ${rest}`;
    if (form === "s3") return `is ${rest}`;
  }
  // Split head verb and tail (phrasal particle / object)
  const m = s.match(/^([a-zA-Z-]+)(\s+.*)?$/);
  if (!m) return s;
  const head = m[1];
  const tail = m[2] || "";
  return inflectSingleVerb(head, form) + tail;
}

// ============================================================================
// 5. CLEAN EXISTING ENGLISH GLOSS (mirrors cleanEnglishDefinition in index.html)
// ============================================================================
const CEBUANO_EXAMPLE_MARKER_RE = /\b(ang|sa|ug|nga|si|ni|kay|man|ba|pa|na|ka|ko|ku|ako|akong|ákung|akuy|ikaw|siya|siyá|sila|kami|kita|kini|kana|kadto|niini|niana|dili|dílì|wala|walà|mga|kung|kun|kon|mao|mauy|kanus-a|ngano|ngánung|unsa|kinsa|diin|dinhi|didto|kaayo|kaáyu|giyud|gyud|jud|lang|ra|pud|pod|sad|sab|bisan|bisag|arun|aron|tungod|samtang|sukad|human|unya|karon|gahapon|ugma)\b/i;

function cleanRawEn(raw) {
  let s = String(raw || "").trim();
  // strip leading POS tag
  let pos = "";
  const pm = s.match(/^\(([a-z/]+)\)\s*/i);
  if (pm) {
    pos = pm[1].toLowerCase();
    s = s.slice(pm[0].length).trim();
  }
  s = s.replace(/\b([a-zA-Z-]*?[aeoAEIOU])with\b/g, (full, prefix) => {
    if (/^(here|there|where|forth|out)$/i.test(prefix)) return full;
    return prefix + "w.";
  });
  s = s.replace(/\.;\s*/g, "; ");
  const rawClauses = s.split(/\s*;\s*/).map(c => c.trim()).filter(Boolean);
  const kept = [];
  for (let clause of rawClauses) {
    clause = clause.replace(/^\d+[a-z]?\s+(?=[a-zA-Z])/, "").trim();
    if (/^see\s+[a-z]+\s+for\s+/i.test(clause)) continue;
    if (kept.length >= 1 && (clause.includes("—") || /^=\s/.test(clause))) continue;
    const isWholeExample =
      /^[A-ZÁÉÍÓÚÀÈÌÒÙ][^\s]*(?:\s+[^\s]+){1,18}[?!]\s+[A-Z]/.test(clause) ||
      (/^[A-ZÁÉÍÓÚÀÈÌÒÙ][a-záéíóúàèìòùñ\-]+(?:,)?\s+[^,?!]{3,120},\s+[A-Z]/.test(clause) &&
        (/[áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙ]/.test(clause) || CEBUANO_EXAMPLE_MARKER_RE.test(clause.split(",")[0]))) ||
      (/^[A-ZÁÉÍÓÚÀÈÌÒÙ]/.test(clause) && /[áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙ]/.test(clause) && /\.{3}$/.test(clause));
    if (isWholeExample) continue;
    clause = clause.replace(/\.\s+(?:-[a-z]+|paN-|maN-|ka-|v\s|a\s|n\s|mamutì|dakù|Dì\s|Hilaw\s|Dáang\s|Pamintanái\s).*$/i, "").trim();
    const inlineMatch = clause.match(/^(.*?(?:[a-z\)\.]|\b\d+))\s+([A-ZÁÉÍÓÚÀÈÌÒÙ][^\s]*(?:\s+.*)?)$/);
    if (inlineMatch) {
      const before = inlineMatch[1].trim();
      const after = inlineMatch[2].trim();
      const afterLooksLikeExample =
        /[?!]\s+[A-Z]/.test(after) ||
        (/[,?!]\s+[A-Z]/.test(after) &&
          (/[áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙ]/.test(after) || CEBUANO_EXAMPLE_MARKER_RE.test(after.split(/[,?!]/)[0]))) ||
        (/[áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙ]/.test(after) && /\.{3}$/.test(after)) ||
        (CEBUANO_EXAMPLE_MARKER_RE.test(after) &&
          /[áéíóúàèìòùÁÉÍÓÚÀÈÌÒÙ]/.test(after) &&
          after.split(/\s+/).length >= 4);
      if (before.length >= 2 && afterLooksLikeExample) clause = before;
    }
    clause = clause.replace(/\.\s+[vna](?:\s+.*|$)/, "").trim();
    const truncated = /\.{3}$/.test(clause);
    if (!truncated) clause = clause.replace(/[.,;:\s]+$/, "").trim();
    if (clause) kept.push({ text: clause, truncated });
  }
  while (kept.length > 1 && kept[kept.length - 1].truncated) kept.pop();
  const clean = kept.map(k => k.text).join("; ").trim() || s;
  return { pos, clean };
}

// Extract 1-2 clean base English verb phrases from a gloss
function extractBaseVerbs(gloss) {
  let s = gloss.trim();
  // Strip Wolff "for X to Y" -> "Y"
  const forTo = s.match(/^for\s+[^,.;]+?\s+to\s+(.+)$/i);
  if (forTo) s = forTo[1].trim();

  // Split by ";" then "," carefully
  const parts = s.split(/\s*[;,]\s*/).map(p => p.trim()).filter(Boolean);
  const verbs = [];
  for (let p of parts) {
    p = p.replace(/^to\s+/i, "").trim();
    // Skip meta-descriptions or parenthetical-only or "something"/"someone" fragments
    if (!p || p.length < 2) continue;
    if (/^(inchoative|contemplative|imperative|completed|progressive|infinitive|plural|exclamatory|shortened|alternative|clipping|passive|active)/i.test(p)) continue;
    if (/^(something|someone|one|a|an|the|especially|usually|literally|also|or)\b/i.test(p)) continue;
    // Strip trailing "something", "someone" ONLY if short verb remains, or keep concise object
    let cleaned = p.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
    // Drop trailing "something" / "someone" when it makes passive cleaner: "use something" -> "use"
    cleaned = cleaned.replace(/\s+(something|someone|somebody|a person|an object)$/i, "").trim();
    // Must start with a plausible English verb word (lowercase alpha, <= 4 words)
    const words = cleaned.split(/\s+/);
    if (words.length > 5) continue;
    if (!/^[a-z][a-z-]*$/i.test(words[0])) continue;
    // Avoid duplicates
    const low = cleaned.toLowerCase();
    if (!verbs.some(v => v.toLowerCase() === low)) {
      verbs.push(low);
    }
    if (verbs.length >= 2) break;
  }
  return verbs;
}

// Build root lookup map (clean gloss from base entry in vocab)
const byWord = new Map();
for (const x of vocab) {
  const w = x[1].toLowerCase();
  if (!byWord.has(w)) byWord.set(w, x);
}

function getBaseVerbGlosses(root, currentClean) {
  if (ROOT_VERB_GLOSSES[root]) {
    return ROOT_VERB_GLOSSES[root].split(/\s*;\s*/).map(s => s.trim()).filter(Boolean).slice(0, 2);
  }
  // If currentClean is a dry Wiktionary meta-def ("inchoative aspect of X", "imperative of X"), look up root entry!
  const isMetaDef = /\b(inchoative|contemplative|imperative|completed|progressive|infinitive|aspect|form|clipping|shortened)\s+of\b/i.test(currentClean);
  if (!isMetaDef) {
    const fromCurrent = extractBaseVerbs(currentClean);
    if (fromCurrent.length > 0) return fromCurrent;
  }
  // Fallback to base entry in vocab
  const baseEntry = byWord.get(root);
  if (baseEntry) {
    const { clean } = cleanRawEn(baseEntry[4]);
    const fromBase = extractBaseVerbs(clean);
    if (fromBase.length > 0) return fromBase;
  }
  // Fallback to any sibling entry with same root that isn't a meta-def
  for (const x of vocab) {
    if (Array.isArray(x[10]) && x[10][0] === root) {
      const { clean } = cleanRawEn(x[4]);
      if (!/\b(inchoative|contemplative|imperative|completed|progressive|infinitive|aspect|form)\s+of\b/i.test(clean)) {
        const fromSib = extractBaseVerbs(clean);
        if (fromSib.length > 0) return fromSib;
      }
    }
  }
  return [];
}

function normalizePosTag(pos) {
  if (!pos) return "v";
  if (pos === "noun") return "n";
  if (pos === "verb") return "v";
  if (pos === "a" || pos === "adjective") return "adj";
  if (pos === "adverb") return "adv";
  return pos;
}

function hasGrammaticalTag(s) {
  return /\((?:verbal noun|abstract noun|collective noun|locative|agent noun|occupational|resultative|participial|characterizing|attributive|stative|causative|reciprocal|participatory|future|past|progressive|imperative|potential|ability|linked|contraction|definite|demonstrative|ordinal|multiplicative|superlative|measurement|experiencer|directional|temporal|exclamatory|habitual|distributive|inchoative|conveyance|beneficiary|recipient|object focus|actor focus|location focus)/i.test(s);
}

// Check if current entry already has a genuinely distinct lexicalized noun/adj/adv meaning
// (as opposed to a raw copy of the root verb gloss)
function isDistinctLexicalized(pos, clean, root) {
  const normPos = normalizePosTag(pos);
  if (/\b(inchoative|contemplative|imperative|completed|progressive|infinitive|aspect|form|clipping|shortened)\s+of\b/i.test(clean)) {
    return false;
  }
  if (ROOT_VERB_GLOSSES[root]) {
    // Only trust lexicalized if it's clearly a distinct noun/adj/adv/prep that doesn't match a known homonym collision
    if (normPos === "n" || normPos === "adj" || normPos === "adv" || normPos === "prep") {
      // Check if it matches the base entry verbatim (which would mean it was copied, not lexicalized)
      const base = byWord.get(root);
      if (base && cleanRawEn(base[4]).clean.toLowerCase() === clean.toLowerCase()) return false;
      return true;
    }
    return false;
  }
  const base = byWord.get(root);
  if (base && cleanRawEn(base[4]).clean.toLowerCase() === clean.toLowerCase()) {
    return false;
  }
  return false;
}

function joinPairs(arr, sep = "; ") {
  const dedup = [];
  for (const x of arr) {
    const t = x.trim();
    if (t && !dedup.some(d => d.toLowerCase() === t.toLowerCase())) dedup.push(t);
  }
  return dedup.join(sep);
}

// Format passive cleanly: avoid "was be ..." or "to be be ..."
function makePassive(v, aux) {
  const pp = inflectVerbPhrase(v, "pp");
  if (/^been\s+/i.test(pp)) return `${aux === "was" ? "was" : aux === "were" ? "were" : "be"} ${pp.slice(5)}`;
  return `${aux} ${pp}`;
}

function enhanceEntry(item) {
  const word = item[1];
  const low = word.toLowerCase();

  // 1. Apply morphology fixes first
  if (REMOVE_MORPH.has(low)) {
    item.length = 10;
    if (EXACT_EN_OVERRIDES[low]) {
      item[4] = EXACT_EN_OVERRIDES[low];
    }
    return { status: "removed_morph" };
  }
  if (FIX_MORPH[low]) {
    item[10] = FIX_MORPH[low];
  }

  if (!Array.isArray(item[10])) {
    return { status: "unrooted" };
  }

  // 2. Exact curated override?
  if (EXACT_EN_OVERRIDES[low]) {
    item[4] = EXACT_EN_OVERRIDES[low];
    return { status: "exact_override" };
  }

  // Idempotency guard: if already enhanced with grammatical tag, keep as-is
  if (hasGrammaticalTag(item[4])) {
    return { status: "already_tagged" };
  }

  const [root, pre, inf, suf] = item[10];
  const { pos, clean } = cleanRawEn(item[4]);
  const normPos = normalizePosTag(pos);
  const baseEntry = byWord.get(root);
  const baseInfo = baseEntry ? cleanRawEn(baseEntry[4]) : null;
  const baseNormPos = baseInfo ? normalizePosTag(baseInfo.pos) : "";

  // Helper to clean short sense for noun/adj/pron/num affix tagging
  const shortClean = clean.split(/\s*;\s*/).slice(0, 2).join("; ").replace(/\.$/, "").trim();

  // ========================================================================
  // A. LINKER / ENCLITIC SUFFIXES (-ng, -y, 'y, 'g)
  // ========================================================================
  if (!pre && !inf && suf === "ng") {
    const usePos = normPos === "v" && baseNormPos && baseNormPos !== "v" ? baseNormPos : (normPos || baseNormPos || "adj");
    const sense = (ROOT_VERB_GLOSSES[root] && usePos === "v") ? ROOT_VERB_GLOSSES[root] : shortClean;
    const role = usePos === "pron"
      ? "pronoun with linker -ng"
      : usePos === "num"
        ? "numeral with linker -ng"
        : usePos === "n"
          ? "noun with linker -ng"
          : "linked form modifying a noun";
    item[4] = `(${usePos}) ${sense} (${role})`;
    return { status: "linker_ng" };
  }
  if (!pre && !inf && (suf === "y" || suf === "'y")) {
    const usePos = normPos || baseNormPos || "n";
    const sense = shortClean;
    item[4] = `(${usePos}) ${sense} (contraction with marker ${suf})`;
    return { status: "clitic_y" };
  }
  if (!pre && !inf && suf === "'g") {
    const usePos = normPos || baseNormPos || "n";
    const sense = shortClean;
    item[4] = `(${usePos}) ${sense} (contraction with indefinite marker 'g)`;
    return { status: "clitic_g" };
  }

  // Verbs with trailing linker -ng (e.g., nag-unang, miaging, mahimong)
  if (suf === "ng" && pre) {
    const verbs = getBaseVerbGlosses(root, clean);
    if (verbs.length > 0) {
      if (pre === "nag" || pre === "nagpa" || pre === "nagka") {
        const ings = joinPairs(verbs.map(v => inflectVerbPhrase(v, "ing")));
        item[4] = `(adj/v) ${ings} (progressive participle with linker -ng)`;
        return { status: "verb_linker" };
      }
      if (pre === "mi" || pre === "ni" || pre === "nang" || pre === "naka") {
        const pasts = joinPairs(verbs.map(v => inflectVerbPhrase(v, "past")));
        item[4] = `(adj/v) having ${joinPairs(verbs.map(v => inflectVerbPhrase(v, "pp")))}; ${pasts} (past participle with linker -ng)`;
        return { status: "verb_linker" };
      }
      if (pre === "na" || pre === "gi") {
        const pps = joinPairs(verbs.map(v => inflectVerbPhrase(v, "pp")));
        item[4] = `(adj/v) ${pps} (past passive participle with linker -ng)`;
        return { status: "verb_linker" };
      }
      if (pre === "ma" || pre === "maka" || pre === "mo" || pre === "mag") {
        item[4] = `(adj/v) ${joinPairs(verbs)} (future / potential form with linker -ng)`;
        return { status: "verb_linker" };
      }
    }
    item[4] = `(${normPos || "adj"}) ${shortClean} (linked form with -ng)`;
    return { status: "verb_linker_fallback" };
  }

  // ========================================================================
  // B. NOMINAL / ADJECTIVAL CIRCUMFIXES & DERIVATIONAL AFFIXES
  // ========================================================================
  // ka-...-an / ka-...-han (usually abstract/collective noun, unless verbal potential like kahatagan)
  if (pre === "ka" && !inf && (suf === "an" || suf === "han")) {
    if (normPos === "n" || normPos === "adj" || (!ROOT_VERB_GLOSSES[root] && normPos !== "v")) {
      item[4] = `(n) ${shortClean} (abstract / collective noun)`;
      return { status: "ka_an_noun" };
    }
    const verbs = getBaseVerbGlosses(root, clean);
    if (verbs.length > 0) {
      const pps = joinPairs(verbs.map(v => makePassive(v, "to be")));
      item[4] = `(n/v) ${shortClean}; ${pps} (abstract noun / circumstantial form)`;
      return { status: "ka_an_verb" };
    }
    item[4] = `(n) ${shortClean} (abstract / collective noun)`;
    return { status: "ka_an_fallback" };
  }

  // ka-...-on / ka-...-hon
  if (pre === "ka" && !inf && (suf === "on" || suf === "hon" || suf === "onan")) {
    const outPos = normPos === "adj" ? "adj" : "n";
    item[4] = `(${outPos}) ${shortClean} (${outPos === "adj" ? "derived adjective" : "abstract / collective noun"})`;
    return { status: "ka_on" };
  }

  // ma-...-on / ma-...-hon / ma-in-...-on / mapa-...-on / manggi-...-on / maka-...-on
  if (["ma", "mapa", "manggi", "maka"].includes(pre) && ["on", "hon", "anon"].includes(suf)) {
    if (normPos === "adj") {
      item[4] = `(adj) ${shortClean} (characterizing adjective)`;
      return { status: "ma_on_adj" };
    }
    const verbs = getBaseVerbGlosses(root, clean);
    if (verbs.length > 0) {
      const ings = joinPairs(verbs.map(v => inflectVerbPhrase(v, "ing")));
      item[4] = `(adj) tending to ${verbs[0]}; ${ings} (characterizing adjective)`;
      return { status: "ma_on_derived" };
    }
    item[4] = `(adj) ${shortClean} (characterizing adjective)`;
    return { status: "ma_on_fallback" };
  }

  // ika- (ordinals vs instrumental potential)
  if (pre === "ika" && !inf && !suf) {
    if (normPos === "adj" || normPos === "num" || /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\d+(st|nd|rd|th))\b/i.test(shortClean)) {
      item[4] = `(adj) ${shortClean} (ordinal number)`;
      return { status: "ika_ord" };
    }
    const verbs = getBaseVerbGlosses(root, clean);
    if (verbs.length > 0) {
      item[4] = `(v) can be used to ${verbs[0]}; able to ${makePassive(verbs[0], "be")} (potential instrumental / conveyance focus)`;
      return { status: "ika_verb" };
    }
    item[4] = `(v) ${shortClean} (potential instrumental / conveyance focus)`;
    return { status: "ika_fallback" };
  }

  // tig- (habitual / occupational)
  if (pre === "tig" && !inf && !suf) {
    const verbs = getBaseVerbGlosses(root, clean);
    if (normPos === "n" && !ROOT_VERB_GLOSSES[root]) {
      item[4] = `(n) ${shortClean} (habitual / occupational noun)`;
      return { status: "tig_noun" };
    }
    if (verbs.length > 0) {
      item[4] = `(n/adj) one who regularly ${inflectVerbPhrase(verbs[0], "s3")}; habitual ${inflectVerbPhrase(verbs[0], "ing")} (habitual agent)`;
      return { status: "tig_verb" };
    }
    item[4] = `(n/adj) ${shortClean} (habitual / occupational form)`;
    return { status: "tig_fallback" };
  }

  // -anan / -hanan (locative / instrumental nouns)
  if (!pre && !inf && (suf === "anan" || suf === "hanan")) {
    item[4] = `(n) ${shortClean} (locative / instrumental noun)`;
    return { status: "anan_noun" };
  }

  // -in- infix (participial / resultative)
  if (!pre && inf === "in" && !suf) {
    if (normPos === "n" || normPos === "adj") {
      // Check if it wasn't just copied verb gloss
      const verbs = getBaseVerbGlosses(root, clean);
      if (normPos === "adj" && !ROOT_VERB_GLOSSES[root]) {
        item[4] = `(adj) ${shortClean} (participial / resultative adjective)`;
        return { status: "in_adj" };
      }
      if (normPos === "n" && baseInfo && clean.toLowerCase() !== baseInfo.clean.toLowerCase()) {
        item[4] = `(n) ${shortClean} (resultative noun)`;
        return { status: "in_noun" };
      }
      if (verbs.length > 0) {
        const pps = joinPairs(verbs.map(v => inflectVerbPhrase(v, "pp")));
        item[4] = `(adj/n) ${pps}; something ${pps} (participial / resultative)`;
        return { status: "in_part" };
      }
    }
    const verbs = getBaseVerbGlosses(root, clean);
    if (verbs.length > 0) {
      const pps = joinPairs(verbs.map(v => inflectVerbPhrase(v, "pp")));
      item[4] = `(adj/n) ${pps}; something ${pps} (participial / resultative)`;
      return { status: "in_part" };
    }
    item[4] = `(adj/n) ${shortClean} (participial / resultative)`;
    return { status: "in_fallback" };
  }

  // -in-...-an / -in-...-han / -in-...-anan
  if (!pre && inf === "in" && (suf === "an" || suf === "han" || suf === "anan")) {
    if (normPos === "n" || normPos === "adj") {
      item[4] = `(${normPos}) ${shortClean} (resultative / derived ${normPos === "n" ? "noun" : "adjective"})`;
      return { status: "in_an_lex" };
    }
    const verbs = getBaseVerbGlosses(root, clean);
    if (verbs.length > 0) {
      const pps = joinPairs(verbs.map(v => inflectVerbPhrase(v, "pp")));
      item[4] = `(n/adj) ${pps}; result of ${inflectVerbPhrase(verbs[0], "ing")} (resultative form)`;
      return { status: "in_an_verb" };
    }
    item[4] = `(n) ${shortClean} (resultative noun)`;
    return { status: "in_an_fallback" };
  }

  // -um- infix
  if (!pre && inf === "um" && !suf) {
    const verbs = getBaseVerbGlosses(root, clean);
    if (verbs.length > 0) {
      item[4] = `(v/adj) about to ${verbs[0]}; ${inflectVerbPhrase(verbs[0], "ing")} (inchoative / impending action)`;
      return { status: "um_infix" };
    }
    item[4] = `(${normPos || "v"}) ${shortClean} (inchoative / derived form)`;
    return { status: "um_fallback" };
  }

  // ========================================================================
  // C. VERBAL NOUNS (pag-, pagka-, pagpa-, pagpang-)
  // ========================================================================
  if (pre === "pag" && !inf && !suf) {
    // Preserve genuinely distinct noun definitions if not just copied from verb
    if (normPos === "n" && !ROOT_VERB_GLOSSES[root] && baseInfo && clean.toLowerCase() !== baseInfo.clean.toLowerCase() && !/^to\s+/i.test(clean)) {
      item[4] = `(n) ${shortClean} (verbal noun)`;
      return { status: "pag_lex" };
    }
    const verbs = getBaseVerbGlosses(root, clean);
    if (verbs.length > 0) {
      const g1 = inflectVerbPhrase(verbs[0], "ing");
      const g2 = verbs[1] ? inflectVerbPhrase(verbs[1], "ing") : "";
      const text = g2 && g2 !== g1 ? `act of ${g1}; ${g2}` : `act of ${g1}; ${g1}`;
      item[4] = `(n) ${text} (verbal noun)`;
      return { status: "pag_verb" };
    }
    item[4] = `(n) ${shortClean} (verbal noun)`;
    return { status: "pag_fallback" };
  }

  if (pre === "pagka" && !inf && !suf) {
    if (normPos === "n" && baseInfo && clean.toLowerCase() !== baseInfo.clean.toLowerCase()) {
      item[4] = `(n) ${shortClean} (abstract state noun)`;
      return { status: "pagka_lex" };
    }
    if (normPos === "adj" || baseNormPos === "adj") {
      item[4] = `(n/adj) state of being ${shortClean}; how ${shortClean}! (abstract / exclamatory)`;
      return { status: "pagka_adj" };
    }
    const verbs = getBaseVerbGlosses(root, clean);
    if (verbs.length > 0) {
      const pp = inflectVerbPhrase(verbs[0], "pp");
      const ing = inflectVerbPhrase(verbs[0], "ing");
      item[4] = `(n) manner of ${ing}; state of being ${pp} (abstract verbal noun)`;
      return { status: "pagka_verb" };
    }
    item[4] = `(n) ${shortClean} (abstract state noun)`;
    return { status: "pagka_fallback" };
  }

  if (pre === "pagpa" && !inf && !suf) {
    const verbs = getBaseVerbGlosses(root, clean);
    if (verbs.length > 0) {
      item[4] = `(n) act of causing to ${verbs[0]}; having ${inflectVerbPhrase(verbs[0], "pp")} (causative verbal noun)`;
      return { status: "pagpa" };
    }
    item[4] = `(n) ${shortClean} (causative verbal noun)`;
    return { status: "pagpa_fallback" };
  }

  if (pre === "pagpang" && !inf && !suf) {
    const verbs = getBaseVerbGlosses(root, clean);
    if (verbs.length > 0) {
      const g1 = inflectVerbPhrase(verbs[0], "ing");
      item[4] = `(n) act of ${g1} (plural / habitual) (distributive verbal noun)`;
      return { status: "pagpang" };
    }
    item[4] = `(n) ${shortClean} (distributive verbal noun)`;
    return { status: "pagpang_fallback" };
  }

  // ========================================================================
  // D. CORE VERB CONJUGATIONS (TENSE / ASPECT / VOICE / FOCUS / MOOD)
  // ========================================================================
  const verbs = getBaseVerbGlosses(root, clean);

  // mo- / mu- (Actor focus, future / habitual)
  if ((pre === "mo" || pre === "mu") && !inf && !suf) {
    if (verbs.length > 0) {
      const v1 = verbs[0];
      const s3 = inflectVerbPhrase(v1, "s3");
      const v2 = verbs[1] ? `; will ${verbs[1]}` : "";
      item[4] = `(v) will ${v1}; ${s3}${v2} (future / habitual, actor focus)`;
      return { status: "mo" };
    }
    item[4] = `(v) ${shortClean} (future / habitual, actor focus)`;
    return { status: "mo_fallback" };
  }

  // mi- / ni- (Actor focus, past / completed)
  if ((pre === "mi" || pre === "ni") && !inf && !suf) {
    if (verbs.length > 0) {
      const pasts = joinPairs(verbs.map(v => inflectVerbPhrase(v, "past")));
      item[4] = `(v) ${pasts} (past / completed, actor focus)`;
      return { status: "mi_ni" };
    }
    item[4] = `(v) ${shortClean} (past / completed, actor focus)`;
    return { status: "mi_ni_fallback" };
  }

  // mag- (Actor focus, future / infinitive — check agent noun first)
  if (pre === "mag" && !inf && !suf) {
    if (normPos === "n" && /\b(a |an |person who|someone who|couple|writer|teacher|farmer|broadcaster|singer|player|worker)\b/i.test(clean)) {
      item[4] = `(n) ${shortClean} (agent / reciprocal noun)`;
      return { status: "mag_noun" };
    }
    if (verbs.length > 0) {
      const v1 = verbs[0];
      const v2 = verbs[1] ? `; to ${verbs[1]}` : `; to ${v1}`;
      item[4] = `(v) will ${v1}${v2} (future / infinitive, actor focus)`;
      return { status: "mag" };
    }
    item[4] = `(v) ${shortClean} (future / infinitive, actor focus)`;
    return { status: "mag_fallback" };
  }

  // nag- (Actor focus, progressive / completed)
  if (pre === "nag" && !inf && !suf) {
    if (verbs.length > 0) {
      const ing1 = inflectVerbPhrase(verbs[0], "ing");
      const past1 = inflectVerbPhrase(verbs[0], "past");
      item[4] = `(v) is ${ing1}; ${past1} (progressive / completed, actor focus)`;
      return { status: "nag" };
    }
    item[4] = `(v) ${shortClean} (progressive / completed, actor focus)`;
    return { status: "nag_fallback" };
  }

  // gi- (Object focus, past / completed)
  if (pre === "gi" && !inf && !suf) {
    if (verbs.length > 0) {
      const pass1 = makePassive(verbs[0], "was");
      const past1 = inflectVerbPhrase(verbs[0], "past");
      const pass2 = verbs[1] ? `; ${makePassive(verbs[1], "was")}` : "";
      const txt = pass2 ? `${pass1}${pass2}` : `${pass1}; ${past1}`;
      item[4] = `(v) ${txt} (past / completed, object focus)`;
      return { status: "gi" };
    }
    item[4] = `(v) ${shortClean} (past / completed, object focus)`;
    return { status: "gi_fallback" };
  }

  // gi-...-an / gi-...-han (Location / recipient focus, past / completed)
  if (pre === "gi" && !inf && (suf === "an" || suf === "han")) {
    if (verbs.length > 0) {
      const pass1 = makePassive(verbs[0], "was");
      const prep = /^(give|send|tell|speak|show|offer|explain|teach|write|read|hand|lend|return)$/.test(verbs[0]) ? " to"
        : /^(buy|make|do|cook|build|prepare|get|fetch|find|save|leave|work)$/.test(verbs[0]) ? " for"
        : "";
      const pass2 = verbs[1] ? `; ${makePassive(verbs[1], "was")}${prep}` : "";
      item[4] = `(v) ${pass1}${prep}${pass2} (past / completed, location / recipient focus)`;
      return { status: "gi_an" };
    }
    item[4] = `(v) ${shortClean} (past / completed, location / recipient focus)`;
    return { status: "gi_an_fallback" };
  }

  // i- (Conveyance / object focus, future / infinitive)
  if (pre === "i" && !inf && !suf) {
    if (verbs.length > 0) {
      const p1 = makePassive(verbs[0], "to be");
      const p2 = makePassive(verbs[0], "will be");
      item[4] = `(v) ${p1}; ${p2} (future / infinitive, conveyance / object focus)`;
      return { status: "i_verb" };
    }
    item[4] = `(v) ${shortClean} (future / infinitive, conveyance / object focus)`;
    return { status: "i_fallback" };
  }

  // -on / -hon (Object focus, future / infinitive — OR characterizing adj / derived noun)
  if (!pre && !inf && (suf === "on" || suf === "hon")) {
    // Check if genuinely lexicalized noun or adjective (and NOT copied from verb root)
    if ((normPos === "n" || normPos === "adj") && !ROOT_VERB_GLOSSES[root]) {
      const isSameAsBase = baseInfo && clean.toLowerCase() === baseInfo.clean.toLowerCase();
      if (!isSameAsBase) {
        item[4] = `(${normPos}) ${shortClean} (${normPos === "adj" ? "characterizing adjective" : "derived noun"})`;
        return { status: "on_lex" };
      }
    }
    if (verbs.length > 0) {
      const p1 = makePassive(verbs[0], "to be");
      const p2 = verbs[1] ? makePassive(verbs[1], "to be") : makePassive(verbs[0], "will be");
      item[4] = `(v) ${p1}; ${p2} (future / infinitive, object focus)`;
      return { status: "on_verb" };
    }
    item[4] = `(${normPos || "v"}) ${shortClean} (future / infinitive, object focus)`;
    return { status: "on_fallback" };
  }

  // -an / -han (Location / recipient focus, future / infinitive — OR locative noun / attributive adj)
  if (!pre && !inf && (suf === "an" || suf === "han")) {
    if ((normPos === "n" || normPos === "adj") && !ROOT_VERB_GLOSSES[root]) {
      const isSameAsBase = baseInfo && clean.toLowerCase() === baseInfo.clean.toLowerCase();
      if (!isSameAsBase) {
        item[4] = `(${normPos}) ${shortClean} (${normPos === "adj" ? "attributive adjective" : "locative / derived noun"})`;
        return { status: "an_lex" };
      }
    }
    if (verbs.length > 0) {
      const prep = /^(give|send|tell|speak|show|offer|explain|teach|write|read|hand|lend|return)$/.test(verbs[0]) ? " to"
        : /^(buy|make|do|cook|build|prepare|get|fetch|find|save|leave|work)$/.test(verbs[0]) ? " for"
        : "";
      const p1 = makePassive(verbs[0], "will be") + prep;
      const p2 = verbs[1] ? `; to ${verbs[1]}${prep}` : `; to ${verbs[0]}${prep}`;
      item[4] = `(v) ${p1}${p2} (future / infinitive, location / recipient focus)`;
      return { status: "an_verb" };
    }
    item[4] = `(${normPos || "v"}) ${shortClean} (future / infinitive, location / recipient focus)`;
    return { status: "an_fallback" };
  }

  // -a / -ha (Imperative object focus OR definite/demonstrative noun!)
  if (!pre && !inf && (suf === "a" || suf === "ha")) {
    const isNounRoot = (normPos === "n" || baseNormPos === "n") && !ROOT_VERB_GLOSSES[root] && !/\bimperative\b/i.test(clean);
    if (isNounRoot) {
      item[4] = `(n) this / that ${shortClean} (definite / demonstrative noun)`;
      return { status: "a_noun" };
    }
    if (verbs.length > 0) {
      const cmd = verbs.length > 1 ? `${verbs[0]} / ${verbs[1]}!` : `${verbs[0]}!`;
      item[4] = `(v) ${cmd} (imperative, object focus)`;
      return { status: "a_imp" };
    }
    item[4] = `(v) ${shortClean}! (imperative, object focus)`;
    return { status: "a_fallback" };
  }

  // -i / -hi (Imperative location / recipient focus)
  if (!pre && !inf && (suf === "i" || suf === "hi")) {
    if (verbs.length > 0) {
      const cmd = verbs.length > 1 ? `${verbs[0]} / ${verbs[1]}!` : `${verbs[0]}!`;
      item[4] = `(v) ${cmd} (imperative, location / recipient focus)`;
      return { status: "i_imp" };
    }
    item[4] = `(v) ${shortClean}! (imperative, location / recipient focus)`;
    return { status: "i_imp_fallback" };
  }

  // maka- (Potential / ability, actor focus — OR causative adjective)
  if (pre === "maka" && !inf && !suf) {
    if (normPos === "adj" && !ROOT_VERB_GLOSSES[root]) {
      item[4] = `(adj) ${shortClean} (causative adjective)`;
      return { status: "maka_adj" };
    }
    if (verbs.length > 0) {
      const v1 = verbs[0];
      const v2 = verbs[1] ? `; can ${verbs[1]}` : `; is able to ${v1}`;
      item[4] = `(v) can ${v1}${v2} (potential / ability, actor focus)`;
      return { status: "maka" };
    }
    item[4] = `(v) can ${shortClean} (potential / ability, actor focus)`;
    return { status: "maka_fallback" };
  }

  // naka- (Past potential / ability, actor focus)
  if (pre === "naka" && !inf && !suf) {
    if (verbs.length > 0) {
      const v1 = verbs[0];
      const v2 = verbs[1] ? `; managed to ${verbs[1]}` : `; managed to ${v1}`;
      item[4] = `(v) was able to ${v1}${v2} (past potential / completed, actor focus)`;
      return { status: "naka" };
    }
    item[4] = `(v) ${shortClean} (past potential / completed, actor focus)`;
    return { status: "naka_fallback" };
  }

  // ma- (Potential object focus OR stative adjective)
  if (pre === "ma" && !inf && !suf) {
    if ((normPos === "adj" || baseNormPos === "adj") && !ROOT_VERB_GLOSSES[root]) {
      item[4] = `(adj) ${shortClean} (stative adjective)`;
      return { status: "ma_adj" };
    }
    if (verbs.length > 0) {
      // Intransitive/stative roots like tulog, mata, uga, dugay, lipay, hadlok, suko, guol, hulog
      const INTRANS = new Set(["tulog", "mata", "uga", "dugay", "lipay", "hadlok", "suko", "guol", "hulog", "patay", "tindog", "lingkod", "higda", "laya", "lunod", "lumos", "pakyas", "sayop", "kalimot", "limot", "ulaw", "kurat", "tingala", "kapoy", "gutom", "uhaw", "dako", "gamay", "taas", "ubos", "dali", "lisod"]);
      if (INTRANS.has(root)) {
        item[4] = `(v) will ${verbs[0]}; to ${verbs[0]} (future / stative)`;
        return { status: "ma_intrans" };
      }
      const p1 = makePassive(verbs[0], "can be");
      const p2 = makePassive(verbs[0], "will be");
      item[4] = `(v) ${p1}; ${p2} (potential, object focus)`;
      return { status: "ma_verb" };
    }
    item[4] = `(${normPos || "adj"}) ${shortClean} (${normPos === "adj" ? "stative adjective" : "potential form"})`;
    return { status: "ma_fallback" };
  }

  // na- (Past potential object focus OR achieved stative)
  if (pre === "na" && !inf && !suf) {
    const INTRANS = new Set(["tulog", "mata", "uga", "dugay", "lipay", "hadlok", "suko", "guol", "hulog", "patay", "tindog", "lingkod", "higda", "laya", "lunod", "lumos", "pakyas", "sayop", "kalimot", "limot", "ulaw", "kurat", "tingala", "kapoy", "gutom", "uhaw", "human", "tapos", "ayo", "una", "dako", "gamay", "wala", "wagtang", "buhi", "tawo"]);
    if (verbs.length > 0) {
      if (INTRANS.has(root)) {
        const pasts = joinPairs(verbs.map(v => inflectVerbPhrase(v, "past")));
        item[4] = `(v) ${pasts} (past / completed stative)`;
        return { status: "na_intrans" };
      }
      const p1 = makePassive(verbs[0], "was");
      const p2 = verbs[1] ? `; ${makePassive(verbs[1], "was")}` : `; managed to ${makePassive(verbs[0], "be")}`;
      item[4] = `(v) ${p1}${p2} (past potential / completed, object focus)`;
      return { status: "na_verb" };
    }
    if (normPos === "adj" || baseNormPos === "adj") {
      item[4] = `(v/adj) became ${shortClean}; is now ${shortClean} (completed stative)`;
      return { status: "na_adj" };
    }
    item[4] = `(v) ${shortClean} (past potential / completed)`;
    return { status: "na_fallback" };
  }

  // ma-...-an / ma-...-han (Potential location / recipient focus)
  if (pre === "ma" && !inf && (suf === "an" || suf === "han")) {
    if (verbs.length > 0) {
      const prep = /^(give|send|tell|speak|show|offer|explain|teach|write|read|hand|lend|return)$/.test(verbs[0]) ? " to"
        : /^(buy|make|do|cook|build|prepare|get|fetch|find|save|leave|work)$/.test(verbs[0]) ? " for"
        : "";
      const p1 = makePassive(verbs[0], "can be") + prep;
      const p2 = makePassive(verbs[0], "will be") + prep;
      item[4] = `(v) ${p1}; ${p2} (potential, location / recipient focus)`;
      return { status: "ma_an" };
    }
    item[4] = `(v) ${shortClean} (potential, location / recipient focus)`;
    return { status: "ma_an_fallback" };
  }

  // na-...-an / na-...-han (Past potential location / recipient focus)
  if (pre === "na" && !inf && (suf === "an" || suf === "han")) {
    if (verbs.length > 0) {
      const prep = /^(give|send|tell|speak|show|offer|explain|teach|write|read|hand|lend|return)$/.test(verbs[0]) ? " to"
        : /^(buy|make|do|cook|build|prepare|get|fetch|find|save|leave|work)$/.test(verbs[0]) ? " for"
        : "";
      const p1 = makePassive(verbs[0], "was") + prep;
      const p2 = verbs[1] ? `; ${makePassive(verbs[1], "was")}${prep}` : "";
      item[4] = `(v) ${p1}${p2} (past potential / completed, location / recipient focus)`;
      return { status: "na_an" };
    }
    item[4] = `(v) ${shortClean} (past potential / completed, location / recipient focus)`;
    return { status: "na_an_fallback" };
  }

  // mang- (Plural / distributive actor focus, future / infinitive — OR agent noun)
  if (pre === "mang" && !inf && !suf) {
    if (normPos === "n" && /\b(a |an |person who|fisher|tailor|lawyer|winner|hunter|vendor)\b/i.test(clean)) {
      item[4] = `(n) ${shortClean} (occupational / agent noun)`;
      return { status: "mang_noun" };
    }
    if (verbs.length > 0) {
      item[4] = `(v) will ${verbs[0]}; to ${verbs[0]} (future plural / distributive, actor focus)`;
      return { status: "mang" };
    }
    item[4] = `(v) ${shortClean} (future plural / distributive, actor focus)`;
    return { status: "mang_fallback" };
  }

  // nang- (Plural / distributive actor focus, past / progressive)
  if (pre === "nang" && !inf && !suf) {
    if (verbs.length > 0) {
      const past1 = inflectVerbPhrase(verbs[0], "past");
      const ing1 = inflectVerbPhrase(verbs[0], "ing");
      item[4] = `(v) ${past1}; are ${ing1} (past / progressive plural, actor focus)`;
      return { status: "nang" };
    }
    item[4] = `(v) ${shortClean} (past / progressive plural, actor focus)`;
    return { status: "nang_fallback" };
  }

  // gipang- / gipang-...-an / gipang-...-han (Plural object / location focus, past)
  if (pre === "gipang") {
    if (verbs.length > 0) {
      const p1 = makePassive(verbs[0], "were");
      const focus = suf ? "plural location / recipient focus" : "plural object focus";
      item[4] = `(v) ${p1} (past / completed, ${focus})`;
      return { status: "gipang" };
    }
    item[4] = `(v) ${shortClean} (past / completed, plural object focus)`;
    return { status: "gipang_fallback" };
  }

  // pang- (Distributive / instrumental noun or verb)
  if (pre === "pang" && !inf && !suf) {
    if (normPos === "n" && !ROOT_VERB_GLOSSES[root]) {
      item[4] = `(n) ${shortClean} (instrumental / derived noun)`;
      return { status: "pang_noun" };
    }
    if (verbs.length > 0) {
      item[4] = `(v/n) ${verbs[0]}; for ${inflectVerbPhrase(verbs[0], "ing")} (distributive / instrumental form)`;
      return { status: "pang_verb" };
    }
    item[4] = `(${normPos || "n"}) ${shortClean} (distributive / instrumental form)`;
    return { status: "pang_fallback" };
  }

  // pa- (Causative / directional)
  if (pre === "pa" && !inf && !suf) {
    const DIR = { "uli": "heading home; going home", "adto": "heading there; going toward", "gawas": "going out; outward", "sulod": "going inside; inward", "taas": "going up; upward", "ubos": "going down; downward", "balik": "going back; returning", "ingon": "heading toward; going to" };
    if (DIR[root]) {
      item[4] = `(v/adv) ${DIR[root]} (directional form)`;
      return { status: "pa_dir" };
    }
    if (verbs.length > 0) {
      item[4] = `(v) cause to ${verbs[0]}; let ${verbs[0]} (causative form)`;
      return { status: "pa_caus" };
    }
    item[4] = `(${normPos || "v"}) ${shortClean} (causative / directional form)`;
    return { status: "pa_fallback" };
  }

  // gipa- / gipa-...-an / gipa-...-han (Past causative, object / recipient focus)
  if (pre === "gipa") {
    if (verbs.length > 0) {
      const focus = suf ? "causative recipient / location focus" : "causative object focus";
      item[4] = `(v) was made to ${verbs[0]}; was caused to be ${inflectVerbPhrase(verbs[0], "pp")} (past / completed, ${focus})`;
      return { status: "gipa" };
    }
    item[4] = `(v) ${shortClean} (past / completed causative)`;
    return { status: "gipa_fallback" };
  }

  // nagpa- (Progressive / past causative, actor focus)
  if (pre === "nagpa") {
    if (verbs.length > 0) {
      item[4] = `(v) is having someone ${verbs[0]}; caused to ${verbs[0]} (progressive / past causative, actor focus)`;
      return { status: "nagpa" };
    }
    item[4] = `(v) ${shortClean} (progressive / past causative, actor focus)`;
    return { status: "nagpa_fallback" };
  }

  // magpa- / mopa- (Future causative, actor focus)
  if (pre === "magpa" || pre === "mopa") {
    if (verbs.length > 0) {
      item[4] = `(v) will have someone ${verbs[0]}; will cause to ${verbs[0]} (future causative, actor focus)`;
      return { status: "magpa" };
    }
    item[4] = `(v) ${shortClean} (future causative, actor focus)`;
    return { status: "magpa_fallback" };
  }

  // mipa- / nipa- (Past causative, actor focus)
  if (pre === "mipa" || pre === "nipa") {
    if (verbs.length > 0) {
      item[4] = `(v) made someone ${verbs[0]}; caused to ${verbs[0]} (past causative, actor focus)`;
      return { status: "mipa" };
    }
    item[4] = `(v) ${shortClean} (past causative, actor focus)`;
    return { status: "mipa_fallback" };
  }

  // ipa- (Future / infinitive causative, object focus)
  if (pre === "ipa") {
    if (verbs.length > 0) {
      item[4] = `(v) to be made to ${verbs[0]}; to cause to ${verbs[0]} (future / infinitive causative, object focus)`;
      return { status: "ipa" };
    }
    item[4] = `(v) ${shortClean} (future / infinitive causative, object focus)`;
    return { status: "ipa_fallback" };
  }

  // pa-...-on / pa-...-an / pa-...-hon (Future causative, object / location focus)
  if (pre === "pa" && (suf === "on" || suf === "an" || suf === "hon" || suf === "han")) {
    if (verbs.length > 0) {
      item[4] = `(v) to be made to ${verbs[0]}; will let ${verbs[0]} (future / infinitive causative)`;
      return { status: "pa_on_an" };
    }
    item[4] = `(v) ${shortClean} (future / infinitive causative)`;
    return { status: "pa_on_an_fallback" };
  }

  // makig- / nakig- (Social / participatory)
  if (pre === "makig") {
    if (verbs.length > 0) {
      item[4] = `(v) will ${verbs[0]} with someone; to join in ${inflectVerbPhrase(verbs[0], "ing")} (future social / participatory, actor focus)`;
      return { status: "makig" };
    }
    item[4] = `(v) ${shortClean} with someone (future social / participatory)`;
    return { status: "makig_fallback" };
  }
  if (pre === "nakig") {
    if (verbs.length > 0) {
      item[4] = `(v) ${inflectVerbPhrase(verbs[0], "past")} with someone; joined in ${inflectVerbPhrase(verbs[0], "ing")} (past social / participatory, actor focus)`;
      return { status: "nakig" };
    }
    item[4] = `(v) ${shortClean} with someone (past social / participatory)`;
    return { status: "nakig_fallback" };
  }

  // magka- / nagka- (Gradual / reciprocal)
  if (pre === "magka") {
    if (verbs.length > 0) {
      item[4] = `(v) will ${verbs[0]} together; will come to ${verbs[0]} (future reciprocal / gradual)`;
      return { status: "magka" };
    }
    item[4] = `(v) will become ${shortClean} (future gradual / reciprocal)`;
    return { status: "magka_fallback" };
  }
  if (pre === "nagka") {
    if (verbs.length > 0) {
      item[4] = `(v) is ${inflectVerbPhrase(verbs[0], "ing")} together; gradually ${inflectVerbPhrase(verbs[0], "past")} (progressive / past reciprocal or gradual)`;
      return { status: "nagka" };
    }
    item[4] = `(v) is becoming ${shortClean} (progressive gradual / reciprocal)`;
    return { status: "nagka_fallback" };
  }

  // ka- (Abstract noun, companion noun, or short potential verb)
  if (pre === "ka" && !inf && !suf) {
    if (normPos === "n") {
      item[4] = `(n) ${shortClean} (abstract / associative noun)`;
      return { status: "ka_noun" };
    }
    if (normPos === "adj" || baseNormPos === "adj") {
      item[4] = `(n/adj) ${shortClean} (abstract / exclamatory form)`;
      return { status: "ka_adj" };
    }
    if (verbs.length > 0) {
      item[4] = `(v) able to ${verbs[0]}; to ${verbs[0]} (short potential form)`;
      return { status: "ka_verb" };
    }
    item[4] = `(${normPos || "n"}) ${shortClean} (abstract / derived form)`;
    return { status: "ka_fallback" };
  }

  // Catch-all for any remaining rare affix combinations (ensure every single rooted word has a grammatical explanation!)
  if (!hasGrammaticalTag(shortClean)) {
    const outPos = normPos || "v";
    const descParts = [];
    if (pre) descParts.push(`${pre}-`);
    if (inf) descParts.push(`-${inf}-`);
    if (suf) descParts.push(`-${suf}`);
    let gramLabel = "derived form";
    if (pre.startsWith("gi")) gramLabel = "past / completed, object focus";
    else if (pre.startsWith("nag")) gramLabel = "progressive / completed, actor focus";
    else if (pre.startsWith("mag")) gramLabel = "future / infinitive, actor focus";
    else if (pre.startsWith("mo") || pre.startsWith("mu")) gramLabel = "future / habitual, actor focus";
    else if (pre.startsWith("mi") || pre.startsWith("ni")) gramLabel = "past / completed, actor focus";
    else if (pre.startsWith("naka")) gramLabel = "past potential, actor focus";
    else if (pre.startsWith("maka")) gramLabel = "potential / ability, actor focus";
    else if (pre.startsWith("pag")) gramLabel = "verbal noun";
    else if (pre.startsWith("na")) gramLabel = "past potential / stative";
    else if (pre.startsWith("ma")) gramLabel = outPos === "adj" ? "stative / characterizing adjective" : "potential form";
    else if (pre.startsWith("ka")) gramLabel = "abstract / derived noun";
    else if (suf === "on" || suf === "hon") gramLabel = "future / infinitive, object focus";
    else if (suf === "an" || suf === "han") gramLabel = "location / recipient focus";
    else if (suf === "a") gramLabel = "imperative, object focus";
    else if (suf === "i") gramLabel = "imperative, location / recipient focus";
    item[4] = `(${outPos}) ${shortClean} (${gramLabel})`;
    return { status: "catchall_" + descParts.join("+") };
  }

  return { status: "already_tagged" };
}

const stats = new Map();
let updatedRooted = 0;
let removedMorph = 0;

for (const item of vocab) {
  const res = enhanceEntry(item);
  stats.set(res.status, (stats.get(res.status) || 0) + 1);
  if (res.status === "removed_morph") removedMorph++;
  else if (res.status !== "unrooted") updatedRooted++;
}

console.log("=== ENHANCEMENT SUMMARY ===");
console.log({ total: vocab.length, updatedRooted, removedMorph });
[...stats.entries()].sort((a,b) => b[1] - a[1]).slice(0, 35).forEach(([k, v]) => console.log(`  ${k.padEnd(28)}: ${v}`));

// Spot-check key families
for (const root of ["hatag", "sulti", "buhat", "lakaw", "palit", "ingon", "kita", "uli", "ila", "kaon"]) {
  console.log(`\n=== ${root.toUpperCase()} ===`);
  for (const x of vocab.filter(x => Array.isArray(x[10]) && x[10][0] === root)) {
    console.log(`  #${x[0]} ${x[1].padEnd(16)} [${x[10].slice(1).join("/")}] -> ${x[4]}`);
  }
}

// Sanity check for any awkward patterns like "was was ", "to be be ", "will to ", "can to ", "inged", "of hatag", etc.
const awkward = [];
for (const x of vocab) {
  if (!Array.isArray(x[10])) continue;
  const en = x[4];
  if (/\b(was was|were were|to be be|will be be|can be be|will to |can to |was able to to |is being being|act of to |inchoative aspect of|contemplative aspect of|imperative of|alternative form of|clipping of|shortened form of)\b/i.test(en)) {
    awkward.push(`#${x[0]} ${x[1]} ${JSON.stringify(x[10])} -> ${en}`);
  }
  if (!/\([^)]+\)$/.test(en.trim())) {
    awkward.push(`NO_TAG #${x[0]} ${x[1]} -> ${en}`);
  }
}
console.log("\nAwkward / untagged rooted entries:", awkward.length);
awkward.slice(0, 40).forEach(a => console.log("  " + a));

if (!DRY_RUN) {
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(vocab), "utf8"), { level: 9 }).toString("base64");
  const nextHtml = html.replace(/const VOCAB_GZ_B64 = "[^"]+";/, `const VOCAB_GZ_B64 = "${gz}";`);
  fs.writeFileSync(HTML_PATH, nextHtml, "utf8");
  console.log("\nWrote updated VOCAB_GZ_B64 to", HTML_PATH, "size:", gz.length);
}
