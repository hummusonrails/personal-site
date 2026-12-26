import { motionPreference } from './motion';

export interface SceneFrame {
  /** Seconds on screen, excluding paused or hidden time. */
  time: number;
  dt: number;
  width: number;
  height: number;
  /** Pointer relative to the center, in [-1, 1]. */
  x: number;
  y: number;
  scroll: number;
  moving: boolean;
}

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

/** One clock per page. Keep pointer input, scroll, CSS and the canvas in sync.
 * In still mode only size/content changes and deliberate user actions redraw. */
export function scene(root: HTMLElement, paint: (f: SceneFrame) => void, options: {
  ambient?: boolean;
  motionChanged?: (on: boolean) => void;
} = {}) {
  const motion = motionPreference();
  const frame: SceneFrame = { time: 0, dt: 0, width: 0, height: 0, x: 0, y: 0, scroll: 0, moving: motion.enabled };
  let visible = false, dirty = true, covered = false;
  let handle = 0, last = 0, tx = 0, ty = 0;

  function request() {
    if (visible && !covered && !document.hidden && !handle) handle = requestAnimationFrame(draw);
  }
  function invalidate() { dirty = true; request(); }

  function draw(now: number) {
    handle = 0;
    if (document.hidden || !visible || covered) return;
    if (!dirty && now - last < 31) return request();
    if (dirty) {
      const rect = root.getBoundingClientRect();
      frame.width = rect.width;
      frame.height = rect.height;
      frame.scroll = clamp(-rect.top / Math.max(1, rect.height));
    }
    dirty = false;
    frame.dt = frame.moving && last ? Math.min(.06, (now - last) * .001) : 0;
    frame.time += frame.dt;
    last = now;
    const s = frame.moving ? 1 - Math.exp(-8 * frame.dt) : 1;
    frame.x += (tx - frame.x) * s;
    frame.y += (ty - frame.y) * s;
    paint(frame);
    if (frame.moving && (options.ambient !== false || Math.abs(tx - frame.x) + Math.abs(ty - frame.y) > .001)) request();
  }

  motion.bind(root.querySelector<HTMLButtonElement>('.stage-motion')!, on => {
    frame.moving = on;
    if (!on) tx = ty = 0;
    last = 0;
    options.motionChanged?.(on);
    invalidate();
  });
  root.addEventListener('pointermove', event => {
    if (!frame.moving || event.pointerType === 'touch') return;
    const r = root.getBoundingClientRect();
    tx = clamp((event.clientX - r.left) / r.width) * 2 - 1;
    ty = clamp((event.clientY - r.top) / r.height) * 2 - 1;
    request();
  }, { passive: true });
  root.addEventListener('pointerleave', () => { tx = ty = 0; request(); });
  for (const dialog of document.querySelectorAll('dialog')) {
    new MutationObserver(() => {
      covered = !!document.querySelector('dialog[open]');
      last = 0;
      invalidate();
    }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  new ResizeObserver(invalidate).observe(root);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    last = 0;
    invalidate();
  }).observe(root);
  window.addEventListener('scroll', () => { if (visible) invalidate(); }, { passive: true });
  document.addEventListener('visibilitychange', () => { last = 0; invalidate(); });
  window.addEventListener('pageshow', invalidate);
  return { invalidate, moving: () => motion.enabled };
}
