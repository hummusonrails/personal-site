import type { Runtime } from './runtime';
import { pairs } from '@/data/kohelet';

const letters = (phrase: string) => phrase.replaceAll(' ', '');

export function comparePairs(runtime: Runtime) {
  return pairs.map(({ verse, gloss, phrases }, index) => {
    const [a, b] = phrases.map(letters);
    return { verse, gloss, phrases, index, edits: runtime.distance(a, b) };
  });
}

// Two rays per pair, starting at noon. One bright band per letter.
// A larger invisible sector makes even the shortest phrases easy to tap.
function ray(phrase: string, index: number) {
  const ns = 'http://www.w3.org/2000/svg';
  const group = document.createElementNS(ns, 'g');
  group.setAttribute('transform', 'rotate(' + (index * 360 / 28 + 360 / 56) + ')');
  const sector = document.createElementNS(ns, 'path');
  sector.setAttribute('d', 'M-13 -120L-26 -234H26L13 -120Z');
  sector.setAttribute('fill', 'transparent');
  const glyph = document.createElementNS(ns, 'path');
  let ink = '';
  for (let i = 0; i < letters(phrase).length; i++) {
    const y = 143 + 7 * i;
    const x = y * .074;
    ink += `M${-x} ${-y}Q0 ${-y - 2} ${x} ${-y}v-5Q0 ${-y - 7} ${-x} ${-y - 5}Z`;
  }
  glyph.setAttribute('d', ink);
  const mark = document.createElementNS(ns, 'circle');
  mark.setAttribute('cy', '-126');
  mark.setAttribute('r', '3');
  group.append(sector, glyph, mark);
  return group;
}

export function pitgama(panel: HTMLElement, runtime: Runtime) {
  const source = comparePairs(runtime);
  const order = panel.querySelector('select')!;
  const [prev, next] = panel.querySelectorAll('button');
  const position = panel.querySelector('output')!;
  const lines = panel.querySelectorAll('.couplet div');
  const status = panel.querySelector('[role="status"]')!;
  const dial = panel.querySelector('.rays')!;
  let sorted = source.slice();
  let index = 0;
  const rays = source.flatMap(item => item.phrases.map((phrase, i) => {
    const el = ray(phrase, item.index * 2 + i);
    el.addEventListener('click', () => show(sorted.indexOf(item)));
    return el;
  }));
  dial.append(...rays);

  function show(n: number) {
    index = (n + sorted.length) % sorted.length;
    const item = sorted[index];
    rays.forEach((bar, i) => bar.classList.toggle('selected', (i >> 1) === item.index));
    lines.forEach((line, i) => {
      line.children[0].textContent = (i ? 'ועת ' : 'עת ') + item.phrases[i];
      line.children[1].textContent = item.gloss[i];
    });
    position.value = (index + 1) + ' / ' + sorted.length;
    status.textContent = 'Ecclesiastes 3:' + item.verse + ' · ' + item.edits +
      (item.edits === 1 ? ' letter edit' : ' letter edits') + ' between the phrases.';
  }
  order.addEventListener('change', () => {
    sorted = source.slice();
    if (order.value !== 'text') {
      const sign = order.value === 'near' ? 1 : -1;
      sorted.sort((a, b) => (a.edits - b.edits) * sign);
    }
    show(0);
  });
  prev.addEventListener('click', () => show(index - 1));
  next.addEventListener('click', () => show(index + 1));
  show(0);
}
