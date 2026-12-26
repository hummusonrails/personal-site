import { columns, rows } from '@/lib/life';
import { boardY, patternHash, readPattern, wallY } from '@/lib/pattern';
import type { Game } from '../lab/life';

// Life on the workbench and Life in the lights use a single board and clock.
export function stageWall(opening: HTMLElement, motion: () => boolean, update: (cells?: Uint8Array) => void) {
  const wall = opening.querySelector<HTMLCanvasElement>('.stage-wall')!;
  const controls = opening.querySelector<HTMLElement>('.wall-tools')!;
  const back = controls.querySelector<HTMLButtonElement>('.wall-back')!;
  const play = controls.querySelector<HTMLButtonElement>('.wall-play')!;
  const copy = controls.querySelector<HTMLButtonElement>('.wall-share')!;
  const link = controls.querySelector<HTMLInputElement>('input')!;
  const count = controls.querySelector('span')!;
  const trigger = document.querySelector<HTMLButtonElement>('.light-stage')!;
  const board = document.querySelector<HTMLCanvasElement>('.life-board')!;
  const lab = document.querySelector<HTMLElement>('.lab-copy')!;
  const show = opening.closest('.show')!;
  const ink = wall.getContext('2d');
  const curved = () => show.classList.contains('projecting');
  let active = false;
  let arrived = false;
  let game: Game;

  function refresh() {
    if (!active) return;
    // Blur redraws the cursor between pointerdown and pointerup. Replacing
    // the button's text node then can cancel the click in WebKit.
    const label = game.running ? 'Pause' : 'Play';
    if (play.textContent !== label) play.textContent = label;
    const generation = String(game.generation);
    if (count.textContent !== generation) count.textContent = generation;
    // Keep the 2D surface transparent except for the keyboard cursor.
    // If the WebGL context is lost it also becomes the flat fallback board.
    if (ink) {
      ink.clearRect(0, 0, wall.width, wall.height);
      if (!curved()) ink.drawImage(board, 0, 0);
      if (wall.matches(':focus-visible')) {
        const { x, y } = game.cursor;
        ink.beginPath();
        for (const [dx, dy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          const u = (x + dx) / columns;
          const v = (y + dy) / rows;
          ink.lineTo(u * wall.width, (curved() ? wallY(u, v) : v) * wall.height);
        }
        ink.closePath();
        ink.strokeStyle = '#08090e';
        ink.lineWidth = 6;
        ink.stroke();
        ink.strokeStyle = '#fff';
        ink.lineWidth = 3;
        ink.stroke();
      }
    }
    update(game.board);
  }

  function present(shared: boolean) {
    active = true;
    arrived = false;
    opening.classList.add('on-stage');
    controls.hidden = false;
    link.hidden = true;
    game.project(refresh);
    if (!shared) back.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: !shared && motion() ? 'smooth' : 'instant' });
  }

  function close(returnToCode: boolean) {
    if (!active) return;
    active = false;
    game.project();
    opening.classList.remove('on-stage');
    controls.hidden = true;
    if (readPattern(location.hash)) {
      history.replaceState(null, '', returnToCode ? '#life' : location.pathname + location.search);
    }
    if (returnToCode) {
      trigger.focus({ preventScroll: true });
      lab.scrollIntoView({ behavior: motion() ? 'smooth' : 'instant', block: 'start' });
    }
    update();
  }

  function fromLink() {
    const saved = readPattern(location.hash);
    if (!saved) return close(false);
    game.restore(saved);
    present(true);
  }

  return {
    refresh,
    get playing() { return !active || game.running; },
    bounds(offset: number): [number, number, number, number] {
      if (!active) return [0, 0, 0, 0];
      const rect = wall.getBoundingClientRect();
      return [rect.left, rect.top - offset, rect.width, rect.height];
    },
    connect(ready: Game) {
      game = ready;
      game.attach(wall, (x, y) => curved() ? boardY(x, y) : y);
      controls.querySelector('.wall-clear')!.addEventListener('click', game.clear);
      trigger.hidden = false;
      trigger.addEventListener('click', () => present(false));
      back.addEventListener('click', () => close(true));
      play.addEventListener('click', () => game.setRunning(!game.running));
      controls.querySelector('.wall-step')!.addEventListener('click', game.step);
      copy.addEventListener('click', async () => {
        const url = location.origin + '/' + patternHash(game);
        try {
          await navigator.clipboard.writeText(url);
          copy.textContent = 'Copied';
          setTimeout(() => { copy.textContent = 'Copy link'; }, 1800);
        } catch {
          link.hidden = false;
          link.value = url;
          link.select();
        }
      });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !document.querySelector('dialog[open], .site-nav-links[data-open="true"]')) close(true);
      });
      new IntersectionObserver(([entry]) => {
        if (!active) return;
        if (entry.isIntersecting) arrived = true;
        else if (arrived) close(false);
      }).observe(opening);
      window.addEventListener('hashchange', fromLink);
      fromLink();
    },
  };
}
