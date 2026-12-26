import { clamp } from './scene';

/** Horizontal drag on the artwork only. Native scrolling, pinch-zoom and
 * ordinary link clicks continue to work, even on a vertical phone screen. */
export function swipe(surface: HTMLElement, step: (delta: number) => void, drag?: (x: number) => void) {
  let pointer: number | undefined;
  let start = 0, top = 0, last = 0, at = 0;
  let horizontal = false, dragged = false;
  surface.addEventListener('dragstart', event => event.preventDefault());
  surface.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || pointer !== undefined) return;
    pointer = event.pointerId;
    start = last = event.clientX;
    top = event.clientY;
    at = event.timeStamp;
    horizontal = dragged = false;
  });
  surface.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer) return;
    const dx = event.clientX - start;
    if (!horizontal) {
      if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(top - event.clientY)) return;
      horizontal = dragged = true;
      surface.setPointerCapture(event.pointerId);
      surface.dataset.drag = '';
    }
    last = event.clientX;
    drag?.(clamp(dx / surface.clientWidth, -.65, .65));
  });
  function release(event: PointerEvent) {
    if (event.pointerId !== pointer) return;
    const dx = last - start;
    pointer = undefined;
    delete surface.dataset.drag;
    if (horizontal) {
      drag?.(0);
      if (event.type === 'pointerup' && Math.abs(dx) > Math.min(52, surface.clientWidth * .14, 20 + (event.timeStamp - at) * .08)) {
        step(dx < 0 ? 1 : -1);
      }
    }
    horizontal = false;
  }
  surface.addEventListener('pointerup', release);
  surface.addEventListener('pointercancel', release);
  surface.addEventListener('lostpointercapture', release);
  surface.addEventListener('pointerleave', event => {
    if (!horizontal) release(event);
  });
  surface.addEventListener('click', event => {
    if (dragged && event.detail) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    dragged = false;
  }, true);
}

export function arrows(root: HTMLElement, step: (delta: number) => void) {
  const nav = root.querySelector<HTMLElement>('.reel-nav')!;
  nav.hidden = false;
  nav.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(button => {
    button.addEventListener('click', () => step(Number(button.dataset.step)));
  });
  root.addEventListener('keydown', event => {
    if (event.metaKey || event.altKey || event.ctrlKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
}
