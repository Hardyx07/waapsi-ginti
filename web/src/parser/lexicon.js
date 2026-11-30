// Maps Devanagari (and Roman variant) command words to one canonical spelling so
// the intent rules are written once.
import { fold } from './normalize.js';

const GROUPS = {
  aur: 'और aur plus',
  more: 'more',
  do: 'दो',
  nahi: 'नहीं नही nahin nai nahee',
  no: 'नो',
  galat: 'गलत ग़लत ghalat',
  pichhla: 'पिछला pichla pichhala',
  pichli: 'पिछली pichhli pichhle pichle पिछले',
  hatao: 'हटाओ हटा हटाइए हटाना hata hataa hataao hatado',
  undo: 'अनडू अंडू',
  cancel: 'कैंसल कैंसिल कैन्सल',
  kya: 'क्या',
  reh: 'रह rah reha',
  gaya: 'गया गयी गई गए गये gayi gaye',
  baaki: 'बाकी बाक़ी baki baqi',
  kitna: 'कितना कितने कितनी kitne kitni',
  bacha: 'बचा बचे बची bache bachi',
  status: 'स्टेटस हिसाब',
  booking: 'बुकिंग',
  band: 'बंद बन्द',
  karo: 'करो करें करदो kardo',
  khatam: 'खत्म ख़त्म खतम khatm',
  close: 'क्लोज क्लोज़',
  haan: 'हां हाँ हा ha haa han haanji',
  yes: 'यस',
  sahi: 'सही',
  theek: 'ठीक thik',
  tooti: 'टूटी टूटा टूटे टूट toota toote tuta tuti tute',
  broken: 'ब्रोकन damaged डैमेज डैमेज्ड',
  kharab: 'खराब ख़राब kharaab',
  unmein: 'उनमें उनमे उसमें उसमे इनमें इनमे unme unmen usme usmein inme inmein',
  se: 'से',
  mein: 'में me',
  tha: 'था थी थे thi',
  hai: 'है हैं hain he',
  aaye: 'आए आये आई आयी आया aaya aayi aai aae',
  wapas: 'वापस वापिस vapas wapis',
  jodo: 'जोड़ो जोड़ जोड़े jod jode',
  likho: 'लिखो लिख likh',
  bhai: 'भाई',
  ji: 'जी',
  chalo: 'चलो',
  accha: 'अच्छा acha achha',
  kar: 'कर',
  bhi: 'भी',
  toh: 'तो to',
  hue: 'हुए हुई हुआ hui hua',
  wala: 'वाला वाली वाले wali wale',
  abhi: 'अभी',
  ke: 'के का की ka ki',
  phir: 'फिर fir fhir',
  dobara: 'दोबारा dubara dobaara',
  bolo: 'बोलो bol boliye बोलिए',
  kholo: 'खोलो खोल khol kholdo kholiye',
  nayi: 'नई नयी नया naya naye new',
  sab: 'सब sabhi सभी saara sara सारा सारे saare',
  aa: 'आ',
  bheja: 'भेजा भेजे भेजी bheje bheji',
  add: 'ऐड एड',
};

const CANON = new Map(
  Object.entries(GROUPS).flatMap(([canon, words]) => words.split(' ').map((w) => [fold(w), canon])),
);

export const canonical = (word) => CANON.get(word) || word;

export const DAMAGE = new Set(['tooti', 'broken', 'kharab']);
export const SEPARATORS = new Set(['aur', 'and', '|', 'unmein']);
// English words a Hindi speech engine writes in Devanagari.
const ENGLISH_IN_DEVANAGARI = [['एंड', 'and'], ['मोर', 'more']];
for (const [w, c] of ENGLISH_IN_DEVANAGARI) CANON.set(fold(w), c);
export const YES = new Set(['haan', 'yes', 'sahi']);
export const NO = new Set(['nahi', 'no', 'galat']);
export const CORRECTION_STARTERS = new Set(['nahi', 'no', 'galat']);

// Words that carry no information for counting.
export const FILLERS = new Set([
  'hai', 'aaye', 'wapas', 'jodo', 'likho', 'se', 'mein', 'tha', 'the', 'a', 'bhai', 'ji', 'chalo',
  'accha', 'theek', 'ok', 'okay', 'bas', 'ho', 'gaya', 'kar', 'karo', 'ke', 'bhi', 'toh', 'hue',
  'wala', 'abhi', 'total', 'piece', 'pieces', 'pis', 'nag', 'came', 'back', 'added', 'add', 'was',
  'it', 'is', 'are', 'of', 'them', 'pichhla', 'pichli', 'more', 'hi', 'diya', 'diye', 'lo', 'le',
  'aa', 'bheja', 'sab', 'went', 'out',
]);
