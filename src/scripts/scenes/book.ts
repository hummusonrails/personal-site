import { arrows, swipe } from './swipe';

export function bookReader(trigger: HTMLAnchorElement, moving: () => boolean) {
  const dialog = document.querySelector<HTMLDialogElement>('.reader')!;
  const spreads = [...dialog.querySelectorAll<HTMLElement>('.spread')];
  const binding = dialog.querySelector<HTMLElement>('.binding')!;
  const leaf = dialog.querySelector<HTMLElement>('.leaf')!;
  const front = leaf.querySelector('.front')!, back = leaf.querySelector('.back')!;
  let part = 0;
  let animation: Animation | undefined;

  function reveal(next: number, opening = false) {
    const previous = part;
    part = (next + spreads.length) % spreads.length;
    const forward = next >= previous || opening;
    animation?.cancel();
    leaf.hidden = true;
    // Clone just the two faces of the sheet that is turning. Real text stays
    // selectable, and the other spreads are absent from the accessible tree.
    if (moving()) {
      const first = opening ? trigger.querySelector('img')! : spreads[forward ? previous : part].querySelector('.right')!;
      const last = spreads[forward ? part : previous].querySelector('.left')!;
      front.replaceChildren(first.cloneNode(true));
      back.replaceChildren(last.cloneNode(true));
      leaf.hidden = false;
      animation = leaf.animate([
        { transform: 'rotateY(0deg)' },
        { transform: 'rotateY(-180deg)' },
      ], { duration: opening ? 860 : 540, direction: forward ? 'normal' : 'reverse', easing: 'cubic-bezier(.27,.56,.32,1)' });
      animation.onfinish = () => { leaf.hidden = true; };
    }
    spreads.forEach((item, i) => { item.hidden = i !== part; });
    dialog.querySelector('.part-number')!.textContent = 'Part ' + (part + 1) + ' of ' + spreads.length;
  }
  const step = (delta: number) => reveal(part + delta);
  arrows(dialog, step);
  swipe(binding, step);
  swipe(trigger, () => trigger.click());
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    dialog.showModal();
    reveal(0, true);
  });
  dialog.querySelector('.close-book')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog || event.target === binding.parentElement) dialog.close();
  });
  dialog.addEventListener('close', () => animation?.cancel());
}
