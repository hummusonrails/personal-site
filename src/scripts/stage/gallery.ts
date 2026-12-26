// Project flat photographic prints around a shallow circular arc. Keep the
// native picture elements so browsers can choose and lazy-load a suitable size.
export function gallery(root: HTMLElement) {
  const strip = root.querySelector<HTMLElement>('.gallery-strip')!;
  const prints = Array.from(strip.querySelectorAll('picture'));
  const caption = root.querySelector('figcaption')!;
  const text = caption.querySelector('p')!;
  const [prev, next] = caption.querySelectorAll('button');
  const motion = document.querySelector('.stage-motion')!;
  const total = prints.length;
  const angle = .54;
  let goal = 0, turn = 0, width = 0, radius = 0;
  let frame = 0, last = 0;
  let visible = false;
  let drag: { id: number; x: number; at: number; image: number } | undefined;
  const modulo = (n: number) => (n % total + total) % total;
  const nearest = (n: number) => modulo(n + total / 2) - total / 2;
  const animated = () => !motion.hasAttribute('data-paused');

  function schedule() {
    if (visible && !frame && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function draw(now: number) {
    frame = 0;
    const dt = Math.min(64, now - last);
    last = now;
    const travel = goal - turn;
    if (!animated() || Math.abs(travel) < .0006) turn = goal;
    else turn += travel * (1 - Math.exp(-dt / (drag ? 35 : 110)));
    const box = strip.getBoundingClientRect();
    const drift = animated() && !drag
      ? Math.min(1, Math.max(-1, (box.top + box.height * .5) / innerHeight - .42)) * .25
      : 0;
    for (const [i, print] of prints.entries()) {
      const distance = nearest(i - turn - drift);
      const theta = distance * angle;
      const x = radius * Math.sin(theta);
      const depth = radius * (1 - Math.cos(theta));
      print.style.transform = `translate3d(${x}px, 0, ${depth}px) rotateY(${-theta}rad)`;
      print.style.opacity = String(Math.min(1, Math.max(0, (2.3 - Math.abs(distance)) * 3)));
      print.style.setProperty('--shade', String(Math.min(.58, Math.abs(distance) * .26)));
    }
    if (goal !== turn) schedule();
  }
  function measure() {
    width = prints[0].offsetWidth;
    radius = (width + Math.max(10, width * .027)) / (2 * Math.tan(angle / 2));
    strip.style.perspective = radius * 1.45 + 'px';
    schedule();
  }
  function choose(index: number) {
    goal = Math.round(index);
    const chosen = modulo(goal);
    text.textContent = prints[chosen].querySelector('img')!.dataset.caption!;
    prints.forEach((print, i) => print.setAttribute('aria-hidden', String(i !== chosen)));
    schedule();
  }
  prev.addEventListener('click', () => choose(goal - 1));
  next.addEventListener('click', () => choose(goal + 1));
  root.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    choose(goal + (event.key === 'ArrowLeft' ? -1 : 1));
  });
  strip.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    const target = (event.target as Element).closest('picture');
    const image = target ? prints.indexOf(target) : modulo(Math.round(goal));
    drag = { id: event.pointerId, x: event.clientX, at: turn, image };
    strip.setPointerCapture(event.pointerId);
  });
  strip.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    goal = drag.at + (drag.x - event.clientX) / width;
    schedule();
  });
  strip.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const delta = drag.x - event.clientX;
    const at = Math.round(drag.at);
    if (Math.abs(delta) < 6) choose(at + nearest(drag.image - at));
    else if (Math.abs(delta) > width * .1) choose(at + Math.sign(delta) * Math.max(1, Math.round(Math.abs(delta / width))));
    else choose(at);
    drag = undefined;
  });
  strip.addEventListener('lostpointercapture', () => {
    if (drag) choose(drag.at);
    drag = undefined;
  });
  root.dataset.ready = '';
  caption.hidden = false;
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) {
      // Prepare the whole reel before the first swipe, including the two
      // prints that will start beyond the sides of the viewport.
      if (!root.hasAttribute('data-near')) {
        root.dataset.near = '';
        for (const img of strip.querySelectorAll('img')) img.loading = 'eager';
      }
      schedule();
    }
  }, { rootMargin: '850px 0px' }).observe(strip);
  new ResizeObserver(measure).observe(prints[0]);
  new MutationObserver(schedule).observe(motion, { attributes: true, attributeFilter: ['data-paused'] });
  document.addEventListener('visibilitychange', schedule);
  window.addEventListener('scroll', schedule, { passive: true });
  choose(0);
  measure();
}
