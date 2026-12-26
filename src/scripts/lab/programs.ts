// Adapted from Ben Greenberg’s MIT-licensed js-algorithms. The plot calls
// capture intermediate values for replay. Only the guest VM runs these strings.
export const programs = [
  {
    name: 'Bubble sort',
    hint: 'Change > to < in the sort. Each call to plot records a frame. Drag the slider to step through your run.',
    source: `const a = [
  9, 4, 3, 6, 1, 7, 5, 2, 8
];
plot(a);
let end = a.length;
while (end >= 2) {
  let i = 1;
  while (i < end) {
    const left = a[i - 1];
    if (left > a[i]) {
      a[i - 1] = a[i];
      a[i] = left;
      plot(a);
    }
    i++;
  }
  end--;
}
return a;`,
  },
  {
    name: 'Binary search',
    hint: 'Pick a number to find. Watch the search discard half the remaining numbers after each comparison.',
    source: `const a = [
  1, 2, 3, 4, 5, 6, 7, 8, 9
];
const target = 3;
let lo = 0;
let hi = a.length - 1;
while (lo <= hi) {
  plot(a.map((n, i) =>
    i < lo || i > hi
      ? 0 : n
  ));
  const mid = Math.floor(
    (lo + hi) / 2
  );
  if (a[mid] === target) {
    return mid;
  }
  if (target < a[mid]) {
    hi = mid - 1;
  } else {
    lo = mid + 1;
  }
}
return 'Not found';`,
  },
  {
    name: 'Pangram',
    hint: 'Does the sentence contain every letter of the English alphabet? Remove a letter to leave a gap in the plot.',
    source: `const phrase =
  'Sphinx of black ' +
  'quartz, judge my vow.';
const abc =
  'abcdefghijklm' +
  'nopqrstuvwxyz';
const seen =
  Array(26).fill(0);
const s =
  phrase.toLowerCase();
for (const c of s) {
  const i = abc.indexOf(c);
  if (i !== -1) {
    seen[i]++;
    plot(seen);
  }
}
return !seen.includes(0);`,
  },
  {
    name: 'Palindrome',
    hint: 'Try a name or a short phrase. Here each bar is a letter, with the height given by its position in the alphabet.',
    source: `const phrase =
  'Never odd or even';
const word = phrase
  .toLowerCase()
  .replace(/[^a-z]/g, '');
const letters = [...word];
function bars(chars) {
  return chars.map(c =>
    c.charCodeAt(0) - 96
  );
}
plot(bars(letters));
letters.reverse();
plot(bars(letters));
const back =
  letters.join('');
return word === back;`,
  },
];

export function traceProgram(source: string) {
  return `(() => {
    const frames = [];
    function plot(values) {
      if (frames.length >= 240) throw new Error("Keep the plot under 241 frames.");
      frames.push(Array.from(values).slice(0, 32));
    }
    const result = (function () {
      ${source}
    })();
    return JSON.stringify({ frames, result: String(JSON.stringify(result)).slice(0, 260) });
  })()`;
}
