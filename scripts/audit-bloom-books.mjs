#!/usr/bin/env node
/**
 * Deeply audits and applies authentic John U. Wolff (1972) Cebuano diacritics
 * across all 415 books in public/bloom-books.bin.
 *
 * Standards enforced:
 *  - Pure John U. Wolff (1972) diacritics ONLY: acute (á é í ó ú) for long
 *    open-penult stress + grave (à è ì ò ù) for glottal stop.
 *  - ZERO circumflexes (â ê î ô û), ZERO carons (ǎ ě ǐ ǒ ǔ), ZERO macrons.
 *  - Context-aware disambiguation using book metadata, page prose, EN/TL
 *    translations, illustration filenames/alt-text, and verified per-book
 *    minimal-pair rules.
 *  - Dynamic per-book character-name protection + place/English/Tagalog/acronym
 *    guards so non-Cebuano words and personal names never get stray accents.
 *  - Preserves exact original word spelling (modern o/e), capitalization,
 *    punctuation, audio IDs, and illustration references.
 *  - Cleans corrupted non-English Sangir text stored in xOcKQ9CgoG's page.en.
 */
import fs from 'fs';
import zlib from 'zlib';
import { pathToFileURL } from 'url';

const BOOKS_BIN_PATH = 'public/bloom-books.bin';
const WOLFF_PARSED_PATH = 'scripts/data/wolff-parsed.json';
const WOLFF_WF_PATH = 'scripts/data/wolff-wordforms.json';
const INDEX_HTML_PATH = 'public/index.html';

const VOWEL_RE = /[aeiouAEIOU]/;
const ACCENT_MAP = {
  a: { acute: 'á', grave: 'à' },
  e: { acute: 'é', grave: 'è' },
  i: { acute: 'í', grave: 'ì' },
  o: { acute: 'ó', grave: 'ò' },
  u: { acute: 'ú', grave: 'ù' },
  A: { acute: 'Á', grave: 'À' },
  E: { acute: 'É', grave: 'È' },
  I: { acute: 'Í', grave: 'Ì' },
  O: { acute: 'Ó', grave: 'Ò' },
  U: { acute: 'Ú', grave: 'Ù' },
};

function stripDiacritics(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function foldWolff(str) {
  return stripDiacritics(str)
    .toLowerCase()
    .replace(/o/g, 'u')
    .replace(/e/g, 'i')
    .replace(/[₀₁₂₃₄₅₆₇₈₉†*’'`]/g, '')
    .trim();
}

function classifyDiacritic(ch, nextCh = '') {
  const nfd = (ch + (nextCh && /[\u0300-\u036f]/.test(nextCh) ? nextCh : '')).normalize('NFD');
  const marks = nfd.slice(1);
  if (!marks) return null;
  if (marks.includes('\u0304') && marks.includes('\u0301')) return 'acute';
  if (marks.includes('\u0301')) return 'acute';
  if (marks.includes('\u0300')) return 'grave';
  if (marks.includes('\u0302')) return 'grave';
  if (marks.includes('\u030c')) return null;
  return null;
}

function extractVowelMarks(wolffWord) {
  const marks = [];
  const chars = Array.from(String(wolffWord || '').normalize('NFC'));
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const base = stripDiacritics(ch);
    if (base.length === 1 && VOWEL_RE.test(base)) {
      const next = chars[i + 1] || '';
      const kind = classifyDiacritic(ch, next);
      marks.push(kind);
      if (next && /[\u0300-\u036f]/.test(next)) i++;
    }
  }
  return marks;
}

function applyVowelMarks(origWord, marks) {
  const cleanOrig = stripDiacritics(origWord);
  const vowelIndices = [];
  const chars = Array.from(cleanOrig);
  for (let i = 0; i < chars.length; i++) {
    if (VOWEL_RE.test(chars[i])) vowelIndices.push(i);
  }
  if (vowelIndices.length === 0 || marks.length === 0) return cleanOrig;

  if (vowelIndices.length === marks.length) {
    for (let k = 0; k < vowelIndices.length; k++) {
      const m = marks[k];
      if (m && ACCENT_MAP[chars[vowelIndices[k]]]?.[m]) {
        chars[vowelIndices[k]] = ACCENT_MAP[chars[vowelIndices[k]]][m];
      }
    }
  } else {
    const diff = vowelIndices.length - marks.length;
    for (let k = marks.length - 1; k >= 0; k--) {
      const m = marks[k];
      const oi = k + diff;
      if (m && oi >= 0 && oi < vowelIndices.length && ACCENT_MAP[chars[vowelIndices[oi]]]?.[m]) {
        chars[vowelIndices[oi]] = ACCENT_MAP[chars[vowelIndices[oi]]][m];
      }
    }
  }
  return chars.join('').normalize('NFC');
}

function stripFinalGrave(wolffForm) {
  const chars = Array.from(String(wolffForm || '').normalize('NFC'));
  for (let i = chars.length - 1; i >= 0; i--) {
    const base = stripDiacritics(chars[i]);
    if (VOWEL_RE.test(base)) {
      const kind = classifyDiacritic(chars[i]);
      if (kind === 'grave') chars[i] = base;
      break;
    }
  }
  return chars.join('');
}

function isPenultOpen(folded) {
  const vPos = [];
  for (let i = 0; i < folded.length; i++) {
    if (/[aiu]/.test(folded[i])) vPos.push(i);
  }
  if (vPos.length < 2) return false;
  const penIdx = vPos[vPos.length - 2];
  const ultIdx = vPos[vPos.length - 1];
  const between = folded.slice(penIdx + 1, ultIdx);
  if (between.length <= 1) return true;
  if (between === 'ng') return true;
  return false;
}

function shiftMarksOnPenult(folded) {
  const vPos = [];
  for (let i = 0; i < folded.length; i++) {
    if (/[aiu]/.test(folded[i])) vPos.push(i);
  }
  const marks = new Array(vPos.length).fill(null);
  if (vPos.length >= 2 && isPenultOpen(folded)) {
    marks[vPos.length - 2] = 'acute';
  }
  return marks;
}

// Words that remain common Cebuano words even when capitalized after si/ni (animals, kinship titles, religious titles)
const NON_NAME_AFTER_SI = new Set([
  'mama', 'papa', 'nanay', 'tatay', 'lolo', 'lola', 'manang', 'manong', 'manoy', 'nang', 'nong', 'noy',
  'dodong', 'inday', 'ate', 'kuya', 'tiyo', 'tiya', 'iya', 'iyo', 'ina', 'ama', 'inahan', 'amahan',
  'ginoo', 'ginoong', 'ginang', 'diyos', 'dios', 'bata', 'tigulang', 'maestro', 'maestra', 'doktor',
  'doktora', 'pari', 'sir', 'mam', 'maam', 'mrs', 'mr', 'ms', 'dr', 'ninong', 'ninang', 'amigo', 'migo',
  // Personified animal/object storybook characters that are real Cebuano nouns
  'manok', 'baboy', 'ilaga', 'koneho', 'kaba-kaba', 'labod', 'kaka', 'iro', 'iring', 'baki', 'langgam',
  'isda', 'bao', 'kabaw', 'kalabaw', 'baka', 'kanding', 'unggoy', 'halas', 'tuko', 'tiki', 'hulmigas',
  'olmigas', 'alibangbang', 'buyog', 'lamok', 'langaw', 'pato', 'itik', 'gansa', 'kabayo', 'karnero',
  'leon', 'tigre', 'elepante', 'oso', 'lobo', 'uwak', 'agila', 'banog', 'salampati', 'pugo', 'ok-ok',
  'bitin', 'buaya', 'pating', 'balyena', 'kasag', 'alimango', 'pasayan', 'ukay', 'bata', 'negro',
]);

// Known proper nouns (biblical, personal, Philippine places, nationalities, months/days) that never receive Wolff accents
const PROPER_NOUN_EXCLUSIONS = new Set([
  'jesus', 'hesukristo', 'kristo', 'pilato', 'herodes', 'judas', 'pedro', 'pablo', 'juan', 'lucas',
  'mateo', 'marcos', 'noe', 'adan', 'eva', 'cain', 'abel', 'moises', 'abraham', 'david', 'salomon',
  'jose', 'maria', 'elisabet', 'zacarias', 'lazaro', 'marta', 'simon', 'andres', 'santiago', 'tomas',
  'felipe', 'esteban', 'saulo', 'bernabas', 'timoteo', 'galilea', 'jerusalem', 'herusalem', 'betlehem',
  'nazaret', 'judea', 'samaria', 'egipto', 'israel', 'jordan', 'babylonia', 'roma', 'fariseo',
  'ana', 'elena', 'rosa', 'lito', 'carlos', 'ben', 'benito', 'nena', 'cruz', 'reyes', 'santos',
  'garcia', 'mendoza', 'diego', 'miguel', 'sofia', 'marco', 'mario', 'paolo', 'liza', 'sara', 'kardo',
  'cardo', 'betty', 'momay', 'buboy', 'kulas', 'andoy', 'zeny', 'ela', 'dexter', 'edward', 'merna',
  'ruel', 'dennis', 'nilo', 'gibo', 'lina', 'osta', 'jojo', 'nikko', 'pipo', 'rene', 'mayang', 'cilly',
  'susing', 'juliana', 'melay', 'bamba', 'karlo', 'nino', 'benny', 'pipa', 'oka', 'potpot', 'lita',
  'sali', 'luis', 'miya', 'luming', 'pipay', 'edith', 'ikay', 'danny', 'pilo', 'bea', 'ming-su',
  'sisa', 'toto', 'kaloy', 'nika', 'lota', 'lala', 'kabang', 'tisay', 'lalu', 'miro', 'tony', 'ekay',
  'ali', 'lisa', 'dodoy', 'karding', 'karla', 'sonya', 'queenie', 'nonoy', 'bruno', 'jason', 'jennilyn',
  'ikoy', 'kentoy', 'charot', 'lilo', 'bibo', 'mila', 'ken', 'koko', 'bobi', 'miko', 'bino', 'nene',
  'tonton', 'kiko', 'lulu', 'bebe', 'dodo', 'pipoy', 'tina', 'bong', 'sasa', 'mimi',
  'cebu', 'bohol', 'sugbo', 'davao', 'iloilo', 'leyte', 'negros', 'mindanao', 'carcar', 'loon', 'baguio',
  'luzon', 'visayas', 'visayan', 'panay', 'samar', 'bicol', 'albay', 'boracay', 'palawan', 'kanlaon',
  'mayon', 'guihulngan', 'tagbilaran', 'bayawan', 'iligan', 'batangas', 'mactan', 'siquijor', 'camiguin',
  'dumaguete', 'ormoc', 'tacloban', 'bacolod', 'cagayan', 'manila', 'pilipinas', 'cebuano', 'sinugbuanon',
  'bisaya', 'tagalog', 'filipino', 'amerika', 'amerikano', 'hapon', 'tsina', 'espanya', 'europa',
  'enero', 'pebrero', 'marso', 'abril', 'mayo', 'hunyo', 'hulyo', 'agosto', 'setyembre', 'oktubre',
  'nobyembre', 'disyembre', 'lunes', 'martes', 'miyerkules', 'huwebes', 'biyernes', 'sabado', 'dominggo',
  'santa', 'santo', 'san', 'don', 'dona', 'covid', 'covid-19', 'deped', 'unicef', 'usaid', 'bloom',
]);

// Raw English loanwords & onomatopoeia that should NEVER receive Wolff diacritics
const ENGLISH_OR_ONOMATOPOEIA = new Set([
  'cake', 'pizza', 'video', 'ice', 'cream', 'swimming', 'flat', 'ring', 'cutter', 'carrot', 'carrots',
  'joke', 'fee', 'chef', 'pancake', 'fan', 'media', 'date', 'red', 'app', 'per', 'paper', 'lotto',
  'party', 'sari-sari', 'sari-saring', 't-shirt', 'ice-cream', 'wifi', 'email', 'online', 'mall',
  'laptop', 'phone', 'cellphone', 'coffee', 'movie', 'music', 'hotel', 'painting', 'river', 'falls',
  'bay', 'lake', 'exercise', 'computer', 'extra', 'rice', 'goal', 'contest', 'zoo', 'vase', 'birthday',
  'classroom', 'xylophone', 'slogan', 'violin', 'tablet', 'diet', 'flashlight', 'recess', 'diapers',
  'diaper', 'excited', 'busy', 'nurse', 'mask', 'facemask', 'face', 'alcohol', 'sanitizer', 'vitamin',
  'vitamins', 'teacher', 'school', 'book', 'books', 'pencil', 'crayon', 'crayons', 'eraser', 'ruler',
  'notebook', 'chalk', 'board', 'blackboard', 'desk', 'chair', 'table', 'uniform', 'shoes', 'socks',
  'jacket', 'shirt', 'shorts', 'pants', 'dress', 'skirt', 'hat', 'cap', 'umbrella', 'watch', 'clock',
  'radio', 'tv', 'television', 'camera', 'photo', 'picture', 'drawing', 'color', 'colors', 'paint',
  'brush', 'glue', 'tape', 'scissors', 'ball', 'doll', 'toy', 'toys', 'game', 'games', 'kite', 'bike',
  'bicycle', 'car', 'bus', 'truck', 'jeep', 'jeepney', 'tricycle', 'train', 'plane', 'airplane', 'boat',
  'ship', 'park', 'market', 'store', 'shop', 'clinic', 'hospital', 'church', 'library', 'office',
  'garden', 'farm', 'beach', 'island', 'mountain', 'forest', 'jungle', 'city', 'town', 'village',
  'barangay', 'street', 'road', 'bridge', 'house', 'home', 'room', 'kitchen', 'bathroom', 'bedroom',
  'window', 'door', 'roof', 'wall', 'floor', 'bed', 'pillow', 'blanket', 'soap', 'shampoo', 'toothbrush',
  'toothpaste', 'towel', 'comb', 'mirror', 'plate', 'bowl', 'cup', 'glass', 'spoon', 'fork', 'knife',
  'pot', 'pan', 'stove', 'fridge', 'water', 'milk', 'juice', 'tea', 'soda', 'bread', 'butter', 'cheese',
  'egg', 'eggs', 'meat', 'fish', 'chicken', 'pork', 'beef', 'soup', 'salad', 'fruit', 'fruits', 'apple',
  'orange', 'banana', 'mango', 'grape', 'grapes', 'melon', 'candy', 'chocolate', 'cookie', 'cookies',
  'biscuit', 'snack', 'snacks', 'lunch', 'dinner', 'breakfast', 'pancit', 'canton', 'spaghetti', 'burger',
  'hotdog', 'sandwich', 'fries', 'donut', 'icecream', 'lollipop', 'popcorn', 'noodles', 'sardines',
  'cat', 'dog', 'bird', 'duck', 'frog', 'pig', 'cow', 'goat', 'horse', 'sheep', 'rabbit', 'mouse', 'rat',
  'monkey', 'lion', 'tiger', 'bear', 'elephant', 'giraffe', 'zebra', 'snake', 'turtle', 'spider', 'ant',
  'bee', 'butterfly', 'worm', 'snail', 'crab', 'shrimp', 'whale', 'shark', 'dolphin', 'octopus',
  'sun', 'moon', 'star', 'stars', 'sky', 'cloud', 'clouds', 'rain', 'wind', 'storm', 'rainbow', 'fire',
  'earth', 'tree', 'trees', 'flower', 'flowers', 'leaf', 'leaves', 'grass', 'seed', 'seeds', 'root',
  'happy', 'sad', 'angry', 'scared', 'afraid', 'tired', 'sleepy', 'hungry', 'thirsty', 'sick', 'healthy',
  'strong', 'weak', 'fast', 'slow', 'big', 'small', 'tall', 'short', 'long', 'fat', 'thin', 'clean',
  'dirty', 'hot', 'cold', 'warm', 'cool', 'wet', 'dry', 'new', 'old', 'good', 'bad', 'nice', 'pretty',
  'beautiful', 'cute', 'smart', 'kind', 'brave', 'sorry', 'please', 'thank', 'thanks', 'hello', 'hi',
  'bye', 'goodbye', 'yes', 'no', 'okay', 'ok', 'wow', 'yay', 'oops', 'ouch', 'hey', 'oh', 'ah', 'uh',
  'hmm', 'shh', 'shhh', 'meow', 'miyaw', 'aw', 'arf', 'woof', 'oink', 'kokak', 'kwak', 'quack', 'moo',
  'baa', 'mee', 'neigh', 'roar', 'hiss', 'buzz', 'tweet', 'twit', 'chirp', 'tiktilaok', 'tuktugaok',
  'kluk', 'pip', 'beep', 'boom', 'bang', 'pop', 'splash', 'plop', 'drip', 'drop', 'tick', 'tock', 'ding',
  'dong', 'klang', 'clang', 'vroom', 'brrr', 'haha', 'hahaha', 'hehe', 'hehehe', 'hihi', 'hihihi',
  'huhu', 'huhuhu', 'waaa', 'waaaa', 'yehey', 'yeey', 'yey', 'horay', 'hooray', 'bravo', 'encore',
  'first', 'second', 'third', 'number', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight',
  'nine', 'ten', 'zero', 'plus', 'minus', 'equal', 'equals', 'box', 'bag', 'jar', 'can', 'bottle',
  'basket', 'bucket', 'pail', 'rope', 'net', 'stick', 'stone', 'rock', 'sand', 'mud', 'dust', 'trash',
  'garbage', 'plastic', 'metal', 'wood', 'cloth', 'money', 'coin', 'coins', 'peso', 'pesos', 'centavo',
  'time', 'day', 'night', 'morning', 'afternoon', 'evening', 'week', 'month', 'year', 'today', 'tomorrow',
  'yesterday', 'family', 'mother', 'father', 'sister', 'brother', 'baby', 'child', 'children', 'friend',
  'friends', 'doctor', 'police', 'fireman', 'driver', 'farmer', 'fisherman', 'baker', 'cook', 'singer',
  'dancer', 'player', 'winner', 'champion', 'leader', 'hero', 'king', 'queen', 'prince', 'princess',
  'story', 'song', 'poem', 'letter', 'word', 'words', 'name', 'title', 'page', 'end', 'check', 'test',
  'quiz', 'exam', 'grade', 'score', 'prize', 'medal', 'trophy', 'ribbon', 'gift', 'present', 'card',
  'balloon', 'candle', 'candles', 'flag', 'parade', 'festival', 'fiesta', 'christmas', 'easter',
  'summer', 'winter', 'spring', 'autumn', 'fall', 'north', 'south', 'east', 'west', 'left', 'right',
  'up', 'down', 'in', 'out', 'on', 'off', 'stop', 'go', 'wait', 'run', 'walk', 'jump', 'play', 'read',
  'write', 'draw', 'sing', 'dance', 'eat', 'drink', 'sleep', 'wash', 'clean', 'help', 'share', 'love',
  'care', 'smile', 'laugh', 'cry', 'pray', 'thank', 'save', 'protect', 'keep', 'stay', 'safe', 'home',
  'social', 'distancing', 'quarantine', 'lockdown', 'virus', 'germs', 'vaccine', 'fever', 'cough',
  'flu', 'tuberculosis', 'dengue', 'diarrhea', 'malnutrition', 'vitamin', 'protein', 'calcium', 'iron',
  'fiber', 'energy', 'power', 'solar', 'battery', 'internet', 'website', 'video', 'audio', 'radio',
  'load', 'text', 'chat', 'call', 'selfie', 'post', 'like', 'comment', 'download', 'upload', 'screen',
  'keyboard', 'mouse', 'printer', 'speaker', 'headphone', 'headphones', 'charger', 'cable', 'plug',
  'switch', 'bulb', 'lamp', 'fan', 'aircon', 'fridge', 'oven', 'blender', 'mixer', 'toaster', 'kettle',
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'have', 'are', 'was', 'were', 'will', 'can',
  'not', 'but', 'you', 'your', 'our', 'their', 'his', 'her', 'its', 'they', 'them', 'she', 'him',
  'who', 'what', 'where', 'when', 'why', 'how', 'all', 'some', 'many', 'more', 'most', 'very', 'just',
  'only', 'also', 'too', 'here', 'there', 'now', 'then', 'about', 'into', 'over', 'under', 'after',
  'before', 'between', 'through', 'during', 'without', 'again', 'always', 'never', 'often', 'sometimes',
  'every', 'each', 'other', 'another', 'both', 'few', 'little', 'much', 'such', 'own', 'same', 'so',
]);

// Exceptions where a word is BOTH in English list AND a super-common native Cebuano word that MUST get Cebuano diacritics!
const CEBUANO_OVERRIDES_ENGLISH = new Set([
  'sapa', 'bata', 'kaka', 'saya', 'puti', 'uli', 'layo', 'lolo', 'lola', 'mama', 'papa', 'nanay', 'tatay',
  'bag', 'pito', 'tulo', 'piso', 'sala', 'tubo', 'pako', 'taga', 'tuyo', 'amo', 'kita', 'wala', 'tuo',
  'basa', 'puno', 'luto', 'buhi', 'bati', 'baga', 'laya', 'sako', 'kabo', 'kalo', 'lata', 'suga', 'baha',
  'baka', 'baboy', 'laso', 'lapis', 'baba', 'dula', 'kaha', 'panit', 'sayaw', 'pari', 'yaya', 'yoyo',
  'sama', 'dali', 'hapon', 'una', 'paso', 'tuba', 'tuno', 'baho', 'labay', 'halin', 'bubo', 'habol',
  'balon', 'puso', 'liso', 'hapit', 'tala', 'ata', 'maya', 'tata', 'luna', 'pila', 'pulo', 'bola',
  'naa', 'naay', 'dili', 'di', 'wa', 'kana', 'nako', 'nimo', 'niya', 'nila', 'nato', 'namo', 'iyang',
  'akong', 'imong', 'ilang', 'atong', 'among', 'niyang', 'ako', 'imo', 'iya', 'ato', 'ila', 'kanako',
  'kanimo', 'kaniya', 'kanato', 'kanamo', 'kanila', 'niini', 'niana', 'diha', 'dinha', 'nganha',
  'duna', 'dunay', 'aduna', 'adunay', 'unta', 'gani', 'baya', 'gihapon', 'tingali', 'ngano', 'nganong',
  'bisan', 'gikan', 'padulong', 'alang', 'ilawom', 'kaayo', 'maayo', 'dako', 'lami', 'tawo', 'tubig',
  'gabii', 'iro', 'isda', 'baki', 'ilaga', 'kabaw', 'lami', 'matag', 'pag-ayo', 'nangayo', 'mangayo',
  'pangayo', 'ilaha', 'ilahang', 'iyahang', 'gitagaan', 'tagaan', 'ilabay', 'atubangan', 'bangag',
  'can', 'can', // removed below
  'patay', 'buhi', 'init', 'bugnaw', 'humot', 'humok', 'gahi', 'taas', 'mubo', 'dako', 'gamay',
  'duol', 'layo', 'sakit', 'kusog', 'hinay', 'sayo', 'dugay', 'paspas', 'hinlo', 'hugaw', 'hayag',
  'ngitngit', 'bug-at', 'gaan', 'bag-o', 'daan', 'tiguwang', 'batan-on', 'gwapa', 'gwapo', 'nindot',
  'sige', 'tana', 'ari', 'adto', 'anha', 'abot', 'lakaw', 'dagan', 'ambak', 'lukso', 'sakay', 'kanaog',
  'sulod', 'gawas', 'saka', 'lugsong', 'lingkod', 'tindog', 'higda', 'tulog', 'mata', 'bangon', 'kaon',
  'inom', 'luto', 'hugas', 'ligo', 'laba', 'limpyo', 'silhig', 'lampaso', 'punas', 'putol', 'hiwa',
  'tanom', 'ani', 'pupo', 'kuha', 'hatag', 'dawat', 'palit', 'baligya', 'bayad', 'hulam', 'huwam',
  'uli', 'tago', 'pangita', 'kita', 'tan-aw', 'lantaw', 'paminaw', 'dungog', 'sulti', 'ingon', 'pangutana',
  'tubag', 'tawag', 'singgit', 'hilak', 'katawa', 'ngisi', 'pahiyom', 'kanta', 'awit', 'sayaw', 'dula',
  'basa', 'sulat', 'tuon', 'tudlo', 'tabang', 'alagad', 'atiman', 'bantay', 'amping', 'higugma', 'gugma',
  'kalipay', 'lipay', 'kasubo', 'subo', 'kasuko', 'suko', 'kahadlok', 'hadlok', 'katingala', 'tingala',
  'kakapoy', 'kapoy', 'kagutom', 'gutom', 'kauhaw', 'uhaw', 'katugnaw', 'tugnaw', 'kainit', 'init',
  'hangin', 'ulan', 'uwan', 'bagyo', 'kilat', 'dalugdog', 'linog', 'sunog', 'baha', 'dagat', 'suba',
  'sapa', 'lanaw', 'bukid', 'bungtod', 'lasang', 'kakahoyan', 'baybayon', 'isla', 'yuta', 'bato', 'balas',
  'lapok', 'abog', 'aso', 'kalayo', 'tubig', 'hangin', 'langit', 'panganod', 'adlaw', 'bulan', 'bitoon',
  'balangaw', 'kahoy', 'tanom', 'bulak', 'dahon', 'sanga', 'gamot', 'bunga', 'liso', 'sagbot', 'kawayan',
  'lubi', 'saging', 'mangga', 'kapayas', 'mais', 'humay', 'bugas', 'kan-on', 'sud-an', 'utan', 'prutas',
  'karne', 'isda', 'itlog', 'gatas', 'kape', 'tubig', 'asukar', 'asin', 'suka', 'mantika', 'pan', 'kendi',
  'ulo', 'buhok', 'nawong', 'agtang', 'kilay', 'mata', 'ilong', 'aping', 'dalunggan', 'baba', 'ngabil',
  'ngipon', 'dila', 'suwang', 'liog', 'abaga', 'bukton', 'siko', 'kamot', 'tudlo', 'kuko', 'dughan',
  'tiyan', 'likod', 'hawak', 'paa', 'tuhod', 'batiis', 'tiil', 'panit', 'dugo', 'bukog', 'kasingkasing',
  'utok', 'baga', 'atay', 'tinai', 'sinina', 'karsones', 'saya', 'sapatos', 'tsinelas', 'medyas', 'kalo',
  'panyo', 'payong', 'habol', 'unlan', 'banig', 'higdaanan', 'lingkuranan', 'lamesa', 'lamisa', 'kabinet',
  'pultahan', 'bintana', 'atop', 'dingding', 'sawog', 'hagdanan', 'kusina', 'sala', 'kwarto', 'banyo',
  'kasilyas', 'nataran', 'koral', 'dalan', 'karsada', 'tulay', 'eskwelahan', 'simbahan', 'merkado',
  'tindahan', 'ospital', 'plasa', 'balay', 'lungsod', 'baryo', 'probinsya', 'nasod', 'kalibutan',
]);
CEBUANO_OVERRIDES_ENGLISH.delete('can');

// Verified per-book & per-page minimal-pair disambiguations from our full 415-book + illustration audit
const BOOK_PAGE_OVERRIDES = {
  // basà (wet) vs bása (read)
  basa_wet: new Set([
    'lSj1r0KTUA:7', 'xBrPO0Gz5W:2', 'FRdTTOzQEq:8', 'Yi1c0l6F0n:6', 'jghz256B32:6',
  ]),
  // wala (left side, unmarked) vs walà (none/not)
  wala_left: new Set([
    '7vDDxx0Uhw:2', '7vDDxx0Uhw:5', '7vDDxx0Uhw:6',
    'tQFzsRVDZf:2', 'wl60YhB8Gl:8', 'T32rL2TdeO:1',
  ]),
  // tuo / tu-o (right side, unmarked) vs túo (believe/obey)
  tuo_right: new Set([
    '7vDDxx0Uhw:1', '7vDDxx0Uhw:8', 'wl60YhB8Gl:9', 'tQFzsRVDZf:2',
  ]),
  // píso (peso coin) vs pisò (chick)
  piso_coin_books: new Set(['QVXjdPWLFD']),
  piso_coin_pages: new Set(['oD1FGw7AeV:7']),
  // sála (living room) vs salà (sin/fault)
  sala_living_books: new Set([
    '3QSje6WorM', 'FIkSZKn2pe', 'FRdTTOzQEq', 'Z327caDHlA',
    'ctsRQilO0D', 'ATf7Ri5YrE', 'TDkm1AhNlC', 'kvBRFlPctT',
  ]),
  // túlò (drip) vs tulo (three)
  tulo_drip_pages: new Set(['cEjCMBikMV:6']),
  // pítu (whistle) vs pito (seven)
  pito_whistle_pages: new Set(['0UZ8gYMgXf:4']),
  // túbo (pipe) vs tubo (sugarcane) vs túbò (grow)
  tubo_pipe_pages: new Set(['cEjCMBikMV:6']),
  tubo_cane_books: new Set(['CGWNDCWXKG', 'GP0ODKx4UB']),
  // pako ("pa ko" = still I) vs pakò (wings)
  pako_still_i_pages: new Set(['sSJfwYnGIr:2']),
  // tagà (fishhook) vs taga (from/native of)
  taga_hook_pages: new Set(['zPtcdMw7ro:3']),
  // túyo (soy sauce) vs túyò (purpose)
  tuyo_soy_pages: new Set(['u7OGwwXwYV:5']),
  // ámo (master/owner) vs ámò (our/ours)
  amo_master_books: new Set(['kAFDANUX15']),
  // kítà (see/saw) vs kita (we inclusive)
  kita_see_pages: new Set([
    '7vDDxx0Uhw:3', '4zuPkgKLPv:1', '4zuPkgKLPv:2', '0q4Zpk4tCC:6', '1ACO7PLHWa:1',
  ]),
  // lunà (land/lot) vs Luna (proper name)
  luna_land_books: new Set(['ehKrFGnRiA']),
  // átà (ink/stain) vs Ata (indigenous group)
  ata_ink_pages: new Set(['EcGGhIbWv7:2']),
  ata_people_books: new Set(['9JWSyCGN3i']),
  // máya (sparrow/bird) vs Maya (character name)
  maya_bird_pages: new Set(['CrSY3WmVVK:1']),
  // Tátà (baby pet name) in VBwxulbdaJ
  tata_baby_pages: new Set(['VBwxulbdaJ:0']),
  // púlò (ten) vs pulò (island)
  pulo_ten_pages: new Set(['wl60YhB8Gl:3']),
  // bág (bag) vs bag (split bag-o / particle)
  bag_noun_books: new Set(['S2EKWG0DMr', 'kAFDANUX15', '0UZ8gYMgXf', '6zMLsuX8S9']),
  bag_split_books: new Set(['CgQRu9AaNk', 'ASWIMz48X0', 'uXC9Uensf8']),
  // lábay (throw away) vs labay (pass by)
  labay_throw_books: new Set(['GhzYoqOFtZ', 'KzAqlrYcnm']),
  // láyà (withered)
  laya_wither_books: new Set(['t7KzuM7CQh']),
  // pásò (burn)
  paso_burn_books: new Set(['twRUd0pghL']),
  // bùbò (pour water)
  bubo_pour_books: new Set(['IA7kWPXGcI']),
  // ana ("said" in oD1FGw7AeV, unmarked)
  ana_said_books: new Set(['oD1FGw7AeV']),
};

const PREFIXES = [
  'nakigpan', 'makigpan', 'pakigpan', 'nakigpa', 'makigpa', 'pakigpa',
  'nakig', 'makig', 'pakig', 'nagka', 'magka', 'pagka', 'nagpa', 'magpa', 'pagpa',
  'nakapang', 'makapang', 'pagpang', 'nakapan', 'makapan', 'pagpan', 'nakapam', 'makapam', 'pagpam',
  'nakapa', 'makapa', 'gipang', 'gipan', 'gipam', 'gipa', 'gika', 'gina',
  'ipang', 'ipan', 'ipam', 'ipa', 'ika',
  'nang', 'mang', 'pang', 'naka', 'maka', 'paka', 'naki', 'maki', 'paki',
  'nag', 'mag', 'pag', 'nan', 'man', 'pan', 'nam', 'mam', 'pam',
  'naga', 'maga', 'paga', 'manag', 'nanag', 'manga', 'nanga',
  'kina', 'pina', 'tali', 'taga', 'tig', 'tag', 'sig',
  'napa', 'mapa', 'papa', 'nipa', 'mipa', 'mupa', 'mahi', 'nahi', 'gihi',
  'gi', 'mi', 'ni', 'mu', 'na', 'ma', 'ka', 'pa', 'hi', 'ig', 'i',
];

const SUFFIXES = [
  'unun', 'anay', 'anan', 'han', 'hun', 'nan', 'nun', 'an', 'un', 'ay', 'ha', 'hi', 'a', 'i',
];

function loadResources() {
  const wolffEntries = JSON.parse(fs.readFileSync(WOLFF_PARSED_PATH, 'utf8'));
  const wordforms = JSON.parse(fs.readFileSync(WOLFF_WF_PATH, 'utf8'));

  // Load our deeply audited 5,000 word cards from public/index.html as canonical everyday-Cebuano guidance
  const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
  const m = html.match(/const VOCAB_GZ_B64\s*=\s*"([^"]+)"/);
  const vocab = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], 'base64')).toString('utf8'));
  const cardCanonical = new Map(); // folded -> single unambiguous card headword
  const cardCounts = new Map();
  for (const row of vocab) {
    const w = String(row[1] || '').trim();
    if (!w || w.includes(' ')) continue;
    const fk = foldWolff(w);
    if (!fk) continue;
    cardCounts.set(fk, (cardCounts.get(fk) || 0) + 1);
    if (!cardCanonical.has(fk)) cardCanonical.set(fk, w.toLowerCase());
  }
  // Remove ambiguous multi-card homographs from cardCanonical so context resolver handles them
  for (const [fk, cnt] of cardCounts) {
    if (cnt > 1) cardCanonical.delete(fk);
  }

  const shiftRightDurative = new Set();
  const shiftLeftPa = new Set();
  const headwordCanonical = new Map();

  for (const e of wolffEntries) {
    if (e.xr) continue;
    const baseHw = e.hw.split(/[,;]/)[0].replace(/[₀₁₂₃₄₅₆₇₈₉†*]/g, '').trim();
    const fk = foldWolff(baseHw);
    if (fk && !headwordCanonical.has(fk) && !baseHw.includes(' ')) {
      headwordCanonical.set(fk, baseHw.toLowerCase());
    }
    if (e.sec) {
      for (const sec of e.sec) {
        if (sec.h && /\bpa-\(←\)|pa-,\s*pa-\(←\)/.test(sec.h)) shiftLeftPa.add(fk);
        for (const g of sec.g) {
          if (g.i && /A1*23*S/.test(g.i)) shiftRightDurative.add(fk);
          for (const s of g.s) {
            if (s.i && /A1*23*S/.test(s.i)) shiftRightDurative.add(fk);
          }
        }
      }
    }
  }

  return { wordforms, cardCanonical, shiftRightDurative, shiftLeftPa, headwordCanonical };
}

function extractImageContext(page) {
  const tokens = [];
  for (const img of page.i || []) {
    if (img.a) tokens.push(img.a);
    if (img.f) {
      const cleaned = String(img.f)
        .replace(/\.[a-z0-9]+$/i, '')
        .replace(/^(?:aor|sil|bloom|img|image|pic|page|cover|thumb)[-_]?/i, '')
        .replace(/[_\-\d]+/g, ' ')
        .trim();
      if (cleaned.length >= 3) tokens.push(cleaned);
    }
  }
  return tokens.join(' ').toLowerCase();
}

// Collect character names dynamically per book (capitalized words after si/ni/kang/sina that are not kinship/animal nouns)
function detectBookCharacterNames(book) {
  const names = new Set();
  const scanText = (txt) => {
    const toks = String(txt || '').match(/[\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*/gu) || [];
    for (let i = 1; i < toks.length; i++) {
      const prev = stripDiacritics(toks[i - 1]).toLowerCase();
      if (prev === 'si' || prev === 'ni' || prev === 'kang' || prev === 'sina') {
        const cur = stripDiacritics(toks[i]);
        if (/^[A-Z]/.test(cur)) {
          const low = cur.toLowerCase();
          if (!NON_NAME_AFTER_SI.has(low) && low.length >= 2) {
            names.add(low);
          }
        }
      }
    }
  };
  scanText(book.t);
  for (const pg of book.pg || []) {
    for (const seg of pg.s || []) {
      scanText(seg.t);
    }
  }
  return names;
}

function createBookAccentuator(res) {
  const { wordforms, cardCanonical, shiftRightDurative, shiftLeftPa, headwordCanonical } = res;

  function lookupWolffExact(folded) {
    const arr = wordforms[folded];
    if (!arr || !arr.length) return null;
    return arr[0][0];
  }

  function lookupWolffWithOrtho(folded) {
    let hit = lookupWolffExact(folded);
    if (hit) return hit;
    if (folded.includes('-')) {
      hit = lookupWolffExact(folded.replace(/-/g, ''));
      if (hit) return hit;
    }
    const base = folded
      .replace(/ch/g, 'ts')
      .replace(/qu/g, 'k')
      .replace(/c(?=[au])/g, 'k')
      .replace(/c(?=[i])/g, 's')
      .replace(/f/g, 'p')
      .replace(/v/g, 'b')
      .replace(/j/g, 'dy')
      .replace(/z/g, 's')
      .replace(/ñ/g, 'ny')
      .replace(/ll/g, 'ly');
    const vars = [
      base,
      base.replace(/([bcdfghklmnprstwy])y([au])/g, '$1iy$2'),
      base.replace(/([bcdfghklmnprstwy])iy([au])/g, '$1y$2'),
      base.replace(/([bcdfghklmnprstwy])i([au])/g, '$1y$2'),
      base.replace(/([bcdfghklmnprstwy])w([ai])/g, '$1uw$2'),
      base.replace(/([bcdfghklmnprstwy])uw([ai])/g, '$1w$2'),
      base.replace(/([bcdfghklmnprstwy])u([ai])/g, '$1w$2'),
      base.replace(/ng([aiu])/g, 'ngg$1'),
      base.replace(/([aiu])w([aiu])/g, '$1l$2'),
      base.replace(/syun$/g, 'siyun'),
      base.replace(/siyun$/g, 'syun'),
      base.replace(/([bcdfghklmnprst])\1/g, '$1'),
    ];
    for (const v of vars) {
      if (v && v !== folded) {
        hit = lookupWolffExact(v);
        if (hit) return hit;
      }
    }
    return null;
  }

  // Context-aware homograph & canonical Cebuano resolver tailored for all 415 books
  function resolveBookHomograph(folded, origLower, ctx) {
    const prev = ctx.prev || '';
    const next = ctx.next || '';
    const bookId = ctx.bookId || '';
    const pageKey = `${bookId}:${ctx.pageIdx}`;
    const en = ctx.enCtx || '';
    const ceb = ctx.cebCtx || '';

    switch (folded) {
      // --- Verified single-sense everyday words in the 415 books (override obscure/vulgar Wolff headwords!) ---
      case 'kaka': return 'kakà';          // spider (NEVER kàkà tobacco tars or kákà genitalia!)
      case 'saya': return 'sáya';          // skirt (verified visually across all 25 occurrences)
      case 'sapa': return 'sapà';          // creek/stream (NEVER sápa washer!)
      case 'kasapaan': return 'kasapáan';
      case 'lulu': return 'lúlu';          // grandfather (NEVER lùlù masturbate!)
      case 'lula': return 'lúla';          // grandmother
      case 'mama': return 'máma';          // mom
      case 'papa': return 'pápa';          // dad
      case 'nanay': return 'nánay';
      case 'tatay': return 'tátay';
      case 'bata': return 'bátà';          // child (NEVER báta nightgown!)
      case 'batang': return 'bátang';      // young child (bátà + -ng)
      case 'puti': return 'putì';          // white (NEVER púti aborted fetus!)
      case 'puting': return 'puting';
      case 'kabaw': return 'kábaw';        // carabao
      case 'uli': return 'úlì';            // go home / return (NEVER úli oil cloth!)
      case 'giuli': case 'gi-uli': return folded.startsWith('gi-') ? 'gi-úlì' : 'giúlì';
      case 'makauli': case 'nakauli': case 'muuli': case 'miuli': case 'niuli': case 'pag-uli': case 'paguli': case 'nag-uli': case 'mag-uli': {
        return folded.slice(0, -3) + 'úlì';
      }
      case 'layu': return 'layù';          // far (NEVER layu broil corn!)
      case 'nahilayu': case 'mulayu': case 'milayu': case 'nilayu': case 'paglayu': case 'kalayu': {
        if (folded === 'kalayu') return 'kaláyu'; // fire!
        return folded.slice(0, -4) + 'layù';
      }
      case 'nagkalayu': return 'nagkaláyu'; // flaming / on fire
      case 'sulud': return 'sulud';        // inside/enter (unmarked; NEVER súlud fine-toothed comb!)
      case 'butang': return 'butang';      // thing/put (unmarked)
      case 'katkat': return 'katkat';      // climb (unmarked)
      case 'bula': return 'búla';          // ball (bóla)
      case 'kalu': return 'kálù';          // hat
      case 'saku': return 'sáku';          // sack
      case 'kabu': return 'kabù';          // water dipper
      case 'lata': return 'láta';          // tin can
      case 'suga': return 'sugà';          // lamp/light
      case 'baha': return 'bahà';          // flood
      case 'baka': return 'báka';          // cow
      case 'babuy': return 'bábuy';        // pig
      case 'lasu': return 'lásu';          // ribbon
      case 'lapis': return 'lápis';        // pencil
      case 'baba': return 'bàbà';          // mouth
      case 'dula': return 'dúlà';          // play/game
      case 'kaha': return 'kahà';          // maybe/wonder
      case 'panit': return 'pánit';        // skin/peel
      case 'sayaw': return 'sáyaw';        // dance
      case 'sisi': return 'sisi';          // oyster (unmarked)
      case 'sanga': return 'sanga';        // branch (unmarked)
      case 'kulut': return 'kulut';        // curly (unmarked)
      case 'apu': return 'apu';            // grandchild (unmarked)
      case 'laba': return 'laba';          // wash clothes (unmarked)
      case 'pari': return 'párì';          // priest
      case 'yaya': return 'yáya';          // nanny
      case 'yuyu': return 'yúyu';          // yoyo
      case 'sama': return 'sáma';          // like/same
      case 'dali': return 'dalì';          // quick/come
      case 'hapun': return /\bjapan/i.test(en) ? 'hapun' : 'hápun';
      case 'una': return 'úna';            // first/ahead
      case 'baga': {
        if (/\blungs?\b/.test(en) || /\b(ginhawa|dughan|ubo)\b/.test(ceb)) return 'bágà';
        if (/\b(ember|charcoal|uling)\b/.test(en + ' ' + ceb)) return 'bága';
        return 'bagà';
      }
      case 'bati': {
        if (/^(ang|kaayo|kaayu|nga)$/.test(next) || /^(dili|di|kaayo|mas|labing|nga)$/.test(prev) || /\b(ugly|bad|unpleasant|nasty)\b/.test(en)) return 'batì';
        if (/\b(feel|felt|hear|heard|sense)\b/.test(en) || /^(nag|mag|gi|na|ma|pag)/.test(prev)) return 'bátì';
        return 'batì';
      }
      case 'buhi': return 'búhì';
      case 'saput': return 'saput';        // clothes / spiderweb (unmarked)
      case 'tuba': return 'tubà';          // palm wine
      case 'tunu': return /\b(tune|tone|melody|music|song|kanta)\b/.test(en + ' ' + ceb) ? 'túnu' : 'tunù';
      case 'bahu': return 'bahù';
      case 'lutu':
      case 'naglutu': case 'maglutu': case 'gilutu': case 'nilutu': case 'milutu': case 'mulutu': case 'nalutu': case 'malutu': case 'paglutu': {
        return folded.slice(0, -4) + 'lútù';
      }
      case 'halin': return 'hálin';
      case 'habul': return /\b(dull|blunt|kutsilyo|sundang|gunting)\b/.test(en + ' ' + ceb) ? 'hábul' : 'habul';
      case 'balun': return /\bballoon\b/.test(en) ? 'balun' : 'bálun';
      case 'agay': return 'agay';          // ouch (unmarked in books; ágay = flow)
      case 'tapul': return /\b(purple|violet|ube|ubing|kolor|bulok)\b/.test(en + ' ' + ceb) ? 'tapul' : 'tápul';
      case 'tapa': return 'tapa';          // smoked fish (unmarked)
      case 'pusu': return /\b(well|pump|artesian)\b/.test(en) ? 'púsu' : 'púsù';
      case 'lisu': return /\b(turn|rotate|twist)\b/.test(en) && !/\b(seed|tanom|prutas|bunga)\b/.test(en + ' ' + ceb) ? 'lísù' : 'lísu';
      case 'hapit': return 'hápit';
      case 'tala': return 'tala';          // let's go
      case 'naa': return 'náa';
      case 'naay': return 'náay';
      case 'niyang': return 'níyang';
      case 'ilaha': return 'iláha';
      case 'ilahang': return 'iláhang';
      case 'iyahang': return 'iyáhang';
      case 'pag-ayu': return 'pag-áyu';
      case 'nangayu': return 'nangáyù';
      case 'mangayu': return 'mangáyù';
      case 'pangayu': return 'pangáyù';
      case 'matag': return 'matag';
      case 'gitagaan': return 'gitagáan';
      case 'tagaan': return 'tagáan';
      case 'taga-an': return 'tagá-an';
      case 'makakaun': return 'makakaun';
      case 'nakakaun': return 'nakakaun';
      case 'nahuman': return 'nahuman';
      case 'kalit': return 'kalit';
      case 'atubangan': return 'atubángan';
      case 'bangag': return 'bángag';
      case 'nangibut': return 'nangíbut';
      case 'aku': {
        if (/^(ang|sa|alang|para)$/.test(prev) && !/^(ang|sa|si)$/.test(next)) return 'ákù';
        return 'aku';
      }
      case 'siya': return /\bchair\b/.test(en) && /^(sa|ang|mga)$/.test(prev) ? 'síya' : 'siya';
      case 'usa': {
        if (next === 'ka') return 'usa';
        if (/^(lingkod|lingkud|kaon|kaun|inom|inum|hulat|huwat|pahuway|tan-aw|paminaw|hunong|undang|pa|lang|ra|ko|ku|ta|mi|mo|mu|siya|sila|kami|kita|kamo|ayaw|palihog|palihug|puyo|puyu|largo)$/.test(prev)) return 'úsà';
        if (/^(ta|ko|ku|mi|mo|mu|ka|siya|sila|ba|man|bay|day|dong|noy|inday|manang|manong)$/.test(next)) return 'úsà';
        if (/\b(first|for a moment|for a while|before|deer)\b/.test(en) && next !== 'ka' && !/\b(one|a single|1)\b/.test(en)) return 'úsà';
        return 'usa';
      }
      case 'sakit': return 'sakit';
      case 'himu': case 'naghimu': case 'maghimu': case 'gihimu': case 'nahimu': case 'mahimu': case 'paghimu': case 'muhimu': case 'mihimu': case 'nihimu': case 'makahimu': case 'nakahimu': {
        return folded.slice(0, -4) + 'hímù';
      }
      case 'madali': case 'nadali': case 'nagdali': case 'magdali': case 'pagdali': case 'mudali': case 'midali': case 'nidali': {
        return folded.slice(0, -4) + 'dalì';
      }
      case 'niadtu': return 'niadtu';
      case 'niana': return 'niánà';
      case 'lagi': return 'lagi';
      case 'ninyu': return 'ninyu';
      case 'inyu': return 'inyu';
      case 'inyung': return 'inyung';
      case 'kaninyu': return 'kaninyu';
      case 'labing': return 'labing';
      case 'pulang': return 'pulang';
      case 'kunu': return 'kunu';
      case 'biya': return 'bíyà';
      case 'puyu': return /\b(pouch|purse|sack)\b/.test(en) ? 'púyù' : 'puyù';
      case 'bana': return 'bána';
      case 'tulug': return 'túlug';
      case 'sulti': return 'sulti';
      case 'panahun': return 'panahun';
      case 'tiyu': return 'tiyù';
      case 'tiya': return 'tiyà';
      case 'simbahan': return 'simbahan';
      case 'atiman': return 'atiman';
      case 'giatiman': return 'giatiman';
      case 'sabut': return /\b(agree|agreement|arrangement)\b/.test(en) ? 'sábut' : 'sabut';
      case 'bubu': {
        if (BOOK_PAGE_OVERRIDES.bubo_pour_books.has(bookId) || /\b(pour|water|plant|tanom|tubig|bulak)\b/.test(en + ' ' + ceb)) return 'bùbù';
        return 'bùbù';
      }
      case 'pasu': {
        if (BOOK_PAGE_OVERRIDES.paso_burn_books.has(bookId) || /\b(burn|scald|init|kalayo|tubig|kawa)\b/.test(en + ' ' + ceb)) return 'pásù';
        return 'pásu';
      }
      case 'laya': {
        if (BOOK_PAGE_OVERRIDES.laya_wither_books.has(bookId) || /\b(wither|dried|dahon|tanom|bulak|kahoy)\b/.test(en + ' ' + ceb)) return 'láyà';
        return 'láya';
      }
      case 'punu': {
        if (/\b(trunk|tree|stem|chief|leader|kahoy|mangga|lubi|saging|kawayan)\b/.test(en + ' ' + ceb) && !/\b(full|filled|puno sa)\b/.test(en + ' ' + ceb)) return 'púnù';
        return 'punù';
      }

      // --- Context-verified minimal pairs across the 415 books ---
      case 'basa':
      case 'nagbasa': case 'magbasa': case 'mubasa': case 'mibasa': case 'nibasa':
      case 'pagbasa': case 'gibasa': case 'mabasa': case 'nabasa': case 'nakabasa': case 'makabasa': case 'pagkabasa': {
        const pre = folded.slice(0, -4);
        if (BOOK_PAGE_OVERRIDES.basa_wet.has(pageKey)) return pre + 'basà';
        if (/\b(wet|damp|moist|soak|drenched)\b/.test(en) && !/\b(read|reading|book|story)\b/.test(en)) return pre + 'basà';
        return pre + 'bása';
      }
      case 'wala': {
        if (BOOK_PAGE_OVERRIDES.wala_left.has(pageKey)) return 'wala';
        if (/^(sa|ang|liko|liso|kamot|kilid|bahin|dapit|banda|iyang|akong|imong|atong|among|ilang|nga)$/.test(prev) && (/\bleft\b/.test(en) || /\b(tuo|tu-o)\b/.test(ceb))) return 'wala';
        return 'walà';
      }
      case 'tuu':
      case 'tu-u': {
        if (BOOK_PAGE_OVERRIDES.tuo_right.has(pageKey)) return folded;
        if (/\bright\b/.test(en) && !/\b(believ|obey|faith|trust)\b/.test(en)) return folded;
        return folded === 'tu-u' ? 'tú-u' : 'túu';
      }
      case 'mutuu': case 'mituu': case 'nituu': case 'nagatuu': case 'nagtuu': case 'magtuu': case 'pagtuu': case 'nipatuu': case 'mipatuu': case 'mupatuu': {
        return folded.slice(0, -3) + 'túu';
      }
      case 'pisu': {
        if (BOOK_PAGE_OVERRIDES.piso_coin_books.has(bookId) || BOOK_PAGE_OVERRIDES.piso_coin_pages.has(pageKey)) return 'písu';
        if (/\b(peso|coin|money|centavo|kwarta|palit)\b/.test(en + ' ' + ceb) && !/\b(chick|chicken|manok|itlog|himungaan)\b/.test(en + ' ' + ceb)) return 'písu';
        return 'pisù';
      }
      case 'sala': {
        if (BOOK_PAGE_OVERRIDES.sala_living_books.has(bookId)) return 'sála';
        if (/\b(living room|parlor|sofa|lingkuranan|balay|bisita|silhig|limpyo)\b/.test(en + ' ' + ceb) && !/\b(sin|forgive|god|jesus|diyos|ginoo|pasaylo|dautan)\b/.test(en + ' ' + ceb)) return 'sála';
        return 'salà';
      }
      case 'tulu': {
        if (BOOK_PAGE_OVERRIDES.tulo_drip_pages.has(pageKey)) return 'túlù';
        if (next === 'ka') return 'tulu';
        if (/\b(drip|leak|trickle|gripo|tubo|luha)\b/.test(en + ' ' + ceb) && !/\b(three|duha|upat|lima)\b/.test(en + ' ' + ceb)) return 'túlù';
        return 'tulu';
      }
      case 'pitu': {
        if (BOOK_PAGE_OVERRIDES.pito_whistle_pages.has(pageKey)) return 'pítu';
        if (next === 'ka') return 'pitu';
        if (/\bwhistl/.test(en)) return 'pítu';
        return 'pitu';
      }
      case 'tubu': {
        if (BOOK_PAGE_OVERRIDES.tubo_pipe_pages.has(pageKey)) return 'túbu';
        if (BOOK_PAGE_OVERRIDES.tubo_cane_books.has(bookId)) return 'tubu';
        if (/\b(pipe|tube|gripo|plumb)\b/.test(en + ' ' + ceb)) return 'túbu';
        if (/\b(sugar ?cane|kalamay|tam-is)\b/.test(en + ' ' + ceb)) return 'tubu';
        return 'túbù';
      }
      case 'nagtubu': case 'magtubu': case 'mutubu': case 'mitubu': case 'nitubu': case 'pagtubu': {
        return folded.slice(0, -4) + 'túbù';
      }
      case 'paku': {
        if (BOOK_PAGE_OVERRIDES.pako_still_i_pages.has(pageKey)) return 'paku';
        return 'pakù';
      }
      case 'taga': {
        if (BOOK_PAGE_OVERRIDES.taga_hook_pages.has(pageKey)) return 'tagà';
        if (/\b(hook|fishhook|pasol|isda)\b/.test(en + ' ' + ceb) && /^(ang|sa|ug|og|iyang|akong)$/.test(prev)) return 'tagà';
        return 'taga';
      }
      case 'tuyu': {
        if (BOOK_PAGE_OVERRIDES.tuyo_soy_pages.has(pageKey)) return 'túyu';
        if (/\b(soy sauce|suka|vinegar|asin|patis)\b/.test(en + ' ' + ceb)) return 'túyu';
        return 'túyù';
      }
      case 'amu': {
        if (BOOK_PAGE_OVERRIDES.amo_master_books.has(bookId)) return 'ámu';
        if (/\b(master|boss|owner)\b/.test(en)) return 'ámu';
        return 'ámù';
      }
      case 'kita': {
        if (BOOK_PAGE_OVERRIDES.kita_see_pages.has(pageKey)) return 'kítà';
        if (/^(ang|sa|ug|og|walay|way|dako|dakong|gamay|gamayng|akong|imong|iyang|atong|among|ilang|nag|mag|pag|wala|wa|dili|di)$/.test(prev)) return 'kítà';
        return 'kita';
      }
      case 'nakita': case 'makita': case 'nagkita': case 'magkita': case 'gikita': case 'nakigkita': case 'makigkita': case 'pakigkita': {
        return folded.slice(0, -4) + 'kítà';
      }
      case 'luna': {
        if (BOOK_PAGE_OVERRIDES.luna_land_books.has(bookId)) return 'lunà';
        return null;
      }
      case 'ata': {
        if (BOOK_PAGE_OVERRIDES.ata_ink_pages.has(pageKey)) return 'átà';
        if (BOOK_PAGE_OVERRIDES.ata_people_books.has(bookId)) return 'ata';
        return null;
      }
      case 'maya': {
        if (BOOK_PAGE_OVERRIDES.maya_bird_pages.has(pageKey)) return 'máya';
        return null;
      }
      case 'tata': {
        if (BOOK_PAGE_OVERRIDES.tata_baby_pages.has(pageKey)) return 'tátà';
        return null;
      }
      case 'pulu': {
        if (BOOK_PAGE_OVERRIDES.pulo_ten_pages.has(pageKey) || next === 'ka') return 'púlù';
        return 'pulù';
      }
      case 'bag': {
        if (prev === 'go') return 'bag';
        if (BOOK_PAGE_OVERRIDES.bag_split_books.has(bookId)) return 'bag';
        if (BOOK_PAGE_OVERRIDES.bag_noun_books.has(bookId)) return 'bág';
        if (/^(ang|sa|ug|og|mga|akong|imong|iyang|among|atong|ilang|usa|bag-ong|dakong|gamayng|kining|kanang|kadtong)$/.test(prev) || /\b(bag|backpack|pocketbook)\b/.test(en)) return 'bág';
        return 'bag';
      }
      case 'dius':
      case 'diyus': {
        return folded;
      }
      case 'labay':
      case 'ilabay': case 'gilabay': case 'naglabay': case 'maglabay': case 'mulabay': case 'milabay': case 'nilabay': case 'paglabay': {
        const pre = folded.slice(0, -5);
        if (folded === 'ilabay' || BOOK_PAGE_OVERRIDES.labay_throw_books.has(bookId) || /\b(throw|toss|discard|basura|trash|garbage|hugaw)\b/.test(en + ' ' + ceb)) {
          return pre + 'lábay';
        }
        return pre + 'labay';
      }
      case 'ana': {
        if (BOOK_PAGE_OVERRIDES.ana_said_books.has(bookId)) return 'ana';
        return null;
      }
      default:
        return null;
    }
  }

  const ACRONYMS = new Set([
    'TB', 'WHO', 'DOH', 'LGU', 'COVID', 'DEPED', 'UNICEF', 'USAID', 'PE', 'TV', 'CR', 'ID', 'OFW',
    'ATM', 'USB', 'DNA', 'HIV', 'AIDS', 'PH', 'USA', 'UN', 'NGO', 'BPO', 'PNP', 'NBI', 'BIR', 'SSS',
    'GSIS', 'PAGASA', 'DRRM', 'NDRRMC', 'LED', 'SMS', 'SIM', 'WIFI', 'GPS', 'URL', 'PDF', 'AI', 'IT',
    'HR', 'CEO', 'VIP', 'OK', 'AM', 'PM', 'BC', 'AD', 'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX',
    'XI', 'XII', 'SIL', 'MTB', 'MLE', 'AOR', 'GO',
  ]);

  function accentWord(origWord, ctx = {}) {
    if (!origWord || origWord.length < 2) return origWord;
    // Skip pure numbers, known ALL-CAPS acronyms, or URLs/emails
    if (/^\d+$/.test(origWord) || ACRONYMS.has(origWord)) return origWord;
    if (/[/@.]/.test(origWord)) return origWord;

    const cleanOrig = stripDiacritics(origWord);
    const origLower = cleanOrig.toLowerCase();
    const isAllCaps = /^[A-Z-]+$/.test(cleanOrig);
    const isCap = /^[A-Z]/.test(cleanOrig);
    const prevLower = ctx.prev || '';
    const bookId = ctx.bookId || '';
    const pageKey = `${bookId}:${ctx.pageIdx}`;

    // Special per-page overrides that apply even when capitalized (e.g. VBwxulbdaJ "Ang Tata." -> "Ang Tátà.")
    if (origLower === 'tata' && BOOK_PAGE_OVERRIDES.tata_baby_pages.has(pageKey)) {
      return applyVowelMarks(cleanOrig, extractVowelMarks('tátà'));
    }
    if (origLower === 'ata' && BOOK_PAGE_OVERRIDES.ata_people_books.has(bookId)) {
      return cleanOrig;
    }

    // Dynamic per-book character name protection (including lowercase typos directly after si/ni like "si maya")
    if ((isCap || /^(si|ni|kang|sina)$/.test(prevLower)) && ctx.charNames && ctx.charNames.has(origLower)) {
      return cleanOrig;
    }
    if (/^(si|ni|kang|sina)$/.test(prevLower) && !NON_NAME_AFTER_SI.has(origLower) && (isCap || origLower === 'maya' || PROPER_NOUN_EXCLUSIONS.has(origLower))) {
      return cleanOrig;
    }
    // Known proper nouns (biblical, personal, Philippine geography, months, days)
    if (isCap && PROPER_NOUN_EXCLUSIONS.has(origLower) && !(isAllCaps && CEBUANO_OVERRIDES_ENGLISH.has(origLower))) {
      return cleanOrig;
    }
    if (/^[Tt]aga-([A-Z][a-z]+)$/.test(cleanOrig)) {
      return cleanOrig;
    }
    // Raw English loanwords & onomatopoeia (unless it's a verified Cebuano word like sapa/bata/kaka/etc.)
    if (ENGLISH_OR_ONOMATOPOEIA.has(origLower) && !CEBUANO_OVERRIDES_ENGLISH.has(origLower)) {
      return cleanOrig;
    }
    if (origLower.includes('-')) {
      const hy = origLower.split('-');
      if (hy.length === 2 && ENGLISH_OR_ONOMATOPOEIA.has(hy[1]) && !CEBUANO_OVERRIDES_ENGLISH.has(hy[1])) {
        return cleanOrig;
      }
    }

    const folded = foldWolff(cleanOrig);
    if (!folded || folded.length < 2) return cleanOrig;

    // 1. Context-aware book homograph & everyday-Cebuano resolver
    const homo = resolveBookHomograph(folded, origLower, ctx);
    if (homo) {
      return applyVowelMarks(cleanOrig, extractVowelMarks(homo));
    }

    // 2. Unambiguous 5,000-card canonical Wolff form (deeply audited everyday Cebuano!)
    const cardHit = cardCanonical.get(folded);
    if (cardHit) {
      return applyVowelMarks(cleanOrig, extractVowelMarks(cardHit));
    }

    // 3. Direct Wolff wordform lookup
    const exact = lookupWolffWithOrtho(folded);
    if (exact) {
      return applyVowelMarks(cleanOrig, extractVowelMarks(exact));
    }

    // 4. Hyphenated words (reduplication & prefix-root)
    if (cleanOrig.includes('-')) {
      const parts = cleanOrig.split('-');
      if (parts.length === 2 && parts[0].length >= 2 && parts[1].length >= 2) {
        const p0f = foldWolff(parts[0]);
        const p1f = foldWolff(parts[1]);
        if (p0f === p1f) {
          const rHit = resolveBookHomograph(p0f, parts[0].toLowerCase(), ctx) || cardCanonical.get(p0f) || lookupWolffWithOrtho(p0f);
          if (rHit) {
            const marks = extractVowelMarks(rHit);
            return `${applyVowelMarks(parts[0], marks)}-${applyVowelMarks(parts[1], marks)}`;
          }
        }
        if (PREFIXES.includes(p0f)) {
          const rAcc = accentWord(parts[1], { ...ctx, prev: parts[0].toLowerCase() });
          if ((p0f === 'nag' || p0f === 'mag') && shiftRightDurative.has(p1f)) {
            return `${parts[0]}-${stripDiacritics(parts[1])}`;
          }
          return `${parts[0]}-${rAcc}`;
        }
      }
    }

    // 5. Prefix + Root (Wolff morphophonemic rules)
    for (const pre of PREFIXES) {
      if (!folded.startsWith(pre)) continue;
      const stem = folded.slice(pre.length);
      if (stem.length < 3 || stem.startsWith('-') || stem[1] === '-') continue;
      const rootHit = resolveBookHomograph(stem, stem, ctx) || cardCanonical.get(stem) || headwordCanonical.get(stem) || lookupWolffWithOrtho(stem);
      if (rootHit) {
        if ((pre === 'nag' || pre === 'mag') && shiftRightDurative.has(stem)) {
          const marks = extractVowelMarks(rootHit).map((m) => (m === 'acute' ? null : m));
          const preVowels = (pre.match(/[aiu]/g) || []).length;
          return applyVowelMarks(cleanOrig, [...new Array(preVowels).fill(null), ...marks]);
        }
        if (/^(pa|mupa|mipa|nipa|nagpa|magpa|pagpa|gipa|ipa)$/.test(pre) && shiftLeftPa.has(stem)) {
          return applyVowelMarks(cleanOrig, shiftMarksOnPenult(folded));
        }
        const preVowels = (pre.match(/[aiu]/g) || []).length;
        const rootMarks = extractVowelMarks(rootHit);
        return applyVowelMarks(cleanOrig, [...new Array(preVowels).fill(null), ...rootMarks]);
      }
    }

    // 6. Linker-attached forms (-ng, -y, -g): keep penult acute, drop final grave
    if (folded.length >= 4) {
      const linkerBases = [];
      if (folded.endsWith('ng') && /[aiun]$/.test(folded.slice(0, -2))) {
        linkerBases.push({ base: folded.slice(0, -2), suf: 'ng' });
        if (/[aiu]$/.test(folded.slice(0, -2))) linkerBases.push({ base: folded.slice(0, -1), suf: 'g' });
      } else if (/[aiu][yg]$/.test(folded)) {
        linkerBases.push({ base: folded.slice(0, -1), suf: folded.slice(-1) });
      }
      for (const lb of linkerBases) {
        if (lb.base.length < 2) continue;
        const baseHit = resolveBookHomograph(lb.base, lb.base, ctx)
          || cardCanonical.get(lb.base)
          || (lb.suf === 'g' ? lookupWolffExact(lb.base) : lookupWolffWithOrtho(lb.base));
        if (baseHit) {
          const adjusted = stripFinalGrave(baseHit) + lb.suf;
          return applyVowelMarks(cleanOrig, extractVowelMarks(adjusted));
        }
      }
    }

    // 7. Suffix (-un/-on, -an, -han, -hun, -a, -i, -anan, -anay) with optional prefix
    for (const suf of SUFFIXES) {
      if (!folded.endsWith(suf) || folded.length - suf.length < 3) continue;
      const body = folded.slice(0, -suf.length);
      let rootHit = cardCanonical.get(body) || lookupWolffWithOrtho(body);
      if (!rootHit) {
        for (const pre of PREFIXES) {
          if (body.startsWith(pre) && body.length - pre.length >= 3) {
            const st = body.slice(pre.length);
            if (st.startsWith('-') || st[1] === '-') continue;
            const h = cardCanonical.get(st) || headwordCanonical.get(st) || lookupWolffWithOrtho(st);
            if (h) {
              rootHit = h;
              break;
            }
          }
        }
      }
      if (rootHit) {
        const rootMarks = extractVowelMarks(rootHit);
        const hasAcuteOrFinalGrave = rootMarks.some((m) => m === 'acute' || m === 'grave');
        if (hasAcuteOrFinalGrave && isPenultOpen(folded)) {
          return applyVowelMarks(cleanOrig, shiftMarksOnPenult(folded));
        }
        return cleanOrig;
      }
    }

    // 8. Infix -in- / -um-
    if (/^[bcdfghklmnprstwy](?:in|um)[aiu]/.test(folded) && folded.length >= 5) {
      const deInf = folded[0] + folded.slice(3);
      const rootHit = cardCanonical.get(deInf) || headwordCanonical.get(deInf) || lookupWolffWithOrtho(deInf);
      if (rootHit) {
        const rMarks = extractVowelMarks(rootHit);
        return applyVowelMarks(cleanOrig, [null, ...rMarks]);
      }
    }

    return cleanOrig;
  }

  function accentText(text, ctx) {
    if (!text || typeof text !== 'string') return text;
    // Skip Tagalog segments/parentheticals cleanly
    if (/^\s*\(Tagalog\)/i.test(text) || /^\s*\(Lumipad nalang tayo\)\s*$/i.test(text)) {
      return text;
    }

    const parts = text.split(/([\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*)/gu);
    const wordPositions = [];
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 === 1) wordPositions.push({ idx: i, norm: stripDiacritics(parts[i]).toLowerCase() });
    }

    for (let wi = 0; wi < wordPositions.length; wi++) {
      const { idx } = wordPositions[wi];
      const prev = wi > 0 ? wordPositions[wi - 1].norm : '';
      const next = wi + 1 < wordPositions.length ? wordPositions[wi + 1].norm : '';
      const beforeSep = idx > 0 ? parts[idx - 1] : '';
      // Skip post-apostrophe fragments like wala'y, sige'g, T'boli
      if ((beforeSep === "'" || beforeSep === '’') && wi > 0 && wordPositions[wi - 1].idx === idx - 2) {
        continue;
      }
      let accented = accentWord(parts[idx], { ...ctx, prev, next });
      // Drop final grave before apostrophe enclitic ('y, 'g, 'ng) e.g. Wala'y -> Wala'y
      const afterSep = idx + 1 < parts.length ? parts[idx + 1] : '';
      if ((afterSep === "'" || afterSep === '’') && wi + 1 < wordPositions.length && wordPositions[wi + 1].idx === idx + 2) {
        const encl = wordPositions[wi + 1].norm;
        if (encl === 'y' || encl === 'g' || encl === 'ng') {
          accented = stripFinalGrave(accented);
        }
      }
      parts[idx] = accented;
    }
    return parts.join('');
  }

  return { accentText };
}

function main() {
  console.log('Loading Wolff (1972) resources & 5,000-card canon...');
  const res = loadResources();
  const { accentText } = createBookAccentuator(res);

  const rawBuf = fs.readFileSync(BOOKS_BIN_PATH);
  const catalog = JSON.parse(zlib.gunzipSync(rawBuf).toString('utf8'));
  console.log(`Loaded ${catalog.books.length} books from ${BOOKS_BIN_PATH}`);

  let totalTokens = 0;
  let accentedTokens = 0;
  let booksWithAccents = 0;
  let cleanedSangirPages = 0;
  let skippedTagalogSegs = 0;

  for (const book of catalog.books) {
    const charNames = detectBookCharacterNames(book);
    const bookEnCtx = [book.en || '', (book.tp || []).join(' '), book.sm || ''].join(' ').toLowerCase();
    const bookCebAll = (book.pg || []).flatMap((p) => (p.s || []).map((s) => s.t)).join(' ').toLowerCase();

    // Clean corrupted Sangir text stored in xOcKQ9CgoG's page.en
    if (book.id === 'xOcKQ9CgoG') {
      for (const p of book.pg || []) {
        if (p.en) {
          delete p.en;
          cleanedSangirPages++;
        }
      }
    }

    // Accent book title (unless book title is ALL CAPS English or pure English matching book.en)
    const isPureEnTitle = book.en && stripDiacritics(book.t).toLowerCase().trim() === stripDiacritics(book.en).toLowerCase().trim() && /\b(the|and|my|our|how|why|what|covid)\b/i.test(book.t);
    if (!isPureEnTitle) {
      book.t = accentText(book.t, {
        bookId: book.id,
        pageIdx: -1,
        charNames,
        enCtx: bookEnCtx,
        cebCtx: bookCebAll,
      });
    }

    let bookHasAccent = /[\u0300\u0301]/.test(book.t.normalize('NFD'));

    for (let pi = 0; pi < (book.pg || []).length; pi++) {
      const pg = book.pg[pi];
      const imgCtx = extractImageContext(pg);
      const pageEnCtx = [pg.en || '', bookEnCtx, imgCtx].join(' ').toLowerCase();
      const pageCebCtx = (pg.s || []).map((s) => s.t).join(' ').toLowerCase();

      for (const seg of pg.s || []) {
        if (!seg.t) continue;
        if (/^\s*\(Tagalog\)/i.test(seg.t) || /^\s*\(Lumipad nalang tayo\)\s*$/i.test(seg.t)) {
          skippedTagalogSegs++;
          continue;
        }
        seg.t = accentText(seg.t, {
          bookId: book.id,
          pageIdx: pi,
          charNames,
          enCtx: pageEnCtx,
          cebCtx: pageCebCtx,
        });

        // Count stats
        const toks = seg.t.match(/[\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*/gu) || [];
        for (const t of toks) {
          totalTokens++;
          if (/[\u0300\u0301]/.test(t.normalize('NFD'))) {
            accentedTokens++;
            bookHasAccent = true;
          }
        }
      }
    }
    if (bookHasAccent) booksWithAccents++;
  }

  // Hard sanity check: ZERO circumflexes or carons anywhere in the entire 415-book archive!
  const outJson = JSON.stringify(catalog);
  const badMarks = outJson.match(/[âêîôûÂÊÎÔÛǎěǐǒǔǍĚǏǑǓ]/g);
  if (badMarks && badMarks.length) {
    throw new Error(`Found ${badMarks.length} forbidden non-Wolff diacritics: ${badMarks.slice(0, 10).join('')}`);
  }

  const gz = zlib.gzipSync(Buffer.from(outJson, 'utf8'), { level: 9 });
  fs.writeFileSync(BOOKS_BIN_PATH, gz);

  console.log(`\nAudit complete! Wrote ${BOOKS_BIN_PATH} (${(gz.length / 1024).toFixed(1)} KB)`);
  console.log(`  Books with Wolff diacritics : ${booksWithAccents} / ${catalog.books.length}`);
  console.log(`  Accented word tokens        : ${accentedTokens} / ${totalTokens} (${((accentedTokens / totalTokens) * 100).toFixed(1)}%)`);
  console.log(`  Cleaned Sangir page.en      : ${cleanedSangirPages}`);
  console.log(`  Skipped Tagalog segments    : ${skippedTagalogSegs}`);

  // Print spot-checks of critical minimal-pair books
  const byId = new Map(catalog.books.map((b) => [b.id, b]));
  const spots = [
    ['z8PSqamVSR', 4], ['0UZ8gYMgXf', 4], ['cEjCMBikMV', 6], ['QVXjdPWLFD', 0],
    ['7vDDxx0Uhw', 1], ['7vDDxx0Uhw', 2], ['7vDDxx0Uhw', 3], ['EcGGhIbWv7', 2],
    ['1him88YVfp', 4], ['CrSY3WmVVK', 1], ['TVSZI2O2i8', 5], ['VBwxulbdaJ', 0],
    ['3QSje6WorM', 0], ['EyfIHYOP3t', 2], ['lSj1r0KTUA', 7], ['wl60YhB8Gl', 3],
    ['u7OGwwXwYV', 5], ['zPtcdMw7ro', 3], ['kAFDANUX15', 4], ['sSJfwYnGIr', 2],
  ];
  console.log('\nSpot-checks:');
  for (const [id, pi] of spots) {
    const b = byId.get(id);
    if (!b || !b.pg[pi]) continue;
    const txt = (b.pg[pi].s || []).map((s) => s.t).join(' | ');
    console.log(`  [${id} p${pi}] ${b.t} => ${txt.slice(0, 120)}`);
  }
}

export { loadResources, createBookAccentuator, detectBookCharacterNames, stripDiacritics };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
