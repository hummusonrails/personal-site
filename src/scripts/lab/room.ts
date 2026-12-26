import { rooms, rubyProgram, starter, solution, traceRoom } from './microphone';
import { evaluate } from './quick';

const position = (x: number, y: number) => [33 + x * 46, 27 + y * 42].join(',');

export function room(panel: HTMLElement, motion: () => boolean) {
  const select = panel.querySelector('select')!;
  const diagram = panel.querySelector('svg')!;
  const path = diagram.querySelector('polyline')!;
  const mic = diagram.querySelector('.microphone')!;
  const audience = diagram.querySelectorAll<SVGGElement>('.listener');
  const editor = panel.querySelector('textarea')!;
  const reset = panel.querySelector<HTMLButtonElement>('[data-reset]')!;
  const solve = panel.querySelector<HTMLButtonElement>('[data-solve]')!;
  const run = panel.querySelector<HTMLButtonElement>('.run')!;
  const status = panel.querySelector('[role="status"]')!;
  let timer = 0;
  let draft = '';

  function render(moves = '') {
    const seats = rooms[select.selectedIndex].seats;
    const { trail, message } = traceRoom(seats, moves);
    window.clearTimeout(timer);
    const points = trail.map(p => position(p.x, p.y));
    function frame(index: number) {
      if (!motion() || panel.hidden) index = trail.length - 1;
      const { x, y, reached } = trail[index];
      path.setAttribute('points', points.slice(0, index + 1).join(' '));
      mic.setAttribute('transform', 'translate(' + points[index] + ')');
      audience.forEach((person, i) => {
        person.style.display = i >= seats.length || i < reached ? 'none' : '';
        if (seats[i]) person.setAttribute('transform', 'translate(' + position(...seats[i]) + ')');
        person.style.opacity = i === reached ? '1' : '.57';
      });
      const target = seats[reached];
      diagram.setAttribute('aria-label', 'Microphone at ' + x + ', ' + y + '. ' +
        (target ? 'Next listener at ' + target.join(', ') + '.' : 'All questions answered.'));
      if (index === trail.length - 1) status.textContent = message;
      else timer = window.setTimeout(() => frame(index + 1), Math.min(180, 3600 / trail.length));
    }
    frame(0);
  }

  async function execute() {
    if (run.disabled) return;
    window.clearTimeout(timer);
    select.disabled = solve.disabled = reset.disabled = editor.readOnly = run.disabled = true;
    status.textContent = 'Running Ruby in WebAssembly…';
    try {
      const source = rubyProgram(editor.value, rooms[select.selectedIndex].seats);
      const result = await evaluate(source, 'Ruby');
      if (typeof result !== 'string' || !/^[RLUD]{1,48}$/.test(result)) throw Error('Return a direction from move.');
      status.textContent = 'Passing the mic…';
      render(result);
    } catch (error) {
      status.textContent = (error as Error).message;
    } finally {
      select.disabled = solve.disabled = reset.disabled = editor.readOnly = run.disabled = false;
    }
  }

  function change(code: string) {
    editor.value = code;
    solve.textContent = code === solution ? 'My code' : 'Show solution';
    render();
  }
  solve.addEventListener('click', () => {
    if (editor.value === solution) return change(draft || starter);
    draft = editor.value;
    change(solution);
  });
  reset.addEventListener('click', () => { draft = ''; change(starter); });
  select.addEventListener('change', () => render());
  editor.addEventListener('input', () => { solve.textContent = editor.value === solution ? 'My code' : 'Show solution'; });
  editor.addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void execute();
    }
  });
  run.addEventListener('click', execute);
  render();
}
