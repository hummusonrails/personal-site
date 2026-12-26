// Ecclesiastes 3:2–8. Public domain, Tanach with Text Only (tanach.us).
// https://www.sefaria.org/api/v3/texts/Ecclesiastes.3.2-8?version=hebrew%7CTanach%20with%20Text%20Only
// The English words below are short glosses for the dial, not a translation.
const verses = [
  'עת ללדת ועת למות עת לטעת ועת לעקור נטוע',
  'עת להרוג ועת לרפוא עת לפרוץ ועת לבנות',
  'עת לבכות ועת לשחוק עת ספוד ועת רקוד',
  'עת להשליך אבנים ועת כנוס אבנים עת לחבוק ועת לרחק מחבק',
  'עת לבקש ועת לאבד עת לשמור ועת להשליך',
  'עת לקרוע ועת לתפור עת לחשות ועת לדבר',
  'עת לאהב ועת לשנא עת מלחמה ועת שלום',
];
const glosses = [
  ['Birth', 'Death'], ['Planting', 'Uprooting'],
  ['Killing', 'Healing'], ['Demolishing', 'Building'],
  ['Weeping', 'Laughing'], ['Mourning', 'Dancing'],
  ['Scattering stones', 'Gathering stones'], ['Embracing', 'Letting go'],
  ['Seeking', 'Losing'], ['Keeping', 'Discarding'],
  ['Tearing', 'Sewing'], ['Silence', 'Speech'],
  ['Loving', 'Hating'], ['War', 'Peace'],
];

export const pairs = verses.flatMap((verse, i) => {
  const phrases = verse.split(/(?:^| )ו?עת /u).slice(1);
  return [0, 1].map(j => ({
    verse: i + 2,
    gloss: glosses[2 * i + j],
    phrases: phrases.slice(2 * j, 2 * j + 2),
  }));
});
