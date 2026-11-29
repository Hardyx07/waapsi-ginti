// Shared text folding. Speech engines differ on nuktas, chandrabindu and digit
// scripts, so every dictionary key and every transcript goes through fold().

const DEV_DIGITS = '०१२३४५६७८९';

export function fold(text) {
  return String(text)
    .normalize('NFD')
    .toLowerCase()
    .replace(/[़‌‍]/g, '') // nukta and joiners
    .replace(/ँ/g, 'ं') // chandrabindu -> anusvara
    .replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));
}

// Words in a transcript. Commas and sentence ends become '|' separators.
export function tokenize(text) {
  return fold(text)
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/\.(?!\d)|(?<!\d)\./g, ' | ')
    .replace(/[,;?!।॥|]/g, ' | ')
    .replace(/[^a-z0-9.|ऀ-ॣ०-ॿ]+/g, ' ')
    .replace(/(\d)(?=[a-zऄ-ह])/g, '$1 ')
    .replace(/([a-zऀ-ॣ])(?=\d)/g, '$1 ')
    .split(/\s+/)
    .filter(Boolean);
}
