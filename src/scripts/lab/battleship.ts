import { coordinate, lengths, sector } from './fleet';

type Reply = { ready: true } | { failed: true } | { cell: number; hit: boolean };

export function battleship(panel: HTMLElement) {
  const cells = Array.from(panel.querySelectorAll<HTMLButtonElement>('.fleet-grid button'));
  const ships = panel.querySelectorAll<HTMLElement>('.fleet-ships li');
  const status = panel.querySelector<HTMLElement>('[role="status"]')!;
  const restart = panel.querySelector<HTMLButtonElement>('.fleet-restart')!;
  let dealer: Worker | undefined;
  let watchdog = 0;
  let pending = -1;
  let shots = 0;
  let sunk = 0;
  const hits = lengths.map(() => 0);

  function retire() {
    window.clearTimeout(watchdog);
    dealer?.terminate();
    dealer = undefined;
    panel.removeAttribute('data-ready');
  }

  function failed() {
    retire();
    status.textContent = 'Couldn’t load the encrypted board. Retry or open the original game.';
    restart.textContent = 'Retry';
    restart.disabled = false;
  }

  function reply({ data }: MessageEvent<Reply>) {
    window.clearTimeout(watchdog);
    if ('failed' in data) return failed();
    if ('ready' in data) {
      status.textContent = 'Choose your first shot.';
      panel.dataset.ready = '';
      restart.disabled = false;
      return;
    }

    const { cell, hit } = data;
    if (pending !== cell) return;
    const group = sector(cell);
    const result = hit ? 'hit' : 'miss';
    cells[cell].dataset.result = result;
    cells[cell].setAttribute('aria-label', coordinate(cell) + ', ' + result);
    cells[cell].setAttribute('aria-disabled', 'true');
    const down = hit && ++hits[group] === lengths[group];
    if (hit) ships[group].querySelectorAll('span')[hits[group] - 1].classList.add('hit');
    if (down) {
      sunk++;
      ships[group].setAttribute('aria-label', 'Ship of length ' + lengths[group] + ' sunk');
      for (const [i, button] of cells.entries()) {
        if (sector(i) === group) button.dataset.cleared = '';
      }
    }
    shots++;
    const call = coordinate(cell) + (down ? ' sank a ship' : ' was a ' + result);
    status.textContent = sunk === lengths.length
      ? 'All four ships sunk in ' + shots + ' shots!'
      : call + '. ' + shots + (shots === 1 ? ' shot' : ' shots') + ', ' + sunk + ' sunk.';
    pending = -1;
    restart.disabled = false;
  }

  function start() {
    restart.disabled = true;
    restart.textContent = 'New fleet';
    status.textContent = 'Encrypting the fleet…';
    panel.removeAttribute('data-ready');
    pending = -1;
    shots = sunk = 0;
    hits.fill(0);
    cells.forEach((button, i) => {
      button.removeAttribute('data-result');
      button.removeAttribute('data-cleared');
      button.removeAttribute('aria-disabled');
      button.setAttribute('aria-label', coordinate(i));
    });
    ships.forEach((ship, i) => {
      ship.setAttribute('aria-label', 'Ship of length ' + lengths[i]);
      ship.querySelectorAll('span').forEach(segment => segment.classList.remove('hit'));
    });
    watchdog = window.setTimeout(failed, 30000);
    try {
      if (dealer) dealer.postMessage('reset');
      else {
        dealer = new Worker(new URL('./fleet.worker.ts', import.meta.url), { type: 'module' });
        dealer.onmessage = reply;
        dealer.onerror = failed;
        dealer.onmessageerror = failed;
      }
    } catch {
      failed();
    }
  }

  let active = 0;
  cells.forEach((button, i) => {
    button.addEventListener('focus', () => {
      cells[active].tabIndex = -1;
      active = i;
      button.tabIndex = 0;
    });
    button.addEventListener('keydown', event => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      switch (event.key) {
        case 'ArrowRight': cells[i % 8 === 7 ? i - 7 : i + 1].focus(); break;
        case 'ArrowLeft': cells[i % 8 === 0 ? i + 7 : i - 1].focus(); break;
        case 'ArrowDown': cells[(i + 8) % 64].focus(); break;
        case 'ArrowUp': cells[(i + 56) % 64].focus(); break;
        default: return;
      }
      event.preventDefault();
    });
    button.addEventListener('click', () => {
      if (!dealer || !panel.hasAttribute('data-ready') || pending !== -1 || button.dataset.result || sunk === 4) return;
      pending = i;
      restart.disabled = true;
      watchdog = window.setTimeout(failed, 10000);
      dealer.postMessage(i);
    });
  });
  restart.addEventListener('click', start);
  // Terminate only on an actual unload. History restoration keeps a game intact.
  window.addEventListener('pagehide', e => { if (!e.persisted) retire(); });
  start();
}
