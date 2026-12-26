import fs from "node:fs";
import zlib from "node:zlib";

const HTML_PATH = "public/index.html";
const DRY_RUN = process.argv.includes("--dry-run");

const html = fs.readFileSync(HTML_PATH, "utf8");
const b64Match = html.match(/const VOCAB_GZ_B64\s*=\s*"([^"]+)";/);
if (!b64Match) throw new Error("Could not locate VOCAB_GZ_B64 in public/index.html");
const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(b64Match[1], "base64")).toString("utf8"));
if (vocab.length !== 5000) throw new Error(`Expected 5000 entries, found ${vocab.length}`);

// ============================================================================
// 1. EXPLICIT BASE/ROOT WORDS (must NEVER be given a root/affix breakdown)
//    Includes true Cebuano roots that previously had bogus auto-generated
//    [root: ...] tags (e.g. tigdas -> das, gasa -> gas, natad -> tad, etc.).
// ============================================================================
const FORCE_NO_ROOT = new Set([
  "tigdas", "gasa", "natad", "tana", "intan", "ramon", "marami", "kahit", "kasi",
  "india", "baya", "bayan", "huna", "mila", "maging", "manga", "ingun", "ingana",
  "ingani", "intawon", "pinaka", "pulong", "polong", "alang", "ingon", "tanan",
  "sumala", "gihapon", "butang", "dayon", "lamang", "higala", "matag", "pangutana",
  "gamay", "nanay", "tatay", "matang", "subay", "tumong", "basa", "taga", "kaya",
  "anaa", "ania", "igsoon", "igsuon", "kalayo", "panahon", "daghan", "samtang",
  "kinahanglan", "dugang", "nindot", "ginoo", "manok", "nawong", "dahon",
  "kasingkasing", "kasing-kasing", "hingpit", "lasang", "panganod", "mananap",
  "panit", "kulang", "alibangbang", "tigulang", "tiguwang", "bilang", "kabang",
  "tugbang", "gilayon", "sinina", "bugtong", "panday", "banay", "pantalan",
  "kumpang", "landong", "puhon", "panaw", "tigum", "tigom", "tagay", "makaw",
  "omang", "ugaling", "hugpong", "manghod", "manghud", "dagang", "hamtong",
  "kawayan", "wahing", "utang", "agtang", "buang", "padung", "padong", "panid",
  "manang", "manoy", "atbang", "patigayon", "galing", "sundang", "kayang", "dayong",
  "mando", "punong", "inanay", "pastilan", "gayong", "silong", "limbong", "marunong",
  "ginamos", "gumonhap", "purohan", "mangtas", "ginhawa", "mingaw", "mithi", "panay",
  "timang", "tupong", "butong", "sakong", "aping", "bongbong", "bungbong", "hongkong",
  "hunghong", "hunghung", "tigmo", "undang", "wanang", "pangpang", "pang-pang",
  "soleng", "bagting", "kasing", "panon", "estong", "lasing", "amihan", "amping",
  "buhong", "hingkod", "nangka", "nihit", "niwang", "pangadye", "pantawan", "tagad",
  "talong", "kangkong", "sinigang", "tinola", "tinapay", "payong", "singsing",
  "gunting", "lansang", "suwang", "lipong", "hinumdom", "abang", "igang", "halang",
  "tab-ang", "pan-os", "pasayan", "tahong", "damang", "bayong", "bulang", "dating",
  "hut-ong", "mamsa", "mangyan", "mindanaw", "ngatanan", "pantog", "pawikan", "uling",
  "gamating", "gantang", "hagbong", "uwang", "kaba-kaba", "huna-huna", "ban-aw",
  "lain-lain", "taud-taod", "dali-dali", "dakop-dakop", "ani-a", "kas-a", "mangil-ad",
  "bulan-bulan", "ba-ba", "dungan", "sanga", "inday", "tunga", "bagay", "dalaga",
  "sakay", "bayani", "tuloy", "abaga", "malayo", "puhunan", "patag", "tamay",
  "himaya", "bangon", "labay", "pilay", "kanaog", "busay", "tulay", "bahay", "bansay",
  "kalabaw", "kanako", "kanimo", "kaniya", "kanato", "kanamo", "kanila", "kaninyo",
  "niini", "niana", "niadto", "niani", "gikan", "karon", "kanhi", "paano", "naging",
  "ining", "basing", "hamili", "kanlaon", "apang", "aming", "momo", "peping", "kentoy",
  "marika", "inside", "magaling", "aling", "pagiging", "magiging", "ginaray",
  "namulong", "kalinga", "sining", "pisey", "dahilan", "boboy", "ilonggo", "namasol",
  "gipakaon", // handled in EXPLICIT_MORPH below
  "mayon", "momay", "minay", "itong", "ito'y", "anang", "asang", "ikay", "tawong",
  "batang", "silang", "kitang", "puting", "pulang", "pasidaan", "gipa", "naman",
  "paman", "nasad", "nimog", "najud", "kakapoy", "natong", "inay", "gihapong",
  "gihapoy", "tumang", "maypa", "silas", "humok-humok", "hinay-hinay", "alang-alang",
  "padulong", "napulo", "kawhaan", "kaluhaan", "katloan", "kap-atan", "kalim-an",
  "kan-uman", "kapitoan", "kawaloan", "kasiyaman", "meding", "pilang", "barili",
  "atin", "buto", "bisa'g", "bisan", "bisag", "gani", "ganing", "unta", "unya",
  "unyang", "kahay", "susing", "nating", "dagko", "gagmay", "tag-as", "minugbo",
  "isang", "iyong",
]);
// Remove entries from FORCE_NO_ROOT that belong in EXPLICIT_MORPH:
for (const k of ["gipakaon", "gihapong", "gihapoy", "kakapoy", "naman", "paman", "nasad", "unyang", "ganing", "minugbo", "tawong", "batang", "silang", "kitang", "puting", "pulang", "pasidaan", "namasol"]) {
  FORCE_NO_ROOT.delete(k);
}

// ============================================================================
// 2. EXPLICIT MORPHOLOGICAL ENTRIES: word -> [root, prefix, infix, suffix]
//    Covers:
//      (a) All previously unlabelled affixed Cebuano words (hatagi, manggihatagon, etc.)
//      (b) All irregular, syncopated, CV-reduplicated, & nasal-assimilated words
//      (c) All corrections for previously buggy Wolff [root: ...] entries
// ============================================================================
const EXPLICIT_MORPH = {
  // --- User-highlighted examples & hatag family ---
  "hatagi": ["hatag", "", "", "i"],
  "manggihatagon": ["hatag", "manggi", "", "on"],
  "gihatag": ["hatag", "gi", "", ""],
  "mohatag": ["hatag", "mo", "", ""],
  "naghatag": ["hatag", "nag", "", ""],
  "ihatag": ["hatag", "i", "", ""],
  "mihatag": ["hatag", "mi", "", ""],
  "nihatag": ["hatag", "ni", "", ""],
  "mahatag": ["hatag", "ma", "", ""],
  "nahatag": ["hatag", "na", "", ""],
  "paghatag": ["hatag", "pag", "", ""],
  "makahatag": ["hatag", "maka", "", ""],
  "nakahatag": ["hatag", "naka", "", ""],
  "hatagan": ["hatag", "", "", "an"],
  "gihatagan": ["hatag", "gi", "", "an"],
  "nahatagan": ["hatag", "na", "", "an"],
  "mahatagan": ["hatag", "ma", "", "an"],
  "hinatag": ["hatag", "", "in", ""],
  "tagai": ["hatag", "", "", "i"],

  // --- Fix ingon family (previously bogus root: ing / kaing) ---
  "miingon": ["ingon", "mi", "", ""],
  "niingon": ["ingon", "ni", "", ""],
  "moingon": ["ingon", "mo", "", ""],
  "giingon": ["ingon", "gi", "", ""],
  "paingon": ["ingon", "pa", "", ""],
  "pag-ingon": ["ingon", "pag", "", ""],
  "pagingon": ["ingon", "pag", "", ""],
  "maingon": ["ingon", "ma", "", ""],
  "nag-ingon": ["ingon", "nag", "", ""],
  "nagingon": ["ingon", "nag", "", ""],
  "nakaingon": ["ingon", "naka", "", ""],
  "makaingon": ["ingon", "maka", "", ""],
  "naingon": ["ingon", "na", "", ""],
  "giingnan": ["ingon", "gi", "", "an"],
  "ingnon": ["ingon", "", "", "on"],
  "gikaingon": ["ingon", "gika", "", ""],
  "gipakaingon": ["ingon", "gipaka", "", ""],

  // --- Fix kita family (previously bogus root: pakit / pangit) ---
  "pakita": ["kita", "pa", "", ""],
  "gipakita": ["kita", "gipa", "", ""],
  "nagpakita": ["kita", "nagpa", "", ""],
  "pagpakita": ["kita", "pagpa", "", ""],
  "ipakita": ["kita", "ipa", "", ""],
  "magpakita": ["kita", "magpa", "", ""],
  "mopakita": ["kita", "mopa", "", ""],
  "mipakita": ["kita", "mipa", "", ""],
  "nakakita": ["kita", "naka", "", ""],
  "makakita": ["kita", "maka", "", ""],
  "pagkakita": ["kita", "pagka", "", ""],
  "nakita": ["kita", "na", "", ""],
  "makita": ["kita", "ma", "", ""],
  "nagkita": ["kita", "nag", "", ""],
  "kakita": ["kita", "ka", "", ""],
  "kinitaan": ["kita", "", "in", "an"],
  "pangita": ["kita", "pang", "", ""],
  "gipangita": ["kita", "gipang", "", ""],
  "pagpangita": ["kita", "pagpang", "", ""],
  "mangita": ["kita", "mang", "", ""],
  "nangita": ["kita", "nang", "", ""],
  "makapangita": ["kita", "makapang", "", ""],
  "nakapangita": ["kita", "nakapang", "", ""],
  "pangitaon": ["kita", "pang", "", "on"],

  // --- Fix palit family (previously bogus root: lit / malit) ---
  "gipalit": ["palit", "gi", "", ""],
  "gipalitan": ["palit", "gi", "", "an"],
  "mopalit": ["palit", "mo", "", ""],
  "nipalit": ["palit", "ni", "", ""],
  "mipalit": ["palit", "mi", "", ""],
  "pagpalit": ["palit", "pag", "", ""],
  "mapalit": ["palit", "ma", "", ""],
  "napalit": ["palit", "na", "", ""],
  "ipalit": ["palit", "i", "", ""],
  "pinalit": ["palit", "", "in", ""],
  "namalit": ["palit", "nang", "", ""],
  "mamalit": ["palit", "mang", "", ""],
  "pagkalit": ["kalit", "pag", "", ""],

  // --- Fix kaon family (previously bogus root: nga / kana / paka) ---
  "nagkaon": ["kaon", "nag", "", ""],
  "pagkaon": ["kaon", "pag", "", ""],
  "mokaon": ["kaon", "mo", "", ""],
  "mukaon": ["kaon", "mu", "", ""],
  "nikaon": ["kaon", "ni", "", ""],
  "mikaon": ["kaon", "mi", "", ""],
  "gikaon": ["kaon", "gi", "", ""],
  "makaon": ["kaon", "ma", "", ""],
  "makakaon": ["kaon", "maka", "", ""],
  "pakaon": ["kaon", "pa", "", ""],
  "gipakaon": ["kaon", "gipa", "", ""],
  "ipakaon": ["kaon", "ipa", "", ""],
  "mangaon": ["kaon", "mang", "", ""],
  "nangaon": ["kaon", "nang", "", ""],
  "kan-a": ["kaon", "", "", "a"],
  "kan-anan": ["kaon", "", "", "anan"],
  "kan-unon": ["kaon", "", "", "on"],

  // --- Fix kuha, pangutana, tan-aw, kat-on, dala, dakop, dungog, sakit, ulo, himo, bisaya, tabang, agi, kaplag, tuman ---
  "manguha": ["kuha", "mang", "", ""],
  "pagkuha": ["kuha", "pag", "", ""],
  "kuhaa": ["kuha", "", "", "a"],
  "nangutana": ["pangutana", "nang", "", ""],
  "mangutana": ["pangutana", "mang", "", ""],
  "gipangutana": ["pangutana", "gi", "", ""],
  "pagpangutana": ["pangutana", "pag", "", ""],
  "pangutan-on": ["pangutana", "", "", "on"],
  "pangutan-a": ["pangutana", "", "", "a"],
  "nakapangutana": ["pangutana", "naka", "", ""],
  "makapangutana": ["pangutana", "maka", "", ""],
  "panan-aw": ["tan-aw", "pang", "", ""],
  "pananaw": ["tan-aw", "pang", "", ""],
  "gipanan-aw": ["tan-aw", "gipang", "", ""],
  "tan-awa": ["tan-aw", "", "", "a"],
  "tinan-awan": ["tan-aw", "", "in", "an"],
  "nakat-onan": ["kat-on", "na", "", "an"],
  "makat-onan": ["kat-on", "ma", "", "an"],
  "dal-on": ["dala", "", "", "on"],
  "dad-a": ["dala", "", "", "a"],
  "gipadalhan": ["dala", "gipa", "", "han"],
  "nagdala": ["dala", "nag", "", ""],
  "padala": ["dala", "pa", "", ""],
  "nadakpan": ["dakop", "na", "", "an"],
  "madakpan": ["dakop", "ma", "", "an"],
  "dinakpan": ["dakop", "", "in", "an"],
  "nadunggan": ["dungog", "na", "", "an"],
  "madunggan": ["dungog", "ma", "", "an"],
  "dunggan": ["dungog", "", "", "an"],
  "dungganan": ["dungog", "", "", "anan"],
  "nasakitan": ["sakit", "na", "", "an"],
  "masakitan": ["sakit", "ma", "", "an"],
  "kasakitan": ["sakit", "ka", "", "an"],
  "gipangulohan": ["ulo", "gipang", "", "han"],
  "giulohan": ["ulo", "gi", "", "han"],
  "nag-ulohan": ["ulo", "nag", "", "han"],
  "pangulo": ["ulo", "pang", "", ""],
  "nangulo": ["ulo", "nang", "", ""],
  "mahimo": ["himo", "ma", "", ""],
  "mahimong": ["himo", "ma", "", "ng"],
  "mamahimo": ["himo", "mama", "", ""],
  "mamahimong": ["himo", "mama", "", "ng"],
  "binisaya": ["bisaya", "", "in", ""],
  "binisayang": ["bisaya", "", "in", "ng"],
  "magbinisaya": ["bisaya", "mag", "in", ""],
  "nagbinisaya": ["bisaya", "nag", "in", ""],
  "nagtinabangay": ["tabang", "nag", "in", "ay"],
  "magtinabangay": ["tabang", "mag", "in", "ay"],
  "makigtinabangay": ["tabang", "makig", "in", "ay"],
  "tinabangay": ["tabang", "", "in", "ay"],
  "makatabang": ["tabang", "maka", "", ""],
  "katabang": ["tabang", "ka", "", ""],
  "matinabangon": ["tabang", "ma", "in", "on"],
  "hinabang": ["tabang", "", "in", ""],
  "paagi": ["agi", "pa", "", ""],
  "pinaagi": ["agi", "pa", "in", ""],
  "pamaagi": ["agi", "pama", "", ""],
  "paaging": ["agi", "pa", "", "ng"],
  "pamaaging": ["agi", "pama", "", "ng"],
  "miaging": ["agi", "mi", "", "ng"],
  "niaging": ["agi", "ni", "", "ng"],
  "kaagi": ["agi", "ka", "", ""],
  "nakaplagan": ["kaplag", "na", "", "an"],
  "makakaplag": ["kaplag", "maka", "", ""],
  "katumanan": ["tuman", "ka", "", "an"],
  "tumanon": ["tuman", "", "", "on"],
  "lig-ong": ["lig-on", "", "", "ng"],
  "kahaponon": ["hapon", "ka", "", "on"],
  "panihapon": ["hapon", "pani", "", ""],
  "gihapong": ["gihapon", "", "", "ng"],
  "gihapoy": ["gihapon", "", "", "y"],
  "kakapoy": ["kapoy", "ka", "", ""],
  "gikapoy": ["kapoy", "gi", "", ""],

  // --- Newly discovered & audited affixed native words ---
  "nagluto": ["luto", "nag", "", ""],
  "nagtuon": ["tuon", "nag", "", ""],
  "nagpahuway": ["pahuway", "nag", "", ""],
  "nag-ulan": ["ulan", "nag", "", ""],
  "pinulongan": ["pulong", "", "in", "an"],
  "pinolongan": ["pulong", "", "in", "an"],
  "katapusan": ["tapos", "ka", "", "an"],
  "kataposan": ["tapos", "ka", "", "an"],
  "kaugalingon": ["ugaling", "ka", "", "on"],
  "magsusulat": ["sulat", "mag", "", ""],
  "magtutudlo": ["tudlo", "mag", "", ""],
  "magsisibya": ["sibya", "mag", "", ""],
  "mag-uuma": ["uma", "mag", "", ""],
  "mananambal": ["tambal", "mang", "", ""],
  "mananagat": ["dagat", "mang", "", ""],
  "mananahi": ["tahi", "mang", "", ""],
  "magsasaka": ["saka", "mag", "", ""],
  "mangingisda": ["isda", "mang", "", ""],
  "manlalaban": ["laban", "mang", "", ""],
  "mananaog": ["daog", "mang", "", ""],
  "malipayon": ["lipay", "ma", "", "on"],
  "kalipay": ["lipay", "ka", "", ""],
  "masulub-on": ["subo", "ma", "", "on"],
  "masulob-on": ["subo", "ma", "", "on"],
  "matinahuron": ["tahod", "ma", "in", "on"],
  "maalamon": ["alam", "ma", "", "on"],
  "matinud-anon": ["tuod", "ma", "in", "anon"],
  "mapasalamaton": ["salamat", "mapa", "", "on"],
  "mapailubon": ["ilob", "mapa", "", "on"],
  "mapaubsanon": ["ubos", "mapa", "", "anon"],
  "mapahiyumon": ["pahiyom", "ma", "", "on"],
  "mapahiyomon": ["pahiyom", "ma", "", "on"],
  "malinawon": ["linaw", "ma", "", "on"],
  "kalinaw": ["linaw", "ka", "", ""],
  "malamposon": ["lampos", "ma", "", "on"],
  "malampuson": ["lampos", "ma", "", "on"],
  "kalamposan": ["lampos", "ka", "", "an"],
  "kalampusan": ["lampos", "ka", "", "an"],
  "mauswagon": ["uswag", "ma", "", "on"],
  "kauswagan": ["uswag", "ka", "", "an"],
  "kinabuhi": ["buhi", "ka", "in", ""],
  "binuhi": ["buhi", "", "in", ""],
  "binuhing": ["buhi", "", "in", "ng"],
  "buhian": ["buhi", "", "", "an"],
  "kinaiya": ["iya", "ka", "in", ""],
  "kinatas-an": ["taas", "kina", "", "an"],
  "gitas-on": ["taas", "gi", "", "on"],
  "pataas": ["taas", "pa", "", ""],
  "kinamanghoran": ["manghod", "kina", "", "an"],
  "kamagulangan": ["gulang", "kama", "", "an"],
  "magulang": ["gulang", "ma", "", ""],
  "maguwang": ["gulang", "ma", "", ""],
  "kamatayon": ["matay", "ka", "", "on"],
  "minatay": ["matay", "", "in", ""],
  "namatyan": ["matay", "na", "", "an"],
  "kalibutan": ["libot", "ka", "", "an"],
  "kalibotan": ["libot", "ka", "", "an"],
  "palibot": ["libot", "pa", "", ""],
  "kahulogan": ["hulog", "ka", "", "an"],
  "kahimtang": ["butang", "kahi", "", ""],
  "kabtangan": ["butang", "ka", "", "an"],
  "pagkabutang": ["butang", "pagka", "", ""],
  "butangan": ["butang", "", "", "an"],
  "kagamhanan": ["gahom", "ka", "", "anan"],
  "gamhanan": ["gahom", "", "", "anan"],
  "katungdanan": ["tungod", "ka", "", "anan"],
  "katungod": ["tungod", "ka", "", ""],
  "katungud": ["tungod", "ka", "", ""],
  "kasinatian": ["sinati", "ka", "", "an"],
  "kagawasan": ["gawas", "ka", "", "an"],
  "mogawas": ["gawas", "mo", "", ""],
  "mugawas": ["gawas", "mu", "", ""],
  "kalainan": ["lain", "ka", "", "an"],
  "kadaghanan": ["daghan", "ka", "", "an"],
  "gidaghanon": ["daghan", "gi", "", "on"],
  "daghanan": ["daghan", "", "", "an"],
  "daghana": ["daghan", "", "", "a"],
  "daghang": ["daghan", "", "", "ng"],
  "kadagatan": ["dagat", "ka", "", "an"],
  "kakahoyan": ["kahoy", "ka", "", "an"],
  "kabukiran": ["bukid", "ka", "", "an"],
  "kalangitan": ["langit", "ka", "", "an"],
  "kalasangan": ["lasang", "ka", "", "an"],
  "kadalanan": ["dalan", "ka", "", "an"],
  "kalungsoran": ["lungsod", "ka", "", "an"],
  "kasagingan": ["saging", "ka", "", "an"],
  "kasagbutan": ["sagbot", "ka", "", "an"],
  "kahanginan": ["hangin", "ka", "", "an"],
  "hanginon": ["hangin", "", "", "on"],
  "ulanon": ["ulan", "", "", "on"],
  "lapokon": ["lapok", "", "", "on"],
  "batoon": ["bato", "", "", "on"],
  "kahayupan": ["hayop", "ka", "", "an"],
  "kayutaan": ["yuta", "ka", "", "an"],
  "kababayen-an": ["babaye", "ka", "", "an"],
  "kalalakin-an": ["lalaki", "ka", "", "an"],
  "kabatan-onan": ["bata", "ka", "", "onan"],
  "kaadlawon": ["adlaw", "ka", "", "on"],
  "kadlawon": ["adlaw", "ka", "", "on"],
  "adlawan": ["adlaw", "", "", "an"],
  "inadlaw": ["adlaw", "in", "", ""],
  "kabuntagon": ["buntag", "ka", "", "on"],
  "kagabhion": ["gabii", "ka", "", "on"],
  "kagabii": ["gabii", "ka", "", ""],
  "kagahapon": ["gahapon", "ka", "", ""],
  "kaugmaon": ["ugma", "ka", "", "on"],
  "kaminyoon": ["minyo", "ka", "", "on"],
  "kadaugan": ["daog", "ka", "", "an"],
  "kadaogan": ["daog", "ka", "", "an"],
  "kalamboan": ["lambo", "ka", "", "an"],
  "kalihukan": ["lihok", "ka", "", "an"],
  "kalingawan": ["lingaw", "ka", "", "an"],
  "kalambigitan": ["lambigit", "ka", "", "an"],
  "kawanangan": ["wanang", "ka", "", "an"],
  "kasadpan": ["salop", "ka", "", "an"],
  "kapupud-an": ["pulo", "ka", "", "an"],
  "kapalaran": ["palad", "ka", "", "an"],
  "palaran": ["palad", "", "", "an"],
  "kamandoan": ["mando", "ka", "", "an"],
  "kamanduan": ["mando", "ka", "", "an"],
  "kahimanan": ["himo", "ka", "", "anan"],
  "kadagkuan": ["dako", "ka", "", "an"],
  "gidak-on": ["dako", "gi", "", "on"],
  "kaubanan": ["uban", "ka", "", "an"],
  "kauban": ["uban", "ka", "", ""],
  "kawatan": ["kawat", "", "", "an"],
  "kinaadman": ["alam", "kina", "", "an"],
  "kalisod": ["lisod", "ka", "", ""],
  "kalisud": ["lisod", "ka", "", ""],
  "kahadlok": ["hadlok", "ka", "", ""],
  "hadlokan": ["hadlok", "", "", "an"],
  "kahayag": ["hayag", "ka", "", ""],
  "kapahayag": ["hayag", "kapa", "", ""],
  "kabahin": ["bahin", "ka", "", ""],
  "bahina": ["bahin", "", "", "a"],
  "kaila": ["ila", "ka", "", ""],
  "giila": ["ila", "gi", "", ""],
  "kabanay": ["banay", "ka", "", ""],
  "kaaway": ["away", "ka", "", ""],
  "kagutom": ["gutom", "ka", "", ""],
  "katulog": ["tulog", "ka", "", ""],
  "kasabot": ["sabot", "ka", "", ""],
  "kabugnaw": ["bugnaw", "ka", "", ""],
  "kaisog": ["isog", "ka", "", ""],
  "maisog": ["isog", "ma", "", ""],
  "kaulaw": ["ulaw", "ka", "", ""],
  "kahilum": ["hilom", "ka", "", ""],
  "hilumon": ["hilom", "", "", "on"],
  "hilomon": ["hilom", "", "", "on"],
  "kaluoy": ["luoy", "ka", "", ""],
  "kapikas": ["pikas", "ka", "", ""],
  "kamingaw": ["mingaw", "ka", "", ""],
  "katam-is": ["tam-is", "ka", "", ""],
  "matam-is": ["tam-is", "ma", "", ""],
  "kasilag": ["silag", "ka", "", ""],
  "kadula": ["dula", "ka", "", ""],
  "dulaan": ["dula", "", "", "an"],
  "duwaan": ["duwa", "", "", "an"],
  "kaduha": ["duha", "ka", "", ""],
  "ikaduha": ["duha", "ika", "", ""],
  "ikatulo": ["tulo", "ika", "", ""],
  "ikaupat": ["upat", "ika", "", ""],
  "ikalima": ["lima", "ika", "", ""],
  "ikaunom": ["unom", "ika", "", ""],
  "ikapito": ["pito", "ika", "", ""],
  "ikawalo": ["walo", "ika", "", ""],
  "kausa": ["usa", "ka", "", ""],
  "makausa": ["usa", "maka", "", ""],
  "usahan": ["usa", "", "", "han"],
  "kapunongan": ["punong", "ka", "", "an"],
  "kaponongan": ["punong", "ka", "", "an"],
  "katingog": ["tingog", "ka", "", ""],
  "patingog": ["tingog", "pa", "", ""],
  "paningog": ["tingog", "pang", "", ""],
  "katawhan": ["tawo", "ka", "", "han"],
  "pagkatawo": ["tawo", "pagka", "", ""],
  "natawo": ["tawo", "na", "", ""],
  "ginikanan": ["gikan", "", "in", "an"],
  "gigikanan": ["gikan", "gi", "", "an"],
  "sinugboanon": ["sugbo", "", "in", "anon"],
  "sugboanon": ["sugbo", "", "", "anon"],
  "tinagalog": ["tagalog", "", "in", ""],
  "binol-anon": ["bol-anon", "", "in", ""],
  "sinulatan": ["sulat", "", "in", "an"],
  "tagsulat": ["sulat", "tag", "", ""],
  "sinultihan": ["sulti", "", "in", "han"],
  "panultihon": ["sulti", "pang", "", "hon"],
  "sinugdanan": ["sugod", "", "in", "anan"],
  "sinulog": ["sulog", "", "in", ""],
  "sinagop": ["sagop", "", "in", ""],
  "sinugba": ["sugba", "", "in", ""],
  "hinulaman": ["hulam", "", "in", "an"],
  "hiniktan": ["hikot", "", "in", "an"],
  "ginamit": ["gamit", "", "in", ""],
  "ginagmay": ["gamay", "", "in", ""],
  "binuang": ["buang", "", "in", ""],
  "binuhat": ["buhat", "", "in", ""],
  "binuhatan": ["buhat", "", "in", "an"],
  "buhaton": ["buhat", "", "", "on"],
  "buhatan": ["buhat", "", "", "an"],
  "buhata": ["buhat", "", "", "a"],
  "gibuhat": ["buhat", "gi", "", ""],
  "gibuhatan": ["buhat", "gi", "", "an"],
  "pagbuhat": ["buhat", "pag", "", ""],
  "magbuhat": ["buhat", "mag", "", ""],
  "nagbuhat": ["buhat", "nag", "", ""],
  "nabuhat": ["buhat", "na", "", ""],
  "binatonan": ["baton", "", "in", "an"],
  "binali": ["bali", "", "in", ""],
  "pinili": ["pili", "", "in", ""],
  "piniliay": ["pili", "", "in", "ay"],
  "pinalangga": ["palangga", "", "in", ""],
  "pinaakan": ["paak", "", "in", "an"],
  "tinun-an": ["tuon", "", "in", "an"],
  "tinuig": ["tuig", "", "in", ""],
  "tinuyo": ["tuyo", "", "in", ""],
  "tinuod": ["tuod", "", "in", ""],
  "tinuoray": ["tuod", "", "in", "ay"],
  "matuod": ["tuod", "ma", "", ""],
  "minubo": ["mubo", "", "in", ""],
  "kinilaw": ["kilaw", "", "in", ""],
  "kinaham": ["kaham", "", "in", ""],
  "kinasingkasing": ["kasingkasing", "", "in", ""],
  "lumolupyo": ["lupyo", "", "um", ""],
  "lumulupyo": ["lupyo", "", "um", ""],
  "molupyo": ["lupyo", "mo", "", ""],
  "molopyo": ["lupyo", "mo", "", ""],
  "mulupyo": ["lupyo", "mu", "", ""],
  "lumalabay": ["labay", "", "um", ""],
  "gumalaysay": ["saysay", "", "um", ""],
  "gilay-on": ["layo", "gi", "", "on"],
  "gidawat": ["dawat", "gi", "", ""],
  "modawat": ["dawat", "mo", "", ""],
  "pagdawat": ["dawat", "pag", "", ""],
  "dawaton": ["dawat", "", "", "on"],
  "gihatod": ["hatod", "gi", "", ""],
  "giunsa": ["unsa", "gi", "", ""],
  "unsaon": ["unsa", "", "", "on"],
  "unsay": ["unsa", "", "", "y"],
  "naunsa": ["unsa", "na", "", ""],
  "gipangandoy": ["pangandoy", "gi", "", ""],
  "gingharian": ["hari", "ging", "", "an"],
  "pagtudlo": ["tudlo", "pag", "", ""],
  "pagdagan": ["dagan", "pag", "", ""],
  "pagpuyo": ["puyo", "pag", "", ""],
  "pagpatay": ["patay", "pag", "", ""],
  "pag-ampo": ["ampo", "pag", "", ""],
  "paglaum": ["laom", "pag", "", ""],
  "paglaom": ["laom", "pag", "", ""],
  "pagtungha": ["tungha", "pag", "", ""],
  "tunghaan": ["tungha", "", "", "an"],
  "pagsupak": ["supak", "pag", "", ""],
  "pagpangga": ["pangga", "pag", "", ""],
  "pagpadayon": ["dayon", "pagpa", "", ""],
  "pagdugang": ["dugang", "pag", "", ""],
  "pagtambong": ["tambong", "pag", "", ""],
  "paglingkod": ["lingkod", "pag", "", ""],
  "lingkoranan": ["lingkod", "", "", "anan"],
  "lingkuranan": ["lingkod", "", "", "anan"],
  "pagluib": ["luib", "pag", "", ""],
  "pagdumot": ["dumot", "pag", "", ""],
  "pagtuo": ["tuo", "pag", "", ""],
  "paubos": ["ubos", "pa", "", ""],
  "pasaka": ["saka", "pa", "", ""],
  "pataka": ["taka", "pa", "", ""],
  "papilit": ["pilit", "pa", "", ""],
  "pasagad": ["sagad", "pa", "", ""],
  "paniudto": ["udto", "pani", "", ""],
  "maniudto": ["udto", "mani", "", ""],
  "pamahaw": ["bahaw", "pang", "", ""],
  "paniid": ["tiid", "pang", "", ""],
  "pamati": ["bati", "pang", "", ""],
  "paningkamot": ["singkamot", "pang", "", ""],
  "naningkamot": ["singkamot", "nang", "", ""],
  "panagtigom": ["tigom", "panag", "", ""],
  "panugtong": ["dugtong", "pang", "", ""],
  "panitik": ["titik", "pang", "", ""],
  "panagsa": ["tagsaa", "pang", "", ""], // fix below
  "panglawas": ["lawas", "pang", "", ""],
  "pangalan": ["ngalan", "pa", "", ""],
  "panganlan": ["ngalan", "pang", "", "an"],
  "panginahanglan": ["kinahanglan", "pang", "", ""],
  "pamanhonon": ["bana", "pamang", "", "honon"],
  "moinom": ["inom", "mo", "", ""],
  "muinom": ["inom", "mu", "", ""],
  "makalibog": ["libog", "maka", "", ""],
  "makasasala": ["sala", "maka", "", ""],
  "magbinuotan": ["buot", "mag", "in", "an"],
  "buotan": ["buot", "", "", "an"],
  "magtiayon": ["tiayon", "mag", "", ""],
  "managlahi": ["lahi", "manag", "", ""],
  "managsuon": ["igsuon", "manag", "", ""],
  "managsoon": ["igsoon", "manag", "", ""],
  "mangisda": ["isda", "mang", "", ""],
  "manawag": ["tawag", "mang", "", ""],
  "mamasol": ["pasol", "mang", "", ""],
  "namasol": ["pasol", "nang", "", ""],
  "maayo": ["ayo", "ma", "", ""],
  "kaayo": ["ayo", "ka", "", ""],
  "maihap": ["ihap", "ma", "", ""],
  "mahinay": ["hinay", "ma", "", ""],
  "maluya": ["luya", "ma", "", ""],
  "simbahan": ["simba", "", "", "han"],
  "amahan": ["ama", "", "", "han"],
  "inahan": ["ina", "", "", "han"],
  "punoan": ["puno", "", "", "an"],
  "punuan": ["puno", "", "", "an"],
  "puno-an": ["puno", "", "", "an"],
  "pun-an": ["puno", "", "", "an"],
  "umahan": ["uma", "", "", "han"],
  "sakayan": ["sakay", "", "", "an"],
  "sakyanan": ["sakay", "", "", "anan"],
  "baroganan": ["barog", "", "", "anan"],
  "tambalanan": ["tambal", "", "", "anan"],
  "hawanan": ["hawan", "", "", "an"],
  "higdaanan": ["higda", "", "", "anan"],
  "lubnganan": ["lubong", "", "", "anan"],
  "tugpahanan": ["tugpa", "", "", "hanan"],
  "abohan": ["abo", "", "", "han"],
  "hagdanan": ["hagdan", "", "", "an"],
  "nataran": ["natad", "", "", "an"],
  "abakadhan": ["abakada", "", "", "han"],
  "apohan": ["apo", "", "", "han"],
  "iyaan": ["iya", "", "", "an"],
  "baybayon": ["baybay", "", "", "on"],
  "hugasan": ["hugas", "", "", "an"],
  "sayawan": ["sayaw", "", "", "an"],
  "suholan": ["suhol", "", "", "an"],
  "amihanan": ["amihan", "", "", "an"],
  "habagatan": ["habagat", "", "", "an"],
  "mantalaan": ["mantala", "", "", "an"],
  "daotan": ["daot", "", "", "an"],
  "utanon": ["utan", "", "", "on"],
  "nasudnon": ["nasud", "", "", "non"],
  "nasodnon": ["nasod", "", "", "non"],
  "bulahan": ["bula", "", "", "han"],
  "bulawanon": ["bulawan", "", "", "on"],
  "kataw-anan": ["katawa", "", "", "anan"],
  "tabian": ["tabi", "", "", "an"],
  "sabaan": ["saba", "", "", "an"],
  "samokan": ["samok", "", "", "an"],
  "sapian": ["sapi", "", "", "an"],
  "tunokon": ["tunok", "", "", "on"],
  "tabunon": ["tabon", "", "", "on"],
  "balaudnon": ["balaod", "", "", "non"],
  "pungwayon": ["pungway", "", "", "on"],
  "basahon": ["basa", "", "", "hon"],
  "basaha": ["basa", "", "", "ha"],
  "dalion": ["dali", "", "", "on"],
  "dalia": ["dali", "", "", "a"],
  "susihon": ["susi", "", "", "hon"],
  "tigpaminaw": ["paminaw", "tig", "", ""],
  "damha": ["dahom", "", "", "a"],
  "tugoti": ["tugot", "", "", "i"],
  "tagda": ["tagad", "", "", "a"],
  "timan-i": ["timaan", "", "", "i"],
  "tubaga": ["tubag", "", "", "a"],
  "humana": ["human", "", "", "a"],
  "utokan": ["utok", "", "", "an"],
  "katakos": ["takos", "ka", "", ""],
  "kaliwatan": ["liwat", "ka", "", "an"],
  "kasamtangan": ["samtang", "ka", "", "an"],
  "katilingban": ["tilingob", "ka", "", "an"],
  "hinungdan": ["tungod", "", "in", "an"],
  "pag-umangkon": ["angkon", "pag-uma", "", ""],
  "kalanggaman": ["langgam", "ka", "", "an"],
  "kaganina": ["ganina", "ka", "", ""],
  "ibabaw": ["babaw", "i", "", ""],
  "pasidaan": ["daan", "pasi", "", ""],
  "minugbo": ["mubo", "", "in", ""],

  // --- Enclitic / linked pronouns, determiners & particles ---
  "iyang": ["iya", "", "", "ng"],
  "ilang": ["ila", "", "", "ng"],
  "akong": ["ako", "", "", "ng"],
  "atong": ["ato", "", "", "ng"],
  "maong": ["mao", "", "", "ng"],
  "kining": ["kini", "", "", "ng"],
  "niadtong": ["niadto", "", "", "ng"],
  "imong": ["imo", "", "", "ng"],
  "karong": ["karon", "", "", "ng"],
  "laing": ["lain", "", "", "g"],
  "among": ["amo", "", "", "ng"],
  "labing": ["labi", "", "", "ng"],
  "kadtong": ["kadto", "", "", "ng"],
  "inyong": ["inyo", "", "", "ng"],
  "kanang": ["kana", "", "", "ng"],
  "adunay": ["aduna", "", "", "y"],
  "maoy": ["mao", "", "", "y"],
  "walay": ["wala", "", "", "y"],
  "naay": ["naa", "", "", "y"],
  "morag": ["mora", "", "", "g"],
  "murag": ["mura", "", "", "g"],
  "tawong": ["tawo", "", "", "ng"],
  "batang": ["bata", "", "", "ng"],
  "silang": ["sila", "", "", "ng"],
  "kitang": ["kita", "", "", "ng"],
  "puting": ["puti", "", "", "ng"],
  "pulang": ["pula", "", "", "ng"],
  "unyang": ["unya", "", "", "ng"],
  "ganing": ["gani", "", "", "ng"],
  "naman": ["man", "na", "", ""],
  "paman": ["man", "pa", "", ""],
  "nasad": ["sad", "na", "", ""],
  "wala'y": ["wala", "", "", "'y"],
  "timan-an": ["timaan", "", "", "an"],
  "pagtulun-an": ["tuon", "pag", "", "an"],
  "mapun-an": ["puno", "ma", "", "an"],
  "kaugalingon'g": ["ugaling", "ka", "", "on"],
  "gipan-an": ["paon", "gi", "", "an"],
};
// Clean up panagsa root typo:
EXPLICIT_MORPH["panagsa"] = ["tagsa", "pang", "", ""];

// ============================================================================
// 3. ALGORITHMIC DECOMPOSER FOR ALL EXISTING VALID [root: ...] NATIVE ENTRIES
// ============================================================================
function normOU(s) {
  return s.toLowerCase().replace(/o/g, "u").replace(/e/g, "i").replace(/[-'’]/g, "");
}

function decomposeFromRoot(word, root) {
  const wLow = word.toLowerCase();
  const rLow = root.toLowerCase();
  const nw = normOU(wLow);
  const nr = normOU(rLow);

  // 1. Direct match on raw lowercase (preserves exact spelling of prefix/suffix including o/u)
  let rawIdx = wLow.indexOf(rLow);
  if (rawIdx !== -1) {
    let pre = wLow.slice(0, rawIdx).replace(/-+$/, "");
    let suf = wLow.slice(rawIdx + rLow.length).replace(/^-+/, "");
    if (pre || suf) return [root, pre, "", suf];
  }

  // 2. Direct match on normalized (handles o/u & hyphenation differences like libot -> kalibutan, nag- + adto)
  let normIdx = nw.indexOf(nr);
  if (normIdx !== -1) {
    // Map normalized indices back to raw lowercase (skipping hyphens/apostrophes)
    const mapPos = [];
    for (let i = 0; i < wLow.length; i++) {
      if (!/[-'’]/.test(wLow[i])) mapPos.push(i);
    }
    const startRaw = mapPos[normIdx];
    const endRaw = mapPos[normIdx + nr.length - 1] + 1;
    let pre = wLow.slice(0, startRaw).replace(/-+$/, "");
    let suf = wLow.slice(endRaw).replace(/^-+/, "");
    if (pre || suf) return [root, pre, "", suf];
  }

  // 3. Infix -in- or -um- after initial consonant of root (e.g., sulat -> sinulat, gikan -> gumikan)
  if (nr.length >= 3) {
    for (const inf of ["in", "um"]) {
      const infForm = nr[0] + inf + nr.slice(1);
      const infIdx = nw.indexOf(infForm);
      if (infIdx !== -1) {
        const mapPos = [];
        for (let i = 0; i < wLow.length; i++) {
          if (!/[-'’]/.test(wLow[i])) mapPos.push(i);
        }
        const startRaw = mapPos[infIdx];
        const endRaw = mapPos[infIdx + infForm.length - 1] + 1;
        let pre = wLow.slice(0, startRaw).replace(/-+$/, "");
        let suf = wLow.slice(endRaw).replace(/^-+/, "");
        return [root, pre, inf, suf];
      }
    }
  }

  return null;
}

// Normalize prefix/suffix spelling quirks cleanly
function cleanAffixResult([root, pre, inf, suf]) {
  const cleanPre = (pre || "").replace(/^-+|-+$/g, "");
  const cleanInf = (inf || "").replace(/^-+|-+$/g, "");
  const cleanSuf = (suf || "").replace(/^-+|-+$/g, "");
  if (!cleanPre && !cleanInf && !cleanSuf) return null;
  return [root, cleanPre, cleanInf, cleanSuf];
}

// ============================================================================
// 4. PROCESS ALL 5,000 ENTRIES
// ============================================================================
let stats = {
  total: 0,
  loanwordsStripped: 0,
  loanwordsTotal: 0,
  nativeAffixed: 0,
  nativeBase: 0,
  explicitUsed: 0,
  autoDecomposed: 0,
  withPrefix: 0,
  withInfix: 0,
  withSuffix: 0,
  removedBogus: 0,
  failedDecomp: [],
};

function stripRootTags(enDef, tlDef) {
  const cleanEn = String(enDef || "").replace(/^\[root:\s*[^\]]+\]\s*/i, "").trim();
  const cleanTl = String(tlDef || "").replace(/^\[ugat:\s*[^\]]+\]\s*/i, "").trim();
  return [cleanEn, cleanTl];
}

const updatedVocab = vocab.map(entry => {
  stats.total++;
  const [rank, word, occ, df, rawEn, rawTl, s1, s2, s3, loanOrigin] = entry;
  const wLow = String(word || "").trim().toLowerCase();
  const [cleanEn, cleanTl] = stripRootTags(rawEn, rawTl);

  const hadExistingRoot = /^\[root:\s*([^\]]+)\]/i.test(String(rawEn || "")) || /^\[ugat:\s*([^\]]+)\]/i.test(String(rawTl || ""));
  const rm = String(rawEn || "").match(/^\[root:\s*([^\]]+)\]/i);
  const um = String(rawTl || "").match(/^\[ugat:\s*([^\]]+)\]/i);
  const existingRoot = rm ? rm[1].trim() : (um ? um[1].trim() : null);

  // RULE A: Loanwords -> ALWAYS remove root word label & NO morph array
  if (loanOrigin === "es" || loanOrigin === "en") {
    stats.loanwordsTotal++;
    if (hadExistingRoot) stats.loanwordsStripped++;
    return [rank, word, occ, df, cleanEn, cleanTl, s1 || "", s2 || "", s3 || "", loanOrigin];
  }

  // RULE B: Native Cebuano words
  let morph = null;

  if (EXPLICIT_MORPH[wLow]) {
    morph = cleanAffixResult(EXPLICIT_MORPH[wLow]);
    if (morph) stats.explicitUsed++;
  } else if (FORCE_NO_ROOT.has(wLow)) {
    if (hadExistingRoot) stats.removedBogus++;
    morph = null;
  } else if (existingRoot) {
    // Check if existingRoot itself is a known nested/override root -> decompose cleanly
    const dec = decomposeFromRoot(word, existingRoot);
    if (dec) {
      morph = cleanAffixResult(dec);
      if (morph) stats.autoDecomposed++;
      else stats.removedBogus++;
    } else {
      stats.failedDecomp.push({ rank, word, existingRoot });
    }
  }

  if (morph) {
    stats.nativeAffixed++;
    if (morph[1]) stats.withPrefix++;
    if (morph[2]) stats.withInfix++;
    if (morph[3]) stats.withSuffix++;
    return [rank, word, occ, df, cleanEn, cleanTl, s1 || "", s2 || "", s3 || "", "", morph];
  } else {
    stats.nativeBase++;
    // Keep compact 8 or 9 length (omit empty trailing s3 if originally absent, or keep clean 9)
    return s3
      ? [rank, word, occ, df, cleanEn, cleanTl, s1 || "", s2 || "", s3]
      : [rank, word, occ, df, cleanEn, cleanTl, s1 || "", s2 || ""];
  }
});

console.log("=== MORPHOLOGY AUDIT SUMMARY ===");
console.log(JSON.stringify({ ...stats, failedDecompCount: stats.failedDecomp.length }, null, 2));
if (stats.failedDecomp.length) {
  console.log("Failed decompositions:", stats.failedDecomp.slice(0, 30));
}

// Verify key spot-checks
const spotChecks = [
  "gihatag", "mohatag", "hatagi", "manggihatagon", "hatag",
  "miingon", "nag-ingon", "gipakita", "pakita", "namalit", "gipalit", "manguha", "mangaon", "kan-a",
  "nagkaon", "nagluto", "nagtuon", "nagpahuway", "nag-ulan",
  "pinulongan", "sinulat", "gumikan", "malipayon", "kamatayon", "hanginon", "ulanon", "magsusulat",
  "tigdas", "gasa", "natad", "pulong", "sa", "ang",
  "nagtrabaho", "eskwelahan", "pamilyang", "gi-report", "nag-date", "posibleng", "kompyuter"
];
console.log("\n=== SPOT CHECKS ===");
for (const w of spotChecks) {
  const e = updatedVocab.find(v => v[1].toLowerCase() === w);
  if (!e) { console.log(`  ${w}: NOT FOUND`); continue; }
  const loan = e[9] ? `LOAN(${e[9]})` : "native";
  const m = e[10] ? `root=${e[10][0]} pre=${e[10][1]||"-"} inf=${e[10][2]||"-"} suf=${e[10][3]||"-"}` : "NO_ROOT";
  console.log(`  #${e[0]} ${e[1]} [${loan}] => ${m}`);
}

// Audit any remaining suspicious autoDecomposed entries (e.g. unusual prefix or suffix)
const preCounts = {}, infCounts = {}, sufCounts = {};
for (const e of updatedVocab) {
  const m = e[10];
  if (!m) continue;
  if (m[1]) preCounts[m[1]] = (preCounts[m[1]] || 0) + 1;
  if (m[2]) infCounts[m[2]] = (infCounts[m[2]] || 0) + 1;
  if (m[3]) sufCounts[m[3]] = (sufCounts[m[3]] || 0) + 1;
}
console.log("\nTop prefixes:", Object.entries(preCounts).sort((a,b)=>b[1]-a[1]).slice(0, 30).map(([k,v])=>`${k}(${v})`).join(", "));
console.log("All infixes:", Object.entries(infCounts).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k}(${v})`).join(", "));
console.log("Top suffixes:", Object.entries(sufCounts).sort((a,b)=>b[1]-a[1]).slice(0, 25).map(([k,v])=>`${k}(${v})`).join(", "));

// Print rare prefixes/suffixes (count <= 2) to catch any leftover bogus auto-splits!
const rarePre = Object.entries(preCounts).filter(([,v]) => v <= 2).map(([k]) => k);
const rareSuf = Object.entries(sufCounts).filter(([,v]) => v <= 2).map(([k]) => k);
console.log("\nRare prefixes (count<=2):", rarePre.join(", "));
console.log("Rare suffixes (count<=2):", rareSuf.join(", "));

if (!DRY_RUN) {
  const jsonBuf = Buffer.from(JSON.stringify(updatedVocab), "utf8");
  const gzBuf = zlib.gzipSync(jsonBuf, { level: 9 });
  const newB64 = gzBuf.toString("base64");
  const updatedHtml = html.replace(
    /const VOCAB_GZ_B64\s*=\s*"[^"]+";/,
    `const VOCAB_GZ_B64 = "${newB64}";`
  );
  if (updatedHtml === html) throw new Error("Failed to replace VOCAB_GZ_B64");
  fs.writeFileSync(HTML_PATH, updatedHtml, "utf8");
  console.log(`\nUpdated ${HTML_PATH} (VOCAB_GZ_B64 size: ${newB64.length.toLocaleString()} chars).`);
}
