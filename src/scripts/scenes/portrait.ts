import { scene, clamp } from './scene';

export function portrait(root: HTMLElement) {
  const album = root.querySelector<HTMLElement>('.album')!;
  const frames = [...root.querySelectorAll<HTMLElement>('[data-print]')];
  const passages = [...root.querySelectorAll<HTMLElement>('[data-frame]')];
  const copy = root.querySelector<HTMLElement>('.bio-copy')!;
  const first = frames[0];
  const ready = new Set([first]);
  let current = first;
  let update = true;

  function select(frame: HTMLElement) {
    if (!ready.has(frame) || frame === current) return;
    current.classList.remove('current');
    current.setAttribute('aria-hidden', 'true');
    frame.classList.add('current');
    frame.removeAttribute('aria-hidden');
    current = frame;
  }

  function prepare(frame: HTMLElement) {
    const img = frame.querySelector('img')!;
    if (!img.dataset.srcset) return;
    img.srcset = img.dataset.srcset;
    delete img.dataset.srcset;
    void img.decode().then(() => {
      ready.add(frame);
      changed();
    }).catch(() => { /* Keep the last fully loaded photograph. */ });
  }
  function position() {
    const bounds = root.getBoundingClientRect();
    const mobile = bounds.width <= 860;
    const offset = Math.max(0, -bounds.top);
    const line = innerHeight * (mobile ? .56 : .43);
    const available = Math.max(1, bounds.height - innerHeight);
    const progress = clamp(offset / available);
    const long = root.querySelector<HTMLInputElement>('input[value="3"]')!.checked;
    const cue = long ? [0, .29, .61, .85] : [0, .54, .81, 1];
    let selected = first;
    for (const passage of passages) {
      const rect = passage.getBoundingClientRect();
      if (!rect.height) continue;
      const frame = frames.find(f => f.dataset.print === passage.dataset.frame)!;
      if (rect.top < innerHeight * 1.35) prepare(frame);
      // Align changes to their paragraphs. If most of the text already
      // fits on screen, use the remaining scroll room for the last shots.
      const threshold = cue[frames.indexOf(frame)];
      if (offset > 40 && (rect.top < line || progress >= threshold)) selected = frame;
    }
    select(selected);
    return progress;
  }
  let progress = 0;
  const clock = scene(root, f => {
    if (update) {
      progress = position();
      update = false;
    }
    const still = !f.moving;
    const amount = f.width <= 860 ? 5 : 12;
    album.style.setProperty('--pan', (amount * f.x).toFixed(2) + 'px');
    album.style.setProperty('--rise', (amount * f.y - (still ? 0 : 11 * progress)).toFixed(2) + 'px');
    album.style.setProperty('--focus', String(still ? 1 : 1 + progress * .08));
  }, { ambient: false });
  function changed() {
    update = true;
    clock.invalidate();
  }
  new ResizeObserver(changed).observe(copy);
  window.addEventListener('resize', changed);
  window.addEventListener('scroll', () => { update = true; }, { passive: true });
  root.addEventListener('change', changed);
}
