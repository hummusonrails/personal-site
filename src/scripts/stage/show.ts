import { orbit } from './orbit';
import { stageWall } from './wall';
import { projection } from './projection';
import { workshop } from '../lab/workshop';

const smooth = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

export function startShow() {
  const show = document.querySelector<HTMLElement>('.show')!;
  const surface = show.querySelector<HTMLCanvasElement>('.stage-projection')!;
  const opening = show.querySelector<HTMLElement>('.opening')!;
  const scene = show.querySelector<HTMLElement>('.stage-scene')!;
  const globe = show.querySelector<HTMLElement>('.orbit')!;
  const map = globe.querySelector('img')!;
  const grid = show.querySelector<HTMLElement>('.life-grid')!;
  const lab = show.querySelector<HTMLElement>('.workshop')!;
  const controls = lab.querySelector<HTMLElement>('.instruments')!;
  const motion = show.querySelector<HTMLButtonElement>('.stage-motion')!;
  const stacked = matchMedia('(max-width: 850px), (max-aspect-ratio: 9/10)');
  const landscape = matchMedia('(min-width: 590px) and (max-height: 510px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let animate = !reduced.matches;
  let lights: ReturnType<typeof projection>;
  let elapsed = 0;
  let last = 0;
  let frame = 0;
  let visible = false;
  let dirty = true;
  let x = .5, y = .5;
  let targetX = x, targetY = y;
  let hover = false;
  let setRunning: ((on: boolean) => void) | undefined;

  function request() {
    if (!frame && visible && !document.hidden && !show.querySelector('dialog[open]')) frame = requestAnimationFrame(render);
  }
  function invalidate() { dirty = true; request(); }

  const wall = stageWall(opening, () => animate, cells => {
    if (cells) lights?.upload(cells);
    invalidate();
  });
  const tour = orbit(globe, invalidate);
  function motionSetting(on: boolean) {
    animate = on;
    const label = animate ? 'Pause motion' : 'Enable motion';
    motion.toggleAttribute('data-paused', !animate);
    motion.setAttribute('aria-label', label);
    motion.title = label;
    if (!on) {
      hover = false;
      x = targetX = y = targetY = .5;
    }
    setRunning?.(animate);
    invalidate();
  }
  motionSetting(animate);
  motion.hidden = false;
  motion.addEventListener('click', () => motionSetting(!animate));
  reduced.addEventListener('change', () => motionSetting(!reduced.matches));

  function render(now: number) {
    frame = 0;
    if (!visible || document.hidden || show.querySelector("dialog[open]")) return;
    // Procedural motion runs at 30 fps. Input and native scrolling can update on every frame.
    if (!dirty && now - last < 31) return request();
    const dt = Math.min(.06, (now - last) / 1000);
    last = now;
    dirty = false;
    if (animate && wall.playing) elapsed += dt;
    const rect = surface.getBoundingClientRect();
    const sphere = globe.getBoundingClientRect();
    const hasBoard = grid.offsetWidth > 0;
    const board = (hasBoard ? grid : controls).getBoundingClientRect();
    const intro = opening.getBoundingClientRect();
    const height = rect.height;
    const center = sphere.top + sphere.width / 2 - rect.top;
    const single = stacked.matches && !landscape.matches;
    const enterAt = single ? Math.min(1.32 * height, center - intro.top - 10) : 1.47 * height;
    const progress = smooth((enterAt - center) / Math.max(1, enterAt - (single ? .52 : .62) * height));
    const distance = board.top + board.height / 2 - sphere.top - sphere.height / 2;
    const leaveAt = (single ? .08 : .24) * height;
    const finishAt = hasBoard ? distance - height * .66 : lab.getBoundingClientRect().top - rect.top - center - height * .48;
    const finish = smooth((leaveAt - center) / Math.max(1, finishAt + leaveAt));

    if (intro.bottom > 0 || !animate) {
      const ease = 1 - Math.exp(-dt * 5);
      x += (targetX - x) * ease;
      y += (targetY - y) * ease;
      scene.style.setProperty('--pan-x', ((x - .5) * -17).toFixed(2) + 'px');
      scene.style.setProperty('--pan-y', ((y - .5) * -10 + (animate ? progress * 64 : 0)).toFixed(2) + 'px');
      scene.style.setProperty('--zoom', (1 + (animate ? .12 * progress : 0)).toFixed(4));
      scene.style.setProperty('--drift-x', ((x - .5) * 25).toFixed(2) + 'px');
      scene.style.setProperty('--drift-y', ((y - .5) * 14).toFixed(2) + 'px');
    }

    if (lights) {
      let camera: [number, number] = [0, 0];
      const enter = animate ? progress : Number(intro.bottom < height * .52);
      const exit = animate ? finish : Number(center < -sphere.height * .5);
      if (enter > 0 && exit < 1) {
        camera = tour.update(dt, animate, sphere.width, (1 - enter) * 2.1 - exit * 1.8);
      }
      globe.style.opacity = String(smooth((enter - .78) * 5) * (1 - smooth(exit * 4)));
      lights.draw({
        time: elapsed,
        pointer: hover ? [x, y] : [-1, -1],
        globe: [sphere.left + sphere.width / 2, center, sphere.width * .46],
        camera,
        wall: wall.bounds(rect.top),
        grid: [board.left, board.top - rect.top, board.width, board.height],
        stage: [intro.bottom - rect.top, Number(single), Number(document.documentElement.dataset.theme === 'dark')],
        progress: [enter, exit],
      });
    }
    const panning = intro.bottom > 0 && Math.abs(x - targetX) + Math.abs(y - targetY) > .001;
    const turning = lights && progress > 0 && finish < 1 && tour.moving;
    if (animate && (panning || turning || (lights && progress < 1 && wall.playing))) request();
  }

  const resize = () => {
    lights?.resize(surface.clientWidth, surface.clientHeight);
    invalidate();
  };
  function fallback() {
    lights = undefined;
    show.classList.remove('projecting');
    wall.refresh();
    tour.reset();
    invalidate();
  }
  async function mount() {
    try {
      await map.decode();
      lights = projection(surface, map);
      if (lights) {
        show.classList.add('projecting');
        wall.refresh();
        resize();
      }
    } catch {
      // A blocked map, failed shader or unavailable GPU keeps the static map and talk links.
      fallback();
    }
  }
  surface.addEventListener('webglcontextlost', e => { e.preventDefault(); fallback(); });
  surface.addEventListener('webglcontextrestored', mount);
  const layout = new ResizeObserver(resize);
  for (const element of [show, surface, globe, grid, controls]) layout.observe(element);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) invalidate();
  }).observe(show);
  new MutationObserver(invalidate).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.addEventListener('scroll', invalidate, { passive: true });
  document.addEventListener('visibilitychange', invalidate);
  show.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('close', invalidate));
  opening.addEventListener('pointermove', event => {
    if (!animate || event.pointerType === 'touch') return;
    hover = true;
    targetX = event.clientX / surface.clientWidth;
    targetY = event.clientY / surface.clientHeight;
    invalidate();
  });
  opening.addEventListener('pointerleave', () => {
    targetX = targetY = .5;
    hover = false;
    invalidate();
  });
  void mount();
  setRunning = workshop(lab, () => animate, invalidate, wall.connect);
}
