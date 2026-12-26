// Run the visitor's code only in QuickJS. Each cell has just two states
// and nine possible neighbor counts, so 18 calls cover the whole board.
export const rules = [
  { name: 'Conway', expression: 'neighbors === 3 ||\n(alive && neighbors === 2)' },
  { name: 'HighLife', expression: 'neighbors === 3 ||\n(alive && neighbors === 2) ||\n(!alive && neighbors === 6)' },
  { name: 'Seeds', expression: '!alive && neighbors === 2' },
  { name: 'Replicator', expression: 'neighbors % 2 === 1' },
];

export function ruleProgram(expression: string) {
  return `(() => {
    const next = (alive, neighbors) => (
      ${expression}
    );
    let rule = 0;
    for (let n = 0; n < 18; n++) {
      const live = next(n >= 9, n % 9);
      if (typeof live !== "boolean") throw Error("Your rule needs to return true or false.");
      if (live) rule |= 1 << n;
    }
    return JSON.stringify(rule);
  })()`;
}

export function ruleName(rule: number) {
  const counts = (field: number) => Array.from({ length: 9 }, (_, i) => field & (1 << i) ? i : '').join('');
  return 'B' + counts(rule) + '/S' + counts(rule >> 9);
}
