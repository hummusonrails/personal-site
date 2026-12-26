import { programs, traceProgram } from './programs';
import { evaluate } from './quick';

function validFrames(value: unknown): value is number[][] {
  return Array.isArray(value) && value.length <= 240 &&
    value.every(frame => Array.isArray(frame) && frame.length <= 32 && frame.every(Number.isFinite));
}

export function algorithms(panel: HTMLElement, motion: () => boolean, hint: Element) {
  const select = panel.querySelector('select')!;
  const code = panel.querySelector('textarea')!;
  const submit = panel.querySelector<HTMLButtonElement>('.run')!;
  const reset = panel.querySelector<HTMLButtonElement>('[data-reset]')!;
  const status = panel.querySelector('[role="status"]')!;
  const chart = panel.querySelector('.plot')!;
  const scrub = panel.querySelector('input')!;
  const drafts = programs.map(program => program.source);
  let current = 0;
  let frames: number[][] = [];
  let timer = 0;

  function draw(index: number) {
    const frame = frames[index] ?? [];
    const maximum = Math.max(1, ...frame.map(n => Math.abs(n)));
    chart.replaceChildren();
    for (const n of frame) {
      const bar = document.createElement('span');
      bar.style.height = Math.max(1, Math.abs(n) / maximum * 100) + '%';
      if (frame.length <= 12) bar.dataset.value = String(n).slice(0, 3);
      chart.append(bar);
    }
    chart.setAttribute('aria-label', 'Frame ' + (index + 1) + ' of ' + frames.length + '. ' + frame.join(', '));
    scrub.value = String(index);
  }

  function play(i: number) {
    draw(i);
    if (i + 1 >= frames.length || panel.hidden || !motion()) return;
    timer = window.setTimeout(() => play(i + 1), Math.min(420, Math.max(45, 3200 / frames.length)));
  }

  function prepare() {
    window.clearTimeout(timer);
    hint.textContent = programs[current].hint;
    code.value = drafts[current];
    code.scrollTop = 0;
    frames = [];
    chart.replaceChildren();
    scrub.hidden = true;
    status.textContent = 'Run the code to see the result.';
  }

  function lock(busy: boolean) {
    select.disabled = reset.disabled = submit.disabled = busy;
    code.readOnly = busy;
    submit.textContent = busy ? 'Running…' : 'Run code';
  }

  async function run() {
    if (submit.disabled) return;
    window.clearTimeout(timer);
    lock(true);
    chart.replaceChildren();
    scrub.hidden = true;
    status.textContent = 'Starting QuickJS…';
    try {
      const response = await evaluate(traceProgram(code.value)) as { frames: unknown; result: string };
      if (!validFrames(response?.frames) || typeof response?.result !== 'string') {
        throw new Error('Call plot with an array of finite numbers.');
      }
      frames = response.frames;
      status.textContent = 'Returned ' + response.result.slice(0, 260);
      if (frames.length) {
        scrub.hidden = frames.length <= 1;
        scrub.max = String(frames.length - 1);
        play(motion() ? 0 : frames.length - 1);
      }
    } catch (error) {
      status.textContent = (error as Error).message;
    } finally {
      lock(false);
    }
  }

  code.addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void run();
    }
  });
  code.addEventListener('input', () => { drafts[current] = code.value; });
  submit.addEventListener('click', run);
  select.addEventListener('change', () => {
    current = select.selectedIndex;
    prepare();
  });
  reset.addEventListener('click', () => {
    drafts[current] = programs[current].source;
    prepare();
  });
  scrub.addEventListener('input', () => {
    window.clearTimeout(timer);
    draw(scrub.valueAsNumber);
  });
  prepare();
}
