// Number words: Hindi 1-100 (Roman spelling variants + Devanagari), English,
// fractions (dedh, dhai, saadhe X, sawa X, paune X) and multipliers.
import { fold } from './normalize.js';

// Index + 1 is the value. Words separated by spaces are spelling variants.
const HINDI = [
  'ek एक', 'do दो', 'teen tin तीन', 'chaar char चार', 'paanch panch paach पांच पाँच',
  'chhe chhah chah chhey छह छे छः', 'saat sat सात', 'aath ath आठ', 'nau nao नौ', 'das dus दस',
  'gyarah gyara gyaarah igyarah ग्यारह', 'barah bara baarah baara बारह', 'terah tera तेरह', 'chaudah chauda choudah चौदह', 'pandrah pandra pandhra पंद्रह पन्द्रह',
  'solah sola sorah सोलह', 'satrah satra sattrah सत्रह', 'atharah athara atthara attharah athhara अठारह अट्ठारह', 'unnis unnees unis उन्नीस', 'bees bis बीस',
  'ikkis ikkees ekkis इक्कीस', 'bais baees baaees बाईस', 'teis teees तेईस', 'chaubis chaubees chobis चौबीस', 'pachis pachees pachhis पच्चीस',
  'chhabbis chhabees chabbis छब्बीस', 'sattais sattaees satais सत्ताईस', 'atthais atthaees athais अट्ठाईस अठ्ठाईस', 'untis untees unatis उनतीस', 'tees tis तीस',
  'ikattis ikatis ektees इकतीस इकत्तीस', 'battis batees battees बत्तीस', 'taintis tetis tentis तैंतीस', 'chautis chauntis chontis चौंतीस', 'paintis pentis paintees पैंतीस',
  'chhattis chhatis chattis छत्तीस', 'saintis sentis saintees सैंतीस', 'adtis artis adhtis अड़तीस', 'untalis unchalis untaalis उनतालीस', 'chalis chalees chaalis चालीस',
  'iktalis ikatalis इकतालीस', 'bayalis byalis बयालीस', 'taintalis tetalis तैंतालीस', 'chawalis chauvalis chavalis चवालीस चौवालीस', 'paintalis pentalis पैंतालीस',
  'chhiyalis chiyalis छियालीस', 'saintalis sentalis सैंतालीस', 'adtalis artalis अड़तालीस', 'unchas unanchas उनचास', 'pachas pachaas pachass पचास',
  'ikyavan ikkyavan इक्यावन', 'bavan baavan बावन', 'tirpan trepan तिरपन', 'chauvan chauwan चौवन', 'pachpan pachapan पचपन',
  'chhappan chappan छप्पन', 'sattavan satavan सत्तावन', 'atthavan athavan अट्ठावन', 'unsath unasath उनसठ', 'saath sath साठ',
  'iksath ikasath इकसठ', 'basath baasath बासठ', 'tirsath tresath तिरसठ', 'chausath chaunsath चौंसठ', 'painsath pensath पैंसठ',
  'chhiyasath chiyasath छियासठ', 'sadsath sarsath सड़सठ', 'adsath arsath अड़सठ', 'unhattar उनहत्तर', 'sattar सत्तर',
  'ikhattar इकहत्तर', 'bahattar बहत्तर', 'tihattar तिहत्तर', 'chauhattar चौहत्तर', 'pachhattar pachattar पचहत्तर',
  'chhihattar chihattar छिहत्तर', 'satahattar satattar सतहत्तर', 'athhattar athattar अठहत्तर', 'unasi unyasi उन्यासी उनासी', 'assi asee अस्सी',
  'ikyasi इक्यासी', 'bayasi byasi बयासी', 'tirasi tiraasi तिरासी', 'chaurasi चौरासी', 'pachasi pachaasi पचासी',
  'chhiyasi chiyasi छियासी', 'satasi sataasi सत्तासी सतासी', 'athasi atthasi अट्ठासी अठासी', 'navasi नवासी', 'nabbe nabbey nabe नब्बे',
  'ikyanve ikyanbe इक्यानवे', 'banve banbe बानवे', 'tiranve tiranbe तिरानवे', 'chauranve chauranbe चौरानवे', 'pachanve pachanbe पचानवे',
  'chhiyanve chiyanbe छियानवे', 'sattanve sattanbe सत्तानवे', 'atthanve atthanbe अट्ठानवे', 'ninyanve ninyanbe निन्यानवे',
];

const ENGLISH_ONES = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const ENGLISH_TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

// English number words as a Hindi speech engine writes them in Devanagari.
const ENGLISH_DEV = { वन: 1, टू: 2, थ्री: 3, फोर: 4, फाइव: 5, सिक्स: 6, सेवन: 7, एट: 8, नाइन: 9, टेन: 10, ट्वेंटी: 20, थर्टी: 30, फोर्टी: 40, फिफ्टी: 50 };

const WORDS = new Map();
HINDI.forEach((variants, i) => {
  for (const w of variants.split(' ')) WORDS.set(fold(w), i + 1);
});
ENGLISH_ONES.forEach((w, i) => WORDS.set(w, i + 1));
ENGLISH_TENS.forEach((w, i) => WORDS.set(w, (i + 2) * 10));
for (const [w, v] of Object.entries(ENGLISH_DEV)) WORDS.set(fold(w), v);

const table = (entries) => new Map(entries.flatMap(([words, v]) => words.split(' ').map((w) => [fold(w), v])));

const FRACTIONS = table([
  ['dedh derh डेढ़', 1.5],
  ['dhai dhaai dhaee adhai adhaai ढाई अढ़ाई', 2.5],
  ['aadha adha aadhaa half आधा', 0.5],
]);
const MODIFIERS = table([
  ['saadhe sadhe sade saade साढ़े', 0.5],
  ['sawa sava सवा', 0.25],
  ['paune pone पौने', -0.25],
]);
const MULTIPLIERS = table([
  ['sau hundred सौ हंड्रेड', 100],
  ['hazaar hazar hajar thousand हज़ार हजार', 1000],
  ['darjan darzan dozen dozens दर्जन डज़न', 12],
]);

const DIGITS = /^\d+(\.\d+)?$/;

// Spellings that could be either of two numbers (saat 7 / saath 60). When one of
// these is the whole number, the app shows both as buttons instead of guessing.
const SOUND_ALIKE = { sat: 60, sath: 7, sathh: 7 };
export const soundAlike = (word) => SOUND_ALIKE[word] ?? null;

export const isMultiplier = (w) => MULTIPLIERS.has(w);

function simple(words, i) {
  const w = words[i];
  if (w === undefined) return null;
  if (DIGITS.test(w)) return { value: Number(w), len: 1 };
  if (FRACTIONS.has(w)) return { value: FRACTIONS.get(w), len: 1 };
  if (!WORDS.has(w)) return null;
  const value = WORDS.get(w);
  // "twenty five" -> 25
  if (ENGLISH_TENS.includes(w)) {
    const unit = ENGLISH_ONES.indexOf(words[i + 1]) + 1;
    if (unit >= 1 && unit <= 9) return { value: value + unit, len: 2 };
  }
  return { value, len: 1 };
}

// Reads one number phrase starting at words[i]. `doIsNumber(i)` decides whether
// the word "do" at position i means 2 or is the verb. Returns {value,len}|null.
export function readNumber(words, i, doIsNumber = () => true) {
  const at = (j) => (words[j] === 'do' && !doIsNumber(j) ? null : simple(words, j));
  let j = i;
  let value;

  if (MODIFIERS.has(words[j])) {
    const offset = MODIFIERS.get(words[j]);
    j += 1;
    const base = simple(words, j);
    if (base) {
      value = base.value + offset;
      j += base.len;
    } else if (MULTIPLIERS.has(words[j])) {
      value = 1 + offset; // "sawa sau" = 125
    } else return null;
  } else if (MULTIPLIERS.has(words[j])) {
    value = 1; // "sau plate"
  } else {
    const head = at(j);
    if (!head) return null;
    value = head.value;
    j += head.len;
  }

  let last = 0;
  while (MULTIPLIERS.has(words[j])) {
    last = MULTIPLIERS.get(words[j]);
    value *= last;
    j += 1;
  }

  // "do sau pachaas" = 250, "one hundred and five" = 105
  if (last >= 100) {
    const k = words[j] === 'and' ? j + 1 : j;
    const rest = readNumber(words, k, doIsNumber);
    if (rest && rest.value < last && Number.isInteger(rest.value)) {
      value += rest.value;
      j = k + rest.len;
    }
  }
  return { value, len: j - i };
}
