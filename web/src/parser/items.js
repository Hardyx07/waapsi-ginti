// Item catalogue and the words people actually use for each item.
import { fold } from './normalize.js';

export const CATALOG = [
  { id: 'kursi', hi: 'कुर्सी', en: 'Kursi',
    aliases: 'kursi kursiyan kursiyon kursiya kursee chair chairs कुर्सी कुर्सियाँ कुर्सियां कुर्सियों कुर्सिया कुरसी चेयर चेयर्स चेयरस' },
  { id: 'table', hi: 'टेबल', en: 'Table',
    aliases: 'table tables tebal mez mej mezein टेबल टेबलें टेबलों टेबल्स टेबिल टेबुल मेज़ मेज मेजें' },
  { id: 'plate', hi: 'प्लेट', en: 'Plate',
    aliases: 'plate plates plet pletein thali thaali thaliyan thaaliyan थाली थालियां थालियाँ प्लेट प्लेटें प्लेटों प्लेट्स' },
  { id: 'gadda', hi: 'गद्दा', en: 'Gadda',
    aliases: 'gadda gadde gaddey gaddon gada mattress mattresses गद्दा गद्दे गद्दों मैट्रेस मैट्रेसेस मैट्रेसेज़' },
  { id: 'gilaas', hi: 'गिलास', en: 'Gilaas',
    aliases: 'gilaas gilas gilass glass glasses गिलास गिलासें गिलासों ग्लास ग्लासेस ग्लासेज़' },
  { id: 'dari', hi: 'दरी', en: 'Dari',
    aliases: 'dari darri dariyan carpet carpets दरी दरियां दरियाँ कार्पेट कार्पेट्स' },
  // Other things tent houses send out (can be added to a booking by voice).
  { id: 'shamiyana', hi: 'शामियाना', en: 'Shamiyana',
    aliases: 'shamiyana shamiyane shamiana shamianas tent tents शामियाना शामियाने टेंट' },
  { id: 'kanat', hi: 'कनात', en: 'Kanat', aliases: 'kanat kanaat kanaten कनात कनातें' },
  { id: 'pankha', hi: 'पंखा', en: 'Pankha', aliases: 'pankha pankhe pankhon fan fans पंखा पंखे पंखों फैन' },
  { id: 'cooler', hi: 'कूलर', en: 'Cooler', aliases: 'cooler coolers kular कूलर कूलरों' },
  { id: 'heater', hi: 'हीटर', en: 'Heater', aliases: 'heater heaters हीटर' },
  { id: 'light', hi: 'लाइट', en: 'Light', aliases: 'light lights lite laait लाइट लाइटें लाइट्स' },
  { id: 'generator', hi: 'जनरेटर', en: 'Generator', aliases: 'generator generators genset जनरेटर जेनरेटर' },
  { id: 'sofa', hi: 'सोफ़ा', en: 'Sofa', aliases: 'sofa sofas sofe सोफ़ा सोफा सोफे' },
  { id: 'gate', hi: 'गेट', en: 'Gate', aliases: 'gate gates गेट' },
  { id: 'stage', hi: 'स्टेज', en: 'Stage', aliases: 'stage stages manch स्टेज मंच' },
  { id: 'chadar', hi: 'चादर', en: 'Chadar', aliases: 'chadar chaddar bedsheet bedsheets चादर चादरें' },
  { id: 'takiya', hi: 'तकिया', en: 'Takiya', aliases: 'takiya takiye pillow pillows तकिया तकिये' },
  { id: 'rajai', hi: 'रज़ाई', en: 'Rajai', aliases: 'rajai razai quilt quilts रज़ाई रजाई' },
];

// The six items a new booking form shows first.
export const COMMON_IDS = ['kursi', 'table', 'plate', 'gadda', 'gilaas', 'dari'];

const ALIASES = new Map(
  CATALOG.flatMap((item) => item.aliases.split(' ').map((w) => [fold(w), item.id])),
);

// Items a booking added by voice that aren't in the catalogue ("5 coolers bhi").
const CUSTOM = new Map();
export function registerCustomItem(id, hi, en) {
  if (CUSTOM.has(id)) return;
  CUSTOM.set(id, { id, hi, en });
  for (const w of [hi, en, id.replace(/^c-/, '')]) if (w) ALIASES.set(fold(w), id);
}
export const customItemId = (word) => `c-${fold(word).replace(/[^a-z0-9ऀ-ॿ]+/g, '')}`;

export const findItem = (word) => ALIASES.get(word) || null;
export const catalogItem = (id) => CATALOG.find((item) => item.id === id) || CUSTOM.get(id);
