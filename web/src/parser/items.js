// Item catalogue and the words people actually use for each item.
import { fold } from './normalize.js';

export const CATALOG = [
  { id: 'kursi', hi: 'कुर्सी', en: 'Kursi',
    aliases: 'kursi kursiyan kursiyon kursiya kursee chair chairs कुर्सी कुर्सियाँ कुर्सियां कुर्सियों कुर्सिया कुरसी चेयर चेयर्स' },
  { id: 'table', hi: 'टेबल', en: 'Table',
    aliases: 'table tables tebal mez mej mezein टेबल टेबलें टेबुल मेज़ मेज मेजें' },
  { id: 'plate', hi: 'प्लेट', en: 'Plate',
    aliases: 'plate plates plet pletein thali thaali thaliyan thaaliyan थाली थालियां थालियाँ प्लेट प्लेटें प्लेट्स' },
  { id: 'gadda', hi: 'गद्दा', en: 'Gadda',
    aliases: 'gadda gadde gaddey gaddon gada mattress mattresses गद्दा गद्दे गद्दों मैट्रेस' },
  { id: 'gilaas', hi: 'गिलास', en: 'Gilaas',
    aliases: 'gilaas gilas gilass glass glasses गिलास गिलासें गिलासों ग्लास ग्लासेस' },
  { id: 'dari', hi: 'दरी', en: 'Dari',
    aliases: 'dari darri dariyan carpet carpets दरी दरियां दरियाँ कार्पेट' },
];

const ALIASES = new Map(
  CATALOG.flatMap((item) => item.aliases.split(' ').map((w) => [fold(w), item.id])),
);

export const findItem = (word) => ALIASES.get(word) || null;
export const catalogItem = (id) => CATALOG.find((item) => item.id === id);
