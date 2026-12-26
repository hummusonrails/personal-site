import { boardInput } from './board-input';
import type { Pattern } from '@/lib/pattern';
import type { Runtime } from './runtime';
import { columns, rows, seed, conway } from '@/lib/life';
import { ruleName, ruleProgram, rules } from './rules';
import { evaluate } from './quick';

export function life(panel: HTMLElement, motion: () => boolean, game: Runtime["life"]) {
  const surface = panel.querySelector('canvas')!;
  const ink = surface.getContext('2d');
  if (!ink) return;
  const { board, runtime, tick } = game;
  const select = panel.querySelector('select')!;
  const play = panel.querySelector<HTMLButtonElement>('[data-action="play"]')!;
  const count = panel.querySelector<HTMLElement>('.life-count span')!;
  const status = panel.querySelector<HTMLElement>('.life-status')!;
  const tile = surface.width / columns;
  const cursor = { x: columns / 2, y: rows / 2 };
  let running = motion();
  let shared: Pattern | undefined;
  let project: (() => void) | undefined;
  let visible = false;
  let timer: number | undefined;
  let generation = 0;
  let rule = conway;

  function draw() {
    const ctx = ink!;
    ctx.clearRect(0, 0, surface.width, surface.height);
    for (let i = 0; i < board.length; i++) {
      const x = (i % columns) * tile;
      const y = Math.floor(i / columns) * tile;
      if (board[i]) {
        ctx.fillStyle = '#ff834a29';
        ctx.fillRect(x - 5, y - 5, tile + 10, tile + 10);
        ctx.fillStyle = '#ff985e';
        ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
        ctx.fillStyle = '#ffd2a9';
        ctx.fillRect(x + 4, y + 4, tile - 8, 2);
      } else {
        ctx.fillStyle = '#48424a';
        ctx.fillRect(x + tile / 2 - 1.5, y + tile / 2 - 1.5, 3, 3);
      }
    }
    if (surface.matches(':focus-visible')) {
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 3;
      ctx.strokeRect(cursor.x * tile, cursor.y * tile, tile, tile);
    }
    count.textContent = String(generation);
    project?.();
  }

  function describe() {
    const state = board[cursor.y * columns + cursor.x] ? 'alive' : 'dead';
    status.textContent = `Generation ${generation}. Column ${cursor.x + 1}, row ${cursor.y + 1}, ${state}.`;
  }

  function advance() {
    tick(rule);
    generation++;
    draw();
  }

  function sync() {
    const active = running && (visible || project) && !document.hidden && !document.querySelector('dialog[open]');
    if (active && !timer) timer = window.setInterval(advance, 260);
    if (!active && timer) {
      clearInterval(timer);
      timer = undefined;
    }
    play.querySelector('span')!.textContent = running ? 'Pause' : 'Play';
    play.toggleAttribute('data-paused', !running);
    project?.();
  }

  function setRunning(on: boolean) {
    running = on;
    sync();
  }

  function reset() {
    generation = 0;
    if (shared && select.value === 'shared') board.set(shared.board);
    else seed(board, Number(select.value));
    draw();
    status.textContent = select.selectedOptions[0].text + ', generation zero.';
  }
  select.addEventListener('change', reset);
  play.addEventListener('click', () => setRunning(!running));
  function step() {
    setRunning(false);
    advance();
    describe();
  }
  panel.querySelector('[data-action="step"]')!.addEventListener('click', step);
  panel.querySelector('[data-action="reset"]')!.addEventListener('click', reset);
  function clear() {
    setRunning(false);
    generation = 0;
    board.fill(0);
    draw();
    status.textContent = 'Empty board. Draw cells or select a pattern.';
  }
  panel.querySelector('[data-action="clear"]')!.addEventListener('click', clear);

  function attach(target: HTMLCanvasElement, toBoard = (_x: number, y: number) => y) {
    boardInput(target, board, cursor, () => setRunning(false), draw, describe, toBoard);
  }
  attach(surface);

  const editor = panel.querySelector('details')!;
  const input = editor.querySelector('textarea')!;
  const presets = editor.querySelector('select')!;
  const submit = editor.querySelector('button')!;
  const message = editor.querySelector('[role="status"]')!;
  editor.addEventListener('toggle', () => { if (editor.open) setRunning(false); });
  presets.addEventListener('change', () => {
    input.value = rules[presets.selectedIndex].expression;
    message.textContent = 'Apply the new rule to the current board.';
  });
  input.addEventListener('input', () => {
    presets.selectedIndex = rules.length;
    message.textContent = 'Apply the new rule to the current board.';
  });
  async function apply() {
    if (submit.disabled) return;
    setRunning(false);
    submit.disabled = presets.disabled = input.readOnly = true;
    message.textContent = 'Checking the rule…';
    try {
      const table = await evaluate(ruleProgram(input.value));
      if (typeof table !== 'number' || !Number.isInteger(table) || table < 0 || table >= 2 ** 18) {
        throw Error('Expected a true or false result for each cell.');
      }
      rule = table;
      editor.querySelector('summary span')!.textContent = ruleName(rule);
      message.textContent = ruleName(rule) + ' applied. Play or step to see what grows.';
      generation = 0;
      draw();
    } catch (error) {
      message.textContent = (error as Error).message;
    } finally {
      submit.disabled = presets.disabled = input.readOnly = false;
    }
  }
  submit.addEventListener('click', apply);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void apply();
    }
  });

  panel.querySelector('.life-runtime')!.textContent = runtime;
  panel.dataset.ready = '';
  reset();
  sync();
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }, { threshold: .12 }).observe(surface);
  document.addEventListener('visibilitychange', sync);
  document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('toggle', sync));
  return {
    setRunning, step, clear, board, cursor, attach,
    get rule() { return rule; },
    get running() { return running; },
    get generation() { return generation; },
    project(update?: () => void) {
      project = update;
      sync();
    },
    restore(pattern: Pattern) {
      setRunning(false);
      if (!shared) select.add(new Option('Shared pattern', 'shared'));
      shared = pattern;
      select.value = 'shared';
      rule = shared.rule;
      const name = ruleName(rule);
      const [births, survivors] = name.slice(1).split('/S');
      presets.selectedIndex = rule === conway ? 0 : rules.length;
      input.value = rule === conway ? rules[0].expression :
        `(alive ? "${survivors}" : "${births}").includes(String(neighbors))`;
      editor.querySelector('summary span')!.textContent = name;
      message.textContent = 'This rule came with the shared pattern.';
      reset();
    },
  };
}

export type Game = NonNullable<ReturnType<typeof life>>;
