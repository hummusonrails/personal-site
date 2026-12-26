import type { Runtime } from './runtime';

export function opponent(strategy: string, history: number[]) {
  switch (strategy) {
    case 'cooperate': return 0;
    case 'defect': return 1;
    case 'grudge': return Number(history.includes(1));
    default: return history.at(-1) ?? 0;
  }
}

export function dilemma(panel: HTMLElement, runtime: Runtime) {
  const select = panel.querySelector('select')!;
  const buttons = panel.querySelectorAll<HTMLButtonElement>('[data-move]');
  const [you, them] = panel.querySelectorAll('dd');
  const rounds = panel.querySelectorAll('li');
  const status = panel.querySelector('[role="status"]')!;
  const moves = ['Cooperate', 'Defect'];
  const history: number[] = [];
  let a = 0, b = 0;

  function reset() {
    history.length = a = b = 0;
    buttons.forEach(button => { button.disabled = false; });
    rounds.forEach(round => {
      round.removeAttribute('data-done');
      round.querySelectorAll('span').forEach(side => { side.textContent = '—'; });
    });
    you.textContent = them.textContent = '0';
    status.textContent = 'Round 1 of 5. What’s your move?';
  }

  function round(move: number) {
    if (history.length >= rounds.length) return;
    const other = opponent(select.value, history);
    const entry = rounds[history.length];
    const [first, second] = entry.querySelectorAll('span');
    first.textContent = moves[move];
    second.textContent = moves[other];
    entry.dataset.done = '';
    history.push(move);
    a += runtime.payoff(move, other) / 2;
    b += runtime.payoff(other, move) / 2;
    you.textContent = String(a);
    them.textContent = String(b);
    if (history.length === rounds.length) {
      buttons.forEach(button => { button.disabled = true; });
      status.textContent = (a === b ? 'Tie.' : a > b ? 'You win.' : 'Opponent wins.') + ' Final score ' + a + ' to ' + b + '.';
    } else {
      status.textContent = 'Opponent chose ' + moves[other].toLowerCase() + '. Round ' + (history.length + 1) + ' of 5.';
    }
  }
  select.addEventListener('change', reset);
  buttons.forEach(button => button.addEventListener('click', () => round(Number(button.dataset.move))));
  panel.querySelector('[data-reset]')!.addEventListener('click', reset);
  reset();
}
