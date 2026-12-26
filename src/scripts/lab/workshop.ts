import type { Experiment } from '@/data/experiments';
import { patternHash } from '@/lib/pattern';
import { life, type Game } from './life';
import { battleship } from './battleship';
import { algorithms } from './algorithms';
import { pitgama } from './pitgama';
import { room } from './room';
import { miles } from './miles';
import { vectors } from './articles';
import { dilemma } from './dilemma';
import { bayes } from './bayes';
import { reading } from './reading';
import { payment } from './payment';
import { loadRuntime, type Runtime } from './runtime';

const prepare = { vectors, pitgama, miles, dilemma, bayes, readability: reading };

export function workshop(root: HTMLElement, motion: () => boolean, invalidate: () => void, onGame?: (game: Game) => void) {
  const links = root.querySelectorAll<HTMLAnchorElement>('[data-example]');
  const panels = root.querySelectorAll<HTMLElement>('[data-panel]');
  const descriptions = root.querySelectorAll<HTMLElement>('[data-description]');
  const dialog = root.querySelector<HTMLDialogElement>('.code-view')!;
  const started = new Set<Experiment>();
  let setRunning: ((on: boolean) => void) | undefined;
  const first = root.dataset.start as Experiment;
  let active: Experiment = first;
  let runtime: Runtime | undefined;

  function run() {
    if (started.has(active)) return;
    const panel = root.querySelector<HTMLElement>('[data-panel="' + active + '"]')!;
    // These five have their own runtimes. Bind controls immediately, even on
    // a slow connection where the shared Rust module is still on the way.
    if (active === 'algorithms') {
      algorithms(panel, motion, root.querySelector('[data-description="algorithms"] p + p')!);
    } else if (active === 'ruby') room(panel, motion);
    else if (active === 'fleet') battleship(panel);
    else if (active === 'badge') {
      void import('./badge').then(module => module.badge(panel, motion)).catch(() => {
        panel.querySelector('[role=status]')!.textContent = 'The badge printer didn’t load. Reload to try again.';
      });
    }
    else if (active === 'x402') payment(panel);
    else if (!runtime) {
      panel.inert = true;
      panel.setAttribute('aria-busy', 'true');
      return;
    } else if (active === 'life') {
      const game = life(panel.querySelector<HTMLElement>('.life')!, motion, runtime.life);
      if (game) {
        setRunning = game.setRunning;
        if (onGame) onGame(game);
        else {
          const link = root.querySelector<HTMLButtonElement>('.light-stage')!;
          link.hidden = false;
          link.addEventListener('click', () => location.assign('/' + patternHash(game)));
        }
      }
    } else {
      void prepare[active](panel, runtime, motion);
    }
    panel.inert = false;
    panel.removeAttribute('aria-busy');
    started.add(active);
  }

  function activate(focus: boolean, initial = false) {
    const id = location.hash.slice(1);
    const selected = Array.from(links).find(link => link.dataset.example === id);
    const target = selected || id === 'workshop' || (onGame && id.startsWith('lights='));
    if (!initial && !target && id) return;
    active = (selected?.dataset.example ?? first) as Experiment;
    panels.forEach(panel => { panel.hidden = panel.dataset.panel !== active; });
    descriptions.forEach(copy => { copy.hidden = copy.dataset.description !== active; });
    links.forEach(link => {
      if (link.dataset.example === active) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    run();
    const title = root.querySelector<HTMLElement>('[data-description]:not([hidden]) h2')!;
    if (focus) title.focus({ preventScroll: true });
    const frame = root.getBoundingClientRect();
    if (!id.startsWith('lights=') && target && (!focus || frame.top < -10 || frame.bottom > innerHeight + 10)) {
      // Let a narrow screen put the chosen example, not the entire index, in view.
      const copy = title.closest<HTMLElement>('.lab-copy')!;
      const stacked = copy.clientWidth >= innerWidth * .7;
      const anchor = stacked && id !== 'workshop' ? copy : root;
      const reveal = () => anchor.scrollIntoView({ block: 'start', behavior: 'instant' });
      if (!initial) reveal();
      else {
        // Browsers can restore scroll after the first frame, e.g. when the
        // portrait decodes late. Preserve a saved or manually chosen position.
        const locate = () => {
          if (location.hash === '#' + id && !window.scrollY) reveal();
        };
        requestAnimationFrame(locate);
        if (document.readyState !== 'complete') {
          window.addEventListener('pageshow', () => requestAnimationFrame(locate), { once: true });
        }
      }
    }
    invalidate();
  }

  links.forEach(link => {
    link.href = '#' + link.dataset.example;
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (location.hash !== link.hash) history.pushState(null, '', link.hash);
      activate(true);
    });
  });
  window.addEventListener('hashchange', () => activate(false));
  activate(false, true);
  void loadRuntime().then(value => {
    runtime = value;
    root.dataset.runtime = value.life.runtime;
    run();
    invalidate();
  });

  if (dialog.showModal) {
    const source = dialog.querySelector('.source-code')!;
    const project = dialog.querySelector('a')!;
    root.querySelectorAll<HTMLButtonElement>('[data-source]').forEach(button => {
      button.hidden = false;
      button.addEventListener('click', async () => {
        const copy = button.closest<HTMLElement>('[data-description]')!;
        const example = button.dataset.source as Exclude<Experiment, 'algorithms'>;
        dialog.querySelector('h2')!.textContent = copy.querySelector('h2')!.textContent;
        project.href = copy.querySelector('a')!.href;
        project.textContent = example === 'ruby' ? 'Ruby bot on GitHub' : 'Original project on GitHub';
        source.textContent = 'Loading source…';
        dialog.showModal();
        try {
          const { default: snippets } = await import('./sources');
          source.replaceChildren();
          for (const snippet of snippets[example]) {
            const language = document.createElement('h3');
            language.textContent = snippet.language;
            const block = document.createElement('pre');
            block.tabIndex = 0;
            block.textContent = snippet.text.trim();
            source.append(language, block);
          }
          dialog.scrollTop = 0;
        } catch {
          source.textContent = 'The source didn’t load. Try the original project below.';
        }
      });
    });
    dialog.addEventListener('click', event => {
      if (event.target === dialog && !dialog.matches(':hover')) dialog.close();
    });
    dialog.addEventListener('toggle', invalidate);
  }
  return (running: boolean) => setRunning?.(running);
}
