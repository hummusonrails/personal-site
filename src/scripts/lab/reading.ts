import type { Runtime } from './runtime';

// Same English heuristic as hummusonrails/readability-scores.
function syllables(token: string) {
  const word = token.toLowerCase().replace(/[^a-z]/g, '');
  if (word.length <= 3) return 1;
  const stem = word.replace(/(?:[^laeiouy]|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  return stem.match(/[aeiouy]{1,2}/g)?.length || 1;
}

export function scoreText(text: string, runtime: Runtime) {
  const words = text.match(/\b[a-zA-Z'-]+\b/g) ?? [];
  if (!words.length) return;
  const sentences = text.split(/[.!?]+/).filter(part => part.trim()).length;
  const length = words.length / Math.max(1, sentences);
  const density = words.reduce((sum: number, word) => sum + syllables(word), 0) / words.length;
  return {
    sentences, words: words.length,
    ease: runtime.readingEase(length, density),
    grade: runtime.grade(length, density),
  };
}

export function reading(panel: HTMLElement, runtime: Runtime) {
  const input = panel.querySelector('textarea')!;
  const [ease, grade] = panel.querySelectorAll('dd');
  const count = panel.querySelector('[role="status"]')!;
  function render() {
    const result = scoreText(input.value, runtime);
    // A space keeps the row's height while there is no score.
    ease.textContent = result?.ease.toFixed(1) ?? '\u00a0';
    grade.textContent = result?.grade.toFixed(1) ?? '\u00a0';
    count.textContent = result
      ? result.words + (result.words === 1 ? ' word in ' : ' words in ') + result.sentences +
        (result.sentences === 1 ? ' sentence' : ' sentences')
      : 'Enter some text in English.';
  }
  input.addEventListener('input', render);
  panel.querySelector('button')!.addEventListener('click', () => {
    input.value = input.defaultValue;
    render();
  });
  render();
}
