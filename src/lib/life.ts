// The workshop demo uses the same row-major, wrapping board as life.rs.
export const columns = 40;
export const rows = 24;
export const patterns = ['Twin pulsars', 'Glider gun', 'Acorn', 'Scatter'];

export function seed(board: Uint8Array, pattern: number) {
  board.fill(0);
  const set = (x: number, y: number) => { board[y * columns + x] = 1; };
  if (pattern === 0) {
    for (const cx of [10, 29]) {
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
        for (const a of [2, 3, 4]) for (const b of [1, 6]) {
          set(cx + dx * a, 11 + dy * b);
          set(cx + dx * b, 11 + dy * a);
        }
      }
    }
  } else if (pattern === 1) {
    [
      '........................O',
      '......................O.O',
      '............OO......OO............OO',
      '...........O...O....OO............OO',
      'OO........O.....O...OO',
      'OO........O...O.OO....O.O',
      '..........O.....O.......O',
      '...........O...O',
      '............OO',
    ].forEach((line, y) => [...line].forEach((cell, x) => {
      if (cell === 'O') set(x + 2, y + 3);
    }));
  } else if (pattern === 2) {
    for (const [x, y] of [[1,0], [3,1], [0,2], [1,2], [4,2], [5,2], [6,2]]) set(x + 16, y + 10);
  } else {
    for (let i = 0; i < board.length; i++) board[i] = Number(Math.random() < .26);
  }
}

// Bits 0–8 decide births, 9–17 decide survival for each neighbor count.
export const conway = (1 << 3) | (1 << 11) | (1 << 12);

export function localSimulation() {
  const board = new Uint8Array(columns * rows);
  const counts = board.slice();
  function tick(rule = conway) {
    counts.fill(0);
    board.forEach((live, i) => {
      if (!live) return;
      const x = i % columns, y = Math.floor(i / columns);
      for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
        if (dx || dy) counts[((y + dy + rows) % rows) * columns + (x + dx + columns) % columns]++;
      }
    });
    board.forEach((live, i) => { board[i] = (rule >> (live * 9 + counts[i])) & 1; });
  }
  return { board, tick, runtime: 'JavaScript' };
}
