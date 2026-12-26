import { workshop } from '../lab/workshop';
import { atmosphere } from './atmosphere';
import { scene } from './scene';
import source from './soundings.frag.glsl?raw';

export function studio(root: HTMLElement) {
  const lab = root.querySelector<HTMLElement>('.workshop')!;
  const nav = lab.querySelector<HTMLElement>('.lab-index')!;
  const links = [...nav.querySelectorAll<HTMLAnchorElement>('a')];
  const [prev, next] = lab.querySelectorAll<HTMLButtonElement>('[data-shift]');
  const panels = lab.querySelector<HTMLElement>('.instruments')!;
  const grid = panels.querySelector<HTMLElement>('.fleet-grid')!;
  const canvas = root.querySelector('canvas.atmosphere') as HTMLCanvasElement;
  let current = '', index = 0;
  let moved = true;
  let cx = 0, cy = 0, size = 1, edge = 0, top = 0, bottom = 0;
  let px = 0, py = 0, age = 3, hit = false;
  let synchronize: ((on: boolean) => void) | undefined;

  // Measure the real board, including when a font loads, a tab wraps,
  // or a longer result moves the center of the instrument.
  function align() {
    const frame = root.getBoundingClientRect();
    const board = (current === 'fleet' ? grid : panels).getBoundingClientRect();
    const center = current === 'fleet' ? 9 / 17 : .5;
    cx = board.left + board.width * center - frame.left;
    cy = board.top + board.height * center - frame.top;
    size = Math.max(1, board.width * (current === 'fleet' ? 16/17 : 1));
    const tools = panels.getBoundingClientRect();
    edge = tools.left - frame.left;
    top = tools.top - frame.top;
    bottom = tools.bottom - frame.top;
    moved = false;
  }

  const render = atmosphere(canvas, source, 790_000, (gl, uniform) => {
    const instrument = uniform('instrument'), example = uniform('example');
    const bounds = uniform('bounds');
    const pulse = uniform('pulse'), color = uniform('color');
    return f => {
      age = f.moving ? age + f.dt : 3;
      if (moved) align();
      gl.uniform3f(instrument, cx, cy, size);
      gl.uniform1f(example, index);
      gl.uniform3f(bounds, edge, top, bottom);
      if (!index) gl.uniform3f(color, .18, .69, 1);
      else {
        const hue = index * 2.4;
        gl.uniform3f(color, .62+.38*Math.cos(hue), .62+.38*Math.cos(hue-2.1), .62+.38*Math.cos(hue-4.2));
      }
      gl.uniform4f(pulse, px, py, age, hit ? 2 : 1);
    };
  });
  const clock = scene(root, f => render?.(f), {
    motionChanged: on => synchronize?.(on), ambient: !!render,
  });
  function availability() {
    prev.disabled = nav.scrollLeft <= 2;
    next.disabled = nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 2;
  }
  nav.addEventListener('scroll', availability, { passive: true });
  for (const button of [prev, next]) {
    button.addEventListener('click', () => nav.scrollBy({
      left: Number(button.dataset.shift) * nav.clientWidth * .82,
      behavior: clock.moving() ? 'smooth' : 'instant',
    }));
  }
  function update() {
    const space = nav.parentElement!.clientWidth;
    const overflow = nav.scrollWidth > space + 1;
    prev.hidden = next.hidden = !overflow;
    const link = nav.querySelector<HTMLAnchorElement>('[aria-current]')!;
    const id = link.dataset.example!;
    if (id !== current) {
      current = id;
      index = id === 'fleet' ? 0 : links.indexOf(link) + 1;
      age = 3;
      // Center a direct link within the strip without scrolling the document.
      const target = link.getBoundingClientRect().left - nav.getBoundingClientRect().left;
      nav.scrollLeft += target - (nav.clientWidth - link.clientWidth) / 2;
    }
    availability();
    moved = true;
    clock.invalidate();
  }
  synchronize = workshop(lab, clock.moving, update);
  const resize = new ResizeObserver(update);
  for (const part of [root, nav, panels, grid]) resize.observe(part);

  function ripple(el: Element, hot = false) {
    const target = el.getBoundingClientRect();
    if (!target.width || !clock.moving()) return;
    const frame = root.getBoundingClientRect();
    px = target.x + .5*target.width - frame.x;
    py = target.y + .5*target.height - frame.y;
    age = 0;
    hit = hot;
    clock.invalidate();
  }
  // The worker publishes only the result of this shot.
  new MutationObserver(changes => {
    for (const change of changes) {
      const cell = change.target as HTMLElement;
      if (cell.dataset.result) ripple(cell, cell.dataset.result === 'hit');
    }
  }).observe(grid, { attributes: true, subtree: true, attributeFilter: ['data-result'] });
  function respond(event: Event) {
    if (current !== 'fleet' && event.target instanceof Element) {
      const control = event.target.closest('button, input, textarea, select');
      if (control) ripple(control);
    }
  }
  panels.addEventListener('click', respond);
  panels.addEventListener('input', respond);
}
